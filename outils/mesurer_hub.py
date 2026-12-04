"""
Mesure de l'IA locale (llama.cpp) sous différents plafonds de mémoire.

Même principe que kimi-k3-in-c : le modèle est « mappé » en mémoire (mmap), le système
ne charge que les parties utilisées, et l'on vérifie sous un plafond strict de RAM.

Exemples :
    python outils/mesurer_hub.py granite-4.0-h-micro-Q4_K_M.gguf                # sans plafond
    python outils/mesurer_hub.py granite-4.0-h-micro-Q4_K_M.gguf --cpu          # processeur seul (sans puce graphique)
    python outils/mesurer_hub.py granite-4.0-h-micro-Q4_K_M.gguf --plafonds 2G 4G aucun   # Linux

Prérequis : llama-server dans le PATH (Mac : brew install llama.cpp ; Windows : winget install ggml.llamacpp)
ou --serveur chemin/llama-server.
Les plafonds de mémoire utilisent systemd-run : Linux uniquement. Sur macOS, le script mesure la
mémoire maximale réellement utilisée, sans plafond.
Résultat : tableau Markdown affiché et enregistré dans mesures/.
"""
import argparse
import datetime
import json
import os
import pathlib
import platform
import shutil
import subprocess
import sys
import threading
import time
import urllib.request

QUESTION = ("Extraits :\n[1] Utiliser l'assistant sans connexion — Après une première ouverture avec connexion, "
            "l'application et toutes ses fiches sont enregistrées sur l'appareil. Ensuite, Sésame répond sans Internet.\n\n"
            "Question : Est-ce que l'application marche sans Internet ?")
CONSIGNE = ("Tu es Sésame. Réponds en français simple, en 3 phrases au maximum, uniquement à partir des extraits. "
            "Sinon, réponds : « Je ne sais pas. »")


def rss_mo(pid):
    """Mémoire résidente (Mo) du processus et de ses enfants, via ps (Linux et macOS)."""
    try:
        sortie = subprocess.run(["ps", "-o", "rss=", "-p", str(pid)], capture_output=True, text=True).stdout
        enfants = subprocess.run(["pgrep", "-P", str(pid)], capture_output=True, text=True).stdout.split()
        total = sum(int(x) for x in sortie.split() if x.isdigit())
        for e in enfants:
            total += sum(int(x) for x in subprocess.run(["ps", "-o", "rss=", "-p", e], capture_output=True, text=True).stdout.split() if x.isdigit())
        return total / 1024
    except Exception:
        return 0.0


def requete_flux(url, corps, delai=600):
    """Requête en streaming : renvoie (1er mot en s, durée totale en s, jetons/s)."""
    donnees = json.dumps(dict(corps, stream=True)).encode()
    req = urllib.request.Request(url, data=donnees, headers={"Content-Type": "application/json"})
    t0 = time.perf_counter()
    premier, morceaux, timings = None, 0, None
    with urllib.request.urlopen(req, timeout=delai) as r:
        for brut in r:
            ligne = brut.decode("utf-8", "ignore").strip()
            if not ligne.startswith("data:"):
                continue
            d = ligne[5:].strip()
            if d == "[DONE]":
                break
            try:
                j = json.loads(d)
            except ValueError:
                continue
            timings = j.get("timings") or timings
            delta = ((j.get("choices") or [{}])[0].get("delta") or {}).get("content")
            if delta:
                if premier is None:
                    premier = time.perf_counter() - t0
                morceaux += 1
    total = time.perf_counter() - t0
    vitesse = (timings or {}).get("predicted_per_second")
    if not vitesse and premier is not None and morceaux > 1 and total > premier:
        vitesse = (morceaux - 1) / (total - premier)
    return premier, total, vitesse


def requete(url, corps=None, delai=600):
    donnees = json.dumps(corps).encode() if corps is not None else None
    req = urllib.request.Request(url, data=donnees, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=delai) as r:
        return json.loads(r.read() or b"{}")


def mesurer(serveur, modele, plafond, port, repetitions, extra):
    commande = [serveur, "-m", modele, "--port", str(port), "-c", "2048", "--no-repack"] + extra
    if plafond != "aucun":
        if not shutil.which("systemd-run"):
            print(f"  plafond {plafond} ignoré : les plafonds de mémoire demandent Linux (systemd-run)")
            return None
        commande = ["systemd-run", "--user", "--scope", "-q", "-p", f"MemoryMax={plafond}", "-p", "MemorySwapMax=0"] + commande
    debut = time.perf_counter()
    proc = subprocess.Popen(commande, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    pic = {"rss": 0.0}
    fini = threading.Event()

    def surveiller():
        while not fini.is_set():
            pic["rss"] = max(pic["rss"], rss_mo(proc.pid))
            time.sleep(0.25)

    threading.Thread(target=surveiller, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    try:
        while True:  # attendre que le modèle soit chargé
            if proc.poll() is not None:
                raise RuntimeError("le serveur s'est arrêté (mémoire insuffisante ?)")
            try:
                requete(base + "/health", delai=2)
                break
            except Exception:
                if time.perf_counter() - debut > 600:
                    raise RuntimeError("chargement trop long")
                time.sleep(0.5)
        chargement = time.perf_counter() - debut
        corps = {"messages": [{"role": "system", "content": CONSIGNE}, {"role": "user", "content": QUESTION}],
                 "temperature": 0, "max_tokens": 128, "cache_prompt": True}
        url = base + "/v1/chat/completions"
        froid, _, _ = requete_flux(url, corps)          # 1re question : modèle « froid »
        premiers, durees, vitesses = [], [], []
        for _ in range(repetitions):                    # questions suivantes : modèle « chaud »
            p1, total, v = requete_flux(url, corps)
            premiers.append(p1 or 0)
            durees.append(total)
            if v:
                vitesses.append(v)
        return {
            "plafond": plafond, "chargement_s": chargement, "rss_max_mo": pic["rss"],
            "premier_froid_s": froid, "premier_chaud_s": sum(premiers) / len(premiers),
            "reponse_s": sum(durees) / len(durees),
            "jetons_s": (sum(vitesses) / len(vitesses)) if vitesses else None,
        }
    except Exception as e:
        return {"plafond": plafond, "erreur": str(e), "rss_max_mo": pic["rss"]}
    finally:
        fini.set()
        proc.terminate()
        try:
            proc.wait(timeout=20)
        except subprocess.TimeoutExpired:
            proc.kill()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("modele", help="fichier .gguf")
    p.add_argument("--plafonds", nargs="+", default=["aucun"] if sys.platform == "darwin" else ["2G", "4G", "aucun"])
    p.add_argument("--cpu", action="store_true", help="processeur seul (-ngl 0) : simule un ordinateur sans carte graphique")
    p.add_argument("--serveur", default=shutil.which("llama-server") or "llama-server")
    p.add_argument("--port", type=int, default=8090)
    p.add_argument("--repetitions", type=int, default=3)
    p.add_argument("--extra", nargs=argparse.REMAINDER, default=[], help="options supplémentaires pour llama-server")
    a = p.parse_args()
    if a.cpu:
        a.extra = ["-ngl", "0"] + a.extra

    taille_go = os.path.getsize(a.modele) / 1e9
    print(f"Modèle : {a.modele} ({taille_go:.2f} Go sur le disque)")
    lignes = []
    for plafond in a.plafonds:
        print(f"→ plafond {plafond}…", flush=True)
        r = mesurer(a.serveur, a.modele, plafond, a.port, a.repetitions, a.extra)
        if r:
            lignes.append(r)
            print("  ", r)

    md = ["| Plafond RAM | Mémoire max (Mo) | Chargement (s) | 1er mot, froid (s) | 1er mot, chaud (s) | Réponse moy. (s) | Jetons/s | Remarque |",
          "|---|---:|---:|---:|---:|---:|---:|---|"]
    for r in lignes:
        if "erreur" in r:
            md.append(f"| {r['plafond']} | {r['rss_max_mo']:.0f} | — | — | — | — | — | {r['erreur']} |")
        else:
            js = f"{r['jetons_s']:.1f}" if r["jetons_s"] else "—"
            pf = f"{r['premier_froid_s']:.2f}" if r["premier_froid_s"] is not None else "—"
            md.append(f"| {r['plafond']} | {r['rss_max_mo']:.0f} | {r['chargement_s']:.1f} | {pf} | "
                      f"{r['premier_chaud_s']:.2f} | {r['reponse_s']:.1f} | {js} | |")
    machine = f"{platform.system()} {platform.machine()}, {os.cpu_count()} cœurs" + (" · processeur seul (-ngl 0)" if a.cpu else "")
    rapport = (f"Modèle : `{pathlib.Path(a.modele).name}` ({taille_go:.2f} Go) · machine : {machine} · "
               f"{datetime.datetime.now():%Y-%m-%d %H:%M}\n\n" + "\n".join(md) + "\n")
    dossier = pathlib.Path(__file__).resolve().parent.parent / "mesures"
    dossier.mkdir(exist_ok=True)
    fichier = dossier / f"hub-{datetime.datetime.now():%Y%m%d-%H%M}.md"
    fichier.write_text(rapport, encoding="utf-8")
    print("\n" + rapport + f"\nEnregistré dans {fichier}")


if __name__ == "__main__":
    sys.exit(main())
