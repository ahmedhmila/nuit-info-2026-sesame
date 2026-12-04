"""
Taille des composants déployés (brute et compressée gzip), pour la fiche technique.

    python3 outils/tailles.py
"""
import gzip
import pathlib

RACINE = pathlib.Path(__file__).resolve().parent.parent
DEPLOYES = [
    "index.html", "guide.html", "app.css", "app.js", "manifest.webmanifest", "sw.js",
    "assistant/sesame.js", "assistant/sesame.css", "assistant/moteur.js", "assistant/ia-locale.js",
    "data/connaissances.json", "data/synonymes.json",
    "icones/icone.svg", "icones/icone-192.png", "icones/icone-512.png",
]


def main():
    lignes, brut_total, gz_total = [], 0, 0
    for chemin in DEPLOYES:
        f = RACINE / chemin
        if not f.exists():
            continue
        donnees = f.read_bytes()
        gz = len(gzip.compress(donnees, 9))
        brut_total += len(donnees)
        gz_total += gz
        lignes.append(f"| `{chemin}` | {len(donnees) / 1024:.1f} | {gz / 1024:.1f} |")
    print("| Fichier | Brut (Ko) | gzip (Ko) |\n|---|---:|---:|")
    print("\n".join(lignes))
    print(f"| **Total** | **{brut_total / 1024:.1f}** | **{gz_total / 1024:.1f}** |")


if __name__ == "__main__":
    main()
