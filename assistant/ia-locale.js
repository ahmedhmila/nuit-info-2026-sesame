/*
 * Sésame — services locaux FACULTATIFS (sur un ordinateur du réseau local) :
 *
 *  1. IA locale (llama.cpp, llama-server), appelée seulement quand elle apporte quelque chose :
 *       - « repondre »   : la recherche hésite entre plusieurs fiches → le modèle désigne d'abord celle qui
 *                          répond (un seul chiffre, 0 = aucune), puis ne lit que celle-là pour rédiger.
 *                          Il ne rédige jamais à partir de trois fiches d'un coup, et la fiche utilisée
 *                          est connue avec certitude ;
 *       - « simplifier » : la fiche est la bonne → le modèle la redit avec des mots plus simples.
 *     Réponse en STREAMING, préchauffage, consigne réutilisée par le serveur (cache_prompt), contexte
 *     compact, annulation, et un garde-fou : la part des mots de la réponse qui viennent de la fiche.
 *  2. Dictée vocale (whisper.cpp, whisper-server) : l'audio est converti en WAV
 *     16 kHz dans le navigateur puis transcrit sur le réseau local, sans Internet.
 *
 * Si ces serveurs sont absents, lents ou en panne, Sésame continue sans eux.
 * Ils ne reçoivent que la question (déjà masquée), les extraits de fiches ou l'audio.
 */
(function (racineGlobale) {
  'use strict';

  // Consigne commune aux deux tâches : toujours le même début de message, que le serveur garde en cache.
  // Consignes mises au point avec Granite 4.0 H 1B : une seule fiche par appel, vouvoiement explicite.
  var CONSIGNES = {
    fr: "Tu es Sésame, l'assistant de l'application. Tu écris en français très simple : phrases courtes, mots " +
        "courants, 3 phrases au maximum. Tu vouvoies toujours la personne (« vous », jamais « tu »). Tu utilises " +
        "UNIQUEMENT l'extrait fourni. Si l'extrait ne répond pas à la question, tu réponds exactement : " +
        "« Je ne sais pas. » Tu n'inventes rien et tu ne demandes jamais d'informations personnelles.",
    en: "You are Sésame, the app's assistant. You write in very plain English: short sentences, common words, " +
        "at most 3 sentences. You use ONLY the excerpt provided. If the excerpt does not answer the question, you " +
        "reply exactly: \"I don't know.\" You never make anything up and never ask for personal information.",
    ar: "أنت سمسم، مساعد التطبيق. تكتب بعربية فصحى بسيطة جدا: جمل قصيرة، كلمات شائعة، ثلاث جمل على الأكثر. " +
        "تستعمل فقط المقتطف المقدَّم. إذا كان المقتطف لا يجيب عن السؤال، تجيب بالضبط: «لا أعرف.» " +
        "لا تختلق شيئا ولا تطلب أبدا معلومات شخصية."
  };
  var TACHES = {
    fr: {
      repondre: "Réponds à la question avec cet extrait.",
      simplifier: "Explique cet extrait avec des mots plus simples, pour une personne qui lit difficilement. " +
                  "Garde tous les faits et les noms exacts des boutons et des menus."
    },
    en: {
      repondre: "Answer the question with this excerpt.",
      simplifier: "Explain this excerpt in simpler words, for someone who reads with difficulty. " +
                  "Keep every fact and the exact names of buttons and menus."
    },
    ar: {
      repondre: "أجب عن السؤال اعتمادا على هذا المقتطف.",
      simplifier: "اشرح هذا المقتطف بكلمات أبسط، لشخص يقرأ بصعوبة. احتفظ بكل الوقائع وبالأسماء الدقيقة للأزرار والقوائم."
    }
  };
  // Stratégie « choisir » : le modèle désigne d'abord l'extrait à lire, par un seul chiffre.
  var CHOIX = {
    fr: ["Tu choisis l'extrait qui répond à la question d'une personne. Tu réponds par un seul chiffre : le numéro " +
         "de l'extrait, ou 0 si aucun extrait ne répond à la question.", "Numéro de l'extrait qui répond (0 si aucun) :"],
    en: ["You pick the excerpt that answers a person's question. You reply with a single digit: the number of the " +
         "excerpt, or 0 if no excerpt answers the question.", "Number of the excerpt that answers (0 if none):"],
    ar: ["تختار المقتطف الذي يجيب عن سؤال شخص. تجيب برقم واحد فقط: رقم المقتطف، أو 0 إذا لم يُجب أي مقتطف عن السؤال.",
         "رقم المقتطف الذي يجيب (0 إذا لم يوجد):"]
  };
  // Un refus, c'est « Je ne sais pas » en tête de réponse, ou une première phrase qui dit que l'extrait ne
  // répond pas : les modèles plus gros refusent souvent avec leurs propres mots (« L'extrait ne parle pas de… »).
  var REFUS = /^[\s«»"'“”‘’.,:;!?()-]*(je ne sais pas|i don.?t know|لا [أا]عرف|لا [أا]علم|لا [أا]دري)/i;
  var REFUS_LIBRE = new RegExp(
    "^\\W*(d[ée]sol[ée]|malheureusement|sorry|unfortunately)" +
    "|(extrait|fiche|texte|passage|document)[^.!?]{0,60}(\\bne\\s|\\bn['’])\\s*(parle|r[ée]pond|contient|mentionne|donne|" +
    "fournit|permet|traite|concerne|pr[ée]cise|aborde|dit|indique|explique|couvre|[ée]voque)" +
    "|\\bje (ne\\s|n['’])\\s*(peux|suis|trouve|dispose|vois|ai)\\b[^.!?]{0,40}\\b(pas|aucun)" +
    "|\\b(aucune|pas d['’])\\s*(information|indication|r[ée]ponse|mention)" +
    "|ne (figure|se trouve) pas dans" +
    "|(excerpt|text|passage) (does not|doesn.?t|do not)|\\bi (cannot|can.?t|am unable)|\\bno information", 'i');
  function estRefus(texte) {
    if (!texte || REFUS.test(texte)) return true;
    return REFUS_LIBRE.test((texte.match(/^[^.!?\n]*/) || [''])[0]);     // première phrase seulement
  }
  var DOUTE_FINAL = /\s*(je ne sais pas|i don.?t know)[^.!?]*[.!?]?\s*$/i;   // phrase de doute ajoutée après une vraie réponse
  // Défauts courants des petits modèles, corrigés sans nouvel appel : une première ligne qui annonce la
  // réponse au lieu de la donner (« Voici une explication simple… : »), et une fin coupée en pleine phrase.
  var ANNONCE = /^(voici|sésame|bonjour|je vais|vous êtes|extrait|here is|sure)[^\n]*:\s*\n+/i;
  function soigner(texte, coupee) {
    var t = texte.replace(ANNONCE, '');
    if (coupee) t = t.replace(/[^.!?\n]*$/, '');     // on garde jusqu'à la dernière phrase complète
    t = t.replace(DOUTE_FINAL, '').trim();
    return t || texte;
  }
  var MAX_EXTRAITS = 3;          // au plus 3 fiches essayées, l'une après l'autre
  var MAX_CARACTERES_EXTRAIT = 500;
  var SEUIL_ANCRAGE = 0.5;       // en dessous, la réponse est signalée comme éloignée de la fiche

  // Mots de 4 lettres et plus, sans accents, réduits à leurs 5 premières lettres (« activez » = « activer »).
  var MOTS_COURANTS = new Set(('pour dans avec vous votre cette sont plus puis ensuite aussi alors mais comme tout ' +
    'tous toute toutes faire faites etre avoir avez peut pouvez devez faut bien tres sans sous chez leur leurs elle ' +
    'elles nous cela donc quand aller allez voici voila comment extrait your with that this have from they then ' +
    'will must into when what').split(/\s+/).map(function (m) { return m.slice(0, 5); }));
  function motsCles(texte) {
    var M = racineGlobale.SesameMoteur;     // mêmes mots et mêmes racines que la recherche : l'arabe est traité comme le français
    if (M) {
      return M.decouper(texte)
        .filter(function (m) { return m.length >= (/^[a-z0-9]+$/.test(m) ? 4 : 3) && !MOTS_COURANTS.has(m.slice(0, 5)); })
        .map(M.raciner);
    }
    return (String(texte).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]{4,}/gu) || [])
      .map(function (m) { return m.slice(0, 5); })
      .filter(function (m) { return !MOTS_COURANTS.has(m); });
  }
  // Garde-fou : part des mots de la réponse présents dans la fiche ou la question (1 = tout vient de la fiche).
  function ancrage(reponse, sources) {
    var connus = new Set(motsCles(sources));
    var mots = motsCles(reponse);
    if (!mots.length) return 1;
    return mots.filter(function (m) { return connus.has(m); }).length / mots.length;
  }

  // Minuterie d'abandon, reliée à un éventuel signal d'annulation externe.
  function minuterie(ms, signalExterne) {
    var controleur = new AbortController();
    var id = setTimeout(function () { controleur.abort(); }, ms);
    if (signalExterne) {
      if (signalExterne.aborted) controleur.abort();
      else signalExterne.addEventListener('abort', function () { controleur.abort(); });
    }
    return { signal: controleur.signal, fin: function () { clearTimeout(id); } };
  }

  // Retire un éventuel raisonnement entre balises <think>, même inachevé.
  function nettoyer(texte) { return texte.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim(); }

  function sansBarre(url) { return String(url).replace(/\/+$/, ''); }

  /* ------------------------------------------------------------------ */
  /* 1. IA locale (llama-server, API compatible OpenAI)                  */
  /* ------------------------------------------------------------------ */

  function creer(options) {
    options = options || {};
    var hubs = (options.hubs || []).map(sansBarre);
    var hubActif = null;
    var statut = 'absent';     // 'pret' | 'demarrage' (modèle en cours de chargement) | 'absent'
    var strategie = options.strategie === 'une-par-une' ? 'une-par-une' : 'choisir';
    var derniereDetection = 0;
    var prechauffes = {};

    // llama-server répond 200 sur /health quand le modèle est chargé, 503 pendant son chargement.
    async function detecter(force) {
      if (!force && Date.now() - derniereDetection < 30000) return hubActif;
      derniereDetection = Date.now();
      hubActif = null;
      statut = 'absent';
      for (var i = 0; i < hubs.length; i++) {
        var m = minuterie(options.delaiDetectionMs || 1500);
        try {
          var r = await fetch(hubs[i] + '/health', { signal: m.signal, cache: 'no-store' });
          if (r.ok) { hubActif = hubs[i]; statut = 'pret'; break; }
          if (r.status === 503) { statut = 'demarrage'; break; }
        } catch (e) { /* hub injoignable : on essaie le suivant */ }
        finally { m.fin(); }
      }
      return hubActif;
    }

    function contexte(extrait) {
      return extrait.titre + ' : ' + String(extrait.texte).slice(0, MAX_CARACTERES_EXTRAIT);
    }

    function messages(langue, mode, extrait, question) {
      return [
        { role: 'system', content: CONSIGNES[langue] },   // préfixe identique à chaque fois : réutilisé par le serveur
        { role: 'user', content: 'Extrait : ' + contexte(extrait) + '\n\n' +
            (mode === 'repondre' ? 'Question : ' + question + '\n' : '') + TACHES[langue][mode] }
      ];
    }

    // Préchauffage : une toute petite requête charge les poids utiles (mmap) et met
    // la consigne en cache côté serveur ; la première vraie réponse arrive plus vite.
    async function prechauffer(langue) {
      langue = CONSIGNES[langue] ? langue : 'fr';
      if (!hubActif || prechauffes[hubActif + '|' + langue]) return null;
      prechauffes[hubActif + '|' + langue] = true;
      var m = minuterie(120000);
      var t0 = performance.now();
      try {
        await fetch(hubActif + '/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: m.signal,
          body: JSON.stringify({ messages: [{ role: 'system', content: CONSIGNES[langue] }, { role: 'user', content: '.' }],
            max_tokens: 1, temperature: 0, stream: false, cache_prompt: true })
        });
        return performance.now() - t0;
      } catch (e) { return null; }
      finally { m.fin(); }
    }

    // params : { mode: 'repondre' | 'simplifier', question, extraits: [{ titre, texte }], langue, signal }
    // rappels : { surTexte(texteProvisoire) } appelé à chaque nouveau morceau.
    // « repondre » désigne la fiche qui répond puis la lit (ou les essaie une par une) ; le résultat
    // indique laquelle (cite). « simplifier » ne lit que la première.
    async function repondre(params, rappels) {
      if (!hubActif) throw new Error('Aucune IA locale détectée');
      rappels = rappels || {};
      var langue = CONSIGNES[params.langue] ? params.langue : 'fr';
      var mode = params.mode === 'repondre' ? 'repondre' : 'simplifier';
      var extraits = params.extraits.slice(0, mode === 'repondre' ? MAX_EXTRAITS : 1);
      var m = minuterie(options.delaiReponseMs || 90000, params.signal);
      var t0 = performance.now();
      var partage = true, r = null, premiere = 0, lues = extraits.length;
      if (!extraits.length) throw new Error('Aucun extrait');
      try {
        // Stratégie « choisir » (par défaut) : le modèle désigne d'abord la fiche à lire, ou aucune, puis ne lit
        // que celle-là. Avec « une-par-une », il les lit dans l'ordre de la recherche. Mesuré sur trois tailles
        // de modèle (tests/comparer_modeles.py) : « choisir » répond moins souvent avec une mauvaise fiche.
        if (mode === 'repondre' && strategie === 'choisir' && extraits.length > 1) {
          var choix = await choisir(langue, extraits, params.question, m.signal, t0);
          partage = choix.partage;
          if (!choix.rang) {
            return { texte: '', neSaitPas: true, cite: null, ancrage: 1, eloignee: false, partage: partage, essais: lues,
              dureeMs: performance.now() - t0, premierJetonMs: null, jetons: null, jetonsParSeconde: null, modele: choix.modele };
          }
          premiere = choix.rang - 1;
          extraits = [extraits[premiere]];
        }
        for (var i = 0; i < extraits.length; i++) {
          r = await lire(langue, mode, extraits[i], params.question, m.signal, t0, rappels.surTexte);
          partage = partage && r.partage;
          r.cite = r.neSaitPas ? null : premiere + i;
          if (!r.neSaitPas) break;
        }
        r.partage = partage;                   // rien n'a été recalculé : tout vient du cache du lanceur
        r.essais = strategie === 'choisir' ? lues : Math.min(i + 1, extraits.length);
        r.dureeMs = performance.now() - t0;
        return r;
      } finally {
        m.fin();
      }
    }

    // Quel extrait répond à la question ? La sortie du modèle est contrainte à un chiffre par une grammaire
    // (0 = aucun) : rien à interpréter, et un seul jeton à produire.
    async function choisir(langue, extraits, question, signal, t0) {
      var liste = extraits.map(function (e, i) { return '[' + (i + 1) + '] ' + contexte(e); }).join('\n');
      var a = await appeler({
        messages: [{ role: 'system', content: CHOIX[langue][0] },
          { role: 'user', content: 'Extraits :\n' + liste + '\n\nQuestion : ' + question + '\n' + CHOIX[langue][1] }],
        max_tokens: 2, grammar: 'root ::= [0-' + extraits.length + ']'
      }, signal, t0, null);
      var k = parseInt((a.texte.match(/\d/) || ['0'])[0], 10);
      return { rang: k >= 1 && k <= extraits.length ? k : 0, partage: a.partage, modele: a.modele };
    }

    // Un appel au modèle, pour une seule fiche.
    async function lire(langue, mode, extrait, question, signal, t0, surTexte) {
      var a = await appeler({ messages: messages(langue, mode, extrait, question), max_tokens: options.maxJetons || 180 },
        signal, t0, surTexte);
      var refus = estRefus(a.texte);
      var texte = refus ? a.texte : soigner(a.texte, a.coupee);
      var part = ancrage(texte, contexte(extrait) + ' ' + (question || ''));
      return {
        texte: texte,
        neSaitPas: refus,
        cite: null,                          // rang de la fiche utilisée : rempli par repondre()
        ancrage: part,
        eloignee: mode === 'repondre' && part < SEUIL_ANCRAGE,   // simplifier, c'est reformuler : pas d'alerte
        partage: a.partage,
        dureeMs: a.fin - t0,
        premierJetonMs: a.premier,           // depuis le début de la demande, fiches écartées comprises
        jetons: a.jetons,
        jetonsParSeconde: a.jetonsParSeconde,
        modele: a.modele
      };
    }

    // Requête en streaming vers llama-server. corps : { messages, max_tokens, grammar… }.
    async function appeler(corps, signal, t0, surTexte) {
      var debut = performance.now();
      var premier = null, texte = '', morceaux = 0, timings = null, modele = null, coupee = false;
      {
        var r = await fetch(hubActif + '/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: signal,
          body: JSON.stringify(Object.assign({ temperature: 0, stream: true, cache_prompt: true }, corps))
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var partage = r.headers.get('X-Sesame-Cache') === '1';   // déjà rédigée pour un autre appareil : rejouée par le lanceur
        var type = r.headers.get('Content-Type') || '';
        if (type.indexOf('text/event-stream') < 0 || !r.body) {
          // Serveur sans streaming : réponse d'un seul bloc.
          var json = await r.json();
          var choix = json.choices && json.choices[0];
          texte = (choix && choix.message && choix.message.content) || '';
          coupee = !!choix && choix.finish_reason === 'length';
          premier = performance.now() - t0;
          timings = json.timings || null;
          modele = json.model || null;
          morceaux = (json.usage && json.usage.completion_tokens) || 0;
        } else {
          var lecteur = r.body.getReader();
          var decodeur = new TextDecoder();
          var tampon = '';
          for (;;) {
            var lu = await lecteur.read();
            if (lu.done) break;
            tampon += decodeur.decode(lu.value, { stream: true });
            var lignes = tampon.split('\n');
            tampon = lignes.pop();
            for (var i = 0; i < lignes.length; i++) {
              var ligne = lignes[i].trim();
              if (ligne.indexOf('data:') !== 0) continue;
              var donnees = ligne.slice(5).trim();
              if (!donnees || donnees === '[DONE]') continue;
              try {
                var j = JSON.parse(donnees);
                if (j.timings) timings = j.timings;
                if (j.model) modele = j.model;
                if (j.choices && j.choices[0] && j.choices[0].finish_reason === 'length') coupee = true;
                var delta = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
                if (delta) {
                  if (premier === null) premier = performance.now() - t0;
                  texte += delta;
                  morceaux++;
                  // Rien n'est affiché tant que la réponse peut encore être un refus :
                  // l'utilisateur ne voit pas les fiches écartées défiler.
                  var provisoire = nettoyer(texte);
                  if (surTexte && provisoire.length > 40 && !estRefus(provisoire)) surTexte(provisoire.replace(ANNONCE, ''));
                }
              } catch (e) { /* ligne incomplète : ignorée */ }
            }
          }
        }
        var fin = performance.now();
        var generationMs = premier !== null ? fin - t0 - premier : fin - debut;
        return {
          texte: nettoyer(texte), coupee: coupee, partage: partage, fin: fin, premier: premier, modele: modele,
          jetons: (timings && timings.predicted_n) || morceaux || null,
          jetonsParSeconde: (timings && timings.predicted_per_second) ||
            (morceaux > 1 && generationMs > 0 ? (morceaux - 1) / (generationMs / 1000) : null)
        };
      }
    }

    return {
      detecter: detecter, repondre: repondre, prechauffer: prechauffer,
      hub: function () { return hubActif; }, statut: function () { return statut; }
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2. Dictée vocale (whisper-server de whisper.cpp)                    */
  /* ------------------------------------------------------------------ */

  function creerVoix(options) {
    options = options || {};
    var hubs = (options.hubs || []).map(sansBarre);
    var hubActif = null;
    var derniereDetection = 0;

    // Test de présence. Autre origine (mode no-cors) : la réponse est illisible, il suffit que le port réponde.
    // Même origine (service relayé par le lanceur) : la réponse doit être un succès.
    async function detecter(force) {
      if (!force && Date.now() - derniereDetection < 30000) return hubActif;
      derniereDetection = Date.now();
      hubActif = null;
      for (var i = 0; i < hubs.length; i++) {
        var m = minuterie(options.delaiDetectionMs || 1500);
        try {
          var r = await fetch(hubs[i] + '/', { mode: 'no-cors', cache: 'no-store', signal: m.signal });
          if (r.type === 'opaque' || r.ok) { hubActif = hubs[i]; break; }
        } catch (e) { /* absent */ }
        finally { m.fin(); }
      }
      return hubActif;
    }

    async function transcrire(enregistrement, langue) {
      if (!hubActif) throw new Error('Aucun serveur de dictée détecté');
      var wav = await versWav16k(enregistrement);
      var formulaire = new FormData();
      formulaire.append('file', wav, 'question.wav');
      formulaire.append('response_format', 'json');
      formulaire.append('temperature', '0');
      formulaire.append('language', langue || 'fr');
      var m = minuterie(options.delaiMs || 60000);
      var t0 = performance.now();
      try {
        var r = await fetch(hubActif + (options.chemin || '/inference'), { method: 'POST', body: formulaire, signal: m.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var json = await r.json();
        return { texte: String(json.text || '').trim(), dureeMs: performance.now() - t0, octets: wav.size };
      } finally {
        m.fin();
      }
    }

    return { detecter: detecter, transcrire: transcrire, hub: function () { return hubActif; } };
  }

  // Convertit un enregistrement (webm/opus, mp4…) en WAV PCM 16 bits, mono, 16 kHz :
  // le format natif de whisper.cpp (pas besoin d'installer ffmpeg sur le serveur).
  async function versWav16k(enregistrement) {
    var Contexte = window.AudioContext || window.webkitAudioContext;
    var ctx = new Contexte();
    try {
      var audio = await ctx.decodeAudioData(await enregistrement.arrayBuffer());
      var horsLigne = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * 16000)), 16000);
      var source = horsLigne.createBufferSource();
      source.buffer = audio;
      source.connect(horsLigne.destination);
      source.start();
      var pcm = (await horsLigne.startRendering()).getChannelData(0);
      var tampon = new ArrayBuffer(44 + pcm.length * 2);
      var v = new DataView(tampon);
      var ecrire = function (o, s) { for (var k = 0; k < s.length; k++) v.setUint8(o + k, s.charCodeAt(k)); };
      ecrire(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); ecrire(8, 'WAVE');
      ecrire(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      ecrire(36, 'data'); v.setUint32(40, pcm.length * 2, true);
      for (var i = 0; i < pcm.length; i++) {
        var x = Math.max(-1, Math.min(1, pcm[i]));
        v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      }
      return new Blob([tampon], { type: 'audio/wav' });
    } finally {
      if (ctx.close) ctx.close();
    }
  }

  racineGlobale.SesameIA = { creer: creer, creerVoix: creerVoix, versWav16k: versWav16k, estRefus: estRefus };
})(typeof globalThis !== 'undefined' ? globalThis : this);
