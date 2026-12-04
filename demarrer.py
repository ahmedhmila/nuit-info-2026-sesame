#!/usr/bin/env python3
"""
Sésame — lanceur unique pour Windows, macOS et Linux. Aucune dépendance : Python 3.8 ou plus.

    python demarrer.py                        l'application seule
    python demarrer.py --faux                 + faux services d'IA et de dictée (répéter la démo sans modèle)
    python demarrer.py --ia                   + vraie IA locale : Granite 4.0 H Micro (1,9 Go, téléchargé au 1er lancement)
    python demarrer.py --ia 1b                modèle plus léger (859 Mo). Aussi : 350m (212 Mo), tiny (4,1 Go),
                                              un fichier .gguf, ou un dépôt Hugging Face « auteur/depot:QUANT »
    python demarrer.py --voix ggml-base.bin   + vraie dictée locale (whisper-server)
    python demarrer.py --reseau               ouvre l'accès aux téléphones du même Wi-Fi
    python demarrer.py --port 9000            port souhaité (par défaut 8000, ou le premier port libre après)

Sous Windows : demarrer.bat [options]. Sous macOS et Linux : ./demarrer.sh [options]. Ctrl+C arrête tout.

Ce que le lanceur apporte par rapport à « python -m http.server » :
  - il choisit des ports LIBRES (8000 et 8080 sont souvent déjà pris, par Docker par exemple) ;
  - il relaie /ia/… vers llama-server et /voix/… vers whisper-server : la page ne parle qu'à sa propre
    adresse. Plus de port à régler, plus de blocage entre origines, et un téléphone du réseau local
    profite de l'IA de l'ordinateur ;
  - il garde en mémoire vive les réponses déjà rédigées par l'IA : la même question, posée depuis
    n'importe quel appareil, ne refait pas travailler le modèle.
"""
import argparse
import collections
import functools
import glob
import gzip
import hashlib
import http.client
import importlib.util
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

RACINE = os.path.dirname(os.path.abspath(__file__))

MODELES = {
    "350m": "unsloth/granite-4.0-h-350m-GGUF:Q4_K_M",    # 212 Mo
    "1b": "unsloth/granite-4.0-h-1b-GGUF:Q4_K_M",        # 859 Mo
    # Choix par défaut, mesuré avec tests/comparer_modeles.py : le plus petit qui ne répond jamais avec une mauvaise fiche.
    "micro": "unsloth/granite-4.0-h-micro-GGUF:Q4_K_M",  # 1,9 Go
    "tiny": "unsloth/granite-4.0-h-tiny-GGUF:Q4_K_M",    # 4,1 Go
}

SERVICES = {}                           # "ia" | "voix" -> {"port": ..., "processus": Popen ou None}
CACHE_IA = collections.OrderedDict()    # empreinte de la demande -> (type de contenu, réponse complète)
CACHE_IA_MAX = 200
VERROU = threading.Lock()
COMPRESSES = {}                         # (fichier, date de modification) -> contenu compressé


def demande_en_flux(corps):
    """Vrai pour une demande de réponse en streaming : les seules gardées en mémoire (pas le préchauffage)."""
    try:
        return json.loads(corps).get("stream") is True
    except (ValueError, AttributeError):
        return False


class Gestionnaire(SimpleHTTPRequestHandler):
    """Sert les fichiers de l'application et relaie /ia/… et /voix/… vers les services locaux."""

    # Types fixés ici : sous Windows, le registre donne parfois « text/plain » aux fichiers .js,
    # ce qui empêche le navigateur d'installer le service worker (donc le mode hors connexion).
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".svg": "image/svg+xml",
    })

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")   # toujours revérifier : une modification se voit tout de suite
        super().end_headers()

    def service(self):
        for nom in ("ia", "voix"):
            if self.path == "/" + nom or self.path.startswith("/" + nom + "/"):
                return nom, self.path[len(nom) + 1:] or "/"
        return None, None

    def do_GET(self):
        nom, chemin = self.service()
        if nom:
            self.relayer(nom, chemin)
        elif not self.servir_compresse():
            super().do_GET()

    COMPRESSIBLES = (".html", ".js", ".css", ".json", ".webmanifest", ".svg")

    def servir_compresse(self):
        """Envoie les fichiers texte compressés (gzip) quand le navigateur l'accepte : environ 3 fois moins d'octets."""
        if "gzip" not in (self.headers.get("Accept-Encoding") or ""):
            return False
        chemin = self.translate_path(self.path)
        if os.path.isdir(chemin) and self.path.split("?", 1)[0].endswith("/"):
            chemin = os.path.join(chemin, "index.html")
        if not os.path.isfile(chemin) or not chemin.lower().endswith(self.COMPRESSIBLES):
            return False
        etat = os.stat(chemin)
        modifie = self.date_time_string(etat.st_mtime)
        if self.headers.get("If-Modified-Since") == modifie:        # inchangé : aucun contenu renvoyé
            self.send_response(304)
            self.end_headers()
            return True
        cle = (chemin, etat.st_mtime_ns)
        corps = COMPRESSES.get(cle)
        if corps is None:
            with open(chemin, "rb") as f:
                corps = COMPRESSES[cle] = gzip.compress(f.read(), 6)
        self.envoyer(200, self.guess_type(chemin), corps,
                     [("Content-Encoding", "gzip"), ("Vary", "Accept-Encoding"), ("Last-Modified", modifie)])
        return True

    def do_POST(self):
        nom, chemin = self.service()
        if nom:
            self.relayer(nom, chemin)
        else:
            self.send_error(405)

    def envoyer(self, code, type_, corps, entetes=()):
        self.send_response(code)
        self.send_header("Content-Type", type_)
        self.send_header("Content-Length", str(len(corps)))
        for cle, valeur in entetes:
            self.send_header(cle, valeur)
        self.end_headers()
        self.wfile.write(corps)

    def relayer(self, nom, chemin):
        service = SERVICES.get(nom)
        if not service:
            return self.envoyer(404, "application/json", b'{"status":"absent"}')
        corps = self.rfile.read(int(self.headers.get("Content-Length") or 0))

        # Une réponse déjà rédigée pour exactement la même demande est rejouée telle quelle.
        cle = None
        if nom == "ia" and self.command == "POST" and demande_en_flux(corps):
            cle = hashlib.sha256(corps).digest()
            with VERROU:
                connue = CACHE_IA.get(cle)
                if connue:
                    CACHE_IA.move_to_end(cle)
            if connue:
                return self.envoyer(200, connue[0], connue[1], [("X-Sesame-Cache", "1")])

        # Connexion avec un délai court : sous Windows, un port local encore fermé met 2 secondes à refuser,
        # plus que la patience de la page. Une fois connecté, on laisse au modèle le temps de répondre.
        connexion = http.client.HTTPConnection("127.0.0.1", service["port"], timeout=0.5)
        try:
            connexion.connect()
            connexion.sock.settimeout(600)
            entetes = {k: self.headers[k] for k in ("Content-Type", "Accept") if self.headers.get(k)}
            connexion.request(self.command, chemin, body=corps or None, headers=entetes)
            reponse = connexion.getresponse()
        except OSError:
            connexion.close()
            processus = service.get("processus")
            if processus is None or processus.poll() is None:       # encore en train de charger le modèle
                return self.envoyer(503, "application/json", b'{"status":"demarrage"}')
            return self.envoyer(502, "application/json", b'{"status":"arrete"}')

        try:
            type_ = reponse.getheader("Content-Type") or "application/octet-stream"
            self.send_response(reponse.status)
            self.send_header("Content-Type", type_)
            self.end_headers()
            recu = []
            while True:
                bloc = reponse.read1(8192)      # au fil de l'eau : les mots s'affichent dès qu'ils sont produits
                if not bloc:
                    break
                self.wfile.write(bloc)
                self.wfile.flush()
                if cle:
                    recu.append(bloc)
            tout = b"".join(recu)
            if cle and reponse.status == 200 and b"[DONE]" in tout and len(tout) < 200000:
                with VERROU:
                    CACHE_IA[cle] = (type_, tout)
                    while len(CACHE_IA) > CACHE_IA_MAX:
                        CACHE_IA.popitem(last=False)
        except OSError:
            pass    # le navigateur a annulé : fermer la connexion arrête aussi la génération
        finally:
            connexion.close()


class Serveur(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != "nt"   # sous Windows, cette option laisserait deux programmes partager un port

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], OSError):      # un navigateur qui raccroche n'est pas une erreur
            super().handle_error(request, client_address)


class Serveur6(Serveur):
    address_family = socket.AF_INET6


def port_libre(port):
    """Libre seulement si personne ne répond, ni en IPv4 ni en IPv6 (Docker et WSL occupent souvent ::1)."""
    for adresse in ("127.0.0.1", "::1"):
        try:
            socket.create_connection((adresse, port), timeout=0.25).close()
            return False
        except OSError:
            pass
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False


def choisir_port(souhaite):
    for port in range(souhaite, souhaite + 50):
        if port_libre(port):
            return port
    sys.exit(f"Aucun port libre entre {souhaite} et {souhaite + 49}. Essayez : --port 9000")


def port_interne():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def adresse_reseau():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))    # aucun paquet envoyé : sert à lire l'adresse locale
            return s.getsockname()[0]
    except OSError:
        return None


def trouver(nom):
    """Cherche un programme dans le PATH, dans ce dossier, puis là où Homebrew (Mac) et winget (Windows) l'installent."""
    chemin = shutil.which(nom)
    if chemin:
        return chemin
    candidats = [os.path.join(RACINE, nom)] + glob.glob(os.path.join(RACINE, "**", nom + ".exe"), recursive=True)
    candidats += ["/opt/homebrew/bin/" + nom, "/usr/local/bin/" + nom]
    local = os.environ.get("LOCALAPPDATA")
    if local:
        winget = os.path.join(local, "Microsoft", "WinGet")
        candidats.append(os.path.join(winget, "Links", nom + ".exe"))
        candidats += glob.glob(os.path.join(winget, "Packages", "*", "**", nom + ".exe"), recursive=True)
    return next((c for c in candidats if os.path.isfile(c)), None)


def installer(paquet_mac, conseil_windows):
    if os.name == "nt":
        return conseil_windows
    if sys.platform == "darwin":
        return "brew install " + paquet_mac
    return "voir la page du projet sur GitHub (ou : brew install " + paquet_mac + ")"


def options_connues(programme, souhaitees):
    """Ne garde que les options que cette version du programme connaît : elles changent d'une version à l'autre."""
    try:
        aide = subprocess.run([programme, "--help"], capture_output=True, text=True, errors="replace", timeout=30)
    except (OSError, subprocess.SubprocessError):
        return []
    texte = aide.stdout + aide.stderr
    return [mot for option in souhaitees if option[0] in texte for mot in option]


def lancer_service(nom, commande):
    port = port_interne()
    commande = commande + ["--host", "127.0.0.1", "--port", str(port)]
    print("  $ " + " ".join(commande))
    SERVICES[nom] = {"port": port, "processus": subprocess.Popen(commande)}


def demarrer_faux():
    spec = importlib.util.spec_from_file_location("faux_hub", os.path.join(RACINE, "outils", "faux_hub.py"))
    faux = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(faux)
    for nom, classe in (("ia", faux.FauxLlama), ("voix", faux.FauxWhisper)):
        serveur = Serveur(("127.0.0.1", 0), classe)
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        SERVICES[nom] = {"port": serveur.server_address[1], "processus": None}


def demarrer_ia(choix):
    programme = trouver("llama-server")
    if not programme:
        print("IA locale : « llama-server » est introuvable. Installation : "
              + installer("llama.cpp", "winget install ggml.llamacpp   (puis relancez)"))
        print("            L'application démarre sans IA : les fiches suffisent.")
        return
    if choix.lower().endswith(".gguf"):
        if not os.path.isfile(choix):
            print(f"IA locale : fichier introuvable : {choix}. L'application démarre sans IA.")
            return
        source = ["-m", choix]
    else:
        source = ["-hf", MODELES.get(choix.lower(), choix)]
    print(f"IA locale : démarrage de llama-server ({source[1]}).")
    print("            Au premier lancement le modèle est téléchargé, puis gardé sur le disque.")
    # Contexte court (une fiche et sa réponse tiennent largement), une seule file d'attente, et pas de cache
    # d'états en mémoire vive : sans cette dernière option, llama-server peut garder jusqu'à 8 Go d'anciens
    # contextes (mesuré : 3,5 Go après une centaine de questions, contre 1,2 Go). Les réponses déjà rédigées
    # sont de toute façon rejouées par ce lanceur.
    reglages = options_connues(programme, [("--ctx-size", "2048"), ("--parallel", "1"), ("--cache-ram", "0")])
    lancer_service("ia", [programme] + source + reglages)


def demarrer_voix(modele):
    programme = trouver("whisper-server")
    if not programme:
        print("Dictée : « whisper-server » est introuvable. Installation : "
              + installer("whisper-cpp", "récupérez ou compilez whisper-server.exe (github.com/ggml-org/whisper.cpp) "
                                         "et placez-le dans ce dossier"))
        return
    if not os.path.isfile(modele):
        print(f"Dictée : modèle introuvable : {modele}")
        print("         Téléchargement (148 Mo) : curl -L -o ggml-base.bin "
              "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin")
        return
    print("Dictée : démarrage de whisper-server.")
    lancer_service("voix", [programme, "-m", modele, "-l", "fr"])


def main():
    for flux in (sys.stdout, sys.stderr):
        try:
            # Accents lisibles dans la console Windows ; chaque ligne s'affiche tout de suite, même redirigée.
            flux.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
        except (AttributeError, ValueError):
            pass

    analyse = argparse.ArgumentParser(description="Lance Sésame et, si demandé, ses services locaux facultatifs.")
    analyse.add_argument("--faux", action="store_true", help="faux services d'IA et de dictée (démo sans modèle)")
    analyse.add_argument("--ia", nargs="?", const="micro", metavar="MODELE",
                         help="vraie IA locale : 350m, 1b, micro (défaut), tiny, fichier .gguf ou dépôt Hugging Face")
    analyse.add_argument("--voix", metavar="MODELE.bin", help="vraie dictée locale (modèle whisper.cpp)")
    analyse.add_argument("--reseau", action="store_true", help="accessible depuis les autres appareils du Wi-Fi")
    analyse.add_argument("--port", type=int, default=8000, help="port souhaité pour l'application (8000 par défaut)")
    analyse.add_argument("--sans-navigateur", action="store_true", help="ne pas ouvrir le navigateur")
    args = analyse.parse_args()
    if args.faux and (args.ia or args.voix):
        sys.exit("Choisissez --faux OU les vrais services (--ia, --voix).")

    # Un arrêt demandé par un autre programme (kill, script de test) passe par le même ménage que Ctrl+C :
    # les services lancés ici ne restent jamais orphelins.
    def arret(*_):
        raise KeyboardInterrupt
    for nom_signal in ("SIGTERM", "SIGBREAK"):
        if hasattr(signal, nom_signal):
            signal.signal(getattr(signal, nom_signal), arret)

    port = choisir_port(args.port)
    if port != args.port:
        print(f"Le port {args.port} est déjà pris par un autre programme : Sésame utilise le port {port}.")

    if args.faux:
        demarrer_faux()
    if args.ia:
        demarrer_ia(args.ia)
    if args.voix:
        demarrer_voix(args.voix)

    gestionnaire = functools.partial(Gestionnaire, directory=RACINE)
    serveurs = [Serveur(("0.0.0.0" if args.reseau else "127.0.0.1", port), gestionnaire)]
    try:
        serveurs.append(Serveur6(("::1", port), gestionnaire))   # « localhost » répond aussi vite en IPv6
    except OSError:
        pass
    for serveur in serveurs:
        threading.Thread(target=serveur.serve_forever, daemon=True).start()

    url = f"http://localhost:{port}/"
    print("")
    print(f"Sésame est prêt : {url}")
    if "ia" in SERVICES:
        print("  IA locale : " + ("faux service (démo)" if args.faux else
                                  "en cours de démarrage — l'assistant affiche « IA locale disponible » dès qu'elle est prête"))
    if "voix" in SERVICES:
        print("  Dictée    : " + ("faux service (démo)" if args.faux else "whisper-server"))
    if args.reseau:
        adresse = adresse_reseau()
        if adresse:
            print(f"  Téléphones du même Wi-Fi : http://{adresse}:{port}/  (hors connexion et micro demandent HTTPS ou localhost)")
    print("Ctrl+C pour tout arrêter.")
    if not args.sans_navigateur:
        webbrowser.open(url)

    try:
        while True:
            time.sleep(0.5)
            for nom, service in SERVICES.items():
                processus = service.get("processus")
                if processus and processus.poll() is not None and not service.get("signale"):
                    service["signale"] = True
                    print(f"Le service « {nom} » s'est arrêté (code {processus.returncode}). "
                          "L'application continue sans lui.")
    except KeyboardInterrupt:
        print("\nArrêt de Sésame…")
    finally:
        for service in SERVICES.values():
            processus = service.get("processus")
            if processus and processus.poll() is None:
                processus.terminate()
        for serveur in serveurs:
            serveur.shutdown()


if __name__ == "__main__":
    main()
