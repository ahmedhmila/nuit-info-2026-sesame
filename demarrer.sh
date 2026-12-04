#!/usr/bin/env bash
# Sésame — macOS et Linux. Toute la logique est dans demarrer.py (commun avec Windows).
#
#   ./demarrer.sh                       l'application seule
#   ./demarrer.sh --faux                + faux services d'IA et de dictée (répéter la démo sans modèle)
#   ./demarrer.sh --ia                  + vraie IA locale (Granite 4.0 H Micro, 1,9 Go au 1er lancement)
#   ./demarrer.sh --voix ggml-base.bin  + vraie dictée locale (whisper-server)
#   ./demarrer.sh --help                toutes les options
#
# Ctrl+C arrête tout.
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  echo "« python3 » est introuvable. Sur Mac : xcode-select --install   (ou : brew install python)"
  exit 1
fi
exec python3 demarrer.py "$@"
