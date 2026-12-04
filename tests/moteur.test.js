// Tests du moteur de recherche (Node 18+, aucune dépendance) :
//   node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../assistant/moteur.js');

const base = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/connaissances.json'), 'utf8'));
const synonymes = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/synonymes.json'), 'utf8'));
const moteur = M.creer(base, synonymes);

function premier(question) {
  const r = moteur.chercher(question);
  return { id: r.resultats[0] && r.resultats[0].fiche.id, confiance: r.confiance, r };
}

const CAS = [
  // [question, fiche attendue]
  ['Est-ce que ça marche sans Internet ?', 'hors-connexion'],
  ['est ce que ca marche hors ligne', 'hors-connexion'],
  ['mode hors conexion', 'hors-connexion'],                 // faute de frappe
  ['Que devient ce que j\'écris ?', 'donnees-personnelles'],
  ['vous gardez mes donnees personnelles ?', 'donnees-personnelles'],
  // le musée des réussites de l'Humanité
  ['quelles sont les salles du musée', 'salles'],
  ['comment faire une visite guidée', 'visites-guidees'],
  ['est ce que c est vrai ou inventé', 'reel-ou-imagine'],
  ['c\'est gratuit pour entrer', 'musee-pour-tous'],
  ['la polio a-t-elle disparu en Afrique', 'polio-afrique-2020'],
  ['existe-t-il un vaccin contre le palu', 'vaccin-paludisme-2021'],
  ['c est quoi le boson de higgs', 'boson-higgs-2012'],
  ['photo du trou noir', 'trou-noir-2019'],
  ['quel robot s\'est posé sur une comète', 'philae-2014'],
  ['payer avec son telephone', 'argent-mobile-2007'],
  ['le graphene et le scotch', 'graphene-2010'],
  ['texte trop petit, je vois mal', 'lisibilite'],
  ['comment installer l appli sur android', 'installer'],
  ['je veux écouter la réponse', 'lecture-vocale'],
  ['Does it work offline?', 'hors-connexion'],
  ['Is my data private?', 'donnees-personnelles'],
  // ressemblance par sous-mots (fautes lourdes, écriture SMS)
  ['estce ke sa marche san internet', 'hors-connexion'],
  ['faut-il internet pour utiliser l appli', 'hors-connexion'],
  // anglais et arabe : mêmes fiches, questions dans la langue du visiteur
  ['has a black hole been photographed', 'trou-noir-2019'],
  ['which rooms can I visit', 'salles'],
  ['is there a malaria vaccine', 'vaccin-paludisme-2021'],
  ['هل يعمل بدون إنترنت؟', 'hors-connexion'],
  ['صورة ثقب أسود', 'trou-noir-2019'],
  ['ما هي قاعات المتحف؟', 'salles'],
  ['هل يوجد لقاح ضد الملاريا', 'vaccin-paludisme-2021'],
  ['هل هذا حقيقي؟', 'reel-ou-imagine'],
  ['طبقة الاوزون', 'couche-ozone-2023'],                     // hamza oubliée
  ['trou noire foto', 'trou-noir-2019'],
  ['bozon de higs', 'boson-higgs-2012'],
  ['koment visité le muzé', 'visites-guidees'],
  ['c koi sesame', 'sesame-presentation'],
  ['est ce que vous gardez mes messages', 'donnees-personnelles'],
  ['comment mettre l appli sur mon ecran d accueil', 'installer'],
  ['parler en anglais', 'langues'],
  ['koment instaler lapli', 'installer'],
];

for (const [question, attendu] of CAS) {
  test(`« ${question} » → ${attendu}`, () => {
    const { id, confiance } = premier(question);
    assert.equal(id, attendu);
    assert.notEqual(confiance, 'aucune');
  });
}

test('ressemblance : une question quasi identique est jugée fiable', () => {
  const r = moteur.chercher('estce ke sa marche san internet');
  assert.equal(r.resultats[0].fiche.id, 'hors-connexion');
  assert.ok(r.resultats[0].ressemblance > 0.5, String(r.resultats[0].ressemblance));
});

test('mémo : la même question renvoie le résultat déjà calculé', () => {
  const a = moteur.chercher('photo du trou noir');
  const b = moteur.chercher('Photo du trou noir !');
  assert.equal(a, b);
});

test('un mot inconnu de toute la base interdit la réponse « fiable »', () => {
  // Le musée parle du vaccin contre le paludisme, pas du sida : la fiche la plus proche est « à vérifier ».
  const r = moteur.chercher('y a-t-il un vaccin contre le sida');
  assert.equal(r.inconnus, 1);
  assert.notEqual(r.confiance, 'haute');
  assert.equal(moteur.chercher('existe-t-il un vaccin contre le palu').confiance, 'haute');
});

test('lettres mélangées corrigées, sans rapprocher des mots sans rapport, et jamais « fiable » sur une faute seule', () => {
  const r = moteur.chercher('who was the first misuem');
  assert.deepEqual(r.corrections.map((c) => c.de), ['misuem']);
  assert.match(r.resultats[0].fiche.id, /^musee-/);
  assert.notEqual(r.confiance, 'haute');
  assert.equal(moteur.chercher('banane ou croissant').confiance, 'aucune');
  // Une question prévue, avec une faute, reste fiable : elle ressemble de près à la question attendue.
  assert.equal(moteur.chercher('is there a malaria vacine').confiance, 'haute');
});

test('les souvenirs du futur sont tous marqués comme imaginés, les réussites réelles ont un lien externe', () => {
  for (const f of base.fiches) {
    if (/^futur-/.test(f.id)) assert.equal(f.imagine, true, f.id);
    else if (/^(Salle|Collections)/.test(f.categorie.fr)) assert.match(f.source.url, /^https:\/\//, f.id);
    if (f.imagine) assert.match(f.reponse.fr, /^Souvenir du futur, imaginé/, f.id);
  }
});

test('salutations et remerciements reconnus', () => {
  assert.equal(moteur.chercher('Bonjour').type, 'salutation');
  assert.equal(moteur.chercher('salut').type, 'salutation');
  assert.equal(moteur.chercher('merci beaucoup').type, 'remerciement');
});

test('question hors sujet : confiance faible ou nulle', () => {
  const r = moteur.chercher('recette du couscous au poisson');
  assert.ok(['faible', 'aucune'].includes(r.confiance), r.confiance);
});

test('normalisation du français : accents, ligatures, apostrophes', () => {
  assert.equal(M.normaliser("L'Œuvre élevée"), 'l oeuvre elevee');
  assert.deepEqual(M.decouper("Qu’est-ce que c'est ?"), ['qu', 'est', 'ce', 'que', 'c', 'est']);
});

test('normalisation de l\'arabe : voyelles, hamza, article collé, salutations', () => {
  assert.equal(M.normaliser('أُحِبُّ الإنترنت في المَكتبة'), 'احب الانترنت في المكتبه');
  assert.equal(M.raciner('والمتحف'), M.raciner('متحف'));
  assert.equal(M.raciner('للمتحف'), M.raciner('المتحف'));
  assert.equal(moteur.chercher('مرحبا').type, 'salutation');
  assert.equal(moteur.chercher('شكرا').type, 'remerciement');
});

test('chaque fiche existe en français, en anglais et en arabe', () => {
  for (const f of base.fiches) {
    for (const langue of ['fr', 'en', 'ar']) {
      assert.ok(f.titre[langue], `${f.id} : titre ${langue}`);
      assert.ok(f.reponse[langue], `${f.id} : réponse ${langue}`);
    }
    if (f.imagine) {
      assert.match(f.reponse.en, /^Memory of the future, imagined/, f.id);
      assert.match(f.reponse.ar, /^ذكرى من المستقبل، مُتخيَّلة/, f.id);
    }
  }
});

test('masquage des données personnelles', () => {
  const r = M.masquerDonneesPersonnelles('Mon numéro est +222 22 33 44 55 et mon mail ali@exemple.mr');
  assert.ok(!/22 33 44/.test(r.texte));
  assert.ok(!/ali@/.test(r.texte));
  assert.deepEqual(r.types.sort(), ['courriel', 'numéro']);
  assert.equal(M.masquerDonneesPersonnelles('Version 2026 du guide').types.length, 0);
});

test('performance : 2 000 fiches indexées et interrogées rapidement', () => {
  const fiches = [];
  for (let i = 0; i < 2000; i++) {
    const f = base.fiches[i % base.fiches.length];
    fiches.push(Object.assign({}, f, { id: f.id + '-' + i }));
  }
  const t0 = performance.now();
  const gros = M.creer({ fiches }, synonymes);
  const construction = performance.now() - t0;
  const questions = ['photo du trou noir', 'vaccin contre le paludisme', 'ça marche sans internet', 'salles du musée', 'accord de Paris'];
  const t1 = performance.now();
  for (let i = 0; i < 100; i++) gros.chercher(questions[i % questions.length]); // questions variées : pas d'effet du mémo
  const parRequete = (performance.now() - t1) / 100;
  console.log(`  2000 fiches : index ${construction.toFixed(0)} ms, ${parRequete.toFixed(2)} ms par question`);
  assert.ok(parRequete < 100);
});
