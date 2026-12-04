"""
Test des services locaux facultatifs avec les FAUX services (aucun modèle requis) :
IA en streaming, caches, IA sans clic quand la recherche hésite, dictée vocale (micro simulé par Chrome).

    python demarrer.py --faux --sans-navigateur     # terminal 1 : note l'adresse affichée
    python tests/services_locaux.py http://localhost:8000/

Relancez le lanceur avant le test : il garde les réponses déjà rédigées, et une réponse rejouée
ne permet pas d'observer le streaming.
"""
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/"
CHROME = sys.argv[2] if len(sys.argv) > 2 else None
RACINE = "document.querySelector('#sesame-hote').shadowRoot"
QUESTION = "Quelles sont les salles du musée ?"


def main():
    with sync_playwright() as p:
        options = dict(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        if CHROME:
            options["executable_path"] = CHROME
        navigateur = p.chromium.launch(**options)
        contexte = navigateur.new_context(viewport={"width": 1280, "height": 860}, permissions=["microphone"])
        page = contexte.new_page()
        erreurs = []
        page.on("pageerror", lambda e: erreurs.append(str(e)))
        page.goto(URL)
        page.click(".sesame-lanceur")
        page.wait_for_selector(".sesame-puce")
        page.wait_for_function("document.querySelector('#sesame-hote').shadowRoot.querySelector('.sesame-ia-etat').textContent.includes('·')", timeout=8000)
        print("État :", page.locator(".sesame-etat").inner_text())

        # 1. IA locale en streaming (réponse fiable : bouton « Expliquer plus simplement »)
        page.fill("#sesame-question", QUESTION)
        page.press("#sesame-question", "Enter")
        page.wait_for_selector(".sesame-bouton-ia:visible")
        page.locator(".sesame-bouton-ia").last.click()
        vu = page.wait_for_function(
            "(() => { const r = %s; if ((r.querySelector('.sesame-flux') || {}).textContent?.length > 5) return 'flux';"
            " return r.querySelector('.sesame-ia .sesame-meta') ? 'fin' : false; })()" % RACINE, timeout=10000).json_value()
        print("Streaming : texte partiel visible pendant la génération ->",
              "OK" if vu == "flux" else "NON OBSERVÉ (réponse déjà gardée par le lanceur : relancez-le)")
        page.wait_for_selector(".sesame-ia .sesame-meta", timeout=15000)
        print("IA :", page.locator(".sesame-ia .sesame-meta").last.inner_text())
        page.screenshot(path="tests/captures/5-ia-locale.png")

        # 2. Même demande : servie par le cache de la page, instantanément
        page.fill("#sesame-question", QUESTION)
        page.press("#sesame-question", "Enter")
        time.sleep(0.3)
        page.locator(".sesame-bouton-ia").last.click()
        page.wait_for_selector("text=déjà calculée", timeout=3000)
        print("Cache de la page -> OK")

        # 3. Recherche hésitante : l'IA répond sans clic et dit quelle fiche elle a utilisée
        page.fill("#sesame-question", "je n'ai que dix minutes pour visiter")
        page.press("#sesame-question", "Enter")
        page.wait_for_selector(".sesame-msg-bot:last-child .sesame-carte")
        if page.locator(".sesame-msg-bot:last-child").locator(".sesame-carte-faible, .sesame-carte-moyenne").count():
            page.wait_for_selector(".sesame-msg-bot:last-child .sesame-ia .sesame-meta", timeout=15000)
            bloc = page.locator(".sesame-msg-bot:last-child .sesame-ia").inner_text()
            print("IA sans clic quand la recherche hésite ->", "OK, fiche citée" if "D’après la fiche" in bloc else "OK")
            page.screenshot(path="tests/captures/6-ia-doute.png")
        else:
            print("IA sans clic quand la recherche hésite -> non testé (cette question n'est plus hésitante avec vos fiches)")

        # 4. Cache partagé du lanceur : page rechargée (son cache est vide), la même demande est rejouée
        page.reload()
        page.click(".sesame-lanceur")
        page.wait_for_function(RACINE + ".querySelector('.sesame-ia-etat').textContent.includes('·')", timeout=8000)
        page.fill("#sesame-question", QUESTION)
        page.press("#sesame-question", "Enter")
        page.wait_for_selector(".sesame-bouton-ia:visible")
        page.locator(".sesame-bouton-ia").last.click()
        page.wait_for_selector(".sesame-ia .sesame-meta", timeout=15000)
        rejouee = "déjà calculée" in page.locator(".sesame-ia .sesame-meta").last.inner_text()
        print("Cache partagé du lanceur ->", "OK" if rejouee else "absent (services lancés sans demarrer.py)")

        # 5. Dictée locale (micro simulé par Chrome, transcription par le faux whisper-server)
        page.wait_for_selector(".sesame-micro:not([hidden])")
        avant = page.locator(".sesame-msg-vous").count()
        page.click(".sesame-micro")
        time.sleep(1.5)
        page.click(".sesame-micro")
        page.wait_for_function("n => document.querySelector('#sesame-hote').shadowRoot.querySelectorAll('.sesame-msg-vous').length > n", arg=avant, timeout=15000)
        dicte = page.locator(".sesame-msg-vous").last.inner_text()
        print(f"Dictée locale -> {dicte!r} {'OK' if 'Internet' in dicte else 'ÉCHEC'}")
        time.sleep(0.4)
        page.click("button.sesame-outil:has-text('Mesures')")
        page.wait_for_selector(".sesame-mesures dl")
        time.sleep(0.4)
        for ligne in page.locator(".sesame-mesures dl").inner_text().split("\n"):
            if any(k in ligne for k in ("IA locale", "Dictée", "localhost", "frappe", "mise(s)")):
                print("  ", ligne)
        print("Erreurs JS :", erreurs or "aucune")
        navigateur.close()


if __name__ == "__main__":
    main()
