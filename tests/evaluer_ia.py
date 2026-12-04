"""
Évalue le VRAI modèle d'IA locale DE BOUT EN BOUT, comme dans l'assistant : pour chaque question de
tests/questions_ia.json, la recherche propose ses 3 fiches, puis l'IA répond (ou s'abstient).

Trois issues par question :
  - bonne fiche     : l'IA a répondu avec une fiche attendue ;
  - s'abstient      : juste si aucune fiche ne répondait, sinon c'est une occasion manquée (sans gravité :
                      l'assistant montre alors les fiches proposées) ;
  - MAUVAISE FICHE  : l'IA a répondu avec une fiche qui ne répond pas. C'est l'erreur à éviter.

Les deux stratégies de assistant/ia-locale.js sont mesurées : « une-par-une » (réglage par défaut) et
« choisir » (le modèle désigne d'abord la fiche). Le test passe par la page : mêmes consignes que l'assistant.

    python demarrer.py --ia 1b --sans-navigateur        # terminal 1
    python tests/evaluer_ia.py http://localhost:8000/   # adresse affichée par le lanceur

Pour comparer plusieurs tailles de modèle en une seule commande : python tests/comparer_modeles.py
"""
import json
import pathlib
import statistics
import sys

ICI = pathlib.Path(__file__).parent
STRATEGIES = ["une-par-une", "choisir"]

DANS_LA_PAGE = """async ([questions, strategies]) => {
  const charger = (src) => new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
  });
  if (!window.SesameIA) await charger('assistant/ia-locale.js');
  if (!window.SesameMoteur) await charger('assistant/moteur.js');
  const [base, synonymes] = await Promise.all(['data/connaissances.json', 'data/synonymes.json'].map((u) => fetch(u).then((r) => r.json())));
  const moteur = SesameMoteur.creer(base, synonymes);
  const hubs = [new URL('ia', location.href).href, 'http://localhost:8080'];
  const bilan = { strategies: {} };
  for (const strategie of strategies) {
    const ia = SesameIA.creer({ hubs, strategie });
    if (!await ia.detecter(true)) return { erreur: 'Aucune IA locale prête (statut : ' + ia.statut() + ').' };
    await ia.prechauffer('fr');
    const lignes = [];
    for (const q of questions) {
      const proposees = moteur.chercher(q.question).resultats.slice(0, 3).map((n) => n.fiche);
      const ligne = { question: q.question, attendues: q.fiches, proposees: proposees.map((f) => f.id), utilisee: null, texte: '' };
      if (proposees.length) {
        const extraits = proposees.map((f) => ({ titre: f.titre.fr, texte: ((f.reponse.fr || '') + ' ' + ((f.details || {}).fr || '')).trim() }));
        const r = await ia.repondre({ mode: 'repondre', question: q.question, extraits, langue: 'fr' });
        Object.assign(ligne, { utilisee: r.cite === null ? null : proposees[r.cite].id, texte: r.texte, dureeMs: r.dureeMs,
          vitesse: r.jetonsParSeconde, ancrage: r.ancrage, rejouee: r.partage, modele: r.modele });
      }
      lignes.push(ligne);
    }
    bilan.strategies[strategie] = lignes;
  }
  return bilan;
}"""

ENTETE = ("| Modèle | Stratégie | Bonne fiche | S'abstient à raison | MAUVAISE FICHE | Occasions manquées | Durée médiane "
          "| Jetons/s | Mots venant de la fiche |\n|---|---|---:|---:|---:|---:|---:|---:|---:|")


def issue(ligne):
    """'bonne', 'abstention juste', 'manquee', 'mauvaise' ou 'hors de portee' (la recherche n'a pas proposé la bonne fiche)."""
    if ligne["utilisee"] is None:
        if not ligne["attendues"]:
            return "abstention juste"
        return "manquee" if set(ligne["attendues"]) & set(ligne["proposees"]) else "hors de portee"
    return "bonne" if ligne["utilisee"] in ligne["attendues"] else "mauvaise"


def resumer(modele, strategie, lignes):
    issues = [issue(ligne) for ligne in lignes]
    avec = sum(1 for ligne in lignes if ligne["attendues"])
    sans = len(lignes) - avec
    calculees = [ligne["dureeMs"] for ligne in lignes if ligne.get("dureeMs") and not ligne.get("rejouee")]
    vitesses = [ligne["vitesse"] for ligne in lignes if ligne.get("vitesse") and ligne["utilisee"] and not ligne.get("rejouee")]
    ancrages = [ligne["ancrage"] for ligne in lignes if ligne["utilisee"]]
    duree = f"{statistics.median(calculees) / 1000:.1f} s" if calculees else "rejouées"
    vitesse = f"{statistics.median(vitesses):.0f}" if vitesses else "—"
    ancrage = f"{100 * statistics.mean(ancrages):.0f} %" if ancrages else "—"
    manquees = issues.count("manquee") + issues.count("hors de portee")
    return (f"| {modele} | {strategie} | {issues.count('bonne')}/{avec} | {issues.count('abstention juste')}/{sans} | "
            f"{issues.count('mauvaise')} | {manquees} | {duree} | {vitesse} | {ancrage} |")


def detail(strategie, lignes):
    """Une ligne par question : ce que l'IA a fait, et le début de sa réponse."""
    sortie = [f"  Stratégie « {strategie} »"]
    for ligne in lignes:
        etat = {"bonne": "OK  bonne fiche   ", "abstention juste": "OK  s'abstient    ", "manquee": "--  manquée       ",
                "hors de portee": "--  hors de portée", "mauvaise": "XX  MAUVAISE FICHE"}[issue(ligne)]
        sortie.append(f"  {etat} | {ligne['question'][:46]:<46} | utilisée : {ligne['utilisee'] or 'aucune':<20} | "
                      f"attendue : {', '.join(ligne['attendues']) or 'aucune':<22} | {ligne['texte'][:90].replace(chr(10), ' ')}")
    return "\n".join(sortie)


def exiger_playwright():
    """Arrête tout de suite, avec les commandes à copier, si Playwright manque dans ce Python."""
    try:
        import playwright.sync_api  # noqa: F401
    except ImportError:
        sys.exit("Playwright manque dans ce Python. Dans ce dossier, copiez ces deux lignes puis relancez :\n\n"
                 "  python3 -m venv .venv && source .venv/bin/activate\n"
                 "  python3 -m pip install playwright && python3 -m playwright install chromium\n\n"
                 "(Windows : « python » au lieu de « python3 », et « .venv\\Scripts\\activate » pour la 1re ligne.)")


def evaluer(url):
    """Pose toutes les questions au modèle servi à cette adresse, avec chaque stratégie."""
    exiger_playwright()
    from playwright.sync_api import sync_playwright
    questions = json.loads((ICI / "questions_ia.json").read_text(encoding="utf-8"))["questions"]
    with sync_playwright() as p:
        navigateur = p.chromium.launch()
        page = navigateur.new_page()
        page.set_default_timeout(1800000)
        page.goto(url)
        bilan = page.evaluate(DANS_LA_PAGE, [questions, STRATEGIES])
        navigateur.close()
    if not bilan.get("erreur"):
        bilan["modele"] = next((ligne["modele"] for lignes in bilan["strategies"].values() for ligne in lignes
                                if ligne.get("modele")), "?")
    return bilan


if __name__ == "__main__":
    for flux in (sys.stdout, sys.stderr):
        flux.reconfigure(encoding="utf-8", errors="replace")
    bilan = evaluer(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/")
    if bilan.get("erreur"):
        sys.exit(bilan["erreur"] + " Lancez d'abord : python demarrer.py --ia")
    for strategie, lignes in bilan["strategies"].items():
        print(detail(strategie, lignes))
    print("\n" + ENTETE)
    for strategie, lignes in bilan["strategies"].items():
        print(resumer(bilan["modele"], strategie, lignes))
