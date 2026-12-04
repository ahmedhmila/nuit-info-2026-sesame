# Fiche technique — Sésame, guide frugal du musée des réussites de l'Humanité

**Défi FST-UN « IA frugale et inclusive » · Nuit de l'Info 2026 · Sujet national : le musée des réussites de l'Humanité (2006 à 2046) · Équipe : EPI_SPLINTER · Dépôt : https://github.com/ahmedhmila/nuit-info-2026-sesame**

## 1. Problème et réponse

Un musée « ouvert à toutes et tous » doit rester visitable avec une connexion faible, un téléphone modeste, une lecture difficile ou une autre langue. Sésame, le guide du musée, répond aux visiteurs **sur l'appareil, sans connexion**, en **français, anglais et arabe**, avec **une source et un niveau de confiance**. Il distingue les réussites **réelles et sourcées** (2006 à 2026) des **souvenirs du futur, imaginés** (2027 à 2046), et il **agit dans le musée** : il montre une réussite ou lance une visite guidée. Principe : la plus petite IA qui rend le service.

## 2. Architecture

![Sur l'appareil du visiteur, le musée et le guide lisent les mêmes fiches ; l'IA locale et la dictée sont facultatives, sur le réseau local](docs/schemas/architecture.png)

![Parcours d'une question : masquage, recherche locale, puis réponse fiable, doute traité par l'IA locale, ou rien trouvé](docs/schemas/parcours-question.png)

Le lanceur `demarrer.py` (sans dépendance) compresse les fichiers, relaie l'IA à la même adresse que le musée et ne fait rédiger chaque réponse qu'une fois pour tout le réseau local.

## 3. Technologies et modèles

- HTML, CSS, JavaScript sans dépendance ni compilation ; Progressive Web App (service worker, manifest).
- Recherche : BM25 pondéré par champ, normalisation du français et de l'arabe, racinisation légère, distance d'édition, similarité de Dice sur trigrammes. Un mot inconnu de toute la base interdit la réponse « fiable ».
- Accessibilité : arabe de droite à gauche ; langue, taille du texte et contraste partagés entre le musée et le guide ; clavier, lecteur d'écran ; synthèse vocale de l'appareil ; dictée par whisper.cpp ou par le navigateur.
- IA facultative : llama.cpp (sortie contrainte par grammaire) avec **IBM Granite 4.0 H Micro**, Apache 2.0, 4 bits (1,9 Go).

## 4. Justification de l'approche frugale

- **Pas de LLM pour l'essentiel** : la recherche locale répond en 0,05 ms, sans réseau, sans GPU et sans invention.
- **Réseau minimal** : 259 Ko sur l'appareil pour le musée et ses fiches en 3 langues ; 57 à 66 Ko reçus à la première visite grâce à la compression ; ensuite 0 octet hors connexion.
- **IA proportionnée** : aucun appel quand la fiche est fiable ; appel automatique seulement en cas de doute ; une réponse n'est rédigée qu'une fois pour tout le réseau local.
- **Modèle choisi par la mesure** : trois tailles et deux stratégies comparées de bout en bout ; parmi les modèles qui ne répondent jamais avec une mauvaise fiche, on garde celui qui trouve le plus de bonnes fiches. Le plus gros (4,1 Go) est écarté : il se trompe une fois.
- **Réponses incertaines** : niveau de confiance, abstention de l'IA, étiquette « imaginé », part des mots venant de la fiche, contact humain.
- **Dégradation progressive** : sans IA → fiches ; sans réseau → cache ; sans dictée locale → dictée du navigateur.

## 5. Résultats des tests et mesures

- **Tests automatiques** : 51 tests du moteur (trois langues, fautes lourdes, écriture SMS, hors sujet, masquage, 2 000 fiches en ≈ 4 ms par question) ; tests navigateur du musée et du guide en ligne, **hors connexion**, en anglais, en arabe et sur téléphone ; streaming, caches et dictée avec des services simulés ; intégration continue.
- **Application** (`outils/mesurer_page.py`, mesuré sur ce Mac : MacBook Air M5, macOS 27.2, Chromium 148, médiane de 3 passages ; téléphone simulé = processeur 6 fois plus lent et 3G lente) :

| Mesure | Ordinateur | Téléphone simulé |
|---|---:|---:|
| 1re visite → musée affiché · guide prêt | 0,05 s · 0,08 s | 2,32 s · 2,60 s |
| Rechargement hors connexion → musée · guide | 0,05 s · 0,07 s | 0,12 s · 0,16 s |
| Octets reçus à la 1re visite | 66 Ko | 57 Ko |
| Temps moyen de recherche | 0,05 ms | 0,23 ms |
| Mémoire JavaScript de la page | 9,5 Mo | 9,5 Mo |

- **IA locale de bout en bout** (`tests/comparer_modeles.py`, MacBook Air M5 24 Go, Metal, 16 questions de visiteurs du musée, stratégie « choisir ») :

| Modèle (Q4_K_M) | Bonne fiche | S'abstient à raison | Mauvaise fiche | Durée médiane | Jetons/s | Mémoire vive |
|---|---:|---:|---:|---:|---:|---:|
| Granite 4.0 H 1B (859 Mo) | 6/10 | 6/6 | 0 | 0,3 s | 71 | 1,2 Go |
| **Granite 4.0 H Micro (1,9 Go), retenu** | **8/10** | **6/6** | **0** | **0,5 s** | **42** | **2,4 Go** |
| Granite 4.0 H Tiny (4,1 Go) | 8/10 | 6/6 | 1 | 0,3 s | 67 | 4,6 Go |

## 6. Limites et perspectives

- Micro s'abstient 2 fois sur 10 alors qu'une fiche répondait (polio en Afrique, « je n'ai que dix minutes ») ; IA non mesurée en arabe.
- Textes arabes à faire relire par une personne arabophone ; hassaniya non proposé.
- Recherche lexicale et par sous-mots, pas le sens profond : plongements légers sur le serveur local.
- IA et dictée limitées à un ordinateur du réseau local ; essai sur un vrai téléphone en HTTPS à faire.
