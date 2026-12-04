"""
Compare plusieurs tailles de modèle d'IA locale en UNE commande, sur la machine de la démo.

    python3 tests/comparer_modeles.py                 # 1b, micro et tiny
    python3 tests/comparer_modeles.py 350m 1b         # d'autres tailles (voir demarrer.py --help)

Pour chaque modèle : lance « demarrer.py --ia <modèle> », attend qu'il soit prêt (au premier passage il est
téléchargé : 859 Mo pour 1b, 1,9 Go pour micro, 4,1 Go pour tiny), lui pose les questions de
tests/questions_ia.json de bout en bout (recherche, puis IA) avec les deux stratégies de tests/evaluer_ia.py,
relève sa mémoire vive, puis arrête tout.
Le tableau final ET le détail de chaque réponse sont enregistrés dans mesures/comparaison-ia.md. À retenir :
aucune mauvaise fiche d'abord, puis le plus de bonnes fiches, puis le plus petit modèle.

Prérequis : llama-server (Mac : brew install llama.cpp) et Playwright (voir tests/evaluer_ia.py).
"""
import datetime
import os
import pathlib
import platform
import re
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request

ICI = pathlib.Path(__file__).parent
RACINE = ICI.parent
sys.path.insert(0, str(ICI))
import evaluer_ia  # noqa: E402

TAILLES = {"350m": "212 Mo", "1b": "859 Mo", "micro": "1,9 Go", "tiny": "4,1 Go"}
ATTENTE_MAX_S = 3600     # téléchargement compris


def sante(url):
    try:
        return urllib.request.urlopen(url + "ia/health", timeout=5).status
    except urllib.error.HTTPError as e:
        return e.code
    except OSError:
        return 0


def memoire_llama():
    """Mémoire vive du plus gros processus llama-server, en Go (None si introuvable)."""
    try:
        if os.name == "nt":
            sortie = subprocess.run(["powershell", "-NoProfile", "-Command",
                                     "(Get-Process llama-server | Sort-Object WorkingSet64 -Descending | "
                                     "Select-Object -First 1).WorkingSet64"], capture_output=True, text=True, timeout=30).stdout
            octets = int(sortie.strip() or 0)
        else:
            sortie = subprocess.run(["ps", "-axo", "rss=,comm="], capture_output=True, text=True, timeout=30).stdout
            kilo = [int(ligne.split(None, 1)[0]) for ligne in sortie.splitlines() if "llama-server" in ligne]
            octets = max(kilo, default=0) * 1024
        return octets / 1e9 if octets else None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def arreter(lanceur):
    if lanceur.poll() is not None:
        return
    if os.name == "nt":      # pas de signaux sous Windows : on arrête le lanceur et le modèle qu'il a lancé
        subprocess.run(["taskkill", "/PID", str(lanceur.pid), "/T", "/F"], capture_output=True)
    else:
        lanceur.send_signal(signal.SIGINT)      # comme Ctrl+C : le lanceur arrête llama-server proprement
    try:
        lanceur.wait(timeout=20)
    except subprocess.TimeoutExpired:
        lanceur.kill()


def mesurer(modele, dossier):
    """Renvoie (lignes du tableau, détail par question) pour un modèle."""
    nom = f"{modele} ({TAILLES.get(modele, '?')})"
    journal = dossier / f"journal-{modele}.txt"
    print(f"\n=== {nom} — journal : {journal}")
    with open(journal, "w", encoding="utf-8") as sortie:
        lanceur = subprocess.Popen([sys.executable, str(RACINE / "demarrer.py"), "--ia", modele, "--sans-navigateur"],
                                   stdout=sortie, stderr=subprocess.STDOUT, cwd=str(RACINE))

    def echec(raison):
        return [f"| {nom} | {raison} | | | | | | | | |"], ""

    try:
        debut = time.time()
        url = None
        while time.time() - debut < ATTENTE_MAX_S:
            if lanceur.poll() is not None:
                return echec(f"le lanceur s'est arrêté : voir {journal.name}")
            if not url:
                trouve = re.search(r"Sésame est prêt : (\S+)", journal.read_text(encoding="utf-8", errors="replace"))
                url = trouve.group(1) if trouve else None
            etat = sante(url) if url else 0
            if etat == 200:
                break
            if etat in (404, 502):       # llama-server absent, ou arrêté sur une erreur
                return echec(f"l'IA n'a pas démarré : voir {journal.name}")
            print(f"\r    en préparation (téléchargement au premier passage)… {time.time() - debut:4.0f} s", end="", flush=True)
            time.sleep(5)
        else:
            return echec(f"pas prêt après {ATTENTE_MAX_S // 60} min")
        print(f"\r    prêt en {time.time() - debut:.0f} s : évaluation…" + " " * 30)
        bilan = evaluer_ia.evaluer(url)
        if bilan.get("erreur"):
            return echec(bilan["erreur"])
        memoire = memoire_llama()
        memoire = f"{memoire:.1f} Go".replace(".", ",") if memoire else "—"
        lignes, details = [], [f"### {nom}"]
        for strategie, resultats in bilan["strategies"].items():
            lignes.append(evaluer_ia.resumer(nom, strategie, resultats) + f" {memoire} |")
            details.append(evaluer_ia.detail(strategie, resultats))
        print("\n".join(details[1:]))
        return lignes, "\n".join(details)
    finally:
        arreter(lanceur)


def main():
    for flux in (sys.stdout, sys.stderr):
        flux.reconfigure(encoding="utf-8", errors="replace")
    evaluer_ia.exiger_playwright()      # avant de lancer un modèle pour rien
    modeles = sys.argv[1:] or ["1b", "micro", "tiny"]
    dossier = RACINE / "mesures"
    dossier.mkdir(exist_ok=True)
    lignes, details = [], []
    for modele in modeles:
        tableau_modele, detail_modele = mesurer(modele, dossier)
        lignes += tableau_modele
        details.append(detail_modele)
    entete, separateur = evaluer_ia.ENTETE.split("\n")
    tableau = "\n".join([
        f"Comparaison des modèles d'IA locale — {datetime.datetime.now():%Y-%m-%d %H:%M} — {platform.platform()} ({platform.machine()})",
        "",
        "Le modèle à retenir : aucune MAUVAISE FICHE d'abord, puis le plus de bonnes fiches, puis le plus petit.",
        "",
        entete + " Mémoire vive |",
        separateur + "---:|",
    ] + lignes)
    rapport = tableau + "\n\nDétail par question\n\n" + "\n\n".join(d for d in details if d) + "\n"
    (dossier / "comparaison-ia.md").write_text(rapport, encoding="utf-8")
    print("\n" + tableau)
    print(f"\nTableau et détail par question enregistrés dans {dossier / 'comparaison-ia.md'}")


if __name__ == "__main__":
    main()
