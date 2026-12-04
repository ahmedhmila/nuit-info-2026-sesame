/*
 * Sésame — moteur de recherche hors connexion.
 *
 * Recherche plein texte BM25 sur les fiches de la base de connaissances,
 * avec normalisation du français (accents, ligatures, apostrophes),
 * racinisation légère, synonymes, tolérance aux fautes de frappe et
 * estimation d'un niveau de confiance.
 *
 * Aucune dépendance, aucun appel réseau : tout tourne sur l'appareil.
 * Fonctionne dans le navigateur (window.SesameMoteur) et dans Node (tests).
 */
(function (racineGlobale) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. Normalisation et découpage du texte                              */
  /* ------------------------------------------------------------------ */

  // Accents latins, et signes de l'arabe : voyelles brèves, hamza suscrite ou souscrite, allongement (tatweel).
  var RE_ACCENTS = /[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g;

  function normaliser(texte) {
    if (!texte) return '';
    return String(texte)
      .normalize('NFKC')          // ligatures (ﬁ) et caractères de compatibilité
      .toLowerCase()
      .normalize('NFD')           // é -> e + accent ; أ إ آ -> ا + signe ; ؤ -> و ; ئ -> ي
      .replace(RE_ACCENTS, '')
      .replace(/\u0153/g, 'oe').replace(/\u00e6/g, 'ae').replace(/\u00df/g, 'ss')
      .replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647')   // arabe : ى -> ي, ة -> ه
      .replace(/['’`´]/g, ' ');
  }

  function decouper(texte) {
    return normaliser(texte).match(/[\p{L}\p{N}]+/gu) || [];
  }

  /* ------------------------------------------------------------------ */
  /* 2. Mots vides (après normalisation : sans accents ni hamza)         */
  /* ------------------------------------------------------------------ */

  var MOTS_VIDES = new Set((
    // français
    'a ai aie as au aux avec avez avoir avons c ca ce ceci cela celle celui ces cet cette ' +
    'comment d dans de des dois doit donc du elle elles en es est et etre eu fais faire ' +
    'fait faut il ils j je l la le les leur leurs lui m ma mais me mes moi mon n ne ni nos ' +
    'notre nous on ont ou par pas peut peux plus pour pourquoi puis puisje qu quand que ' +
    'quel quelle quelles quels qui quoi s sa sans se ses si son sont sur svp stp t ta te ' +
    'tes toi ton tu un une vos votre vous veux voudrais y combien est-ce estce ' +
    // anglais
    'an the of to in on for is are am be how what do does i you my your can with it this ' +
    'that and or where when why which please who whom whose was were been has have had did there their its ' +
    'his her our us me any some about tell show from by at as so if not no ' +
    // arabe (formes normalisées : sans hamza, ى -> ي, ة -> ه)
    'في من علي الي عن مع هل ما ماذا كيف لماذا اين متي هذا هذه ذلك تلك التي الذي ان او ثم قد لا لم لن ' +
    'هو هي انا انت نحن كان يكون هناك اي كم بعد قبل عند كل يا لي لك له لها عندي لدي'
  ).split(/\s+/));

  /* ------------------------------------------------------------------ */
  /* 3. Racinisation légère                                              */
  /* ------------------------------------------------------------------ */

  var SUFFIXES_LATINS = ['issement', 'ation', 'ement', 'ment', 'atrice', 'ateur', 'euse',
    'eur', 'ique', 'tion', 'sion', 'ite', 'ee', 'er', 'ez', 'ir', 're', 'e'];

  // Arabe : on retire l'article et les petits mots collés au début (« والمتحف », « بالمتحف », « للمتحف » -> « متحف »).
  var RE_ARABE = /[؀-ۿ]/;
  var PREFIXES_ARABES = ['وبال', 'ولل', 'وال', 'بال', 'كال', 'فال', 'لل', 'ال'];

  function raciner(mot) {
    if (/^\d+$/.test(mot)) return mot;
    if (RE_ARABE.test(mot)) {
      for (var i = 0; i < PREFIXES_ARABES.length; i++) {
        var p = PREFIXES_ARABES[i];
        if (mot.indexOf(p) === 0 && mot.length - p.length >= 3) return mot.slice(p.length).slice(0, 6);
      }
      return mot.slice(0, 6);
    }
    var r = mot;
    if (r.length <= 3) return r;
    if (r.length > 4 && /[sx]$/.test(r)) r = r.slice(0, -1);
    for (var j = 0; j < SUFFIXES_LATINS.length; j++) {
      var suf = SUFFIXES_LATINS[j];
      if (r.length - suf.length >= 4 && r.slice(-suf.length) === suf) { r = r.slice(0, -suf.length); break; }
    }
    return r.slice(0, 6);
  }

  /* ------------------------------------------------------------------ */
  /* 4. Distance d'édition (fautes de frappe)                            */
  /* ------------------------------------------------------------------ */

  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prec2 = null, prec = [], cour, i, j;
    for (j = 0; j <= b.length; j++) prec[j] = j;
    for (i = 1; i <= a.length; i++) {
      cour = [i];
      var minLigne = i;
      for (j = 1; j <= b.length; j++) {
        var cout = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(prec[j] + 1, cour[j - 1] + 1, prec[j - 1] + cout);
        if (prec2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          v = Math.min(v, prec2[j - 2] + 1); // inversion de deux lettres
        }
        cour[j] = v;
        if (v < minLigne) minLigne = v;
      }
      if (minLigne > max) return max + 1;
      prec2 = prec; prec = cour;
    }
    return prec[b.length];
  }

  /* ------------------------------------------------------------------ */
  /* 4 bis. Ressemblance par sous-mots (trigrammes de caractères)        */
  /* Rattrape les questions proches d'une question prévue malgré les     */
  /* fautes, les accents oubliés, l'écriture façon SMS et les mots      */
  /* inconnus. Aucun modèle à télécharger.                               */
  /* ------------------------------------------------------------------ */

  function trigrammes(texte) {
    var mots = decouper(texte);
    var utiles = mots.filter(function (m) { return !MOTS_VIDES.has(m); });
    var s = ' ' + (utiles.length ? utiles : mots).join(' ') + ' ';
    var ens = new Set();
    for (var i = 0; i + 3 <= s.length; i++) ens.add(s.slice(i, i + 3));
    return ens;
  }

  function dice(a, b) {
    if (!a.size || !b.size) return 0;
    var petit = a.size < b.size ? a : b, grand = petit === a ? b : a, communs = 0;
    petit.forEach(function (x) { if (grand.has(x)) communs++; });
    return 2 * communs / (a.size + b.size);
  }

  /* ------------------------------------------------------------------ */
  /* 5. Données personnelles : masquage avant tout traitement            */
  /* ------------------------------------------------------------------ */

  function masquerDonneesPersonnelles(texte) {
    var types = [];
    var t = String(texte || '');
    t = t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, function () {
      if (types.indexOf('courriel') < 0) types.push('courriel');
      return '[courriel masqué]';
    });
    t = t.replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g, function () {
      if (types.indexOf('IBAN') < 0) types.push('IBAN');
      return '[IBAN masqué]';
    });
    t = t.replace(/(?:\+|00)?\d[\d .\-]{6,}\d/g, function (m) {
      var chiffres = m.replace(/\D/g, '');
      if (chiffres.length < 8) return m;
      if (types.indexOf('numéro') < 0) types.push('numéro');
      return '[numéro masqué]';
    });
    return { texte: t, types: types };
  }

  /* ------------------------------------------------------------------ */
  /* 6. Index BM25                                                       */
  /* ------------------------------------------------------------------ */

  // Poids de chaque champ d'une fiche dans le calcul du score.
  var POIDS_CHAMPS = { titre: 3, questions: 2.5, mots_cles: 2, reponse: 1, details: 0.5 };
  var K1 = 1.2, B = 0.75;

  // Récupère tout le texte d'un champ, quelle que soit sa forme :
  // chaîne, tableau, ou objet par langue { fr: ..., ar: ... }.
  function textesDe(valeur) {
    if (valeur == null) return [];
    if (typeof valeur === 'string') return [valeur];
    if (Array.isArray(valeur)) return valeur.reduce(function (acc, v) { return acc.concat(textesDe(v)); }, []);
    if (typeof valeur === 'object') return Object.keys(valeur).reduce(function (acc, k) { return acc.concat(textesDe(valeur[k])); }, []);
    return [String(valeur)];
  }

  // Un mot est ignoré s'il est vide, ou si sa racine l'est (ex. « elles » -> « elle »).
  function estVide(mot, racine) { return MOTS_VIDES.has(mot) || MOTS_VIDES.has(racine); }

  function racinesUtiles(texte) {
    return decouper(texte).map(function (m) { return [m, raciner(m)]; })
      .filter(function (p) { return !estVide(p[0], p[1]) && (p[1].length > 1 || /\d/.test(p[1])); })
      .map(function (p) { return p[1]; });
  }

  function creer(base, synonymes) {
    var debut = maintenant();
    var fiches = (base && base.fiches) || [];
    var docs = [];
    var df = new Map();
    var longueurTotale = 0;

    // Pour l'affichage : une forme lisible (avec accents) de chaque racine.
    var formes = new Map();
    var motsComplets = new Map(); // mot normalisé -> racine (pour corriger les fautes)
    function memoriserFormes(texte) {
      (String(texte).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).forEach(function (w) {
        var n = decouper(w);
        if (n.length !== 1) return;
        var r = raciner(n[0]);
        if (!formes.has(r)) formes.set(r, w);
        if (!motsComplets.has(n[0]) && !MOTS_VIDES.has(n[0])) motsComplets.set(n[0], r);
      });
    }
    function forme(r) { return formes.get(r) || r; }

    fiches.forEach(function (fiche) {
      var tf = new Map();
      var longueur = 0;
      Object.keys(POIDS_CHAMPS).forEach(function (champ) {
        var poids = POIDS_CHAMPS[champ];
        textesDe(fiche[champ]).forEach(function (texte) {
          memoriserFormes(texte);
          racinesUtiles(texte).forEach(function (r) {
            tf.set(r, (tf.get(r) || 0) + poids);
            longueur += poids;
          });
        });
      });
      tf.forEach(function (_, r) { df.set(r, (df.get(r) || 0) + 1); });
      var phrases = textesDe(fiche.questions).concat(textesDe(fiche.titre)).map(trigrammes)
        .filter(function (t) { return t.size > 2; });
      docs.push({ fiche: fiche, tf: tf, longueur: longueur, phrases: phrases });
      longueurTotale += longueur;
    });

    // Questions exactes (FAQ) : « qui es-tu ? » ne contient que des mots vides,
    // mais correspond mot pour mot à une question prévue dans une fiche.
    var exactes = new Map();
    fiches.forEach(function (fiche) {
      textesDe(fiche.questions).concat(textesDe(fiche.titre)).forEach(function (q) {
        var cle = decouper(q).join(' ');
        if (cle && !exactes.has(cle)) exactes.set(cle, fiche);
      });
    });

    // Index inversé des trigrammes : on ne compare la question qu'aux phrases
    // qui partagent au moins un trigramme avec elle.
    var postings = new Map();   // trigramme -> [numéro de phrase]
    var phrasesInfo = [];       // numéro de phrase -> { doc, taille }
    docs.forEach(function (doc, di) {
      doc.phrases.forEach(function (p) {
        var pid = phrasesInfo.length;
        phrasesInfo.push({ doc: di, taille: p.size });
        p.forEach(function (tri) {
          var liste = postings.get(tri);
          if (!liste) postings.set(tri, liste = []);
          liste.push(pid);
        });
      });
      delete doc.phrases;
    });

    var N = docs.length;
    var longueurMoyenne = N ? longueurTotale / N : 1;
    var vocabulaire = Array.from(df.keys());

    function idf(r) {
      var n = df.get(r) || 0;
      return Math.log(1 + (N - n + 0.5) / (n + 0.5));
    }

    /* --- Synonymes --- */
    var groupes = ((synonymes && synonymes.groupes) || []).map(function (g) { return { expressions: g }; });
    var vocSynonymes = new Set();
    groupes.forEach(function (g) {
      g.expressions.forEach(memoriserFormes);
      g.racines = g.expressions.map(racinesUtiles); // même ordre que g.expressions
      g.racines.forEach(function (rs) { rs.forEach(function (r) { vocSynonymes.add(r); }); });
    });
    var candidatsCorrection = Array.from(motsComplets.keys());

    /* --- Petits échanges (salutations, remerciements, aide) --- */
    var SALUTATIONS = new Set(decouper('bonjour bonsoir salut coucou hello hi hey salam slt مرحبا اهلا السلام عليكم'));
    var REMERCIEMENTS = new Set(decouper('merci beaucoup thanks thank you شكرا جزيلا'));
    var AIDE = new Set(decouper('aide help aider مساعده ساعدني'));

    function typeEchange(mots) {
      if (!mots.length) return null;
      var tous = function (ens) { return mots.every(function (m) { return ens.has(m); }); };
      if (tous(SALUTATIONS)) return 'salutation';
      if (tous(REMERCIEMENTS)) return 'remerciement';
      if (tous(AIDE)) return 'aide';
      return null;
    }

    /* --- Recherche --- */
    var memo = { cle: null, resultat: null };

    function chercher(texte, options) {
      options = options || {};
      var t0 = maintenant();
      var mots = decouper(texte);
      // Mémo : la même question (ex. tapée puis envoyée) n'est calculée qu'une fois.
      var cleMemo = mots.join(' ') + '|' + (options.max || 3);
      if (memo.cle === cleMemo) return memo.resultat;
      var type = typeEchange(mots);
      var resultat = {
        requete: texte, type: type || 'recherche',
        termes: [], corrections: [], resultats: [], confiance: 'aucune', dureeMs: 0
      };
      if (type) { resultat.dureeMs = maintenant() - t0; return resultat; }

      // Termes de la requête (poids 1), avec correction des fautes de frappe.
      var termes = new Map(); // racine -> { poids, origine }
      var inconnus = 0;       // mots de la question que la base ne connaît pas du tout (ni fiche, ni synonyme, ni faute)
      mots.forEach(function (m) {
        var r = raciner(m);
        if (estVide(m, r) || (r.length < 2 && !/\d/.test(r))) return;
        if (df.has(r) || vocSynonymes.has(r)) { ajouter(termes, r, 1, 'requete'); return; }
        // Mot inconnu : chercher le mot connu le plus proche (faute de frappe),
        // en comparant les mots entiers.
        // Fautes tolérées : 1 lettre dès 4 lettres, 2 dès 6 lettres. Pour un mot de 6 ou 7 lettres, la
        // 2e faute n'est admise que pour des lettres mélangées : même initiale et mêmes lettres à une près.
        // « misuem » devient « museum » ; « banane » ne devient pas « banque ».
        var max = m.length >= 6 ? 2 : (m.length >= 4 ? 1 : 0);
        var meilleur = null, dMin = max + 1;
        if (max > 0) {
          for (var i = 0; i < candidatsCorrection.length; i++) {
            var candidat = candidatsCorrection[i];
            var d = distance(m, candidat, max);
            if (d === 2 && m.length < 8 && (candidat.charAt(0) !== m.charAt(0) ||
                lettresCommunes(m, candidat) < Math.max(m.length, candidat.length) - 1)) continue;
            if (d < dMin) { dMin = d; meilleur = candidat; if (d === 1) break; }
          }
        }
        var racineCorrigee = meilleur && motsComplets.get(meilleur);
        if (racineCorrigee && (df.has(racineCorrigee) || vocSynonymes.has(racineCorrigee))) {
          ajouter(termes, racineCorrigee, 0.8, 'correction');
          resultat.corrections.push({ de: m, vers: forme(racineCorrigee) });
        }
        else { ajouter(termes, r, 1, 'requete'); inconnus++; } // gardé pour mesurer la couverture
      });

      // Extension par synonymes : une expression dont toutes les racines sont dans
      // la question active son groupe. Un groupe compte comme UN seul mot :
      // seule sa meilleure correspondance dans une fiche est retenue.
      var originaux = Array.from(termes.keys());
      var presentes = new Set(originaux); // pas d'activation en chaîne via un synonyme
      groupes.forEach(function (g, idGroupe) {
        var declencheurs = [];
        g.racines.forEach(function (rs) {
          if (rs.length && rs.every(function (r) { return presentes.has(r); })) declencheurs = declencheurs.concat(rs);
        });
        if (!declencheurs.length) return;
        declencheurs.forEach(function (r) { termes.get(r).groupes.push(idGroupe); });
        g.racines.forEach(function (rs) {
          rs.forEach(function (r) { if (!termes.has(r)) termes.set(r, { poids: 0.6, origine: 'synonyme', groupe: idGroupe, groupes: [] }); });
        });
      });

      resultat.termes = Array.from(termes, function (e) { return { racine: e[0], forme: forme(e[0]), poids: e[1].poids, origine: e[1].origine }; });

      // Score BM25 de chaque fiche.
      var notes = [];
      docs.forEach(function (doc) {
        var score = 0, trouves = [], meilleurParGroupe = new Map();
        termes.forEach(function (info, r) {
          var f = doc.tf.get(r);
          if (!f) return;
          var norm = f * (K1 + 1) / (f + K1 * (1 - B + B * doc.longueur / longueurMoyenne));
          var contribution = info.poids * idf(r) * norm;
          if (info.origine === 'synonyme') {
            if (contribution > (meilleurParGroupe.get(info.groupe) || 0)) meilleurParGroupe.set(info.groupe, contribution);
          } else {
            score += contribution;
          }
          trouves.push(r);
        });
        meilleurParGroupe.forEach(function (c) { score += c; });
        if (score > 0) notes.push({ fiche: doc.fiche, score: score, trouves: trouves, doc: doc });
      });
      notes.sort(function (a, b) { return b.score - a.score; });

      // Couverture : part des mots de la question retrouvés dans la fiche
      // (un mot retrouvé seulement via un synonyme compte pour 60 %).
      var poidsQuestion = 0;
      originaux.forEach(function (r) { poidsQuestion += termes.get(r).poids; });
      notes.forEach(function (n) {
        var p = 0;
        originaux.forEach(function (r) {
          var info = termes.get(r);
          if (n.doc.tf.has(r)) { p += info.poids; return; }
          var viaSynonyme = info.groupes.some(function (idGroupe) {
            return groupes[idGroupe].racines.some(function (rs) { return rs.some(function (s) { return n.doc.tf.has(s); }); });
          });
          if (viaSynonyme) p += 0.6 * info.poids;
        });
        n.couverture = poidsQuestion ? Math.min(1, p / poidsQuestion) : 0;
        delete n.doc;
        n.mots = n.trouves.filter(function (r) { return termes.get(r).origine !== 'synonyme'; }).map(forme);
        n.synonymes = n.trouves.filter(function (r) { return termes.get(r).origine === 'synonyme'; }).map(forme);
      });

      // Ressemblance par sous-mots avec les questions prévues de chaque fiche.
      var triQ = trigrammes(texte);
      var communs = new Map(); // numéro de phrase -> trigrammes en commun
      triQ.forEach(function (tri) {
        var liste = postings.get(tri);
        if (liste) for (var k = 0; k < liste.length; k++) communs.set(liste[k], (communs.get(liste[k]) || 0) + 1);
      });
      var meilleureParDoc = new Map();
      communs.forEach(function (c, pid) {
        var info = phrasesInfo[pid];
        var d = 2 * c / (triQ.size + info.taille);
        if (d > (meilleureParDoc.get(info.doc) || 0)) meilleureParDoc.set(info.doc, d);
      });
      var parFiche = new Map();
      notes.forEach(function (n) { parFiche.set(n.fiche, n); });
      meilleureParDoc.forEach(function (meilleure, di) {
        var fiche = docs[di].fiche;
        var n = parFiche.get(fiche);
        if (n) n.ressemblance = meilleure;
        else if (meilleure >= SEUIL_RESSEMBLANCE) {
          notes.push({ fiche: fiche, score: 0, trouves: [], mots: [], synonymes: [], couverture: 0, ressemblance: meilleure });
        }
      });

      // Score hybride : 70 % mots (BM25 normalisé) + 30 % sous-mots.
      var maxBm25 = notes.reduce(function (m, n) { return Math.max(m, n.score); }, 0);
      notes.forEach(function (n) {
        n.ressemblance = n.ressemblance || 0;
        n.hybride = (maxBm25 ? 0.7 * n.score / maxBm25 : 0) + 0.3 * n.ressemblance;
      });
      notes.sort(function (a, b) { return b.hybride - a.hybride; });

      var exacte = exactes.get(mots.join(' '));
      if (exacte) {
        notes = notes.filter(function (n) { return n.fiche !== exacte; });
        notes.unshift({ fiche: exacte, score: (notes[0] ? notes[0].score : 0) + 1, hybride: 2, trouves: [], mots: [], synonymes: [], couverture: 1, ressemblance: 1, exacte: true });
      }

      var max = options.max || 3;
      resultat.resultats = notes.slice(0, max);
      resultat.inconnus = inconnus;
      // Une faute corrigée pèse comme un mot inconnu : la réponse n'est « fiable » que si la question
      // entière ressemble de près à une question prévue.
      resultat.confiance = exacte ? 'haute' : niveauConfiance(notes, inconnus + resultat.corrections.length);
      resultat.dureeMs = maintenant() - t0;
      memo = { cle: cleMemo, resultat: resultat };
      return resultat;
    }

    return {
      chercher: chercher,
      fiches: fiches,
      stats: { fiches: N, vocabulaire: vocabulaire.length, constructionMs: maintenant() - debut }
    };
  }

  // Nombre de lettres que deux mots ont en commun, chacune comptée une fois.
  function lettresCommunes(a, b) {
    var reste = b.split(''), n = 0;
    for (var i = 0; i < a.length; i++) {
      var k = reste.indexOf(a.charAt(i));
      if (k >= 0) { reste.splice(k, 1); n++; }
    }
    return n;
  }

  function ajouter(termes, r, poids, origine) {
    var e = termes.get(r);
    if (!e || e.poids < poids) termes.set(r, { poids: poids, origine: origine, groupes: e ? e.groupes : [] });
  }

  var SEUIL_RESSEMBLANCE = 0.45;

  // Seuils simples et explicables (à ajuster avec vos propres tests).
  function niveauConfiance(notes, inconnus) {
    if (!notes.length) return 'aucune';
    var premier = notes[0];
    var second = notes[1];
    var marge = second ? (premier.hybride - second.hybride) / premier.hybride : 1;
    if (premier.ressemblance >= 0.72 && marge >= 0.05) return 'haute';      // quasi la même question qu'une question prévue
    // Un mot que la base ne connaît pas du tout (« vaccin contre le SIDA » quand elle ne parle que du paludisme)
    // interdit la réponse « fiable » : la fiche la plus proche est proposée « à vérifier ».
    if (!inconnus && premier.couverture >= 0.6 && premier.score >= 1.5 && marge >= 0.12) return 'haute';
    if (premier.couverture >= 0.34 || premier.ressemblance >= 0.5) return 'moyenne';
    return 'faible';
  }

  function maintenant() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  var api = {
    creer: creer,
    normaliser: normaliser,
    decouper: decouper,
    raciner: raciner,
    distance: distance,
    masquerDonneesPersonnelles: masquerDonneesPersonnelles,
    textesDe: textesDe,
    trigrammes: trigrammes,
    dice: dice
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  racineGlobale.SesameMoteur = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
