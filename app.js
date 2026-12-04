/*
 * Le musée des réussites de l'Humanité — salles, visites guidées, suivi de la visite, trois langues.
 *
 * Les salles sont construites à partir de data/connaissances.json : les mêmes fiches que celles du guide
 * Sésame. Une seule source, gardée sur l'appareil par le service worker : le musée se visite hors connexion.
 * Langue, taille du texte et contraste sont partagés avec le guide (événement « sesame:preferences »).
 * Aucune dépendance.
 */
(function () {
  'use strict';

  var SALLE = /^(Salle|Collections)/;            // catégories de fiches exposées dans le musée
  var EXPRESS = ['polio-afrique-2020', 'accord-paris-2015', 'trou-noir-2019', 'argent-mobile-2007', 'futur-ia-frugale-2029'];
  var VOIX = { fr: 'fr-FR', en: 'en-GB', ar: 'ar' };

  var TEXTES = {
    fr: {
      evitement: 'Aller au contenu', reglages: 'Réglages d’affichage', langue: 'Langue', moins: 'Réduire le texte', plus: 'Agrandir le texte',
      contraste: 'Contraste', titre: 'Le musée des réussites de l’Humanité',
      sousTitre: 'De 2006 à 2046 : quarante ans de découvertes, d’inventions et d’aventures humaines.',
      pied: 'Nuit de l’Info 2026, 20e édition · sujet national « Le musée des réussites de l’Humanité » · défi « IA frugale et inclusive » de la FST-UN',
      enLigne: 'En ligne', horsLigne: 'Hors connexion : le musée reste ouvert',
      visites: 'Visites guidées', intro: 'Choisissez une visite, ou parcourez librement les salles. Chaque étape peut s’écouter.',
      reel: 'Réel, sourcé', imagine: 'Souvenir du futur, imaginé',
      legendeReel: 'elle a eu lieu entre 2006 et 2026, avec un lien à vérifier.',
      legendeImagine: 'elle se situe entre 2027 et 2046 et n’a pas encore eu lieu.',
      visiteExpress: 'Visite express (5 étapes)', visiteComplete: 'Visite complète', visiteFutur: 'Souvenirs du futur',
      nomExpress: 'Visite express', nomComplete: 'Visite complète', nomFutur: 'Souvenirs du futur',
      demander: 'Demander au guide Sésame', installer: 'Installer le musée',
      pret: 'Musée enregistré sur cet appareil : la visite continue sans connexion.',
      visiteEnCours: 'Visite guidée en cours', precedent: 'Précédent', suivant: 'Suivant', finVisite: 'Fin de la visite',
      ecouter: 'Écouter', arreter: 'Arrêter', terminer: 'Terminer la visite',
      etape: '{nom} · étape {i} sur {n} — {titre}', suivi: 'Votre visite : {n} réussite(s) vue(s) sur {total}.',
      sourceReel: 'Source à vérifier : ', sourceImagine: 'Imaginé par l’équipe du musée : ', demanderGuide: 'Demander au guide',
      chargement: 'Chargement des salles…', erreur: 'Impossible de charger les salles. Ouvrez le musée une première fois avec une connexion.',
      aideTitre: 'Une question ? Le guide répond, même sans réseau',
      aideTexte: 'Sésame, le guide du musée, répond à partir des fiches du musée, directement sur votre appareil. Il cite toujours sa source, précise si une réussite est réelle ou imaginée, et dit quand il n’est pas sûr.',
      aideNote: 'Pour vérifier : ouvrez le musée une fois avec une connexion, coupez le réseau, rechargez la page. Les salles s’affichent et Sésame répond toujours.',
      lienGuide: 'Guide du musée',
      questions: [['Réel ou imaginé ?', 'Comment savoir si une réussite est réelle ?'], ['Quelles salles visiter ?', 'Quelles sont les salles du musée ?'],
        ['Le musée est-il accessible ?', 'Est-ce que le musée est accessible ?'], ['Et sans Internet ?', 'Est-ce que ça marche sans Internet ?']]
    },
    en: {
      evitement: 'Skip to content', reglages: 'Display settings', langue: 'Language', moins: 'Smaller text', plus: 'Larger text',
      contraste: 'Contrast', titre: 'The museum of humanity’s achievements',
      sousTitre: 'From 2006 to 2046: forty years of discoveries, inventions and human adventures.',
      pied: 'Nuit de l’Info 2026, 20th edition · national subject “The museum of humanity’s achievements” · FST-UN challenge “Frugal and inclusive AI”',
      enLigne: 'Online', horsLigne: 'Offline: the museum stays open',
      visites: 'Guided tours', intro: 'Pick a tour, or wander through the rooms. Every step can be listened to.',
      reel: 'Real, sourced', imagine: 'Memory of the future, imagined',
      legendeReel: 'it happened between 2006 and 2026, with a link you can check.',
      legendeImagine: 'it is set between 2027 and 2046 and has not happened yet.',
      visiteExpress: 'Express tour (5 steps)', visiteComplete: 'Full tour', visiteFutur: 'Memories of the future',
      nomExpress: 'Express tour', nomComplete: 'Full tour', nomFutur: 'Memories of the future',
      demander: 'Ask Sésame, the guide', installer: 'Install the museum',
      pret: 'Museum saved on this device: the visit continues offline.',
      visiteEnCours: 'Guided tour in progress', precedent: 'Previous', suivant: 'Next', finVisite: 'End of the tour',
      ecouter: 'Listen', arreter: 'Stop', terminer: 'End the tour',
      etape: '{nom} · step {i} of {n} — {titre}', suivi: 'Your visit: {n} of {total} achievements seen.',
      sourceReel: 'Source to check: ', sourceImagine: 'Imagined by the museum team: ', demanderGuide: 'Ask the guide',
      chargement: 'Loading the rooms…', erreur: 'Could not load the rooms. Open the museum once with a connection.',
      aideTitre: 'A question? The guide answers, even offline',
      aideTexte: 'Sésame, the museum’s guide, answers from the museum’s cards, right on your device. It always gives its source, says whether an achievement is real or imagined, and tells you when it is not sure.',
      aideNote: 'To check: open the museum once with a connection, cut the network, reload the page. The rooms appear and Sésame still answers.',
      lienGuide: 'Museum guide (in French)',
      questions: [['Real or imagined?', 'Is this true?'], ['Which rooms?', 'Which rooms can I visit?'],
        ['Is it accessible?', 'Is the museum accessible?'], ['And offline?', 'Does it work offline?']]
    },
    ar: {
      evitement: 'انتقل إلى المحتوى', reglages: 'إعدادات العرض', langue: 'اللغة', moins: 'تصغير النص', plus: 'تكبير النص',
      contraste: 'التباين', titre: 'متحف إنجازات الإنسانية',
      sousTitre: 'من 2006 إلى 2046: أربعون سنة من الاكتشافات والاختراعات والمغامرات الإنسانية.',
      pied: 'Nuit de l’Info 2026، الدورة العشرون · الموضوع الوطني «متحف إنجازات الإنسانية» · تحدي «ذكاء اصطناعي مقتصد وشامل» لكلية العلوم والتقنيات بنواكشوط',
      enLigne: 'متصل', horsLigne: 'غير متصل: المتحف يبقى مفتوحا',
      visites: 'الجولات الإرشادية', intro: 'اختر جولة، أو تجوّل بحرية في القاعات. يمكن الاستماع إلى كل محطة.',
      reel: 'حقيقي وموثَّق', imagine: 'ذكرى من المستقبل، مُتخيَّلة',
      legendeReel: 'حدث بين 2006 و2026، مع رابط للتحقق.',
      legendeImagine: 'يقع بين 2027 و2046 ولم يحدث بعد.',
      visiteExpress: 'جولة سريعة (5 محطات)', visiteComplete: 'جولة كاملة', visiteFutur: 'ذكريات من المستقبل',
      nomExpress: 'جولة سريعة', nomComplete: 'جولة كاملة', nomFutur: 'ذكريات من المستقبل',
      demander: 'اسأل المرشد سمسم', installer: 'ثبّت المتحف',
      pret: 'المتحف محفوظ على هذا الجهاز: الزيارة تتواصل بدون اتصال.',
      visiteEnCours: 'جولة إرشادية جارية', precedent: 'السابق', suivant: 'التالي', finVisite: 'نهاية الجولة',
      ecouter: 'استمع', arreter: 'إيقاف', terminer: 'أنهِ الجولة',
      etape: '{nom} · المحطة {i} من {n} — {titre}', suivi: 'زيارتك: شاهدت {n} من {total} إنجازا.',
      sourceReel: 'مصدر للتحقق: ', sourceImagine: 'من تخيُّل فريق المتحف: ', demanderGuide: 'اسأل المرشد',
      chargement: 'جارٍ تحميل القاعات…', erreur: 'تعذر تحميل القاعات. افتح المتحف مرة أولى مع وجود اتصال.',
      aideTitre: 'لديك سؤال؟ المرشد يجيب، حتى بدون شبكة',
      aideTexte: 'سمسم، مرشد المتحف، يجيب انطلاقا من بطاقات المتحف، مباشرة على جهازك. يذكر مصدره دائما، ويوضح هل الإنجاز حقيقي أم مُتخيَّل، ويقول حين لا يكون متأكدا.',
      aideNote: 'للتحقق: افتح المتحف مرة مع وجود اتصال، ثم اقطع الشبكة وأعد تحميل الصفحة. تظهر القاعات ويواصل سمسم الإجابة.',
      lienGuide: 'دليل المتحف (بالفرنسية)',
      questions: [['حقيقي أم مُتخيَّل؟', 'هل هذا حقيقي؟'], ['أي القاعات أزور؟', 'ما هي قاعات المتحف؟'],
        ['هل المتحف متاح للجميع؟', 'هل المتحف مجاني؟'], ['وبدون إنترنت؟', 'هل يعمل بدون إنترنت؟']]
    }
  };

  var zone = document.getElementById('salles');
  var barre = document.getElementById('visite');
  var texteEtape = document.getElementById('visite-etape');
  var suivi = document.getElementById('suivi');
  var etatPage = document.getElementById('etat-page');
  var choixLangue = document.getElementById('choix-langue');
  var boutonContraste = document.getElementById('contraste');
  var base = null, oeuvres = [], vues = lireJSON('musee-vues', []), parcours = [], etape = 0, typeVisite = '', lecture = null;
  var prefs = Object.assign({ langue: (window.SESAME_CONFIG || {}).langue || 'fr', echelle: 1, contraste: false }, lireJSON('sesame-preferences', {}));
  if (!TEXTES[prefs.langue]) prefs.langue = 'fr';

  function lireJSON(cle, defaut) { try { return JSON.parse(localStorage.getItem(cle)) || defaut; } catch (e) { return defaut; } }
  function tr(cle, valeurs) {
    var modele = TEXTES[prefs.langue][cle] !== undefined ? TEXTES[prefs.langue][cle] : TEXTES.fr[cle];
    return String(modele).replace(/\{(\w+)\}/g, function (_, k) { return valeurs && valeurs[k] !== undefined ? valeurs[k] : ''; });
  }
  function dansLangue(valeur) { return !valeur ? '' : (valeur[prefs.langue] || valeur.fr || ''); }
  function el(balise, attributs, enfants) {
    var n = document.createElement(balise);
    Object.keys(attributs || {}).forEach(function (k) {
      if (k === 'texte') n.textContent = attributs[k]; else n.setAttribute(k, attributs[k]);
    });
    [].concat(enfants || []).forEach(function (e) { if (e) n.appendChild(e); });
    return n;
  }
  function annee(fiche) { return parseInt((fiche.titre.fr.match(/\b(20\d\d)\b/) || [0, '9999'])[1], 10); }
  function carte(id) { return document.getElementById('oeuvre-' + id); }

  /* --- Réglages partagés avec le guide : langue, taille du texte, contraste --- */
  function appliquerPrefs() {
    var racine = document.documentElement;
    racine.lang = prefs.langue;
    racine.dir = prefs.langue === 'ar' ? 'rtl' : 'ltr';
    racine.style.fontSize = Math.round(prefs.echelle * 100) + '%';
    racine.setAttribute('data-contraste', prefs.contraste ? '1' : '0');
    choixLangue.value = prefs.langue;
    boutonContraste.setAttribute('aria-pressed', prefs.contraste ? 'true' : 'false');
    [].forEach.call(document.querySelectorAll('[data-i18n]'), function (n) { n.textContent = tr(n.getAttribute('data-i18n')); });
    [].forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (n) { n.setAttribute('aria-label', tr(n.getAttribute('data-i18n-aria'))); });
    [].forEach.call(document.querySelectorAll('[data-question]'), function (b) { b.textContent = TEXTES[prefs.langue].questions[+b.getAttribute('data-question')][0]; });
    document.title = tr('titre') + ' · 2006-2046';
    majConnexion();
    if (base) afficher();
    if (!barre.hidden) montrerEtape(true);
  }
  function regler(changement) {
    if (window.Sesame && window.Sesame.regler) { window.Sesame.regler(changement); return; }   // le guide enregistre et prévient
    Object.assign(prefs, changement);
    try { localStorage.setItem('sesame-preferences', JSON.stringify(prefs)); } catch (e) { /* stockage indisponible */ }
    appliquerPrefs();
  }
  addEventListener('sesame:preferences', function (e) { Object.assign(prefs, e.detail); appliquerPrefs(); });
  choixLangue.addEventListener('change', function () { regler({ langue: choixLangue.value }); });
  document.getElementById('texte-moins').addEventListener('click', function () { regler({ echelle: Math.max(0.85, +(prefs.echelle - 0.15).toFixed(2)) }); });
  document.getElementById('texte-plus').addEventListener('click', function () { regler({ echelle: Math.min(1.75, +(prefs.echelle + 0.15).toFixed(2)) }); });
  boutonContraste.addEventListener('click', function () { regler({ contraste: !prefs.contraste }); });
  [].forEach.call(document.querySelectorAll('[data-question]'), function (b) {
    b.addEventListener('click', function () { window.Sesame.poser(TEXTES[prefs.langue].questions[+b.getAttribute('data-question')][1]); });
  });

  /* --- État de connexion, préparation du hors connexion, installation --- */
  function majConnexion() {
    etatPage.textContent = tr(navigator.onLine ? 'enLigne' : 'horsLigne');
    etatPage.classList.toggle('hors-ligne', !navigator.onLine);
  }
  addEventListener('online', majConnexion);
  addEventListener('offline', majConnexion);
  function verifierHorsLigne(essais) {
    if (!('serviceWorker' in navigator) || !window.caches) return;
    navigator.serviceWorker.ready.then(function () {
      return caches.match(new URL('data/connaissances.json', location.href).href);
    }).then(function (copie) {
      if (copie) document.getElementById('pret-hors-ligne').hidden = false;
      else if (essais > 0) setTimeout(function () { verifierHorsLigne(essais - 1); }, 2000);
    }).catch(function () { /* pas de service worker ici : le musée reste visitable en ligne */ });
  }
  addEventListener('load', function () { setTimeout(function () { verifierHorsLigne(10); }, 1500); });
  var invitation = null, boutonInstaller = document.getElementById('installer');
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); invitation = e; boutonInstaller.hidden = false; });
  boutonInstaller.addEventListener('click', function () { if (invitation) { invitation.prompt(); invitation = null; boutonInstaller.hidden = true; } });

  /* --- Suivi : les réussites déjà vues restent notées sur l'appareil --- */
  function marquerVue(id) {
    if (vues.indexOf(id) < 0) {
      vues.push(id);
      try { localStorage.setItem('musee-vues', JSON.stringify(vues)); } catch (e) { /* stockage indisponible */ }
    }
    var c = carte(id);
    if (c) c.classList.add('vue');
    majSuivi();
  }
  function majSuivi() {
    var n = oeuvres.filter(function (f) { return vues.indexOf(f.id) >= 0; }).length;
    suivi.textContent = oeuvres.length ? tr('suivi', { n: n, total: oeuvres.length }) : '';
  }

  /* --- Lecture à voix haute (voix de l'appareil : fonctionne hors connexion si une voix de la langue est installée) --- */
  function arreterLecture() {
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (lecture) { lecture.textContent = tr('ecouter'); lecture = null; }
  }
  function lire(fiche, bouton) {
    if (!window.speechSynthesis) return;
    var meme = lecture === bouton;
    arreterLecture();
    if (meme) return;
    var enonce = new SpeechSynthesisUtterance(dansLangue(fiche.titre) + '. ' + dansLangue(fiche.reponse));
    enonce.lang = VOIX[prefs.langue];
    enonce.onend = enonce.onerror = function () { if (lecture === bouton) arreterLecture(); };
    lecture = bouton;
    bouton.textContent = tr('arreter');
    speechSynthesis.speak(enonce);
    marquerVue(fiche.id);
  }

  /* --- Salles --- */
  function carteOeuvre(fiche) {
    var source = el('p', { class: 'note' });
    source.appendChild(document.createTextNode(tr(fiche.imagine ? 'sourceImagine' : 'sourceReel')));
    source.appendChild(el('a', { href: fiche.source.url, texte: fiche.source.titre, lang: 'fr', dir: 'ltr' }));
    var actions = el('div', { class: 'boutons' });
    if (window.speechSynthesis) {
      var ecouter = el('button', { class: 'bouton', type: 'button', texte: tr('ecouter') });
      ecouter.addEventListener('click', function () { lire(fiche, ecouter); });
      actions.appendChild(ecouter);
    }
    var demander = el('button', { class: 'bouton', type: 'button', texte: tr('demanderGuide') });
    demander.addEventListener('click', function () { marquerVue(fiche.id); window.Sesame.poser(dansLangue(fiche.titre)); });
    actions.appendChild(demander);
    // « 2019 : la première image d'un trou noir » : l'année se lit d'abord, comme sur un cartel.
    var titre = dansLangue(fiche.titre), coupe = titre.match(/^(20\d\d)\s*:\s*(.+)$/);
    if (coupe) coupe[2] = coupe[2].charAt(0).toUpperCase() + coupe[2].slice(1);
    return el('article', { class: 'oeuvre' + (vues.indexOf(fiche.id) >= 0 ? ' vue' : ''), id: 'oeuvre-' + fiche.id, tabindex: '-1' }, [
      el('div', { class: 'entree' }, [
        coupe ? el('p', { class: 'annee', texte: coupe[1] }) : null,
        el('p', { class: 'etiquette ' + (fiche.imagine ? 'imagine' : 'reel'), texte: tr(fiche.imagine ? 'imagine' : 'reel') })
      ]),
      el('h3', { texte: coupe ? coupe[2] : titre }),
      el('p', { texte: dansLangue(fiche.reponse) }),
      fiche.details && fiche.details[prefs.langue] ? el('p', { class: 'note', texte: fiche.details[prefs.langue] }) : null,
      source,
      actions
    ]);
  }

  function afficher() {
    arreterLecture();
    oeuvres = base.fiches.filter(function (f) { return SALLE.test(f.categorie.fr); });
    var salles = [], parNom = {};
    oeuvres.forEach(function (f) {
      var nom = f.categorie.fr;
      if (!parNom[nom]) { parNom[nom] = []; salles.push(nom); }
      parNom[nom].push(f);
    });
    zone.textContent = '';
    salles.forEach(function (nom, i) {
      var titre = el('h2', { id: 'salle-' + i, texte: dansLangue(parNom[nom][0].categorie) });
      var liste = el('div', { class: 'oeuvres' }, parNom[nom].map(carteOeuvre));
      zone.appendChild(el('section', { class: 'salle', 'aria-labelledby': 'salle-' + i }, [titre, liste]));
    });
    majSuivi();
  }

  /* --- Visites guidées --- */
  function composer(type) {
    if (type === 'express') return EXPRESS.map(function (id) { return oeuvres.filter(function (f) { return f.id === id; })[0]; }).filter(Boolean);
    var liste = type === 'futur' ? oeuvres.filter(function (f) { return f.imagine; }) : oeuvres.slice();
    return liste.sort(function (a, b) { return annee(a) - annee(b); });
  }
  function eteindre() {
    [].forEach.call(document.querySelectorAll('.oeuvre.en-cours'), function (c) { c.classList.remove('en-cours'); c.removeAttribute('aria-current'); });
  }
  function eclairer(id, etapeDeVisite) {
    var c = carte(id);
    if (!c) return;
    eteindre();
    c.classList.add('en-cours');
    if (etapeDeVisite) c.setAttribute('aria-current', 'step');
    var doux = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    c.scrollIntoView({ behavior: doux ? 'smooth' : 'auto', block: 'center' });
    c.focus({ preventScroll: true });
    marquerVue(id);
  }
  function montrerEtape(sansBouger) {
    var fiche = parcours[etape];
    arreterLecture();
    if (sansBouger) { eteindre(); var c = carte(fiche.id); if (c) { c.classList.add('en-cours'); c.setAttribute('aria-current', 'step'); } }
    else eclairer(fiche.id, true);
    texteEtape.textContent = tr('etape', { nom: tr('nom' + typeVisite), i: etape + 1, n: parcours.length, titre: dansLangue(fiche.titre) });
    document.getElementById('visite-precedent').disabled = etape === 0;
    document.getElementById('visite-suivant').textContent = tr(etape === parcours.length - 1 ? 'finVisite' : 'suivant');
  }
  function demarrerVisite(type) {
    if (!oeuvres.length || ['express', 'complete', 'futur'].indexOf(type) < 0) return;
    parcours = composer(type);
    if (!parcours.length) return;
    typeVisite = type.charAt(0).toUpperCase() + type.slice(1);
    etape = 0;
    barre.hidden = false;
    montrerEtape();
  }
  function terminerVisite() {
    arreterLecture();
    barre.hidden = true;
    eteindre();
    document.getElementById('titre-visites').scrollIntoView({ block: 'start' });
  }
  [].forEach.call(document.querySelectorAll('[data-visite]'), function (b) {
    b.addEventListener('click', function () { demarrerVisite(b.getAttribute('data-visite')); });
  });
  document.getElementById('visite-precedent').addEventListener('click', function () { if (etape > 0) { etape--; montrerEtape(); } });
  document.getElementById('visite-suivant').addEventListener('click', function () {
    if (etape < parcours.length - 1) { etape++; montrerEtape(); } else terminerVisite();
  });
  document.getElementById('visite-ecouter').addEventListener('click', function () { lire(parcours[etape], this); });
  document.getElementById('visite-fin').addEventListener('click', terminerVisite);
  if (!window.speechSynthesis) document.getElementById('visite-ecouter').hidden = true;

  /* --- Ce que le guide Sésame peut faire dans le musée --- */
  window.Musee = {
    contient: function (id) { return oeuvres.some(function (f) { return f.id === id; }); },
    montrer: function (id) { eclairer(id, false); },
    visite: demarrerVisite
  };
  addEventListener('musee:visite', function (e) { demarrerVisite(e.detail); });

  appliquerPrefs();
  fetch('data/connaissances.json').then(function (r) { return r.json(); }).then(function (donnees) { base = donnees; afficher(); }).catch(function () {
    zone.textContent = tr('erreur');
  });
})();
