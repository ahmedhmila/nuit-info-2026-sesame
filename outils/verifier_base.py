"""
Vérifie data/connaissances.json avant de le livrer (à lancer après chaque ajout de fiches).

    python3 outils/verifier_base.py
"""
import datetime
import json
import pathlib
import sys

RACINE = pathlib.Path(__file__).resolve().parent.parent
CHEMIN = RACINE / "data" / "connaissances.json"


def texte(valeur, langue):
    if isinstance(valeur, str):
        return valeur
    if isinstance(valeur, dict):
        return valeur.get(langue, "")
    return ""


def main():
    try:
        base = json.loads(CHEMIN.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        print(f"ERREUR : JSON invalide ({e})")
        return 1
    fiches = base.get("fiches", [])
    erreurs, avertissements, ids = [], [], set()
    for i, f in enumerate(fiches):
        nom = f.get("id") or f"fiche n°{i + 1}"
        if not f.get("id"):
            erreurs.append(f"{nom} : champ « id » manquant")
        elif f["id"] in ids:
            erreurs.append(f"{nom} : identifiant en double")
        ids.add(f.get("id"))
        for champ in ("titre", "reponse", "source"):
            if not f.get(champ):
                erreurs.append(f"{nom} : champ « {champ} » manquant")
        if not texte(f.get("reponse"), "fr"):
            erreurs.append(f"{nom} : pas de réponse en français")
        if len(f.get("questions", [])) < 3:
            avertissements.append(f"{nom} : moins de 3 formulations de questions (la recherche sera moins robuste)")
        src = f.get("source") or {}
        if src and not src.get("url"):
            avertissements.append(f"{nom} : source sans lien (moins vérifiable)")
        if len(texte(f.get("reponse"), "fr")) > 450:
            avertissements.append(f"{nom} : réponse longue (> 450 caractères) — préférez « details »")
        date = f.get("mise_a_jour")
        try:
            datetime.date.fromisoformat(date or "")
        except ValueError:
            avertissements.append(f"{nom} : date « mise_a_jour » absente ou invalide (format AAAA-MM-JJ)")
        if f.get("exemple"):
            avertissements.append(f"{nom} : fiche d'EXEMPLE — à remplacer par le contenu du sujet national")

    print(f"{len(fiches)} fiches")
    for e in erreurs:
        print("ERREUR       :", e)
    for a in avertissements:
        print("avertissement:", a)
    print("OK" if not erreurs else f"{len(erreurs)} erreur(s) à corriger")
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
