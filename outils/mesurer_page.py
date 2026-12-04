"""
Mesure le musée et son guide dans un vrai navigateur (Chromium), sur cet ordinateur puis sur un
« téléphone simulé » (processeur ralenti 6 fois, 3G lente : 400 kb/s, 400 ms de latence).

    python demarrer.py --sans-navigateur            # autre terminal
    python outils/mesurer_page.py http://localhost:8000/

Affiche un tableau Markdown pour le README et la fiche technique, et l'enregistre dans mesures/page.md.
Avec --captures, enregistre aussi les captures d'écran du README dans docs/captures/.
"""
import pathlib
import platform
import statistics
import sys
import time

from playwright.sync_api import sync_playwright

URL = next((a for a in sys.argv[1:] if a.startswith("http")), "http://localhost:8000/")
CAPTURES = "--captures" in sys.argv
RACINE = pathlib.Path(__file__).resolve().parent.parent
PRET = "document.querySelector('#sesame-hote') && document.querySelector('#sesame-hote').shadowRoot.querySelector('.sesame-puce')"
QUESTIONS = ["photo du trou noir", "vaccin contre le paludisme", "ça marche sans internet", "quelles sont les salles", "هل هذا حقيقي؟",
             "is there a malaria vaccine", "accord de paris", "bozon de higs", "c'est gratuit", "visite guidée"]


def mesurer(navigateur, telephone):
    contexte = navigateur.new_context(viewport={"width": 390, "height": 800} if telephone else {"width": 1280, "height": 860},
                                      is_mobile=telephone, has_touch=telephone, locale="fr-FR")
    page = contexte.new_page()
    cdp = contexte.new_cdp_session(page)
    if telephone:
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 400, "downloadThroughput": 50000, "uploadThroughput": 50000})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})

    # 1. Première visite : musée affiché, puis guide prêt dès qu'on l'ouvre.
    page.goto(URL)
    page.wait_for_selector(".oeuvre")
    musee = page.evaluate("performance.now()")
    page.click(".sesame-lanceur")
    page.wait_for_function(PRET)
    guide = page.evaluate("performance.now()")
    transfert = page.evaluate("""() => [performance.getEntriesByType('navigation')[0]].concat(performance.getEntriesByType('resource'))
        .filter((e) => e.name.startsWith(location.origin) && !/\\/(ia|voix)\\//.test(e.name)).reduce((s, e) => s + (e.transferSize || 0), 0)""")
    page.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_selector("#pret-hors-ligne:not([hidden])", timeout=120000)

    # 2. Rechargement hors connexion.
    if telephone:
        cdp.send("Network.emulateNetworkConditions", {"offline": True, "latency": 0, "downloadThroughput": 0, "uploadThroughput": 0})
    contexte.set_offline(True)
    page.reload()
    page.wait_for_selector(".oeuvre")
    musee_hl = page.evaluate("performance.now()")
    page.click(".sesame-lanceur")
    page.wait_for_function(PRET)
    guide_hl = page.evaluate("performance.now()")

    # 3. Recherche : 10 questions différentes, 20 passages (le mémo ne joue pas d'une question à l'autre).
    recherche = page.evaluate("""async (questions) => {
        const [base, syn] = await Promise.all(['data/connaissances.json', 'data/synonymes.json'].map((u) => fetch(u).then((r) => r.json())));
        const t0 = performance.now(); const moteur = SesameMoteur.creer(base, syn); const index = performance.now() - t0;
        const t1 = performance.now(); for (let i = 0; i < 200; i++) moteur.chercher(questions[i % questions.length] + ' ' + (i % 7));
        return { index, parQuestion: (performance.now() - t1) / 200 }; }""", QUESTIONS)
    memoire = page.evaluate("performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null")
    if CAPTURES and telephone:
        page.fill("#sesame-question", "est-ce que ça marche sans internet")
        page.press("#sesame-question", "Enter")
        time.sleep(1)
        page.screenshot(path=str(RACINE / "docs" / "captures" / "telephone-hors-connexion.png"))
    contexte.close()
    return {"musee": musee, "guide": guide, "transfert": transfert / 1024, "musee_hl": musee_hl, "guide_hl": guide_hl,
            "index": recherche["index"], "recherche": recherche["parQuestion"], "memoire": memoire}


def captures(navigateur):
    dossier = RACINE / "docs" / "captures"
    dossier.mkdir(parents=True, exist_ok=True)
    page = navigateur.new_context(viewport={"width": 1280, "height": 860}, locale="fr-FR").new_page()
    page.goto(URL)
    page.wait_for_selector(".oeuvre")
    page.wait_for_selector("#pret-hors-ligne:not([hidden])", timeout=120000)
    page.screenshot(path=str(dossier / "musee.png"))
    page.evaluate("Sesame.poser('photo du trou noir')")
    page.wait_for_selector(".sesame-action-appli")
    time.sleep(0.6)
    page.screenshot(path=str(dossier / "guide-reussite-reelle.png"))
    page.evaluate("Sesame.poser('le paludisme va-t-il disparaître')")
    time.sleep(1)
    page.screenshot(path=str(dossier / "guide-souvenir-du-futur.png"))
    page.click(".sesame-fermer")
    page.click("[data-visite=express]")
    page.wait_for_selector(".oeuvre.en-cours")
    time.sleep(0.8)
    page.screenshot(path=str(dossier / "visite-guidee.png"))
    page.click("#visite-fin")
    page.select_option("#choix-langue", "ar")
    page.evaluate("Sesame.poser('هل يوجد لقاح ضد الملاريا')")
    time.sleep(1)
    page.screenshot(path=str(dossier / "arabe.png"))


def main():
    for flux in (sys.stdout, sys.stderr):
        flux.reconfigure(encoding="utf-8", errors="replace")
    with sync_playwright() as p:
        navigateur = p.chromium.launch()
        ordinateur = [mesurer(navigateur, False) for _ in range(3)]
        telephone = [mesurer(navigateur, True) for _ in range(3)]
        if CAPTURES:
            captures(navigateur)
        version = navigateur.version
        navigateur.close()

    def med(mesures, cle, unite, diviseur=1, decimales=2):
        valeurs = [m[cle] for m in mesures if m[cle] is not None]
        return f"{statistics.median(valeurs) / diviseur:.{decimales}f} {unite}".replace(".", ",") if valeurs else "—"

    lignes = [
        ("1re visite → musée affiché", "musee", "s", 1000, 2), ("1re visite → guide prêt (ouvert dès l'affichage)", "guide", "s", 1000, 2),
        ("Octets reçus à la 1re visite (compressés)", "transfert", "Ko", 1, 0),
        ("Rechargement hors connexion → musée affiché", "musee_hl", "s", 1000, 2), ("Rechargement hors connexion → guide prêt", "guide_hl", "s", 1000, 2),
        ("Construction de l'index (38 fiches, 3 langues)", "index", "ms", 1, 1), ("Temps moyen de recherche", "recherche", "ms", 1, 2),
        ("Mémoire JavaScript de la page", "memoire", "Mo", 1, 1),
    ]
    tableau = [f"Mesures du {time.strftime('%Y-%m-%d %H:%M')} — {platform.platform()}, Chromium {version}, médiane de 3 passages", "",
               "| Mesure | Ordinateur | Téléphone simulé |", "|---|---:|---:|"]
    tableau += [f"| {nom} | {med(ordinateur, cle, u, d, n)} | {med(telephone, cle, u, d, n)} |" for nom, cle, u, d, n in lignes]
    texte = "\n".join(tableau)
    (RACINE / "mesures").mkdir(exist_ok=True)
    (RACINE / "mesures" / "page.md").write_text(texte + "\n", encoding="utf-8")
    print(texte)


if __name__ == "__main__":
    main()
