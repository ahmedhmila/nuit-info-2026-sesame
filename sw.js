/*
 * Sésame — service worker : fonctionnement hors connexion + mesure du trafic.
 *
 * Stratégie (frugale) :
 *  - à l'installation, l'application et les fiches sont copiées sur l'appareil ;
 *  - ensuite, tout est servi depuis l'appareil (instantané, sans réseau) ;
 *  - en ligne, chaque fichier est revérifié en arrière-plan AU PLUS toutes les
 *    N minutes (paramètre ?revalidation=N, 10 par défaut) : les mises à jour
 *    arrivent sans gaspiller de données.
 *
 * Changez VERSION à chaque déploiement pour forcer la mise à jour du cache.
 * Ajoutez les fichiers de VOTRE application dans FICHIERS.
 */
const VERSION = 'sesame-v13';
const CACHE_APP = VERSION + '-app';
const CACHE_MESURES = 'sesame-mesures';

const FICHIERS = [
  './',
  './index.html',
  './guide.html',
  './manifest.webmanifest',
  './app.css',
  './app.js',
  './assistant/sesame.js',
  './assistant/sesame.css',
  './assistant/moteur.js',
  './assistant/ia-locale.js',
  './data/connaissances.json',
  './data/synonymes.json',
  './icones/icone.svg',
  './icones/icone-192.png',
  './icones/icone-512.png'
];

const minutes = Number(new URL(self.location.href).searchParams.get('revalidation'));
const DELAI_REVALIDATION_MS = (Number.isFinite(minutes) ? minutes : 10) * 60 * 1000;

/* ---------- État persistant : compteurs d'octets + dates de vérification ----------
 * Gardé dans un petit cache pour survivre aux redémarrages du service worker. */

let etat = null;
let ecriture = Promise.resolve();

function etatVide() {
  return {
    compteurs: { reseau: { octets: 0, requetes: 0 }, cache: { octets: 0, requetes: 0 }, depuis: new Date().toISOString() },
    verifications: {}
  };
}

async function chargerEtat() {
  if (etat) return etat;
  const cache = await caches.open(CACHE_MESURES);
  const r = await cache.match('etat');
  etat = r ? await r.json() : etatVide();
  return etat;
}

function sauverEtat() {
  ecriture = ecriture.then(async () => {
    const cache = await caches.open(CACHE_MESURES);
    await cache.put('etat', new Response(JSON.stringify(etat), { headers: { 'Content-Type': 'application/json' } }));
  }).catch(() => {});
  return ecriture;
}

async function compter(type, octets) {
  const e = await chargerEtat();
  e.compteurs[type].octets += octets;
  e.compteurs[type].requetes += 1;
  return sauverEtat();
}

// Octets échangés avec le réseau (Content-Length : taille compressée si le serveur compresse).
// decompressee = true : taille réelle du contenu gardé sur l'appareil.
async function taille(reponse, decompressee) {
  const longueur = Number(reponse.headers.get('Content-Length'));
  if (longueur > 0 && !decompressee) return longueur;
  try { return (await reponse.clone().arrayBuffer()).byteLength; } catch (e) { return 0; }
}

/* ---------- Cycle de vie ---------- */

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_APP);
    await Promise.all(FICHIERS.map(async (chemin) => {
      const url = new URL(chemin, self.registration.scope).href;
      try {
        const r = await fetch(url, { cache: 'no-cache' });
        if (r.ok) {
          await cache.put(url, r.clone());
          await compter('reseau', await taille(r));
          (await chargerEtat()).verifications[url] = Date.now();
        }
      } catch (e) { /* fichier absent : ignoré */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms
      .filter((n) => (n.startsWith('sesame-') && n !== CACHE_APP && n !== CACHE_MESURES) || n.startsWith('dal' + 'il-')) // anciens noms
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

/* ---------- Requêtes ---------- */

self.addEventListener('fetch', (event) => {
  const requete = event.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return; // IA locale, sites externes : non interceptés
  // Services locaux relayés par le lanceur (/ia/…, /voix/…) : toujours en direct, jamais mis en cache.
  const chemin = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (/^(ia|voix)(\/|$)/.test(chemin)) return;
  event.respondWith(servir(event, requete));
});

async function servir(event, requete) {
  const cache = await caches.open(CACHE_APP);
  const cle = requete.mode === 'navigate' ? sansParametres(requete.url) : requete.url;
  const enCache = await cache.match(cle, { ignoreSearch: requete.mode === 'navigate' });

  if (enCache) {
    event.waitUntil(compter('cache', await taille(enCache)));
    event.waitUntil(revaliderSiBesoin(cache, cle, enCache));
    return enCache;
  }

  try {
    const reponse = await fetch(requete);
    if (reponse.ok && reponse.type === 'basic') {
      event.waitUntil(cache.put(cle, reponse.clone()));
      (await chargerEtat()).verifications[cle] = Date.now();
    }
    event.waitUntil(compter('reseau', await taille(reponse)));
    return reponse;
  } catch (e) {
    if (requete.mode === 'navigate') {
      const accueil = await cache.match(new URL('./index.html', self.registration.scope).href);
      if (accueil) return accueil;
    }
    return new Response('Hors connexion', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

// Revérifie un fichier en arrière-plan, au plus une fois par période, avec une requête
// conditionnelle : si rien n'a changé, le serveur répond 304 sans renvoyer le fichier.
async function revaliderSiBesoin(cache, cle, enCache) {
  const e = await chargerEtat();
  if (Date.now() - (e.verifications[cle] || 0) < DELAI_REVALIDATION_MS) return;
  e.verifications[cle] = Date.now();
  sauverEtat();
  const entetes = {};
  const etag = enCache.headers.get('ETag');
  const modifie = enCache.headers.get('Last-Modified');
  if (etag) entetes['If-None-Match'] = etag;
  if (modifie) entetes['If-Modified-Since'] = modifie;
  try {
    const reponse = await fetch(cle, { cache: 'no-store', headers: entetes, credentials: 'same-origin' });
    if (reponse.status === 304) return compter('reseau', 0);       // inchangé : quelques octets d'en-têtes
    if (reponse.ok && reponse.type === 'basic') {
      await cache.put(cle, reponse.clone());
      await compter('reseau', await taille(reponse));
    }
  } catch (err) { /* hors connexion : on garde la copie locale */ }
}

function sansParametres(url) {
  const u = new URL(url);
  u.search = '';
  u.hash = '';
  return u.href;
}

/* ---------- Messages de la page (panneau « Mesures ») ---------- */

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'mesures') {
    event.waitUntil((async () => {
      await ecriture;
      const e = await chargerEtat();
      const cache = await caches.open(CACHE_APP);
      const cles = await cache.keys();
      let octets = 0;
      for (const cle of cles) {
        const r = await cache.match(cle);
        if (r) octets += await taille(r, true);
      }
      const reponse = { type: 'mesures', compteurs: e.compteurs, tailleApp: { octets, fichiers: cles.length }, version: VERSION };
      if (event.ports && event.ports[0]) event.ports[0].postMessage(reponse);
      else if (event.source) event.source.postMessage(reponse);
    })());
  }
  if (type === 'reinitialiser-mesures') {
    event.waitUntil((async () => {
      const e = await chargerEtat();
      e.compteurs = etatVide().compteurs;
      await sauverEtat();
    })());
  }
});
