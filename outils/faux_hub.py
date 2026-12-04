"""
Faux serveurs locaux pour répéter la démo SANS télécharger de modèle :
  - IA locale  : imite llama-server (/health, /v1/chat/completions, streaming compris) ;
  - dictée     : imite whisper-server (/inference), renvoie une phrase fixe.
Aucune dépendance.

Le plus simple : « python demarrer.py --faux » (les deux faux services, derrière l'application).
Seul, sur des ports fixes :

    python outils/faux_hub.py                  # IA sur :8080 et dictée sur :8081
    python outils/faux_hub.py 8080 8081
"""
import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PHRASE_DICTEE = "Est-ce que ça marche sans Internet ?"


class Base(BaseHTTPRequestHandler):
    def entetes(self, code=200, type_="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", type_)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_OPTIONS(self):
        self.entetes(204)

    def log_message(self, *args):
        pass


class FauxLlama(Base):
    def do_GET(self):
        self.entetes(200 if self.path.startswith("/health") else 404)
        self.wfile.write(b'{"status":"ok"}' if self.path.startswith("/health") else b"{}")

    def do_POST(self):
        corps = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        message = corps.get("messages", [{}])[-1].get("content", "")
        # Première ligne du message : « Extrait : Titre : texte ». Le faux modèle en redit le début.
        extrait = message.split("\n")[0].replace("Extrait : ", "", 1)
        texte = "(Réponse simulée) " + extrait.split(" : ", 1)[-1][:220]
        if "Numéro de l'extrait" in message:       # stratégie « choisir » : le faux modèle désigne le premier
            texte = "1"
        if corps.get("max_tokens") == 1:          # préchauffage
            self.entetes()
            self.wfile.write(b'{"choices":[{"message":{"content":"."}}]}')
            return
        if corps.get("stream"):
            self.entetes(type_="text/event-stream")
            time.sleep(0.3)                        # « temps avant le premier mot »
            for mot in texte.split(" "):
                bloc = {"choices": [{"delta": {"content": mot + " "}}], "model": "faux-hub"}
                self.wfile.write(f"data: {json.dumps(bloc, ensure_ascii=False)}\n\n".encode("utf-8"))
                self.wfile.flush()
                time.sleep(0.03)
            fin = {"choices": [{"delta": {}, "finish_reason": "stop"}], "timings": {"predicted_n": 40, "predicted_per_second": 33.0}}
            self.wfile.write(f"data: {json.dumps(fin)}\n\ndata: [DONE]\n\n".encode("utf-8"))
            return
        time.sleep(0.6)
        self.entetes()
        self.wfile.write(json.dumps({"model": "faux-hub", "choices": [{"message": {"role": "assistant", "content": texte}}],
                                     "timings": {"predicted_n": 40, "predicted_per_second": 33.0}}, ensure_ascii=False).encode("utf-8"))


class FauxWhisper(Base):
    def do_GET(self):
        self.entetes(type_="text/html")
        self.wfile.write(b"<html>faux whisper</html>")

    def do_POST(self):
        taille = int(self.headers.get("Content-Length", 0))
        self.rfile.read(taille)
        time.sleep(0.4)
        self.entetes()
        self.wfile.write(json.dumps({"text": PHRASE_DICTEE, "octets_recus": taille}, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    port_ia = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    port_voix = int(sys.argv[2]) if len(sys.argv) > 2 else 8081
    ia = ThreadingHTTPServer(("127.0.0.1", port_ia), FauxLlama)
    voix = ThreadingHTTPServer(("127.0.0.1", port_voix), FauxWhisper)
    threading.Thread(target=voix.serve_forever, daemon=True).start()
    print(f"Faux llama-server sur http://localhost:{port_ia} · faux whisper-server sur http://localhost:{port_voix} (Ctrl+C pour arrêter)")
    ia.serve_forever()
