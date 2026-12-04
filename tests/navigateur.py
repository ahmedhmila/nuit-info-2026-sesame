"""
Test de bout en bout dans un vrai navigateur (Chromium) : en ligne, puis HORS CONNEXION.

Prérequis :  pip install playwright && playwright install chromium
Lancement :  python demarrer.py --sans-navigateur      (autre terminal : note l'adresse affichée)
             python tests/navigateur.py http://localhost:8000/

Le script affiche les mesures et enregistre des captures dans tests/captures/.
"""
import json
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/"
CHROME = sys.argv[2] if len(sys.argv) > 2 else None  # chemin d'un Chrome déjà installé (facultatif)
CAPTURES = pathlib.Path(__file__).parent / "captures"
CAPTURES.mkdir(exist_ok=True)

QUESTIONS = [
    ("Est-ce que ça marche sans Internet ?", "sans connexion"),
    ("la polio a-t-elle disparu en afrique", "poliovirus"),
    ("bozon de higs", "boson de Higgs"),          # deux fautes de frappe
]


def poser(page, question):
    avant = page.locator(".sesame-msg-bot").count()
    page.fill("#sesame-question", question)
    page.press("#sesame-question", "Enter")
    page.wait_for_function(
        "n => document.querySelector('#sesame-hote').shadowRoot.querySelectorAll('.sesame-msg-bot').length > n", arg=avant
    )
    time.sleep(0.3)  # fin de la petite animation d'apparition
    return page.locator(".sesame-msg-bot").last.inner_text()


def main():
    erreurs = []
    with sync_playwright() as p:
        navigateur = p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch()
        contexte = navigateur.new_context(viewport={"width": 1280, "height": 860}, locale="fr-FR")
        page = contexte.new_page()
        page.on("console", lambda m: m.type == "error" and erreurs.append(m.text))
        page.on("pageerror", lambda e: erreurs.append(str(e)))

        # 1. Première visite en ligne : le service worker copie l'application sur l'appareil.
        t0 = time.perf_counter()
        page.goto(URL)
        page.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)")
        page.reload()  # la page est maintenant contrôlée par le service worker
        page.wait_for_function("!!navigator.serviceWorker.controller")
        print(f"Première visite + installation : {(time.perf_counter() - t0) * 1000:.0f} ms")

        # Chargement différé : les fiches sont demandées APRÈS le chargement de la page hôte
        # (quand le navigateur est inactif : on attend donc qu'elles aient été demandées).
        page.wait_for_function("performance.getEntriesByType('resource').some(r => r.name.includes('connaissances.json'))")
        ordre = page.evaluate("""() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const kb = performance.getEntriesByType('resource').find(r => r.name.includes('connaissances.json'));
            return kb ? { fiches: kb.startTime, chargementPage: nav.loadEventEnd } : null; }""")
        print(f"Fiches demandées à {ordre['fiches']:.0f} ms, page hôte chargée à {ordre['chargementPage']:.0f} ms")

        # Le musée : salles construites à partir des fiches, puis une visite guidée.
        page.wait_for_selector(".oeuvre")
        salles, oeuvres = page.locator(".salle").count(), page.locator(".oeuvre").count()
        print(f"[en ligne]  musée : {salles} salles, {oeuvres} réussites, dont {page.locator('.etiquette.imagine').count() - 1} imaginées "
              f"-> {'OK' if salles >= 5 and oeuvres >= 20 else 'ÉCHEC'}")
        page.click("[data-visite=express]")
        page.wait_for_selector(".oeuvre.en-cours")
        page.click("#visite-suivant")
        etape = page.locator("#visite-etape").inner_text()
        print(f"[en ligne]  visite guidée -> {etape[:60]!r} {'OK' if 'étape 2 sur 5' in etape else 'ÉCHEC'}")
        page.click("#visite-fin")
        page.wait_for_selector("#pret-hors-ligne:not([hidden])", timeout=30000)
        print("[en ligne]  indicateur « musée enregistré sur cet appareil » -> OK")

        # Le guide agit dans le musée : montrer une réussite, lancer une visite.
        page.evaluate("Sesame.poser('photo du trou noir')")
        page.wait_for_selector(".sesame-action-appli")
        page.locator(".sesame-action-appli").last.click()
        page.wait_for_selector("#oeuvre-trou-noir-2019.en-cours")
        print("[en ligne]  guide : « Voir dans le musée » éclaire la réussite -> OK")
        page.evaluate("Sesame.poser('comment faire une visite guidée')")
        page.wait_for_selector(".sesame-action-appli:has-text('visite express')")
        page.locator(".sesame-action-appli:has-text('visite express')").last.click()
        page.wait_for_selector("#visite:not([hidden])")
        print("[en ligne]  guide : « Lancer la visite express » démarre la visite -> OK")
        page.click("#visite-fin")

        # Arabe : musée et guide de droite à gauche, question et réponse en arabe ; puis retour au français.
        page.select_option("#choix-langue", "ar")
        page.wait_for_function("document.documentElement.dir === 'rtl'")
        titre = page.locator("h1").inner_text()
        page.evaluate("Sesame.ouvrir()")          # le guide s'était refermé pour laisser voir la visite
        texte = poser(page, "هل يعمل بدون إنترنت؟")
        sens = page.evaluate("document.querySelector('#sesame-hote').shadowRoot.querySelector('.sesame').getAttribute('dir')")
        print(f"[arabe]     musée {titre!r}, guide dir={sens} -> {'OK' if 'متحف' in titre and sens == 'rtl' and 'بدون إنترنت' in texte else 'ÉCHEC'}")
        page.screenshot(path=str(CAPTURES / "3-arabe.png"))
        page.click("#contraste")
        page.click("#texte-plus")
        reglages = page.evaluate("[document.documentElement.getAttribute('data-contraste'), document.documentElement.style.fontSize, Sesame.preferences().contraste]")
        print(f"[arabe]     contraste et taille du texte partagés avec le guide -> {'OK' if reglages == ['1', '115%', True] else 'ÉCHEC ' + str(reglages)}")
        page.click("#contraste")
        page.click("#texte-moins")
        page.select_option("#choix-langue", "fr")
        page.click(".sesame-fermer")

        page.click(".sesame-lanceur")
        page.wait_for_selector(".sesame-puce")

        # Réponses possibles pendant la frappe
        page.type("#sesame-question", "trou no", delay=40)
        page.wait_for_selector(".sesame-direct-choix")
        choix = page.locator(".sesame-direct-choix").first.inner_text()
        print(f"[en ligne]  pendant la frappe « trou no » -> {choix!r} {'OK' if 'trou noir' in choix.lower() else 'ÉCHEC'}")
        page.locator(".sesame-direct-choix").first.click()
        page.wait_for_selector(".sesame-carte-choisie")
        page.fill("#sesame-question", "")

        for question, attendu in QUESTIONS:
            texte = poser(page, question)
            ok = attendu.lower() in texte.lower()
            print(f"[en ligne]  {question!r} -> {'OK' if ok else 'ÉCHEC'}")
            assert ok, texte
        texte = poser(page, "banane ou croissant")
        print(f"[en ligne]  hors sujet : pas d'invention, le guide dit sur quoi il répond -> "
              f"{'OK' if 'aucune fiche' in texte and 'Je peux répondre sur' in texte else 'ÉCHEC'}")
        texte = poser(page, "Appelez-moi au 22 33 44 55")
        assert "[numéro masqué]" in page.locator(".sesame-msg-vous").last.inner_text()
        print("[en ligne]  numéro de téléphone masqué -> OK")
        page.screenshot(path=str(CAPTURES / "1-en-ligne.png"))

        # 2. Hors connexion : rechargement complet sans réseau.
        contexte.set_offline(True)
        t1 = time.perf_counter()
        page.reload()
        page.wait_for_selector(".sesame-lanceur")
        print(f"Rechargement HORS CONNEXION : {(time.perf_counter() - t1) * 1000:.0f} ms")
        page.wait_for_selector(".oeuvre")
        vues = page.locator(".oeuvre.vue").count()
        print(f"[hors ligne] musée : {page.locator('.oeuvre').count()} réussites affichées, {vues} déjà vues retenues "
              f"-> {'OK' if vues >= 2 else 'ÉCHEC'}")
        page.click(".sesame-lanceur")
        page.wait_for_selector(".sesame-puce")
        for question, attendu in QUESTIONS[:2]:
            texte = poser(page, question)
            ok = attendu.lower() in texte.lower()
            print(f"[hors ligne] {question!r} -> {'OK' if ok else 'ÉCHEC'}")
            assert ok, texte
        page.click("button.sesame-outil:has-text(\"Mesures\")")
        page.wait_for_selector(".sesame-mesures dl")
        time.sleep(0.5)
        print("\n--- Panneau Mesures (hors connexion) ---")
        print(page.locator(".sesame-mesures dl").inner_text())
        page.screenshot(path=str(CAPTURES / "2-hors-ligne-mesures.png"))
        page.click("button.sesame-outil:has-text(\"Mesures\")")

        # 3. Anglais, toujours hors connexion : interface et fiches traduites.
        page.select_option(".sesame-langue", "en")
        texte = poser(page, "Is my data private?")
        print(f"[hors ligne, anglais] -> {'OK' if 'stay on your device' in texte else 'ÉCHEC'}")
        page.select_option(".sesame-langue", "fr")

        # 4. Téléphone (écran étroit).
        mobile = navigateur.new_context(viewport={"width": 390, "height": 800}, is_mobile=True, has_touch=True, locale="fr-FR")
        page2 = mobile.new_page()
        page2.goto(URL)
        page2.click(".sesame-lanceur")
        page2.wait_for_selector(".sesame-puce")
        poser(page2, "je veux écouter la réponse")
        page2.screenshot(path=str(CAPTURES / "4-telephone.png"))

        navigateur.close()

    print("\nErreurs console :", json.dumps(erreurs, ensure_ascii=False) if erreurs else "aucune")
    print("Captures :", CAPTURES)


if __name__ == "__main__":
    main()
