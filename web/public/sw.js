/*
 * Service worker de Cockpit automobile.
 * Il ne met en cache que l'interface (pages, scripts, styles, icônes, moteur OCR), jamais les réponses de l'API :
 * aucune donnée du véhicule ni aucun document ne se retrouve dans le cache du navigateur (seule exception : un document
 * reçu par « Partager » y attend, un jour au plus, que l'application s'ouvre et le lise ; voir recevoirPartage).
 * Si le serveur local est arrêté (version ordinateur), une page explique comment le démarrer.
 */
// Version téléphone (enregistrée avec ?local=1) : l'application tourne entièrement dans la page, hors ligne.
const LOCAL = new URL(self.location.href).searchParams.get('local') === '1';
// Application installée (store) : le moteur de lecture est dans le paquet, le garder aussi en cache doublerait la place prise.
const NATIF = new URL(self.location.href).searchParams.get('natif') === '1';
// Remplacés à la construction de la version téléphone (web/vite.config.ts) : chaque déploiement change ce fichier,
// le navigateur installe alors la nouvelle version et son précache, sans toucher à celle qui tourne.
const VERSION = 'dev';
const PRECACHE_LOCAL = [];
// Empreinte de chaque fichier du moteur de lecture (/ocr/, 24 Mo) : tant qu'elle ne change pas, une nouvelle version
// de l'application ne le retélécharge pas.
const EMPREINTES_OCR = {};
const CACHE = LOCAL ? `cockpit-local-${VERSION}` : 'cockpit-interface-v1';
// Le moteur de lecture a son propre cache, commun à toutes les versions de l'interface.
// « -2 » : les réponses gardées avant le 16/11 n'avaient pas l'en-tête COEP ; la page isolée refusait alors le script du moteur.
const CACHE_OCR = 'cockpit-ocr-2';
// Documents reçus par « Partager » depuis une autre application, gardés le temps que la page s'ouvre et les lise.
const CACHE_RECUS = 'cockpit-recus';
const PRECACHE = ['/hors-ligne.html', '/icone.svg', '/icone-192.png', '/manifest.webmanifest'];

/** Une réponse HTML n'est jamais gardée à la place d'un script, d'un style ou d'un module wasm (repli SPA, 404). */
const gardable = (requete, rep) => {
  if (!rep || !rep.ok || rep.type === 'opaque') return false;
  const type = (rep.headers.get('content-type') || '').toLowerCase();
  const page = typeof requete === 'string' ? requete === '/' || requete.endsWith('.html') : requete.mode === 'navigate';
  return page ? type.includes('text/html') : !type.includes('text/html');
};

/** Cœur tesseract que choisira le navigateur (même détection que tesseract.js) : seul celui-là est précaché. */
async function coeurOcr() {
  const valide = (o) => { try { return WebAssembly.validate(new Uint8Array(o)); } catch { return false; } };
  if (typeof WebAssembly !== 'object') return null;
  if (valide([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11])) return '/ocr/tesseract-core-relaxedsimd-lstm.wasm.js';
  if (valide([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])) return '/ocr/tesseract-core-simd-lstm.wasm.js';
  return '/ocr/tesseract-core-lstm.wasm.js';
}

/**
 * Précache de la version téléphone : l'interface seulement (2 Mo environ). L'application est ainsi utilisable hors ligne
 * au bout de quelques secondes, même sur un réseau lent ; le moteur de lecture suit en arrière-plan (prechargerOcr).
 */
async function precacherLocal() {
  const cache = await caches.open(CACHE);
  const anciens = (await caches.keys()).filter((k) => k.startsWith('cockpit-local-') && k !== CACHE);
  const mettre = async (chemin) => {
    // Fichiers versionnés par leur empreinte (/assets/) : repris d'une version précédente s'ils y sont déjà.
    if (chemin.startsWith('/assets/')) {
      for (const k of anciens) {
        const r = await (await caches.open(k)).match(chemin);
        if (r && gardable(chemin, r)) { await cache.put(chemin, r); return; }
      }
    }
    const rep = await fetch(new Request(chemin, { cache: 'no-cache' }));
    if (!gardable(chemin, rep)) throw new Error(`Précache refusé pour ${chemin} (${rep.status} ${rep.headers.get('content-type')})`);
    await cache.put(chemin, rep);
  };
  await Promise.all(PRECACHE_LOCAL.filter((f) => !f.startsWith('/ocr/')).map(mettre));
  await reprendreOcr(anciens).catch(() => undefined);
}

/** Clé de cache d'un fichier du moteur de lecture : son chemin et son empreinte. */
const cleOcr = (chemin) => `${chemin}?e=${EMPREINTES_OCR[chemin] || VERSION}`;
const telechargementsOcr = new Map();
/** Sans un octet reçu pendant ce délai, un téléchargement du moteur est abandonné (réseau présent mais mort). */
const SILENCE_MAX = 30000;
/** Télécharge un fichier du moteur dans son cache ; une seule fois, même demandé par la page et par le préchargement. */
function chargerOcr(chemin) {
  let p = telechargementsOcr.get(chemin);
  if (!p) {
    p = (async () => {
      const arret = new AbortController();
      let garde = setTimeout(() => arret.abort(), SILENCE_MAX);
      try {
        const rep = await fetch(new Request(chemin, { cache: 'no-cache' }), { signal: arret.signal });
        if (!gardable(chemin, rep)) throw new Error(`Moteur de lecture refusé pour ${chemin} (${rep.status})`);
        const morceaux = [];
        const lecteur = rep.body.getReader();
        for (;;) {
          const { done, value } = await lecteur.read();
          if (done) break;
          morceaux.push(value);
          clearTimeout(garde);
          garde = setTimeout(() => arret.abort(), SILENCE_MAX);
        }
        const entetes = new Headers();
        for (const n of ['content-type', 'cross-origin-resource-policy']) if (rep.headers.get(n)) entetes.set(n, rep.headers.get(n));
        // Page isolée (OCR sur plusieurs cœurs) : un script de worker servi depuis le cache doit porter lui-même ces en-têtes.
        entetes.set('Cross-Origin-Embedder-Policy', 'require-corp');
        entetes.set('Cross-Origin-Resource-Policy', 'same-origin');
        await (await caches.open(CACHE_OCR)).put(cleOcr(chemin), new Response(new Blob(morceaux), { status: 200, headers: entetes }));
      } finally {
        clearTimeout(garde);
      }
    })().finally(() => telechargementsOcr.delete(chemin));
    telechargementsOcr.set(chemin, p);
  }
  return p;
}

/**
 * Fichier du moteur de lecture : le cache, sinon le réseau, dont la réponse est transmise au fil de l'eau pendant
 * qu'une copie est gardée. Si le préchargement télécharge déjà ce fichier, la photo ne l'attend pas : elle passe
 * par le réseau directement (un préchargement figé ne doit jamais bloquer une lecture).
 */
async function repondreOcr(chemin, requete, e) {
  const cache = await caches.open(CACHE_OCR);
  const garde = await cache.match(cleOcr(chemin));
  if (garde) return garde;
  if (telechargementsOcr.has(chemin)) return fetch(requete);
  const rep = await fetch(requete);
  if (gardable(chemin, rep) && rep.status === 200 && !telechargementsOcr.has(chemin)) {
    const p = cache.put(cleOcr(chemin), rep.clone()).finally(() => telechargementsOcr.delete(chemin));
    telechargementsOcr.set(chemin, p);
    e.waitUntil(p.catch(() => undefined));
  }
  return rep;
}

/** Empreinte (16 premiers caractères du SHA-256) d'un contenu, comme à la construction. */
async function empreinteDe(tampon) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', tampon));
  return [...h].map((o) => o.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/**
 * Mise à jour depuis une version qui gardait le moteur de lecture avec l'interface : les fichiers encore identiques
 * (empreinte vérifiée) passent dans le cache du moteur, au lieu d'être retéléchargés (24 Mo).
 */
async function reprendreOcr(anciens) {
  const cache = await caches.open(CACHE_OCR);
  for (const chemin of Object.keys(EMPREINTES_OCR)) {
    try {
      if (await cache.match(cleOcr(chemin))) continue;
      for (const k of anciens) {
        const r = await (await caches.open(k)).match(chemin);
        if (!r || !gardable(chemin, r)) continue;
        if ((await empreinteDe(await r.clone().arrayBuffer())) === EMPREINTES_OCR[chemin]) { await cache.put(cleOcr(chemin), r); break; }
      }
    } catch { /* fichier illisible ou stockage plein : il sera téléchargé comme les autres */ }
  }
}

/** Fichiers du moteur que ce téléphone utilisera, le moteur principal d'abord. */
async function fichiersOcr() {
  const coeur = await coeurOcr();
  const utiles = PRECACHE_LOCAL.filter((f) => f.startsWith('/ocr/') && (!/tesseract-core-/.test(f) || f === coeur));
  return [...utiles.filter((f) => f.startsWith('/ocr/paddle/')), ...utiles.filter((f) => !f.startsWith('/ocr/paddle/'))];
}

/**
 * Télécharge le moteur de lecture en arrière-plan, un fichier après l'autre (le réseau reste disponible pour
 * l'application), et retire les fichiers d'une version précédente du moteur. S'arrête à la première coupure :
 * la page le redemande à sa prochaine ouverture, et ce qui est déjà téléchargé est gardé.
 */
async function prechargerOcr() {
  const cache = await caches.open(CACHE_OCR);
  const fichiers = await fichiersOcr();
  for (const f of fichiers) {
    if (await cache.match(cleOcr(f))) continue;
    try { await chargerOcr(f); } catch { return false; }
  }
  const voulus = new Set(fichiers.map((f) => new URL(cleOcr(f), self.location.origin).href));
  for (const r of await cache.keys()) if (!voulus.has(r.url)) await cache.delete(r);
  return true;
}

/** Retire du cache du moteur les fichiers d'une version précédente du moteur (jamais un fichier encore valable). */
async function purgerOcr() {
  const courants = new Set(Object.keys(EMPREINTES_OCR).map((f) => new URL(cleOcr(f), self.location.origin).href));
  if (!courants.size) return;
  try {
    const cache = await caches.open(CACHE_OCR);
    for (const r of await cache.keys()) if (!courants.has(r.url)) await cache.delete(r);
  } catch { /* le ménage attendra */ }
}

// Application installée : ses fichiers sont dans le paquet, toujours là, même sans réseau. Rien à précacher, et la
// nouvelle version prend la main tout de suite : après une mise à jour par le store, c'est elle qui s'ouvre.
self.addEventListener('install', (e) => {
  e.waitUntil(LOCAL && PRECACHE_LOCAL.length && !NATIF
    ? precacherLocal()
    : caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

// Version téléphone : la nouvelle version attend que la page la demande (bandeau « Nouvelle version »),
// pour ne jamais basculer une page en cours sous un autre jeu de fichiers.
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'cockpit-activer') self.skipWaiting();
  // Combien de fenêtres utilisent l'application : une page seule peut prendre une nouvelle version sans gêner personne.
  if (e.data && e.data.type === 'cockpit-fenetres' && e.ports[0]) {
    const port = e.ports[0];
    e.waitUntil(self.clients.matchAll({ type: 'window' }).then((f) => port.postMessage({ fenetres: f.length })));
  }
  // La page, une fois affichée, demande le moteur de lecture ; elle reçoit « prêt » ou non en réponse.
  if (LOCAL && e.data && e.data.type === 'cockpit-moteur-lecture') {
    e.waitUntil(prechargerOcr().then((pret) => { if (e.ports[0]) e.ports[0].postMessage({ pret }); }));
  }
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k.startsWith('cockpit-') && k !== CACHE && k !== CACHE_OCR && k !== CACHE_RECUS).map((k) => caches.delete(k))))
      .then(() => (NATIF ? caches.delete(CACHE_OCR) : purgerOcr()))
      .then(() => purgerRecus().catch(() => undefined))
      .then(() => self.clients.claim()),
  );
});

const PAGE_SANS_RESEAU = "<!doctype html><html lang=fr><meta charset=utf-8><meta name=viewport content='width=device-width, initial-scale=1'><title>Cockpit automobile</title><body style=\"font:16px/1.5 system-ui;margin:24px;color:#1b2333\"><h1 style=font-size:20px>Pas de connexion</h1><p>L’application n’est pas encore enregistrée sur ce téléphone pour fonctionner sans réseau.</p><p>Reconnectez-vous une fois et rouvrez-la : ensuite, elle s’ouvrira même hors ligne. Vos données sont restées sur l’appareil.</p></body></html>";

/**
 * « Partager vers Cockpit » (Android) : les fichiers sont rangés sur l'appareil, puis l'application s'ouvre et les lit.
 * Rien ne part ailleurs. L'adresse d'arrivée dit combien ont été reçus et combien écartés, pour que la page le dise.
 */
const RECUS_MAX = 20;
async function recevoirPartage(requete) {
  let recus = 0;
  let ecartes = 0;
  try {
    const formulaire = await requete.formData();
    const fichiers = formulaire.getAll('documents').filter((f) => f && typeof f === 'object' && 'arrayBuffer' in f && f.size > 0);
    ecartes = Math.max(0, fichiers.length - RECUS_MAX);
    const cache = await caches.open(CACHE_RECUS);
    const depart = Date.now();
    // Un fichier qui ne tient pas (place manquante) n'empêche pas les autres d'arriver.
    const rangs = await Promise.all(fichiers.slice(0, RECUS_MAX).map((f, i) => cache.put(`/recus/${depart}-${i}`, new Response(f, {
      headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Nom': encodeURIComponent(f.name || ''), 'X-Rang': String(i) },
    })).then(() => true, () => false)));
    recus = rangs.filter(Boolean).length;
    ecartes += rangs.length - recus;
  } catch { /* partage illisible : l'application s'ouvre quand même et le dit */ }
  return Response.redirect(`/?recu=${recus}${ecartes ? `&ecartes=${ecartes}` : ''}#/cockpit`, 303);
}

/** Un document partagé jamais repris (application fermée avant la lecture) ne reste pas indéfiniment : un jour au plus. */
async function purgerRecus() {
  if (!(await caches.has(CACHE_RECUS))) return;
  const cache = await caches.open(CACHE_RECUS);
  const cles = await cache.keys();
  const limite = Date.now() - 86_400_000;
  await Promise.all(cles.filter((c) => Number(new URL(c.url).pathname.split('/').pop().split('-')[0]) < limite).map((c) => cache.delete(c)));
  if (!(await cache.keys()).length) await caches.delete(CACHE_RECUS);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/recevoir') {
    e.respondWith(recevoirPartage(e.request));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Application installée : fichiers du téléphone (page scannée, document partagé) servis par l'emballage, jamais ici.
  if (url.pathname.startsWith('/_capacitor_file_/')) return;
  // Version téléphone : il n'y a pas de serveur. Les images et les liens /api/ sont relayés au moteur de la page,
  // et rien de ce qu'il répond n'est mis en cache.
  if (LOCAL && url.pathname.startsWith('/api/')) {
    e.respondWith(relayer(e));
    return;
  }
  // API, coffre et pages partagées : toujours le réseau, jamais de cache (un lien coupé l'est aussitôt).
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/partage/')) return;
  // Application installée : pages et fichiers viennent du paquet, présent même sans réseau. Le service worker ne fait
  // que relayer /api/ ; une copie en cache ne servirait qu'à rouvrir l'ancienne version après une mise à jour.
  if (NATIF) return;

  // Version téléphone : l'interface précachée s'ouvre tout de suite, avec ou sans réseau (elle est mise à jour
  // par l'installation d'une nouvelle version du service worker, jamais pendant l'utilisation).
  if (LOCAL && !NATIF && e.request.mode === 'navigate') {
    e.respondWith(caches.open(CACHE).then((c) => c.match('/')).then((r) => r ?? fetch(e.request).catch(() =>
      new Response(PAGE_SANS_RESEAU, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
    return;
  }

  // Navigation : le réseau d'abord (l'interface la plus récente), sinon la page « serveur arrêté ».
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/hors-ligne.html')));
    return;
  }

  // Fichiers versionnés par leur empreinte : cache d'abord, ils ne changent jamais.
  if (LOCAL && !NATIF && url.pathname.startsWith('/ocr/')) {
    e.respondWith(repondreOcr(url.pathname, e.request, e));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(e.request).then((r) => r ?? fetch(e.request).then((rep) => {
        if (gardable(e.request, rep)) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
        return rep;
      })),
    );
    return;
  }

  // Le reste (icônes, manifeste) : le réseau, puis le cache.
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then((r) => r ?? Response.error())));
});

/**
 * Fait répondre une fenêtre de l'application déjà chargée : celle qui demande (image du coffre), sinon celle
 * qui a le focus, sinon une fenêtre visible (pas l'onglet qui s'ouvre pour un téléchargement).
 */
async function relayer(e) {
  const fenetres = await self.clients.matchAll({ type: 'window' });
  const autres = fenetres.filter((c) => c.id !== e.resultingClientId);
  const cible = fenetres.find((c) => c.id === e.clientId)
    ?? autres.find((c) => c.focused)
    ?? autres.find((c) => c.visibilityState === 'visible')
    ?? autres[0];
  if (!cible) {
    return new Response("<!doctype html><meta charset=utf-8><title>Cockpit automobile</title><p style=\"font:16px system-ui;margin:24px\">Ouvrez d'abord l'application, puis réessayez.</p>", { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const canal = new MessageChannel();
  const reponse = new Promise((ok) => { canal.port1.onmessage = (m) => ok(m.data); });
  cible.postMessage({ type: 'cockpit-api', url: e.request.url }, [canal.port2]);
  const r = await Promise.race([reponse, new Promise((ok) => setTimeout(() => ok(null), 60000))]);
  if (!r) return new Response('Délai dépassé.', { status: 504 });
  // La CSP du site (_headers) ne s'applique pas à une réponse fabriquée ici : rien de ce que le moteur renvoie
  // (originaux, exports, pages imprimables) ne doit pouvoir s'exécuter sur l'origine de l'application.
  const h = new Headers(r.entetes);
  h.set('Cache-Control', 'no-store');
  h.set('X-Content-Type-Options', 'nosniff');
  if (!h.has('Content-Security-Policy')) h.set('Content-Security-Policy', CSP_RELAIS);
  return new Response(r.corps, { status: r.statut, headers: h });
}

/** CSP par défaut des réponses relayées ; le moteur en fixe une sans `sandbox` pour les seuls PDF (lecteur du navigateur). */
const CSP_RELAIS = "sandbox; default-src 'none'; img-src 'self' blob: data:; style-src 'unsafe-inline'";

// Clic sur une notification d'échéance : on revient sur l'agenda, dans une fenêtre déjà ouverte si possible.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const cible = (e.notification.data && e.notification.data.url) || '/#/agenda';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
      const f = fenetres.find((c) => new URL(c.url).origin === self.location.origin);
      if (f) return f.focus().then(() => f.navigate(cible)).catch(() => self.clients.openWindow(cible));
      return self.clients.openWindow(cible);
    }),
  );
});
