/*
 * Sésame — assistant frugal et hors connexion, à intégrer dans n'importe quelle
 * application web avec une seule ligne :
 *
 *   <script src="assistant/sesame.js" defer></script>
 *
 * Réglages facultatifs AVANT cette ligne : window.SESAME_CONFIG = { ... } (voir README).
 * Le widget vit dans un Shadow DOM : il ne casse pas le style de l'application hôte.
 */
(function () {
  'use strict';
  if (window.__sesameCharge) return;
  window.__sesameCharge = true;

  var SCRIPT = document.currentScript;
  var BASE = new URL('.', (SCRIPT && SCRIPT.src) || location.href).href; // dossier assistant/
  var RACINE = new URL('..', BASE).href;                                 // dossier de l'application

  // Les services locaux ne sont cherchés que si la page vient elle-même du réseau local (localhost,
  // adresse privée, nom sans point) : un site public ne sonde jamais le réseau de ses visiteurs.
  var EN_LOCAL = /^(\[::1\]|[^.]+|.+\.local|(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d+)+)$/.test(location.hostname);

  var CONFIG = Object.assign({
    nom: 'Sésame',
    langue: 'fr',
    baseConnaissances: new URL('../data/connaissances.json', BASE).href,
    synonymes: new URL('../data/synonymes.json', BASE).href,
    serviceWorker: new URL('../sw.js', BASE).href,   // false si l'application a déjà le sien
    revalidationMinutes: 10,                          // 0 pendant le développement
    // Services locaux : d'abord ceux que le lanceur (demarrer.py) relaie à la même adresse que la page,
    // puis un serveur lancé à la main sur le port habituel. [] pour désactiver.
    hubsIA: EN_LOCAL ? [RACINE + 'ia', 'http://localhost:8080'] : [],       // IA locale (llama-server)
    hubsVoix: EN_LOCAL ? [RACINE + 'voix', 'http://localhost:8081'] : [],   // dictée locale (whisper-server)
    iaAuto: 'doute',                                  // 'doute' : l'IA répond seule quand la recherche hésite ;
                                                      // true : à chaque réponse ; false : seulement sur clic
    iaStrategie: 'choisir',                           // en cas de doute : l'IA désigne d'abord la fiche qui répond,
                                                      // puis ne lit que celle-là ; 'une-par-une' : elle les lit dans l'ordre
    iaPrechauffage: true,                             // charge le modèle dès qu'il est détecté
    chargementDiffere: true,                          // charge l'assistant APRÈS l'application hôte
    contact: {
      fr: 'l’accueil de votre établissement ou un référent numérique',
      en: 'your institution’s front desk or a digital helper'
    },
    ouvertAuDemarrage: false
  }, window.SESAME_CONFIG || {});

  /* ------------------------------------------------------------------ */
  /* Textes de l'interface                                               */
  /* ------------------------------------------------------------------ */

  var T = {
    fr: {
      ouvrir: 'Ouvrir l’assistant Sésame', lanceur: 'Sésame', sousTitre: 'Votre assistant, même sans connexion',
      fermer: 'Fermer l’assistant', reglages: 'Réglages de l’assistant', langue: 'Langue',
      texteMoins: 'Réduire le texte', textePlus: 'Agrandir le texte', contraste: 'Contraste', mesures: 'Mesures',
      question: 'Votre question', placeholder: 'Posez votre question…', envoyer: 'Envoyer',
      dicter: 'Dicter la question', dicterHorsLigne: 'La dictée vocale nécessite une connexion Internet', ecoute: 'Je vous écoute…',
      enLigne: 'En ligne', horsLigne: 'Hors connexion — réponses depuis votre appareil', iaDispo: 'IA locale disponible',
      iaDemarrage: 'IA locale : démarrage…',
      chargement: 'Chargement des fiches…',
      erreurChargement: 'Impossible de charger les fiches. Ouvrez l’application une première fois avec une connexion.',
      bienvenue: 'Bonjour ! Je suis Sésame. Je réponds à vos questions à partir des fiches de l’application, même sans connexion, et je cite toujours ma source.',
      suggestions: 'Questions fréquentes',
      confiance: { haute: 'Réponse fiable', moyenne: 'À vérifier', faible: 'Incertain', choisie: 'Fiche choisie' },
      enSavoirPlus: 'En savoir plus', source: 'Source', majLe: 'mise à jour le',
      uniquementFr: 'Cette fiche n’existe qu’en français.',
      imagine: 'Souvenir du futur : cette réussite est imaginée, elle n’a pas encore eu lieu.',
      badgeImagine: 'Souvenir du futur, imaginé',
      ecouter: 'Écouter', arreter: 'Arrêter', pourquoi: 'Pourquoi cette réponse ?',
      motsReconnus: 'Mots reconnus', viaSynonymes: 'Synonymes utilisés', corrections: 'Fautes corrigées',
      couverture: 'Part de la question retrouvée',
      duree: 'Temps de recherche sur cet appareil', exacte: 'Question reconnue mot pour mot',
      pasCa: 'Ce n’est pas ça ? Voir aussi :', incertain: 'Je ne suis pas sûr de bien comprendre votre question.',
      proposition: 'Voulez-vous parler de :', aucune: 'Je n’ai trouvé aucune fiche sur ce sujet.',
      reformulez: 'Essayez avec d’autres mots, ou demandez de l’aide à une personne : {contact}.',
      salutation: 'Bonjour ! Posez-moi votre question.', remerciement: 'Avec plaisir ! Avez-vous une autre question ?',
      aide: 'Je peux répondre sur : {categories}. Essayez par exemple : « {exemple} »',
      simplifierIA: 'Expliquer plus simplement (IA locale)', demanderIA: 'Demander à l’IA locale',
      iaEnCours: 'L’IA locale rédige une réponse…',
      iaMention: 'Rédigé par l’IA locale à partir des fiches. Vérifiez la source.',
      iaFiche: 'D’après la fiche :',
      iaEloignee: 'Attention : cette réponse s’éloigne de la fiche. Fiez-vous à la fiche et à sa source.',
      iaEchec: 'L’IA locale n’a pas répondu. La réponse des fiches reste valable.',
      iaNeSaitPas: 'L’IA locale n’a pas trouvé la réponse dans les fiches.',
      iaStats: '1er mot en {premier} s · {duree} s au total · {vitesse} jetons/s',
      iaAncrage: '{ancrage} % des mots viennent de la fiche', iaSansReponse: '{n} fiche(s) lue(s) en {duree} s',
      iaCache: 'déjà calculée : réponse instantanée',
      direct: 'Réponses possibles', directAnnonce: '{n} réponse(s) possible(s)',
      dicterLocal: 'Dicter la question (transcrite sur le réseau local, sans Internet)', arreterDictee: 'Arrêter et transcrire',
      ecouteLocale: 'Je vous écoute… cliquez à nouveau sur le micro pour arrêter', transcription: 'Transcription…',
      voixEchec: 'Je n’ai pas pu transcrire l’enregistrement. Réessayez ou écrivez votre question.',
      voixLocale: 'dictée locale', ressemblance: 'Ressemblance avec une question prévue',
      donneesMasquees: 'J’ai masqué une information personnelle ({types}). Inutile de la partager : je n’en ai pas besoin.',
      types: { courriel: 'adresse e-mail', 'numéro': 'numéro', IBAN: 'IBAN' },
      confidentialite: 'Vos questions restent sur votre appareil.', effacer: 'Effacer la conversation', vous: 'Vous'
    },
    en: {
      ouvrir: 'Open the Sésame assistant', lanceur: 'Sésame', sousTitre: 'Your assistant, even offline',
      fermer: 'Close the assistant', reglages: 'Assistant settings', langue: 'Language',
      texteMoins: 'Smaller text', textePlus: 'Larger text', contraste: 'Contrast', mesures: 'Metrics',
      question: 'Your question', placeholder: 'Ask your question…', envoyer: 'Send',
      dicter: 'Dictate your question', dicterHorsLigne: 'Voice dictation needs an Internet connection', ecoute: 'Listening…',
      enLigne: 'Online', horsLigne: 'Offline — answers from your device', iaDispo: 'Local AI available',
      iaDemarrage: 'Local AI: starting…',
      chargement: 'Loading cards…',
      erreurChargement: 'Could not load the cards. Open the app once with a connection.',
      bienvenue: 'Hello! I’m Sésame. I answer your questions from the app’s cards, even offline, and I always cite my source.',
      suggestions: 'Frequent questions',
      confiance: { haute: 'Reliable answer', moyenne: 'Please check', faible: 'Uncertain', choisie: 'Selected card' },
      enSavoirPlus: 'Learn more', source: 'Source', majLe: 'updated on',
      uniquementFr: 'This card is only available in French.',
      imagine: 'Memory of the future: this achievement is imagined; it has not happened yet.',
      badgeImagine: 'Memory of the future, imagined',
      ecouter: 'Listen', arreter: 'Stop', pourquoi: 'Why this answer?',
      motsReconnus: 'Recognised words', viaSynonymes: 'Synonyms used', corrections: 'Typos corrected',
      couverture: 'Share of the question found',
      duree: 'Search time on this device', exacte: 'Question recognised word for word',
      pasCa: 'Not what you meant? See also:', incertain: 'I’m not sure I understood your question.',
      proposition: 'Did you mean:', aucune: 'I found no card on this topic.',
      reformulez: 'Try other words, or ask a person for help: {contact}.',
      salutation: 'Hello! Ask me your question.', remerciement: 'You’re welcome! Any other question?',
      aide: 'I can answer about: {categories}. For example, try: “{exemple}”',
      simplifierIA: 'Explain more simply (local AI)', demanderIA: 'Ask the local AI',
      iaEnCours: 'The local AI is writing an answer…',
      iaMention: 'Written by the local AI from the cards. Check the source.',
      iaFiche: 'Based on the card:',
      iaEloignee: 'Careful: this answer drifts away from the card. Rely on the card and its source.',
      iaEchec: 'The local AI did not respond. The card’s answer still stands.',
      iaNeSaitPas: 'The local AI did not find the answer in the cards.',
      iaStats: 'first word in {premier} s · {duree} s total · {vitesse} tokens/s',
      iaAncrage: '{ancrage}% of the words come from the card', iaSansReponse: '{n} card(s) read in {duree} s',
      iaCache: 'already computed: instant answer',
      direct: 'Possible answers', directAnnonce: '{n} possible answer(s)',
      dicterLocal: 'Dictate your question (transcribed on the local network, no Internet)', arreterDictee: 'Stop and transcribe',
      ecouteLocale: 'Listening… click the microphone again to stop', transcription: 'Transcribing…',
      voixEchec: 'I could not transcribe the recording. Try again or type your question.',
      voixLocale: 'local dictation', ressemblance: 'Similarity with an expected question',
      donneesMasquees: 'I hid a piece of personal information ({types}). No need to share it: I don’t need it.',
      types: { courriel: 'e-mail address', 'numéro': 'number', IBAN: 'IBAN' },
      confidentialite: 'Your questions stay on your device.', effacer: 'Clear the conversation', vous: 'You'
    },
    // Arabe standard, affiché de droite à gauche. Une clé absente retombe sur le français.
    ar: {
      ouvrir: 'افتح المرشد سمسم', lanceur: 'سمسم', sousTitre: 'مرشدك، حتى بدون اتصال',
      fermer: 'أغلق المرشد', reglages: 'إعدادات المرشد', langue: 'اللغة',
      texteMoins: 'تصغير النص', textePlus: 'تكبير النص', contraste: 'التباين', mesures: 'القياسات',
      question: 'سؤالك', placeholder: 'اطرح سؤالك…', envoyer: 'إرسال',
      dicter: 'أملِ سؤالك بصوتك', dicterHorsLigne: 'الإملاء الصوتي يحتاج إلى اتصال بالإنترنت', ecoute: 'أنا أستمع…',
      enLigne: 'متصل', horsLigne: 'غير متصل — الإجابات من جهازك', iaDispo: 'الذكاء الاصطناعي المحلي متاح',
      iaDemarrage: 'الذكاء الاصطناعي المحلي: جارٍ التشغيل…',
      chargement: 'جارٍ تحميل البطاقات…',
      erreurChargement: 'تعذر تحميل البطاقات. افتح التطبيق مرة أولى مع وجود اتصال.',
      bienvenue: 'مرحبا! أنا سمسم. أجيب عن أسئلتك انطلاقا من بطاقات التطبيق، حتى بدون اتصال، وأذكر مصدري دائما.',
      suggestions: 'أسئلة شائعة',
      confiance: { haute: 'إجابة موثوقة', moyenne: 'تحتاج إلى تحقق', faible: 'غير مؤكد', choisie: 'البطاقة المختارة' },
      enSavoirPlus: 'لمعرفة المزيد', source: 'المصدر', majLe: 'حُدِّثت في',
      uniquementFr: 'هذه البطاقة متوفرة بالفرنسية فقط.',
      imagine: 'ذكرى من المستقبل: هذا الإنجاز مُتخيَّل ولم يحدث بعد.',
      badgeImagine: 'ذكرى من المستقبل، مُتخيَّلة',
      ecouter: 'استمع', arreter: 'إيقاف', pourquoi: 'لماذا هذه الإجابة؟',
      motsReconnus: 'الكلمات المتعرَّف عليها', viaSynonymes: 'المرادفات المستعملة', corrections: 'الأخطاء المصحَّحة',
      couverture: 'نسبة السؤال التي وُجدت',
      duree: 'مدة البحث على هذا الجهاز', exacte: 'سؤال متعرَّف عليه حرفيا',
      pasCa: 'ليس هذا ما تبحث عنه؟ انظر أيضا:', incertain: 'لست متأكدا من أنني فهمت سؤالك.',
      proposition: 'هل تقصد:', aucune: 'لم أجد أي بطاقة حول هذا الموضوع.',
      reformulez: 'جرّب كلمات أخرى، أو اطلب المساعدة من شخص: {contact}.',
      salutation: 'مرحبا! اطرح عليّ سؤالك.', remerciement: 'على الرحب والسعة! هل لديك سؤال آخر؟',
      aide: 'أستطيع الإجابة عن: {categories}. جرّب مثلا: «{exemple}»',
      simplifierIA: 'اشرح بطريقة أبسط (ذكاء اصطناعي محلي)', demanderIA: 'اسأل الذكاء الاصطناعي المحلي',
      iaEnCours: 'الذكاء الاصطناعي المحلي يكتب إجابة…',
      iaMention: 'كتبه الذكاء الاصطناعي المحلي انطلاقا من البطاقات. تحقق من المصدر.',
      iaFiche: 'اعتمادا على البطاقة:',
      iaEloignee: 'تنبيه: هذه الإجابة تبتعد عن البطاقة. اعتمد على البطاقة ومصدرها.',
      iaEchec: 'لم يُجب الذكاء الاصطناعي المحلي. إجابة البطاقات تبقى صالحة.',
      iaNeSaitPas: 'لم يجد الذكاء الاصطناعي المحلي الإجابة في البطاقات.',
      iaStats: 'أول كلمة بعد {premier} ث · المجموع {duree} ث · {vitesse} رمزا في الثانية',
      iaAncrage: '{ancrage}٪ من الكلمات مصدرها البطاقة', iaSansReponse: 'قُرئت {n} بطاقة في {duree} ث',
      iaCache: 'محسوبة من قبل: إجابة فورية',
      direct: 'إجابات محتملة', directAnnonce: '{n} إجابة محتملة',
      dicterLocal: 'أملِ سؤالك (يُحوَّل إلى نص على الشبكة المحلية، بدون إنترنت)', arreterDictee: 'أوقف وحوّل إلى نص',
      ecouteLocale: 'أنا أستمع… اضغط الميكروفون من جديد للإيقاف', transcription: 'جارٍ التحويل إلى نص…',
      voixEchec: 'لم أتمكن من تحويل التسجيل إلى نص. حاول من جديد أو اكتب سؤالك.',
      voixLocale: 'إملاء محلي', ressemblance: 'التشابه مع سؤال متوقَّع',
      donneesMasquees: 'حجبتُ معلومة شخصية ({types}). لا داعي لمشاركتها: لا أحتاج إليها.',
      types: { courriel: 'عنوان بريد إلكتروني', 'numéro': 'رقم', IBAN: 'رقم حساب بنكي' },
      confidentialite: 'أسئلتك تبقى على جهازك.', effacer: 'امسح المحادثة', vous: 'أنت'
    }
  };
  var LOCALES = { fr: 'fr-FR', en: 'en-GB', ar: 'ar' };
  var VOIX = { fr: 'fr', en: 'en', ar: 'ar' };

  /* ------------------------------------------------------------------ */
  /* État                                                                */
  /* ------------------------------------------------------------------ */

  var prefs = lirePrefs();
  var etat = {
    langue: T[prefs.langue] ? prefs.langue : (T[CONFIG.langue] ? CONFIG.langue : 'fr'),
    echelle: prefs.echelle || 1,
    contraste: !!prefs.contraste,
    moteur: null, base: null, ia: null, hub: null, voix: null, voixHub: null,
    pretMs: null, erreur: false,
    requeteIA: null, cacheIA: new Map(),
    mesures: { questions: 0, totalMs: 0, derniereMs: null, ia: [], iaCache: 0, prechauffageMs: null, direct: 0, voix: [] },
    lectureEnCours: null
  };

  function t(cle) { return T[etat.langue][cle] !== undefined ? T[etat.langue][cle] : T.fr[cle]; }
  function remplir(modele, valeurs) {
    return String(modele).replace(/\{(\w+)\}/g, function (_, k) { return valeurs[k] !== undefined ? valeurs[k] : ''; });
  }
  function lirePrefs() {
    try { return JSON.parse(localStorage.getItem('sesame-preferences') || '{}'); } catch (e) { return {}; }
  }
  function sauverPrefs() {
    try {
      localStorage.setItem('sesame-preferences', JSON.stringify({ langue: etat.langue, echelle: etat.echelle, contraste: etat.contraste }));
    } catch (e) { /* stockage indisponible : sans importance */ }
    annoncerPrefs();
  }
  // L'application hôte peut suivre ces réglages (langue, taille du texte, contraste) pour s'y accorder.
  function preferences() { return { langue: etat.langue, echelle: etat.echelle, contraste: etat.contraste }; }
  function annoncerPrefs() {
    try { window.dispatchEvent(new CustomEvent('sesame:preferences', { detail: preferences() })); } catch (e) { /* vieux navigateur */ }
  }
  // Réglage depuis l'application hôte : Sesame.regler({ langue: 'ar', echelle: 1.15, contraste: true }).
  function regler(p) {
    p = p || {};
    if (p.langue && T[p.langue]) etat.langue = p.langue;
    if (p.echelle) etat.echelle = Math.min(1.75, Math.max(0.85, +Number(p.echelle).toFixed(2)));
    if (p.contraste !== undefined) etat.contraste = !!p.contraste;
    sauverPrefs();
    appliquerAffichage();
    appliquerLangue();
  }
  function dansLangue(valeur, langue) {
    if (valeur == null) return { texte: '', repli: false };
    if (typeof valeur === 'string') return { texte: valeur, repli: false };
    if (valeur[langue]) return { texte: valeur[langue], repli: false };
    var cle = valeur.fr ? 'fr' : Object.keys(valeur)[0];
    return { texte: valeur[cle] || '', repli: langue !== cle };
  }
  function nombre(n, decimales) {
    return Number(n).toLocaleString(LOCALES[etat.langue], { maximumFractionDigits: decimales === undefined ? 1 : decimales });
  }
  function urlSure(url) {
    return typeof url === 'string' && (/^https?:\/\//i.test(url) || !/^[a-z][a-z0-9+.-]*:/i.test(url));
  }

  /* ------------------------------------------------------------------ */
  /* Construction de l'interface (Shadow DOM)                            */
  /* ------------------------------------------------------------------ */

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'texte') n.textContent = v;
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    [].concat(enfants || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  // Icône : une clé (« Sésame, ouvre-toi »).
  var ICONE = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' +
    '<circle cx="7.5" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2.5"/>' +
    '<path d="M12 12h10M18.5 12v3.5M21.5 12v2.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>' +
    '<circle cx="7.5" cy="12" r="1.7" fill="#f2b705"/></svg>';

  var hote = el('div', { id: 'sesame-hote' });
  var racine = hote.attachShadow({ mode: 'open' });
  var feuille = el('link', { rel: 'stylesheet', href: new URL('sesame.css', BASE).href });
  var conteneur = el('div', { class: 'sesame', style: 'visibility:hidden' });
  feuille.addEventListener('load', function () { conteneur.style.visibility = ''; });
  feuille.addEventListener('error', function () { conteneur.style.visibility = ''; });
  racine.appendChild(feuille);
  racine.appendChild(conteneur);

  var lanceur = el('button', { class: 'sesame-lanceur', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'sesame-panneau' });
  lanceur.innerHTML = ICONE;
  var lanceurTexte = el('span');
  lanceur.appendChild(lanceurTexte);

  var logo = el('span', { class: 'sesame-logo', 'aria-hidden': 'true' });
  logo.innerHTML = ICONE;
  var titre = el('h2', { id: 'sesame-titre', class: 'sesame-titre' });
  var etatPoint = el('span', { class: 'sesame-point', 'aria-hidden': 'true' });
  var etatTexte = el('span');
  var iaTexte = el('span', { class: 'sesame-ia-etat' });
  var etatLigne = el('p', { class: 'sesame-etat', role: 'status' }, [etatPoint, etatTexte, iaTexte]);
  var boutonFermer = el('button', { class: 'sesame-fermer', type: 'button' }, '×');

  var choixLangue = el('select', { class: 'sesame-langue' }, [
    el('option', { value: 'fr', lang: 'fr' }, 'Français'),
    el('option', { value: 'en', lang: 'en' }, 'English'),
    el('option', { value: 'ar', lang: 'ar' }, 'العربية')
  ]);
  var etiquetteLangue = el('label', { class: 'sesame-etiquette' }, [el('span', { class: 'sesame-invisible' }), choixLangue]);
  var boutonMoins = el('button', { type: 'button', class: 'sesame-outil' }, 'A−');
  var boutonPlus = el('button', { type: 'button', class: 'sesame-outil' }, 'A+');
  var boutonContraste = el('button', { type: 'button', class: 'sesame-outil', 'aria-pressed': 'false' });
  var boutonMesures = el('button', { type: 'button', class: 'sesame-outil', 'aria-expanded': 'false' });
  var barreOutils = el('div', { class: 'sesame-outils', role: 'toolbar' },
    [etiquetteLangue, boutonMoins, boutonPlus, boutonContraste, boutonMesures]);

  var fil = el('div', { class: 'sesame-fil', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions', tabindex: '0' });
  var zoneSuggestions = el('div', { class: 'sesame-suggestions' });

  var champ = el('input', { id: 'sesame-question', class: 'sesame-champ', type: 'text', autocomplete: 'off', enterkeyhint: 'send', maxlength: '300' });
  var etiquetteChamp = el('label', { class: 'sesame-invisible', for: 'sesame-question' });
  var boutonMicro = el('button', { type: 'button', class: 'sesame-micro', hidden: true });
  boutonMicro.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z"/></svg>';
  var boutonEnvoyer = el('button', { type: 'submit', class: 'sesame-envoyer' });
  var formulaire = el('form', { class: 'sesame-saisie' }, [etiquetteChamp, champ, boutonMicro, boutonEnvoyer]);
  var directTitre = el('p', { class: 'sesame-direct-titre' });
  var directListe = el('ul', { class: 'sesame-direct-liste' });
  var zoneDirect = el('div', { class: 'sesame-direct', hidden: true }, [directTitre, directListe]);
  var annonceDirect = el('span', { class: 'sesame-invisible', 'aria-live': 'polite' });

  var texteConfidentialite = el('span');
  var boutonEffacer = el('button', { type: 'button', class: 'sesame-lien' });
  var piedConfidentialite = el('p', { class: 'sesame-pied' }, [texteConfidentialite, ' ', boutonEffacer]);

  var panneauMesures = el('section', { class: 'sesame-mesures', hidden: true, lang: 'fr', dir: 'ltr', 'aria-label': 'Mesures de frugalité' });

  var panneau = el('section', { id: 'sesame-panneau', class: 'sesame-panneau', role: 'dialog', 'aria-labelledby': 'sesame-titre', hidden: true }, [
    el('header', { class: 'sesame-entete' }, [
      el('div', { class: 'sesame-identite' }, [logo, el('div', {}, [titre, etatLigne])]),
      boutonFermer
    ]),
    barreOutils, fil, zoneSuggestions, zoneDirect, annonceDirect, formulaire, piedConfidentialite, panneauMesures
  ]);

  conteneur.appendChild(panneau);
  conteneur.appendChild(lanceur);

  function appliquerLangue() {
    var L = etat.langue;
    conteneur.setAttribute('lang', L);
    conteneur.setAttribute('dir', L === 'ar' ? 'rtl' : 'ltr');
    lanceur.setAttribute('aria-label', t('ouvrir'));
    lanceurTexte.textContent = t('lanceur');
    titre.textContent = CONFIG.nom === 'Sésame' ? t('lanceur') : CONFIG.nom;
    boutonFermer.setAttribute('aria-label', t('fermer'));
    barreOutils.setAttribute('aria-label', t('reglages'));
    etiquetteLangue.firstChild.textContent = t('langue');
    choixLangue.value = L;
    boutonMoins.setAttribute('aria-label', t('texteMoins'));
    boutonPlus.setAttribute('aria-label', t('textePlus'));
    boutonContraste.textContent = t('contraste');
    boutonMesures.textContent = t('mesures');
    etiquetteChamp.textContent = t('question');
    champ.setAttribute('placeholder', t('placeholder'));
    boutonEnvoyer.textContent = t('envoyer');
    texteConfidentialite.textContent = t('confidentialite');
    boutonEffacer.textContent = t('effacer');
    majMicro();
    majEtat();
    afficherSuggestions();
  }

  function appliquerAffichage() {
    conteneur.style.setProperty('--sesame-echelle', etat.echelle);
    conteneur.setAttribute('data-contraste', etat.contraste ? '1' : '0');
    boutonContraste.setAttribute('aria-pressed', etat.contraste ? 'true' : 'false');
  }

  /* ------------------------------------------------------------------ */
  /* Ouverture / fermeture                                               */
  /* ------------------------------------------------------------------ */

  function ouvrir() {
    panneau.hidden = false;
    lanceur.setAttribute('aria-expanded', 'true');
    conteneur.classList.add('sesame-ouvert');
    champ.focus();
    charger().then(function () {
      if (etat.ia) etat.ia.detecter().then(majHub);
      if (etat.voix) etat.voix.detecter().then(majVoix);
    });
  }
  function fermer() {
    panneau.hidden = true;
    lanceur.setAttribute('aria-expanded', 'false');
    conteneur.classList.remove('sesame-ouvert');
    arreterLecture();
    annulerIA();
    if (enregistrement) arreterEnregistrement(true);
    lanceur.focus();
  }
  lanceur.addEventListener('click', function () { panneau.hidden ? ouvrir() : fermer(); });
  boutonFermer.addEventListener('click', fermer);
  panneau.addEventListener('keydown', function (e) { if (e.key === 'Escape') fermer(); });

  /* ------------------------------------------------------------------ */
  /* Réglages                                                            */
  /* ------------------------------------------------------------------ */

  choixLangue.addEventListener('change', function () { etat.langue = choixLangue.value; sauverPrefs(); appliquerLangue(); });
  boutonMoins.addEventListener('click', function () { etat.echelle = Math.max(0.85, +(etat.echelle - 0.15).toFixed(2)); sauverPrefs(); appliquerAffichage(); });
  boutonPlus.addEventListener('click', function () { etat.echelle = Math.min(1.75, +(etat.echelle + 0.15).toFixed(2)); sauverPrefs(); appliquerAffichage(); });
  boutonContraste.addEventListener('click', function () { etat.contraste = !etat.contraste; sauverPrefs(); appliquerAffichage(); });
  boutonEffacer.addEventListener('click', function () { arreterLecture(); fil.textContent = ''; ajouterBot(texte(t('bienvenue'))); afficherSuggestions(); });
  boutonMesures.addEventListener('click', function () {
    var ouvrirMesures = panneauMesures.hidden;
    panneauMesures.hidden = !ouvrirMesures;
    boutonMesures.setAttribute('aria-expanded', ouvrirMesures ? 'true' : 'false');
    if (ouvrirMesures) afficherMesures();
  });

  /* ------------------------------------------------------------------ */
  /* État de connexion et IA locale                                      */
  /* ------------------------------------------------------------------ */

  function majEtat() {
    var enLigne = navigator.onLine;
    conteneur.setAttribute('data-en-ligne', enLigne ? '1' : '0');
    etatTexte.textContent = etat.erreur ? t('erreurChargement') : (enLigne ? t('enLigne') : t('horsLigne'));
    var ia = etat.hub ? t('iaDispo') : (etat.ia && etat.ia.statut() === 'demarrage' ? t('iaDemarrage') : '');
    iaTexte.textContent = (ia ? ' · ' + ia : '') + (etat.voixHub ? ' · ' + t('voixLocale') : '');
    majMicro();
  }
  var minuterieHub = null, essaisHub = 0;
  function majHub(hub) {
    var nouveau = hub && hub !== etat.hub;
    etat.hub = hub;
    majEtat();
    Array.prototype.forEach.call(fil.querySelectorAll('.sesame-bouton-ia'), function (b) { b.hidden = !hub; });
    if (nouveau && CONFIG.iaPrechauffage) {
      etat.ia.prechauffer(etat.langue).then(function (ms) { if (ms !== null) etat.mesures.prechauffageMs = ms; });
    }
    // Modèle en cours de téléchargement ou de chargement : on revérifie, de moins en moins souvent.
    clearTimeout(minuterieHub);
    if (!hub && etat.ia.statut() === 'demarrage') {
      minuterieHub = setTimeout(function () { etat.ia.detecter(true).then(majHub); }, essaisHub++ < 20 ? 3000 : 10000);
    } else {
      essaisHub = 0;
    }
  }
  function majVoix(hub) { etat.voixHub = hub; majEtat(); }
  window.addEventListener('online', function () {
    majEtat();
    if (etat.ia) etat.ia.detecter(true).then(majHub);
    if (etat.voix) etat.voix.detecter(true).then(majVoix);
  });
  window.addEventListener('offline', majEtat);

  /* ------------------------------------------------------------------ */
  /* Voix : lecture (hors ligne si une voix est installée) et dictée     */
  /* ------------------------------------------------------------------ */

  var synthese = window.speechSynthesis;
  var Reconnaissance = window.SpeechRecognition || window.webkitSpeechRecognition;

  function arreterLecture() {
    if (synthese) synthese.cancel();
    if (etat.lectureEnCours) { etat.lectureEnCours.textContent = t('ecouter'); etat.lectureEnCours = null; }
  }
  function lire(texteALire, bouton) {
    if (!synthese) return;
    var dejaCeBouton = etat.lectureEnCours === bouton;
    arreterLecture();
    if (dejaCeBouton) return;
    var langue = etat.langue;
    var enonce = new SpeechSynthesisUtterance(texteALire);
    enonce.lang = LOCALES[langue].slice(0, 2);
    var voix = synthese.getVoices().filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(VOIX[langue]) === 0; });
    if (voix.length) enonce.voice = voix.filter(function (v) { return v.localService; })[0] || voix[0];
    enonce.onend = enonce.onerror = function () { if (etat.lectureEnCours === bouton) arreterLecture(); };
    etat.lectureEnCours = bouton;
    bouton.textContent = t('arreter');
    synthese.speak(enonce);
  }

  function majMicro() {
    var local = !!etat.voixHub && !!(navigator.mediaDevices && window.MediaRecorder);
    if (!local && !Reconnaissance) { boutonMicro.hidden = true; return; }
    boutonMicro.hidden = false;
    var possible = local || navigator.onLine;
    boutonMicro.disabled = !possible;
    var etiquette = enregistrement ? t('arreterDictee') : (local ? t('dicterLocal') : (possible ? t('dicter') : t('dicterHorsLigne')));
    boutonMicro.setAttribute('aria-label', etiquette);
    boutonMicro.setAttribute('aria-pressed', enregistrement ? 'true' : 'false');
    boutonMicro.title = etiquette;
  }

  // Dictée locale : enregistrement (15 s max), conversion WAV 16 kHz, transcription par whisper-server.
  var enregistrement = null;
  async function demarrerEnregistrement() {
    var flux = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    var enreg = new MediaRecorder(flux);
    var morceaux = [];
    var abandon = false;
    enreg.ondataavailable = function (e) { if (e.data && e.data.size) morceaux.push(e.data); };
    enreg.onstop = async function () {
      flux.getTracks().forEach(function (piste) { piste.stop(); });
      boutonMicro.classList.remove('sesame-actif');
      champ.setAttribute('placeholder', abandon ? t('placeholder') : t('transcription'));
      majMicro();
      if (abandon || !morceaux.length) { champ.setAttribute('placeholder', t('placeholder')); return; }
      try {
        var r = await etat.voix.transcrire(new Blob(morceaux, { type: enreg.mimeType || 'audio/webm' }), etat.langue);
        etat.mesures.voix.push({ dureeMs: r.dureeMs, octets: r.octets });
        if (r.texte) { champ.value = r.texte; envoyer(); }
        else ajouterBot(texte(t('voixEchec')));
      } catch (e) {
        ajouterBot(texte(t('voixEchec')));
        etat.voix.detecter(true).then(majVoix);
      } finally {
        champ.setAttribute('placeholder', t('placeholder'));
      }
    };
    enreg.start();
    enregistrement = {
      arreter: function (annuler) { abandon = !!annuler; if (enreg.state !== 'inactive') enreg.stop(); },
      minuterie: setTimeout(function () { arreterEnregistrement(); }, 15000)
    };
    boutonMicro.classList.add('sesame-actif');
    champ.setAttribute('placeholder', t('ecouteLocale'));
    majMicro();
  }
  function arreterEnregistrement(annuler) {
    if (!enregistrement) return;
    clearTimeout(enregistrement.minuterie);
    var e = enregistrement;
    enregistrement = null;
    e.arreter(annuler);
    majMicro();
  }

  boutonMicro.addEventListener('click', function () {
    if (enregistrement) { arreterEnregistrement(); return; }
    if (etat.voixHub && navigator.mediaDevices && window.MediaRecorder) {
      demarrerEnregistrement().catch(function () { ajouterBot(texte(t('voixEchec'))); majMicro(); });
      return;
    }
    if (!Reconnaissance || !navigator.onLine) return;
    var r = new Reconnaissance();
    r.lang = { fr: 'fr-FR', en: 'en-US', ar: 'ar' }[etat.langue];
    r.interimResults = false;
    r.maxAlternatives = 1;
    champ.setAttribute('placeholder', t('ecoute'));
    boutonMicro.classList.add('sesame-actif');
    r.onresult = function (e) { champ.value = e.results[0][0].transcript; envoyer(); };
    r.onend = function () { boutonMicro.classList.remove('sesame-actif'); champ.setAttribute('placeholder', t('placeholder')); };
    r.onerror = r.onend;
    try { r.start(); } catch (e) { r.onend(); }
  });

  /* ------------------------------------------------------------------ */
  /* Fil de conversation                                                 */
  /* ------------------------------------------------------------------ */

  function texte(contenu) { return el('p', { class: 'sesame-texte' }, contenu); }
  function defilerEnBas() { fil.scrollTop = fil.scrollHeight; }

  function ajouterUtilisateur(contenu) {
    fil.appendChild(el('div', { class: 'sesame-msg sesame-msg-vous' }, [
      el('span', { class: 'sesame-invisible' }, t('vous') + ' : '), contenu
    ]));
    defilerEnBas();
  }
  function ajouterBot(noeud) {
    // Chaque message garde la langue du moment où il a été écrit.
    var bloc = el('div', { class: 'sesame-msg sesame-msg-bot', lang: etat.langue }, noeud);
    fil.appendChild(bloc);
    defilerEnBas();
    return bloc;
  }

  function afficherSuggestions() {
    zoneSuggestions.textContent = '';
    if (!etat.base) return;
    var s = etat.base.suggestions || {};
    var liste = s[etat.langue] || s.fr || [];
    if (!liste.length) return;
    zoneSuggestions.appendChild(el('p', { class: 'sesame-suggestions-titre' }, t('suggestions')));
    var ul = el('ul', { class: 'sesame-puces' });
    liste.forEach(function (q) {
      ul.appendChild(el('li', {}, el('button', { type: 'button', class: 'sesame-puce', onclick: function () { champ.value = q; envoyer(); } }, q)));
    });
    zoneSuggestions.appendChild(ul);
  }

  /* --- Carte de réponse --- */

  function carteFiche(fiche, options) {
    options = options || {};
    var L = etat.langue;
    var titreF = dansLangue(fiche.titre, L).texte;
    var rep = dansLangue(fiche.reponse, L);
    var det = dansLangue(fiche.details, L);
    var niveau = options.niveau || 'choisie';
    var carte = el('article', { class: 'sesame-carte sesame-carte-' + niveau });

    // Une réussite imaginée n'est jamais présentée comme une « réponse fiable » : son étiquette dit ce qu'elle est.
    carte.appendChild(el('p', { class: 'sesame-badge sesame-badge-' + (fiche.imagine ? 'moyenne' : niveau) },
      fiche.imagine ? t('badgeImagine') : t('confiance')[niveau]));
    carte.appendChild(el('h3', { class: 'sesame-carte-titre' }, titreF));
    var corps = el('p', { class: 'sesame-texte' }, rep.texte);
    if (rep.repli) corps.setAttribute('lang', 'fr');
    carte.appendChild(corps);
    if (rep.repli) carte.appendChild(el('p', { class: 'sesame-note' }, t('uniquementFr')));
    // Une fiche « imagine » n'est pas un fait : l'utilisateur doit le voir, quelle que soit la langue.
    if (fiche.imagine) carte.appendChild(el('p', { class: 'sesame-texte sesame-alerte' }, t('imagine')));
    if (det.texte) {
      carte.appendChild(el('details', { class: 'sesame-details' }, [
        el('summary', {}, t('enSavoirPlus')),
        el('p', det.repli ? { lang: 'fr' } : {}, det.texte)
      ]));
    }

    // Source vérifiable + date de mise à jour
    if (fiche.source) {
      var ligne = el('p', { class: 'sesame-source' }, [t('source') + ' : ']);
      if (urlSure(fiche.source.url)) {
        ligne.appendChild(el('a', { href: fiche.source.url, target: '_blank', rel: 'noopener' }, fiche.source.titre || fiche.source.url));
      } else {
        ligne.appendChild(document.createTextNode(fiche.source.titre || ''));
      }
      if (fiche.mise_a_jour) {
        var d = new Date(fiche.mise_a_jour);
        if (!isNaN(d)) ligne.appendChild(document.createTextNode(' · ' + t('majLe') + ' ' + d.toLocaleDateString(LOCALES[L], { day: 'numeric', month: 'long', year: 'numeric' })));
      }
      carte.appendChild(ligne);
    }

    // Actions : écouter, et l'IA locale là où elle apporte quelque chose.
    // Recherche hésitante (« À vérifier ») : elle lit les fiches proches et répond à la question.
    // Fiche sûre ou choisie : elle la redit plus simplement, sur demande.
    var actions = el('div', { class: 'sesame-actions' });
    if (synthese) {
      var bEcouter = el('button', { type: 'button', class: 'sesame-action' }, t('ecouter'));
      bEcouter.addEventListener('click', function () { lire(titreF + '. ' + rep.texte, bEcouter); });
      actions.appendChild(bEcouter);
    }
    var doute = niveau === 'moyenne' && !!options.extraits;
    actions.appendChild(boutonIA(carte, {
      mode: doute ? 'repondre' : 'simplifier',
      question: options.question || titreF,
      fiches: doute ? options.extraits : [fiche],
      principale: fiche,
      auto: !!options.resultat && (CONFIG.iaAuto === true || (doute && CONFIG.iaAuto === 'doute'))
    }));
    // Le guide agit dans l'application hôte : montrer la fiche à sa place (CONFIG.lienApplication), ou lancer
    // une action décrite par la fiche elle-même (« actions » : un événement que l'application écoute).
    var lien = typeof CONFIG.lienApplication === 'function' ? CONFIG.lienApplication(fiche, L) : null;
    if (lien && lien.texte) actions.appendChild(boutonApplication(lien.texte, lien.action));
    (fiche.actions || []).forEach(function (a) {
      actions.appendChild(boutonApplication(dansLangue(a.titre, L).texte, function () {
        window.dispatchEvent(new CustomEvent(a.evenement, { detail: a.detail }));
      }));
    });
    carte.appendChild(actions);

    // Transparence : pourquoi cette réponse ?
    if (options.resultat) carte.appendChild(blocPourquoi(options.resultat, options.note));

    if (options.autres && options.autres.length) {
      carte.appendChild(el('p', { class: 'sesame-note' }, t('pasCa')));
      carte.appendChild(listePropositions(options.autres));
    }
    return carte;
  }

  function blocPourquoi(resultat, note) {
    var ul = el('ul');
    if (note.exacte) ul.appendChild(el('li', {}, t('exacte')));
    if (note.mots && note.mots.length) ul.appendChild(el('li', {}, t('motsReconnus') + ' : ' + note.mots.join(', ')));
    if (note.synonymes && note.synonymes.length) ul.appendChild(el('li', {}, t('viaSynonymes') + ' : ' + note.synonymes.slice(0, 6).join(', ')));
    if (resultat.corrections.length) {
      ul.appendChild(el('li', {}, t('corrections') + ' : ' + resultat.corrections.map(function (c) { return c.de + ' → ' + c.vers; }).join(', ')));
    }
    ul.appendChild(el('li', {}, t('couverture') + ' : ' + Math.round(note.couverture * 100) + ' %'));
    if (note.ressemblance) ul.appendChild(el('li', {}, t('ressemblance') + ' : ' + Math.round(note.ressemblance * 100) + ' %'));
    ul.appendChild(el('li', {}, t('duree') + ' : ' + nombre(resultat.dureeMs, 2) + ' ms'));
    return el('details', { class: 'sesame-pourquoi' }, [el('summary', {}, t('pourquoi')), ul]);
  }

  function listePropositions(notes) {
    var ul = el('ul', { class: 'sesame-puces' });
    notes.forEach(function (n) {
      var titreF = dansLangue(n.fiche.titre, etat.langue).texte;
      ul.appendChild(el('li', {}, el('button', {
        type: 'button', class: 'sesame-puce',
        onclick: function () { ajouterUtilisateur(titreF); ajouterBot(carteFiche(n.fiche, { niveau: 'choisie' })); }
      }, titreF)));
    });
    return ul;
  }

  /* --- IA locale facultative --- */

  function annulerIA() {
    if (etat.requeteIA) { etat.requeteIA.abort(); etat.requeteIA = null; }
  }

  // Bouton qui agit dans l'application hôte : le guide se referme pour laisser voir le résultat.
  function boutonApplication(libelle, action) {
    var b = el('button', { type: 'button', class: 'sesame-action sesame-action-appli' }, libelle);
    b.addEventListener('click', function () { fermer(); try { action(); } catch (e) { console.error('[Sésame]', e); } });
    return b;
  }

  // Bouton d'appel à l'IA locale, caché tant qu'aucune IA n'est détectée.
  // demande : { mode: 'repondre' | 'simplifier', question, fiches, principale, auto }
  // « auto » : l'appel part sans clic si l'IA est prête.
  function boutonIA(carte, demande) {
    var b = el('button', { type: 'button', class: 'sesame-action sesame-bouton-ia', hidden: !etat.hub },
      t(demande.mode === 'repondre' ? 'demanderIA' : 'simplifierIA'));
    b.addEventListener('click', function () { demanderIA(b, carte, demande); });
    if (demande.auto && etat.hub) setTimeout(function () { b.click(); }, 0);
    return b;
  }

  async function demanderIA(bouton, carte, demande) {
    bouton.disabled = true;
    annulerIA();
    var controleur = new AbortController();
    etat.requeteIA = controleur;
    var L = etat.langue;
    var repondre = demande.mode === 'repondre';
    var note = el('p', { class: 'sesame-note' }, t('iaEnCours'));
    var corps = el('p', { class: 'sesame-texte sesame-flux' });
    var bloc = el('div', { class: 'sesame-ia', 'aria-busy': 'true' }, [note, corps]);
    carte.appendChild(bloc);
    defilerEnBas();
    // Pour répondre : les 3 fiches les plus proches, avec leurs détails ; l'IA désigne celle qui répond puis
    // ne lit que celle-là (voir iaStrategie). Pour simplifier : la réponse affichée, rien de plus.
    var choisies = demande.fiches.slice(0, repondre ? 3 : 1);
    var extraits = choisies.map(function (f) {
      var contenu = dansLangue(f.reponse, L).texte + (repondre ? ' ' + dansLangue(f.details, L).texte : '');
      return { titre: dansLangue(f.titre, L).texte, texte: contenu.trim() };
    });
    // Cache en mémoire (session) : la même demande n'est jamais recalculée.
    var cle = [etat.base.version, L, demande.mode, choisies.map(function (f) { return f.id; }).join(','),
      repondre ? window.SesameMoteur.decouper(demande.question).join(' ') : ''].join('|');
    var r = etat.cacheIA.get(cle);
    var depuisCache = !!r;
    try {
      if (!r) {
        r = await etat.ia.repondre(
          { mode: demande.mode, question: demande.question, extraits: extraits, langue: L, signal: controleur.signal },
          { surTexte: function (provisoire) { corps.textContent = provisoire; defilerEnBas(); } }
        );
        etat.cacheIA.set(cle, r);
        if (etat.cacheIA.size > 50) etat.cacheIA.delete(etat.cacheIA.keys().next().value);
        if (r.partage) { depuisCache = true; etat.mesures.iaCache++; }   // déjà rédigée pour un autre appareil
        else etat.mesures.ia.push({ dureeMs: r.dureeMs, premierJetonMs: r.premierJetonMs, jetons: r.jetons, jetonsParSeconde: r.jetonsParSeconde, modele: r.modele });
      } else {
        etat.mesures.iaCache++;
      }
      bloc.textContent = '';
      if (r.neSaitPas) {
        bloc.appendChild(el('p', { class: 'sesame-note' }, t('iaNeSaitPas')));
      } else {
        bloc.appendChild(el('p', { class: 'sesame-badge sesame-badge-ia' }, 'IA'));
        bloc.appendChild(el('p', { class: 'sesame-texte' }, r.texte));
        if (r.eloignee) bloc.appendChild(el('p', { class: 'sesame-texte sesame-alerte' }, t('iaEloignee')));
        // La fiche que le modèle dit avoir utilisée : un clic l'ouvre, avec sa source.
        var citee = repondre && r.cite !== null ? choisies[r.cite] : null;
        if (citee && citee !== demande.principale) {
          bloc.appendChild(el('p', { class: 'sesame-note' }, t('iaFiche')));
          bloc.appendChild(listePropositions([{ fiche: citee }]));
        }
        if ((citee || demande.principale || {}).imagine) bloc.appendChild(el('p', { class: 'sesame-texte sesame-alerte' }, t('imagine')));
        bloc.appendChild(el('p', { class: 'sesame-note' }, t('iaMention')));
        if (synthese) {
          var bEcouterIA = el('button', { type: 'button', class: 'sesame-action' }, t('ecouter'));
          bEcouterIA.addEventListener('click', function () { lire(r.texte, bEcouterIA); });
          bloc.appendChild(bEcouterIA);
        }
      }
      var mesure = depuisCache ? t('iaCache') : (r.neSaitPas
        ? remplir(t('iaSansReponse'), { n: r.essais || 1, duree: nombre(r.dureeMs / 1000, 1) })
        : remplir(t('iaStats'), {
          premier: r.premierJetonMs !== null ? nombre(r.premierJetonMs / 1000, 1) : '—',
          duree: nombre(r.dureeMs / 1000, 1),
          vitesse: r.jetonsParSeconde ? nombre(r.jetonsParSeconde, 1) : '—'
        }));
      if (!r.neSaitPas) mesure += ' · ' + remplir(t('iaAncrage'), { ancrage: Math.round(r.ancrage * 100) });
      bloc.appendChild(el('p', { class: 'sesame-meta' }, mesure));
    } catch (e) {
      if (controleur.signal.aborted && etat.requeteIA !== controleur) {
        bloc.remove();                // annulée : nouvelle question ou assistant fermé
        bouton.disabled = false;
        return;
      }
      bloc.textContent = '';
      bloc.appendChild(el('p', { class: 'sesame-note' }, t('iaEchec')));
      etat.ia.detecter(true).then(majHub);
    } finally {
      if (etat.requeteIA === controleur) etat.requeteIA = null;
      bloc.removeAttribute('aria-busy');
      defilerEnBas();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Question → réponse                                                  */
  /* ------------------------------------------------------------------ */

  formulaire.addEventListener('submit', function (e) { e.preventDefault(); envoyer(); });

  /* --- Réponses possibles pendant la frappe (recherche locale à chaque pause de 70 ms) --- */
  var minuterieDirect = null;
  champ.addEventListener('focus', function () { charger(); });
  champ.addEventListener('input', function () {
    clearTimeout(minuterieDirect);
    minuterieDirect = setTimeout(majDirect, 70);
  });
  champ.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' && !zoneDirect.hidden) {
      e.preventDefault();
      var premier = directListe.querySelector('button');
      if (premier) premier.focus();
    } else if (e.key === 'Escape' && !zoneDirect.hidden) {
      e.stopPropagation();
      cacherDirect();
    }
  });
  directListe.addEventListener('keydown', function (e) {
    var boutons = Array.prototype.slice.call(directListe.querySelectorAll('button'));
    var i = boutons.indexOf(racine.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); if (boutons[i + 1]) boutons[i + 1].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (boutons[i - 1] || champ).focus(); }
    else if (e.key === 'Escape') { e.stopPropagation(); cacherDirect(); champ.focus(); }
  });

  function majDirect() {
    var q = champ.value.trim();
    if (q.length < 3 || !etat.moteur) { cacherDirect(); return; }
    var r = etat.moteur.chercher(window.SesameMoteur.masquerDonneesPersonnelles(q).texte);
    if (r.type !== 'recherche' || !r.resultats.length || r.confiance === 'aucune') { cacherDirect(); return; }
    etat.mesures.direct++;
    directListe.textContent = '';
    r.resultats.forEach(function (n) {
      var titreF = dansLangue(n.fiche.titre, etat.langue).texte;
      directListe.appendChild(el('li', {}, el('button', {
        type: 'button', class: 'sesame-direct-choix',
        onclick: function () { choisirDirect(n.fiche, titreF); }
      }, titreF)));
    });
    directTitre.textContent = t('direct');
    zoneDirect.hidden = false;
    var annonce = remplir(t('directAnnonce'), { n: r.resultats.length });
    if (annonceDirect.textContent !== annonce) annonceDirect.textContent = annonce;
  }
  function cacherDirect() {
    clearTimeout(minuterieDirect);
    zoneDirect.hidden = true;
    directListe.textContent = '';
  }
  function choisirDirect(fiche, titreF) {
    cacherDirect();
    champ.value = '';
    zoneSuggestions.textContent = '';
    annulerIA();
    ajouterUtilisateur(titreF);
    ajouterBot(carteFiche(fiche, { niveau: 'choisie' }));
    champ.focus();
  }

  async function envoyer() {
    var brut = champ.value.trim();
    if (!brut) return;
    champ.value = '';
    zoneSuggestions.textContent = '';
    cacherDirect();
    annulerIA();

    // 1. Masquer les données personnelles AVANT tout traitement.
    var masque = window.SesameMoteur.masquerDonneesPersonnelles(brut);
    ajouterUtilisateur(masque.texte);
    if (masque.types.length) {
      var noms = masque.types.map(function (ty) { return t('types')[ty] || ty; }).join(', ');
      ajouterBot(el('p', { class: 'sesame-texte sesame-alerte' }, remplir(t('donneesMasquees'), { types: noms })));
    }
    if (!etat.moteur) await charger();
    if (!etat.moteur) { ajouterBot(texte(t('erreurChargement'))); return; }

    // 2. Recherche locale.
    var r = etat.moteur.chercher(masque.texte);
    etat.mesures.questions++;
    etat.mesures.totalMs += r.dureeMs;
    etat.mesures.derniereMs = r.dureeMs;

    // 3. Réponse adaptée au niveau de confiance.
    if (r.type === 'salutation') { ajouterBot(texte(t('salutation'))); afficherSuggestions(); return; }
    if (r.type === 'remerciement') { ajouterBot(texte(t('remerciement'))); return; }
    if (r.type === 'aide') { ajouterBot(texte(texteAide())); afficherSuggestions(); return; }

    var contact = dansLangue(CONFIG.contact, etat.langue).texte;
    var premier = r.resultats[0];
    if (r.confiance === 'haute' || r.confiance === 'moyenne') {
      ajouterBot(carteFiche(premier.fiche, {
        niveau: r.confiance, resultat: r, note: premier, question: masque.texte,
        extraits: r.resultats.map(function (n) { return n.fiche; }),
        autres: r.confiance === 'moyenne' ? r.resultats.slice(1) : []
      }));
    } else if (r.confiance === 'faible') {
      var incertaine = el('article', { class: 'sesame-carte sesame-carte-faible' }, [
        el('p', { class: 'sesame-badge sesame-badge-faible' }, t('confiance').faible),
        texte(t('incertain')),
        el('p', { class: 'sesame-note' }, t('proposition')),
        listePropositions(r.resultats),
        el('p', { class: 'sesame-note' }, remplir(t('reformulez'), { contact: contact }))
      ]);
      // C'est ici que l'IA locale est la plus utile : elle lit les fiches proches et tente une réponse.
      incertaine.appendChild(el('div', { class: 'sesame-actions' }, boutonIA(incertaine, {
        mode: 'repondre', question: masque.texte,
        fiches: r.resultats.map(function (n) { return n.fiche; }),
        auto: CONFIG.iaAuto !== false
      })));
      ajouterBot(incertaine);
    } else {
      // Hors sujet : le guide ne brode pas. Il dit sur quoi il sait répondre, propose des questions, puis une personne.
      ajouterBot(el('article', { class: 'sesame-carte sesame-carte-faible' }, [
        texte(t('aucune')),
        texte(texteAide()),
        el('p', { class: 'sesame-note' }, remplir(t('reformulez'), { contact: contact }))
      ]));
      afficherSuggestions();
    }
  }

  function texteAide() {
    var cats = [];
    etat.base.fiches.forEach(function (f) {
      var c = dansLangue(f.categorie, etat.langue).texte;
      if (c && cats.indexOf(c) < 0) cats.push(c);
    });
    var s = etat.base.suggestions || {};
    var ex = (s[etat.langue] || s.fr || [''])[0];
    return remplir(t('aide'), { categories: cats.join(', '), exemple: ex });
  }

  /* ------------------------------------------------------------------ */
  /* Mesures (frugalité) — lues dans l'appareil et le service worker     */
  /* ------------------------------------------------------------------ */

  function demanderMesuresSW() {
    return new Promise(function (ok) {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (!sw) return ok(null);
      var canal = new MessageChannel();
      var minuterie = setTimeout(function () { ok(null); }, 1500);
      canal.port1.onmessage = function (e) { clearTimeout(minuterie); ok(e.data); };
      sw.postMessage({ type: 'mesures' }, [canal.port2]);
    });
  }

  function ko(octets) { return nombre(octets / 1024, 1) + ' Ko'; }

  async function afficherMesures() {
    panneauMesures.textContent = '';
    panneauMesures.appendChild(el('h3', {}, 'Mesures de frugalité'));
    var dl = el('dl');
    function ligne(terme, valeur) { dl.appendChild(el('dt', {}, terme)); dl.appendChild(el('dd', {}, valeur)); }

    var m = etat.mesures;
    ligne('Assistant prêt en', etat.pretMs !== null ? nombre(etat.pretMs, 0) + ' ms (fiches + index, chargés après l’application)' : 'pas encore chargé (chargement différé)');
    if (etat.moteur) ligne('Base de connaissances', etat.moteur.stats.fiches + ' fiches · ' + etat.moteur.stats.vocabulaire + ' racines · index construit en ' + nombre(etat.moteur.stats.constructionMs, 1) + ' ms');
    ligne('Recherche locale', m.questions ? m.questions + ' question(s) · moyenne ' + nombre(m.totalMs / m.questions, 2) + ' ms · dernière ' + nombre(m.derniereMs, 2) + ' ms' : 'aucune question pour l’instant');
    ligne('Réponses pendant la frappe', m.direct + ' mise(s) à jour, calculées sur l’appareil');

    var sw = await demanderMesuresSW();
    if (sw) {
      var res = sw.compteurs.reseau, cac = sw.compteurs.cache;
      var total = res.octets + cac.octets;
      ligne('Réseau (depuis l’installation)', ko(res.octets) + ' téléchargés en ' + res.requetes + ' requête(s)');
      ligne('Servi par le cache de l’appareil', ko(cac.octets) + ' en ' + cac.requetes + ' requête(s)' + (total ? ' · ' + Math.round(100 * cac.octets / total) + ' % du trafic évité' : ''));
      ligne('Application en cache', ko(sw.tailleApp.octets) + ' (' + sw.tailleApp.fichiers + ' fichiers, version ' + sw.version + ')');
    } else {
      ligne('Service worker', 'pas encore actif sur cette page (rechargez une fois)');
    }
    if (navigator.storage && navigator.storage.estimate) {
      try { var est = await navigator.storage.estimate(); ligne('Stockage utilisé par le navigateur', ko(est.usage || 0)); } catch (e) { /* ignoré */ }
    }
    if (performance.memory) ligne('Mémoire JavaScript de la page', nombre(performance.memory.usedJSHeapSize / 1048576, 1) + ' Mo (Chrome)');
    var dernierIA = m.ia[m.ia.length - 1];
    var infosIA = [];
    if (m.prechauffageMs !== null) infosIA.push('préchauffage ' + nombre(m.prechauffageMs / 1000, 1) + ' s');
    if (dernierIA) {
      if (dernierIA.premierJetonMs !== null) infosIA.push('1er mot en ' + nombre(dernierIA.premierJetonMs / 1000, 2) + ' s');
      infosIA.push('réponse complète en ' + nombre(dernierIA.dureeMs / 1000, 1) + ' s');
      if (dernierIA.jetonsParSeconde) infosIA.push(nombre(dernierIA.jetonsParSeconde, 1) + ' jetons/s');
    }
    if (m.iaCache) infosIA.push(m.iaCache + ' réponse(s) servie(s) par le cache');
    ligne('IA locale', etat.hub ? etat.hub + (infosIA.length ? ' · ' + infosIA.join(' · ') : '') : 'non détectée (les fiches suffisent)');
    var derniereVoix = m.voix[m.voix.length - 1];
    ligne('Dictée locale', etat.voixHub ? etat.voixHub + (derniereVoix ? ' · dernière transcription ' + nombre(derniereVoix.dureeMs / 1000, 1) + ' s (' + ko(derniereVoix.octets) + ' envoyés)' : '') : 'non détectée');
    var env = [];
    if (navigator.hardwareConcurrency) env.push(navigator.hardwareConcurrency + ' cœurs');
    if (navigator.deviceMemory) env.push('≈ ' + navigator.deviceMemory + ' Go de RAM');
    if (navigator.connection && navigator.connection.effectiveType) env.push('réseau ' + navigator.connection.effectiveType);
    env.push(navigator.onLine ? 'en ligne' : 'hors ligne');
    ligne('Appareil', env.join(' · '));
    panneauMesures.appendChild(dl);

    var bActualiser = el('button', { type: 'button', class: 'sesame-action', onclick: afficherMesures }, 'Actualiser');
    var bExporter = el('button', { type: 'button', class: 'sesame-action' }, 'Exporter (JSON)');
    bExporter.addEventListener('click', function () {
      var donnees = {
        date: new Date().toISOString(), userAgent: navigator.userAgent, enLigne: navigator.onLine,
        pretMs: etat.pretMs, moteur: etat.moteur && etat.moteur.stats, recherche: m,
        serviceWorker: sw, memoireJsOctets: performance.memory ? performance.memory.usedJSHeapSize : null,
        coeurs: navigator.hardwareConcurrency || null, ramGo: navigator.deviceMemory || null
      };
      var lien = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' })), download: 'mesures-sesame.json' });
      racine.appendChild(lien); lien.click(); lien.remove();
    });
    var bZero = el('button', { type: 'button', class: 'sesame-action' }, 'Remettre les compteurs à zéro');
    bZero.addEventListener('click', function () {
      etat.mesures = { questions: 0, totalMs: 0, derniereMs: null, ia: [], iaCache: 0, prechauffageMs: null, direct: 0, voix: [] };
      var c = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (c) c.postMessage({ type: 'reinitialiser-mesures' });
      setTimeout(afficherMesures, 300);
    });
    panneauMesures.appendChild(el('div', { class: 'sesame-actions' }, [bActualiser, bExporter, bZero]));
  }

  /* ------------------------------------------------------------------ */
  /* Démarrage                                                           */
  /* ------------------------------------------------------------------ */

  function chargerScript(nom) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = new URL(nom, BASE).href;
      s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }

  function enregistrerServiceWorker() {
    if (!CONFIG.serviceWorker || !('serviceWorker' in navigator)) return;
    var url = new URL(CONFIG.serviceWorker, location.href);
    url.searchParams.set('revalidation', String(CONFIG.revalidationMinutes));
    navigator.serviceWorker.register(url.href).catch(function (e) {
      console.warn('[Sésame] Service worker non enregistré :', e.message);
    });
  }

  // Chargement du moteur et des fiches : une seule fois, à la demande ou quand le navigateur est inactif.
  var promesseChargement = null;
  function charger() {
    if (promesseChargement) return promesseChargement;
    promesseChargement = (async function () {
      var t0 = performance.now();
      try {
        if (!window.SesameMoteur) await chargerScript('moteur.js');
        var reponses = await Promise.all([fetch(CONFIG.baseConnaissances), fetch(CONFIG.synonymes).catch(function () { return null; })]);
        if (!reponses[0].ok) throw new Error('HTTP ' + reponses[0].status);
        etat.base = await reponses[0].json();
        var syn = reponses[1] && reponses[1].ok ? await reponses[1].json() : null;
        etat.moteur = window.SesameMoteur.creer(etat.base, syn);
        etat.pretMs = performance.now() - t0;
        etat.erreur = false;
        afficherSuggestions();
        if (champ.value.trim()) majDirect();
      } catch (e) {
        console.error('[Sésame]', e);
        etat.erreur = true;
        promesseChargement = null; // nouvel essai possible plus tard
        majEtat();
        return;
      }
      var besoinServices = (CONFIG.hubsIA && CONFIG.hubsIA.length) || (CONFIG.hubsVoix && CONFIG.hubsVoix.length);
      if (besoinServices && !window.SesameIA) {
        try { await chargerScript('ia-locale.js'); } catch (e) { return; }
      }
      if (CONFIG.hubsIA && CONFIG.hubsIA.length) {
        etat.ia = window.SesameIA.creer({ hubs: CONFIG.hubsIA, strategie: CONFIG.iaStrategie });
        etat.ia.detecter(true).then(majHub);
      }
      if (CONFIG.hubsVoix && CONFIG.hubsVoix.length) {
        etat.voix = window.SesameIA.creerVoix({ hubs: CONFIG.hubsVoix });
        etat.voix.detecter(true).then(majVoix);
      }
    })();
    return promesseChargement;
  }

  function quandInactif(fn) {
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 3000 });
    else setTimeout(fn, 1200);
  }

  function demarrer() {
    document.body.appendChild(hote);
    appliquerAffichage();
    appliquerLangue();
    annoncerPrefs();
    ajouterBot(texte(t('bienvenue')));
    // L'application hôte passe d'abord : service worker et fiches après son chargement.
    var lancer = function () {
      enregistrerServiceWorker();
      if (CONFIG.chargementDiffere) quandInactif(charger); else charger();
    };
    if (document.readyState === 'complete') lancer();
    else window.addEventListener('load', lancer, { once: true });
    if (CONFIG.ouvertAuDemarrage) ouvrir();
  }

  // API minimale pour l'application hôte (ex. bouton « Aide » qui ouvre l'assistant).
  window.Sesame = {
    ouvrir: ouvrir,
    fermer: fermer,
    poser: function (q) { ouvrir(); champ.value = q; envoyer(); },
    regler: regler,
    preferences: preferences,
    config: CONFIG
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
