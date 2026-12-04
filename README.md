# Le musée des réussites de l'Humanité, et Sésame, son guide frugal et hors connexion

> Nuit de l'Info 2026 — sujet national « Le musée des réussites de l'Humanité (2006 à 2046) »
> et défi « IA frugale et inclusive » de la FST-UN (Université de Nouakchott)

**Le musée** est une application web ouverte à toutes et tous : cinq salles thématiques, une collection insolite,
une exposition éphémère et trois visites guidées. Les réussites de 2006 à 2026 sont **réelles et sourcées**
(OMS, Nations Unies, CERN, agences spatiales, prix Nobel…) ; celles de 2027 à 2046 sont des **« souvenirs du
futur », imaginés et toujours signalés comme tels**.

**Sésame** est le guide du musée. Il répond aux questions des visiteurs à partir des fiches du musée,
**directement sur l'appareil**, **sans connexion**, en **français, en anglais et en arabe** (interface, fiches et
recherche ; l'arabe s'affiche de droite à gauche). Il cite **toujours sa source**, précise si une réussite est
**réelle ou imaginée**, et **dit quand il n'est pas sûr**. Il **agit dans le musée** : il montre une réussite à sa
place ou lance une visite guidée. Le musée et son guide partagent les mêmes fiches : une seule source, gardée sur l'appareil.
Deux services **facultatifs** peuvent tourner sur un ordinateur du réseau local, sans Internet : une IA
(petit modèle de langage) appelée seulement quand la recherche hésite, et une dictée vocale. Le musée n'en dépend jamais.

| | |
|---|---|
| Taille de l'application | **259 Ko** sur l'appareil, **57 à 66 Ko reçus** à la première visite (compressés), 38 fiches en 3 langues, 0 dépendance |
| Affichage du musée | **0,05 s** sur ordinateur, **2,3 s** sur téléphone simulé (processeur 6 fois plus lent, 3G lente) ; **0,05 s** et **0,12 s** hors connexion |
| Recherche d'une réponse | **0,05 ms** sur ordinateur, **0,23 ms** sur téléphone simulé |
| Hors connexion | musée, visites guidées et guide complets, **0 octet** échangé avec le réseau |
| Langues | français, anglais, arabe (droite à gauche) : interface, fiches, recherche, lecture à voix haute |
| IA locale | modèle de **1,9 Go** choisi par la mesure, appelé seulement en cas de doute, **0 mauvaise fiche** sur 16 questions |

![Le musée : visites guidées, étiquettes « réel » et « imaginé », salles](docs/captures/musee.png)

## Ce que le projet apporte, critère par critère

| Critère du défi | Ce qui est fait | Preuve |
|---|---|---|
| Fonctionnalité et intégration au sujet national | Un musée complet (5 salles, collection insolite, exposition éphémère, 3 visites guidées) dont le guide répond, montre la réussite dans le musée et lance les visites | `tests/navigateur.py` |
| Frugalité | Aucun modèle pour l'essentiel ; 57 à 66 Ko reçus ; recherche en 0,05 ms ; IA facultative appelée seulement en cas de doute, modèle choisi par la mesure, 2,3 Go de mémoire | `outils/mesurer_page.py`, `tests/comparer_modeles.py` |
| Robustesse et hors connexion | Rechargement complet sans réseau : salles, visite en cours, guide et réglages conservés ; indicateur « musée enregistré sur cet appareil » | `tests/navigateur.py` (partie hors connexion) |
| Accessibilité, ergonomie, inclusion | Trois langues dont l'arabe de droite à gauche ; taille du texte et contraste pour tout le musée ; lecture à voix haute ; clavier et lecteur d'écran ; dictée ; fautes et écriture SMS tolérées | captures ci-dessous |
| Innovation et impact | Un guide qui distingue le réel de l'imaginé, s'abstient plutôt que d'inventer, et dont le modèle d'IA a été retenu parce qu'il ne se trompe jamais de fiche | « Ce que vaut le modèle » |
| Qualité technique et documentation | 51 tests du moteur, tests navigateur, mesures reproductibles en une commande, intégration continue | `.github/workflows/tests.yml` |

Bonus couverts : interface multilingue (français, anglais, arabe), interaction vocale et accessibilité, fonctionnement
entièrement hors connexion, téléphones modestes, sources vérifiables, mesures comparatives des ressources et du réseau.
Non couvert : le hassaniya (nous ne savons pas l'écrire de façon fiable ; le musée l'imagine pour 2029).

| | |
|---|---|
| ![Réponse sourcée et bouton « Voir dans le musée »](docs/captures/guide-reussite-reelle.png) | ![Réussite imaginée, signalée comme telle](docs/captures/guide-souvenir-du-futur.png) |
| ![Musée et guide en arabe, de droite à gauche](docs/captures/arabe.png) | ![Visite guidée en cours](docs/captures/visite-guidee.png) |

![Sur téléphone, hors connexion](docs/captures/telephone-hors-connexion.png)

## Nouveautés de la version 5

- **Un seul lanceur pour Windows, macOS et Linux** (`demarrer.py`, sans dépendance) : il choisit des ports libres
  (8000 et 8080 sont souvent pris, par Docker par exemple) et **relaie l'IA et la dictée à la même adresse que
  l'application** (`/ia`, `/voix`). Plus de port à régler, plus de blocage entre origines, et un téléphone du même
  Wi-Fi profite de l'IA de l'ordinateur (`--reseau`).
- **IA proportionnée au besoin** : quand la fiche trouvée est fiable, aucun modèle n'est appelé. Quand la recherche
  hésite (« À vérifier », « Incertain »), l'IA **désigne la fiche qui répond** parmi les 3 proposées (ou aucune),
  ne lit que celle-là et **montre laquelle**. Sur une réponse fiable, un bouton propose seulement de l'**expliquer
  plus simplement**.
- **Modèle choisi par la mesure, deux fois plus léger** : Granite 4.0 H Micro (1,9 Go) par défaut au lieu de
  Granite 4.0 H Tiny (4,1 Go). Sur 16 questions de bout en bout, c'est le plus petit modèle qui ne répond jamais
  avec une mauvaise fiche (`tests/comparer_modeles.py`, une commande). `--ia 1b` descend à 859 Mo.
- **Mémoire maîtrisée** : llama-server est lancé sans son cache d'anciens contextes : avec le modèle 1B, 1,2 Go de mémoire vive
  après 74 questions, contre 3,5 Go sans ce réglage après une centaine, à vitesse égale (mesuré).
- **Jamais deux fois le même calcul** : le lanceur garde en mémoire vive les réponses déjà rédigées. La même
  demande, venue de n'importe quel appareil du réseau, est rejouée sans faire travailler le modèle.
- **Garde-fou contre les inventions** : Sésame mesure la part des mots de la réponse qui viennent des fiches,
  l'affiche, et signale une réponse qui s'en éloigne.
- **Pas de sonde depuis un site public** : les services locaux ne sont cherchés que si la page est servie depuis
  le réseau local. Un visiteur du site en ligne ne voit ni requête inutile ni demande d'accès à son réseau.
- **Modèle en cours de chargement** : l'assistant affiche « IA locale : démarrage… » puis l'active tout seul.

## Nouveautés de la version 2

- **Réponses pendant la frappe** : la recherche locale tourne à chaque pause de frappe (70 ms) et propose les fiches possibles (flèches du clavier, Échap).
- **Recherche hybride mots + sous-mots** : en plus des mots (BM25), Sésame compare la question aux questions prévues par **trigrammes de caractères** (index inversé). Il comprend mieux les fautes lourdes et l'écriture façon SMS (« estce ke sa marche san internet », « c koi sesame »), sans aucun modèle à télécharger.
- **Flux de données allégé** : l'assistant se charge **après** l'application hôte (quand le navigateur est inactif, ou dès qu'on l'ouvre) ; une même question n'est calculée qu'une fois (mémo).
- **IA locale plus rapide** : streaming, préchauffage du modèle dès sa détection, consigne identique réutilisée par le serveur (`cache_prompt`), contexte compact, annulation si l'utilisateur pose une autre question ou ferme l'assistant, cache des réponses pendant la session.
- **Dictée vocale sans Internet** : l'audio est converti en WAV 16 kHz dans le navigateur puis transcrit par **whisper.cpp** sur le réseau local. Sans serveur de dictée, la dictée du navigateur (en ligne) reste disponible.
- **Mesures enrichies** : temps du premier mot, préchauffage, réponses servies par le cache, durée de transcription.


---

## Démarrage rapide (Windows, macOS, Linux)

Aucune compilation, aucune dépendance pour l'application : il faut seulement Python 3 (Windows :
`winget install Python.Python.3.12` ; Mac : `xcode-select --install`).

```bash
git clone https://github.com/ahmedhmila/nuit-info-2026-sesame.git sesame && cd sesame
.\demarrer.bat           # Windows (PowerShell ou double-clic)
./demarrer.sh            # macOS et Linux
python demarrer.py       # partout (python3 sur macOS et Linux)
```

Le lanceur ouvre le navigateur à l'adresse qu'il affiche : `http://localhost:8000`, ou le premier port libre
après 8000 si celui-ci est déjà pris. Cliquez ensuite sur le bouton « Sésame ». `Ctrl+C` arrête tout.
Si le Mac répond « permission denied » : `chmod +x demarrer.sh` (ou `bash demarrer.sh`).
Le mode hors connexion ne fonctionne pas en ouvrant `index.html` directement.

| Option (après `demarrer.bat`, `./demarrer.sh` ou `python demarrer.py`) | Ce qui est lancé |
|---|---|
| *(aucune)* | l'application seule |
| `--faux` | + faux services d'IA et de dictée, pour répéter la démo sans modèle |
| `--ia` | + vraie IA locale (Granite 4.0 H Micro, 1,9 Go téléchargés au 1er lancement) |
| `--ia 1b` | modèle plus léger (859 Mo). Aussi : `350m` (212 Mo), `tiny` (4,1 Go), un fichier `.gguf` |
| `--voix ggml-base.bin` | + vraie dictée locale |
| `--reseau` | accès depuis les téléphones du même Wi-Fi (l'adresse à ouvrir est affichée) |
| `--port 9000` · `--sans-navigateur` | port souhaité · ne pas ouvrir le navigateur |

Sous Windows, n'utilisez pas `bash demarrer.sh` ni `python3` : `bash` y désigne WSL et `python3` un raccourci vers
le Microsoft Store. `demarrer.bat` choisit le bon Python.

### Installer les outils facultatifs (une seule fois)

```bash
# Windows
winget install ggml.llamacpp
# whisper-server.exe : à récupérer ou compiler depuis github.com/ggml-org/whisper.cpp, puis à placer dans le dossier sesame

# macOS (Homebrew : https://brew.sh)
brew install node llama.cpp whisper-cpp

# Modèle de dictée multilingue « base » (148 Mo), à placer dans le dossier sesame :
curl -L -o ggml-base.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin
```

## Tester hors connexion

1. Ouvrez l'adresse affichée par le lanceur **une fois avec la connexion** : le service worker copie l'application et les fiches sur l'appareil.
2. Coupez le réseau : le plus simple est d'**arrêter le lanceur** (`Ctrl+C`) ou de
   **couper le Wi-Fi**. Dans Chrome : Outils de développement › **Application › Service workers › cocher « Offline »**.
   Safari fonctionne aussi (service worker et mode hors connexion compris).
3. Rechargez : la page s'affiche, le point passe à l'orange (« Hors connexion »), et Sésame répond toujours.
4. Ouvrez **Mesures** dans l'assistant : octets téléchargés, octets servis par le cache, taille de l'application, temps de recherche.

Tests automatiques :

```bash
node --test tests/moteur.test.js                          # 51 tests du moteur (Node 18+)
python3 -m venv .venv && source .venv/bin/activate        # Mac : environnement Python isolé (évite l'erreur
pip install playwright && playwright install chromium     #   « externally-managed-environment » de Homebrew)
python demarrer.py --faux --sans-navigateur               # autre terminal : application + faux services
python tests/navigateur.py http://localhost:8000/         # en ligne, puis hors connexion, anglais, mobile
python tests/services_locaux.py http://localhost:8000/    # streaming, caches, IA en cas de doute, dictée
python tests/comparer_modeles.py                          # VRAIS modèles, de bout en bout : voir « IA locale »
```

Donnez aux tests l'adresse affichée par le lanceur (le port peut différer de 8000). Relancez le lanceur avant
`services_locaux.py` : il garde les réponses déjà rédigées, et une réponse rejouée ne montre pas le streaming.
Sans Node installé : `docker run --rm -v "${PWD}:/app" -w /app node:22-slim node --test tests/moteur.test.js`.

## Comment ça marche

![Architecture : sur l'appareil du visiteur, le musée et le guide lisent les mêmes fiches ; l'IA locale et la dictée sont facultatives](docs/schemas/architecture.svg)

![Parcours d'une question : masquage, recherche locale, puis réponse fiable, doute traité par l'IA locale, ou rien trouvé](docs/schemas/parcours-question.svg)

## Structure du projet

```
demarrer.py              lanceur commun (ports libres, relais /ia et /voix, cache des réponses de l'IA)
demarrer.bat · .sh       raccourcis Windows · macOS et Linux vers demarrer.py
index.html · app.js      LE MUSÉE (sujet national) : salles, visites guidées, suivi de la visite, lecture à voix haute
app.css                  styles du musée
guide.html               guide du musée et de Sésame (source des fiches pratiques, disponible hors connexion)
sw.js                    service worker : hors connexion, revérification économe (304), compteurs d'octets
manifest.webmanifest     application installable (PWA)
assistant/sesame.js       le widget : interface, réponses pendant la frappe, langues, voix, mesures (Shadow DOM)
assistant/sesame.css      styles du widget (contraste élevé, mobile)
assistant/moteur.js      moteur : BM25 + sous-mots, français, synonymes, fautes, confiance, mémo
assistant/ia-locale.js   services locaux facultatifs : IA (llama.cpp, streaming) et dictée (whisper.cpp)
data/connaissances.json  LES FICHES : 28 du musée (16 réussites réelles, 5 imaginées, 7 pratiques) et 10 sur Sésame
data/synonymes.json      synonymes (« palu » = « paludisme », « expo » = « exposition », etc.)
outils/                  vérification des fiches, tailles, mesures de l'IA locale, faux serveurs
tests/                   tests du moteur (Node) et tests de bout en bout (navigateur)
```

## Le musée : contenu et intégration au sujet national

Le sujet demande un musée des réussites de l'Humanité de 2006 à 2046, avec visites guidées, salles thématiques,
collections insolites, expositions permanentes ou éphémères, ouvert à toutes et tous. Ce que fait l'application :

| Demande du sujet | Dans l'application |
|---|---|
| Salles thématiques | « Soigner », « Protéger la planète », « Comprendre l'Univers », « Relier les humains », « Souvenirs du futur » |
| Collections insolites | « Hasards heureux » (le graphène isolé avec du ruban adhésif) |
| Expositions permanentes ou éphémères | les cinq salles ; exposition éphémère « 20 ans de Nuit de l'Info » |
| Visites guidées | visite express (5 étapes), visite complète (par années), visite des souvenirs du futur ; chaque étape s'écoute |
| 2006 à 2046 | 16 réussites réelles de 2007 à 2023, chacune avec une source officielle ; 5 imaginées de 2029 à 2046 |
| Ouvert à toutes et tous | gratuit, hors connexion, téléphone modeste, lecture à voix haute, clavier, lecteur d'écran, contraste |
| Un guide pour les visiteurs | Sésame : bouton « Demander au guide » sur chaque réussite, aide contextuelle, questions libres |

Le musée et Sésame lisent le même fichier, `data/connaissances.json`. Ajouter une réussite, c'est ajouter une fiche :

```json
{
  "id": "trou-noir-2019",
  "categorie": { "fr": "Salle « Comprendre l'Univers »" },
  "titre": { "fr": "2019 : la première image d'un trou noir" },
  "questions": ["image d'un trou noir", "photo du trou noir", "à quoi ressemble un trou noir"],
  "reponse": { "fr": "Réponse courte, 1 à 3 phrases, qui se termine par « C'est une réussite réelle. »" },
  "details": { "fr": "Précisions facultatives." },
  "mots_cles": ["trou noir", "image", "M87"],
  "source": { "titre": "ESO — Les astronomes capturent la toute première image d'un trou noir", "url": "https://..." },
  "mise_a_jour": "2026-12-04"
}
```

Une réussite imaginée porte en plus `"imagine": true`, et sa réponse commence par « Souvenir du futur, imaginé : ».
Le musée lui donne alors l'étiquette « Souvenir du futur, imaginé » et Sésame ajoute un avertissement à sa réponse,
y compris quand l'IA locale la reformule. Un test vérifie que chaque fiche réelle a un lien externe et que chaque
fiche imaginée est marquée.

Conseils : au moins 3 formulations dans `questions` (avec les mots des visiteurs), réponses courtes, une date. Puis vérifiez :

```bash
python3 outils/verifier_base.py     # erreurs, sources sans lien, dates
node --test tests/moteur.test.js     # 51 tests ; ajoutez vos propres questions dans ce fichier
```

`data/synonymes.json` élargit la recherche (« palu » = « paludisme », « expo » = « exposition », etc.).

## Intégrer Sésame dans votre application

1. Copiez `assistant/`, `data/` et `sw.js` à la racine publique de votre application (`public/` avec Vite, React, Vue…).
2. Ajoutez une seule ligne avant `</body>` :

   ```html
   <script src="assistant/sesame.js" defer></script>
   ```
3. Réglages facultatifs, **avant** cette ligne :

   ```html
   <script>
     window.SESAME_CONFIG = {
       langue: 'fr',                          // 'fr' (défaut) ou 'en'
       // Par défaut (page servie depuis le réseau local) : les services relayés par demarrer.py
       // (« ia » et « voix » à côté de la page), puis http://localhost:8080 et :8081. [] pour désactiver.
       // hubsIA: ['http://192.168.1.20:8080'],   // seulement pour viser un autre ordinateur
       // hubsVoix: ['http://192.168.1.20:8081'],
       iaAuto: 'doute',                       // l'IA répond seule quand la recherche hésite ;
                                              // true : à chaque réponse ; false : seulement sur clic
       iaStrategie: 'choisir',                // ou 'une-par-une' : voir « Ce que vaut le modèle »
       // Le guide agit dans votre application : un bouton sous la réponse, pour les fiches que vous choisissez.
       lienApplication: function (fiche, langue) {
         return { texte: 'Voir dans le musée', action: function () { Musee.montrer(fiche.id); } };   // ou null
       },
       iaPrechauffage: true,                  // charger le modèle dès qu'il est détecté
       chargementDiffere: true,               // charger l'assistant après l'application
       revalidationMinutes: 10,               // 0 pendant le développement
       // serviceWorker: false,               // si votre application a déjà un service worker
       contact: { fr: 'le guichet X ou le 1234', en: 'desk X or 1234' }
     };
   </script>
   ```
4. **Service worker** : ajoutez les fichiers de votre application dans la liste `FICHIERS` de `sw.js` et
   changez `VERSION` à chaque déploiement. Si votre application a déjà un service worker (Workbox, vite-plugin-pwa…),
   mettez `serviceWorker: false` et ajoutez nos fichiers à sa liste de pré-cache.
5. **Aide contextuelle** depuis votre application :

   ```html
   <button onclick="Sesame.poser('Comment créer un compte ?')">Besoin d'aide ?</button>
   ```

6. **Le guide et l'application se parlent**, sans dépendance :

   | Besoin | Moyen |
   |---|---|
   | Poser une question depuis l'application | `Sesame.poser('…')`, `Sesame.ouvrir()`, `Sesame.fermer()` |
   | Montrer une fiche à sa place dans l'application | réglage `lienApplication(fiche, langue)` : un bouton apparaît sous la réponse |
   | Lancer une action depuis une réponse | champ `"actions"` d'une fiche : `[{ "titre": { "fr": "Lancer la visite express" }, "evenement": "musee:visite", "detail": "express" }]` ; l'application écoute l'événement |
   | Partager langue, taille du texte et contraste | `Sesame.regler({ langue: 'ar', echelle: 1.15, contraste: true })` ; l'application écoute `sesame:preferences` |

   Dans le musée : « photo du trou noir » → bouton « Voir dans le musée » qui fait défiler jusqu'à la réussite ;
   « je n'ai que dix minutes » → bouton « Lancer la visite express ».

Le widget vit dans un Shadow DOM : il n'est pas affecté par le CSS de votre application et ne le modifie pas.

## IA locale facultative (llama.cpp + Granite 4.0 H Micro)

Le moteur de recherche suffit. L'IA locale n'est appelée que là où elle apporte quelque chose :

| Résultat de la recherche | Ce que fait l'IA locale | Extraits envoyés |
|---|---|---|
| « Réponse fiable » | rien, sauf clic sur « Expliquer plus simplement » | la réponse de la fiche |
| « À vérifier », « Incertain » | **désigne la fiche qui répond** parmi les 3 proposées (ou aucune), ne lit que celle-là pour répondre, et **montre laquelle** | les 3 fiches pour choisir, puis une seule pour répondre (500 caractères chacune) |
| aucune fiche | rien : Sésame oriente vers une personne | — |

Elle ne reçoit que la question masquée et ces extraits, doit répondre « Je ne sais pas » si la fiche ne répond pas,
et sa réponse est toujours signalée. Le texte s'affiche **au fil de la génération** ; un refus ne s'affiche pas.
Sous la réponse, Sésame indique la **part des mots qui viennent de la fiche** : en dessous de 50 %, la réponse est
marquée comme éloignée de la fiche. Réglages : `iaAuto` (`'doute'` par défaut, `true`, `false`) et `iaStrategie`
(`'choisir'` par défaut, `'une-par-une'`).

Pourquoi choisir d'abord : quand le modèle lit les fiches une par une, il répond volontiers avec la première venue,
même si elle parle d'autre chose (3 mauvaises fiches sur 16 questions avec Micro comme avec Tiny). Quand on lui
demande seulement « laquelle répond ? », sa sortie est contrainte à un chiffre par une grammaire (0 = aucune) : il
compare les fiches entre elles et n'a qu'un jeton à produire. Il ne rédige jamais à partir de trois fiches d'un
coup : un petit modèle recopie alors la première. La fiche utilisée est donc connue avec certitude.

Modèle par défaut : **IBM Granite 4.0 H Micro** (licence Apache 2.0, français pris en charge, **1,9 Go** en Q4_K_M,
2,3 Go de mémoire vive). C'est le plus petit modèle mesuré qui ne répond jamais avec une mauvaise fiche tout en
trouvant la bonne 7 fois sur 10. `--ia 1b` (859 Mo) et `--ia 350m` (212 Mo) conviennent à un ordinateur plus
modeste, au prix de réponses bien plus rares ; `--ia tiny` (4,1 Go) trouve une fiche de plus mais se trompe deux fois.

```bash
python demarrer.py --ia       # ou directement, sur le port habituel :
llama-server -hf unsloth/granite-4.0-h-micro-GGUF:Q4_K_M -c 2048 -np 1 --cache-ram 0 --port 8080
```

### Ce que vaut le modèle : mesuré, pas supposé

`tests/comparer_modeles.py` évalue le vrai modèle **de bout en bout**, comme dans l'assistant : pour chaque
question de `tests/questions_ia.json`, la recherche propose ses 3 fiches, puis l'IA répond ou s'abstient. Trois
issues : **bonne fiche**, **abstention** (juste si aucune fiche ne répondait, sinon simple occasion manquée),
et **mauvaise fiche** : l'IA a répondu avec une fiche qui ne répond pas. C'est l'erreur à éviter ; un modèle qui
répond toujours avec la première fiche proposée en fait 8 sur ces 16 questions. Les deux stratégies sont mesurées.

```bash
python3 tests/comparer_modeles.py                    # tout seul : 1b, micro, tiny l'un après l'autre
python3 tests/comparer_modeles.py 350m 1b            # ou les tailles de votre choix

python demarrer.py --ia --sans-navigateur            # à la main, pour un seul modèle déjà lancé :
python tests/evaluer_ia.py http://localhost:8000/
```

`comparer_modeles.py` lance chaque modèle (téléchargé au premier passage : 859 Mo, 1,9 Go, 4,1 Go), l'évalue avec
les deux stratégies, relève sa vitesse et sa mémoire vive, l'arrête, puis écrit le tableau **et le détail de chaque
réponse** dans `mesures/comparaison-ia.md`. Il lui faut `llama-server` et Playwright, à installer dans le
dossier du projet :

```bash
python3 -m venv .venv && source .venv/bin/activate
python3 -m pip install playwright && python3 -m playwright install chromium
```

**Choisir le modèle** : aucune mauvaise fiche d'abord, puis le plus de bonnes fiches, puis le plus petit.

Mesuré de bout en bout sur un MacBook Air M5 (24 Go, Metal) le 4 décembre 2026, avec 16 questions sur les fiches
d'exemple utilisées avant l'arrivée des fiches du musée :

| Modèle | Stratégie | Bonne fiche | S'abstient à raison | Mauvaise fiche | Durée médiane | Jetons/s | Mémoire vive |
|---|---|---:|---:|---:|---:|---:|---:|
| 1B (859 Mo) | une-par-une | 3/10 | 5/6 | 1 | 0,6 s | 75 | 1,3 Go |
| 1B (859 Mo) | choisir | 2/10 | 6/6 | 0 | 0,3 s | 74 | 1,3 Go |
| Micro (1,9 Go) | une-par-une | 8/10 | 5/6 | 3 | 1,1 s | 43 | 2,3 Go |
| **Micro (1,9 Go)** | **choisir** | **7/10** | **6/6** | **0** | **0,5 s** | **43** | **2,3 Go** |
| Tiny (4,1 Go) | une-par-une | 8/10 | 5/6 | 3 | 0,7 s | 69 | 4,5 Go |
| Tiny (4,1 Go) | choisir | 8/10 | 5/6 | 2 | 0,3 s | 69 | 4,5 Go |

Lecture :

- **Micro avec « choisir » est retenu** : aucune mauvaise fiche, 7 bonnes fiches sur 10, toutes les abstentions
  justes, en 0,5 s et 2,3 Go. Ses 3 occasions manquées sont sans gravité : l'assistant affiche que l'IA n'a pas
  trouvé, et les fiches proposées restent à l'écran.
- **Tiny** trouve une fiche de plus mais se trompe 2 fois (« installer WhatsApp » traité avec la fiche d'installation
  de l'application) et demande deux fois plus de mémoire.
- **1B** est prudent mais répond rarement : 2 à 3 fois sur 10.
- « choisir » fait moins de mauvaises fiches que « une-par-une » pour les trois modèles, en deux fois moins de temps.
- Sur le PC de référence (Windows, GTX 1650 4 Go), 1B donne des résultats proches : 4/10 et 1 mauvaise fiche en
  « une-par-une », 2/10 et 0 en « choisir », à 63 jetons/s.
- Ces chiffres valent pour 16 questions et les fiches d'exemple. `tests/questions_ia.json` contient maintenant
  16 questions de visiteurs du musée : **relancez la mesure** pour confirmer le choix sur le contenu réel.
  Premier passage sur les fiches du musée (PC de référence, 1B, « choisir ») : 6 bonnes fiches sur 10, 6 abstentions
  justes sur 6, aucune mauvaise fiche ; Micro et Tiny restent à mesurer sur ce contenu. La simplification (« Expliquer plus simplement ») n'a été vérifiée qu'à l'œil, avec 1B.

- **Même adresse que l'application** : le lanceur relaie `/ia/…` vers llama-server, qui n'écoute que sur
  l'ordinateur lui-même. La page n'a aucun port à connaître et les navigateurs ne bloquent rien.
- **Une réponse n'est rédigée qu'une fois** : le lanceur garde en mémoire vive les 200 dernières réponses. La même
  demande (mêmes fiches, même question) est rejouée aussitôt, pour tous les appareils du réseau. Rien n'est écrit
  sur le disque, et tout disparaît à l'arrêt du lanceur.
- **Démarrage** : pendant le téléchargement ou le chargement du modèle, l'assistant affiche « IA locale :
  démarrage… » et l'active tout seul. Dès qu'il est prêt, une requête minuscule de **préchauffage** met la consigne
  en cache : la première vraie réponse démarre plus vite.
- **Mémoire** : contexte court (`--ctx-size 2048`), une seule file (`--parallel 1`) et pas de cache d'anciens
  contextes (`--cache-ram 0` ; par défaut llama-server en garde jusqu'à 8 Go). Mesuré avec 1B : 1,2 Go après 74 questions
  différentes, contre 3,5 Go sans ce réglage après une centaine, pour la même vitesse.
- Les options de llama.cpp changent selon les versions : le lanceur lit `llama-server --help` et ne passe que
  celles que votre version connaît.
- Le premier calcul après le chargement est lent (≈ 10 s sur le PC de test) : c'est le **préchauffage** qui
  l'absorbe. Une question posée pendant ce temps attend sa fin.
- Mesurer la RAM maximale, le temps de chargement, le **premier mot à froid et à chaud** et les jetons/s.
  Le chemin du fichier `.gguf` téléchargé par `-hf` s'affiche au lancement de llama-server :

  ```bash
  python outils/mesurer_hub.py chemin/vers/granite-4.0-h-micro-Q4_K_M.gguf          # avec la puce graphique
  python outils/mesurer_hub.py chemin/vers/granite-4.0-h-micro-Q4_K_M.gguf --cpu    # processeur seul
  ```

  Avec une puce graphique (Metal sur Mac, Vulkan ou CUDA sur PC), les réponses sont bien plus rapides que sur
  l'ordinateur modeste d'un utilisateur : mesurez aussi le processeur seul (`--cpu`). Les **plafonds de mémoire**
  (`--plafonds 2G 4G aucun`) demandent Linux (cgroups).

## Dictée vocale sans Internet (whisper.cpp)

```bash
python demarrer.py --voix ggml-base.bin      # ou directement, sur le port habituel :
whisper-server -m ggml-base.bin -l fr --port 8081
```

Le navigateur enregistre au plus 15 secondes, convertit l'audio en **WAV 16 kHz mono** (pas besoin de ffmpeg
sur le serveur), l'envoie à `/inference`, puis pose la question transcrite. Le bouton micro devient rouge
pendant l'enregistrement ; un second clic arrête. Sans serveur de dictée, le micro utilise la dictée du
navigateur (en ligne). `-l fr` fixe la langue : la transcription est plus rapide et plus fiable qu'en détection automatique.
Sur Mac, la première fois, autorisez le micro pour votre navigateur (Réglages Système › Confidentialité et sécurité › Micro).

### Pour la démo

- Répéter **sans modèle** : `python demarrer.py --faux` lance l'application et de faux services qui imitent
  llama-server (streaming compris) et whisper-server.
- Servez l'application avec le lanceur, sur l'ordinateur qui héberge l'IA. Le micro exige une page sécurisée
  (HTTPS ou localhost) : il fonctionne sur cet ordinateur, pas sur un téléphone connecté par `--reseau`.
- Une page publique en HTTPS (GitHub Pages, Netlify…) ne cherche pas les services locaux : elle fonctionne, hors
  connexion comprise, avec le moteur seul. Pour l'y forcer, renseignez `hubsIA` et `hubsVoix`.
- Quand ces services ne tournent pas, la console affiche des erreurs pour `/ia/health` et `localhost:8080/8081` :
  c'est la détection, c'est normal.


## Données personnelles et réponses incertaines

- Aucune connexion requise, aucun compte, aucune statistique d'usage, aucune question enregistrée.
- Numéros de téléphone, adresses e-mail et IBAN sont **masqués avant toute recherche** (et avant l'envoi à l'IA locale), et l'utilisateur en est averti.
- Les réponses de l'IA déjà rédigées restent **en mémoire vive** : dans la page jusqu'à sa fermeture, et dans le
  lanceur jusqu'à son arrêt (question masquée et extraits de fiches, sans lien avec un utilisateur). Rien sur le disque.
- L'audio dicté n'est envoyé qu'au serveur de dictée du réseau local, jamais sur Internet, et n'est pas conservé par Sésame.
- Seules les préférences d'affichage (langue, taille du texte, contraste) sont gardées dans le navigateur.
- Chaque réponse affiche un **niveau de confiance** calculé à partir de la part de la question retrouvée, de la
  ressemblance avec une question prévue et de l'écart avec la 2ᵉ fiche : « Réponse fiable », « À vérifier »
  (avec d'autres fiches proposées) ou « Incertain » (aucune réponse imposée : fiches proches + contact humain).
  « Pourquoi cette réponse ? » montre les mots reconnus, les fautes corrigées, les synonymes, la ressemblance et le temps de calcul.

## Accessibilité et inclusion

- **Trois langues** : français, anglais et arabe, pour l'interface du musée et du guide, les 38 fiches, la recherche
  et la lecture à voix haute. L'arabe s'affiche de droite à gauche ; la recherche ignore les voyelles brèves, la hamza
  et l'article collé (« للمتحف » = « المتحف »). Le visiteur peut poser sa question dans n'importe laquelle des trois.
- **Réglages pour tout le musée**, en haut de la page et dans le guide, gardés d'une visite à l'autre : langue,
  taille du texte (A−, A+), contraste élevé. Un réglage fait d'un côté s'applique à l'autre.
- **Lire et écrire autrement** : lecture à voix haute de chaque réussite et de chaque réponse (voix de l'appareil),
  dictée de la question, réponses proposées pendant la frappe, fautes de frappe et écriture façon SMS tolérées,
  bouton « Expliquer plus simplement ».
- **Clavier et lecteur d'écran** : lien « Aller au contenu », ordre de tabulation logique, zones annoncées
  (`role="log"`, `aria-live`, `aria-current` sur l'étape de visite), Échap pour fermer, cibles tactiles ≥ 44 px.
- **Sans barrière matérielle** : gratuit, installable, plein écran sur téléphone, utilisable sans connexion.
- Le sens ne repose jamais sur la couleur seule : les étiquettes « Réel, sourcé » et « Souvenir du futur, imaginé »
  sont écrites en toutes lettres.

À relire avant diffusion : les textes arabes ont été rédigés en arabe standard par l'équipe avec une IA et doivent
être relus par une personne arabophone. Le hassaniya n'est pas proposé.

## Mesures

`outils/mesurer_page.py` mesure le musée dans un vrai navigateur, sur l'ordinateur puis sur un « téléphone simulé »
(processeur ralenti 6 fois, 3G lente : 400 kb/s, 400 ms de latence). Le panneau **Mesures** du guide affiche et
exporte (JSON) les mêmes grandeurs sur l'appareil du visiteur.

```bash
python demarrer.py --sans-navigateur                    # autre terminal
python outils/mesurer_page.py http://localhost:8000/    # ajoutez --captures pour refaire les captures du README
```

Mesuré sur ce Mac, la machine de la démo, le 4 décembre 2026 (MacBook Air M5, 10 cœurs, macOS 27.2, Chromium 148, médiane de 3 passages) :

| Mesure | Ordinateur | Téléphone simulé |
|---|---:|---:|
| 1re visite → musée affiché | 0,05 s | 2,32 s |
| 1re visite → guide prêt (ouvert dès l'affichage) | 0,08 s | 2,60 s |
| Octets reçus à la 1re visite (compressés) | 66 Ko | 57 Ko |
| Rechargement **hors connexion** → musée affiché | 0,05 s | 0,12 s |
| Rechargement **hors connexion** → guide prêt | 0,07 s | 0,16 s |
| Construction de l'index (38 fiches, 3 langues) | 9,8 ms | 46,9 ms |
| Temps moyen de recherche | 0,05 ms | 0,23 ms |
| Mémoire JavaScript de la page | 9,5 Mo | 9,5 Mo |

- **Réseau** : l'application pèse 259 Ko sur l'appareil ; le lanceur l'envoie compressée (gzip), et l'installation
  complète pour le hors connexion a téléchargé 84 Ko. Ensuite, le cache de l'appareil a servi 68 % du trafic de la
  séance de test, et hors connexion 100 %.
- Après l'installation, les rechargements en ligne ne retéléchargent rien : chaque fichier est revérifié au plus
  toutes les 10 minutes, par une requête conditionnelle (réponse « 304 » sans contenu).
- L'index des trois langues se construit une seule fois par visite, quand le guide se charge, après le musée.
- Moteur seul (Node) : 2 000 fiches interrogées en ≈ 4 ms par question.
- Avec les faux services : premier mot affiché en 0,3 s, transcription d'un enregistrement de 1,5 s (45 Ko) en 0,4 s.
  **Ces chiffres ne valent pas pour un vrai modèle** : voir « Ce que vaut le modèle ».

Taille des composants : `python3 outils/tailles.py`.

## Dépendances

- **Application** : aucune (HTML, CSS et JavaScript « vanilla »).
- **Outils** : Python 3.8+ (lanceur, vérification des fiches, mesures, faux services), Node 18+ (tests du
  moteur, facultatif), Playwright (tests navigateur, facultatif), llama.cpp et whisper.cpp (services locaux, facultatifs).
  Sur Mac : `brew install node llama.cpp whisper-cpp`. Sous Windows : `winget install ggml.llamacpp`.

## Limites et perspectives

- Recherche **lexicale et par sous-mots** : elle reconnaît les mots, leurs variantes et les questions proches,
  pas le sens profond. Perspective : plongements multilingues légers sur le serveur local, pour réordonner les fiches.
- La dictée locale dépend de la qualité de Whisper sur les accents et le bruit ambiant : à évaluer sur place.
- Les services locaux tournent sur un ordinateur du réseau local, pas sur le téléphone.
- L'IA n'est appelée d'elle-même que si la recherche hésite : une fiche jugée « fiable » à tort n'est pas corrigée.
  Les seuils de confiance (`niveauConfiance()` dans `moteur.js`) sont à régler avec les vraies fiches.
- Le choix du modèle a été mesuré sur les fiches d'exemple, avant celles du musée (voir « Ce que vaut le
  modèle ») : relancez `tests/comparer_modeles.py`, dont les questions portent maintenant sur le musée. Même avec le modèle retenu, l'IA s'abstient
  3 fois sur 10 alors qu'une fiche répondait.

## Licence

À choisir par l'équipe (MIT recommandée).
