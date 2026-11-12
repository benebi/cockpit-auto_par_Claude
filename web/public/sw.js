/*
 * Service worker de Cockpit automobile.
 * Il ne met en cache que l'interface (pages, scripts, styles, icônes, moteur OCR), jamais les réponses de l'API :
 * aucune donnée du véhicule ni aucun document ne se retrouve dans le cache du navigateur.
 * Si le serveur local est arrêté (version ordinateur), une page explique comment le démarrer.
 */
// Version téléphone (enregistrée avec ?local=1) : l'application tourne entièrement dans la page, hors ligne.
const LOCAL = new URL(self.location.href).searchParams.get('local') === '1';
// Remplacés à la construction de la version téléphone (web/vite.config.ts) : chaque déploiement change ce fichier,
// le navigateur installe alors la nouvelle version et son précache, sans toucher à celle qui tourne.
const VERSION = 'dev';
const PRECACHE_LOCAL = [];
const CACHE = LOCAL ? `cockpit-local-${VERSION}` : 'cockpit-interface-v1';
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

/** Précache de la version téléphone : toute l'interface (obligatoire), puis le moteur OCR (au mieux). */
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
  const [ocr, interface_] = [PRECACHE_LOCAL.filter((f) => f.startsWith('/ocr/')), PRECACHE_LOCAL.filter((f) => !f.startsWith('/ocr/'))];
  await Promise.all(interface_.map(mettre));
  const coeur = await coeurOcr();
  await Promise.all(ocr.filter((f) => !/tesseract-core-/.test(f) || f === coeur).map((f) => mettre(f).catch(() => undefined)));
}

self.addEventListener('install', (e) => {
  e.waitUntil(LOCAL && PRECACHE_LOCAL.length
    ? precacherLocal()
    : caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

// Version téléphone : la nouvelle version attend que la page la demande (bandeau « Nouvelle version »),
// pour ne jamais basculer une page en cours sous un autre jeu de fichiers.
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'cockpit-activer') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k.startsWith('cockpit-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const PAGE_SANS_RESEAU = "<!doctype html><html lang=fr><meta charset=utf-8><meta name=viewport content='width=device-width, initial-scale=1'><title>Cockpit automobile</title><body style=\"font:16px/1.5 system-ui;margin:24px;color:#1b2333\"><h1 style=font-size:20px>Pas de connexion</h1><p>L’application n’est pas encore enregistrée sur ce téléphone pour fonctionner sans réseau.</p><p>Reconnectez-vous une fois et rouvrez-la : ensuite, elle s’ouvrira même hors ligne. Vos données sont restées sur l’appareil.</p></body></html>";

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Version téléphone : il n'y a pas de serveur. Les images et les liens /api/ sont relayés au moteur de la page,
  // et rien de ce qu'il répond n'est mis en cache.
  if (LOCAL && url.pathname.startsWith('/api/')) {
    e.respondWith(relayer(e));
    return;
  }
  // API, coffre et pages partagées : toujours le réseau, jamais de cache (un lien coupé l'est aussitôt).
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/partage/')) return;

  // Version téléphone : l'interface précachée s'ouvre tout de suite, avec ou sans réseau (elle est mise à jour
  // par l'installation d'une nouvelle version du service worker, jamais pendant l'utilisation).
  if (LOCAL && e.request.mode === 'navigate') {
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
  if (url.pathname.startsWith('/assets/') || (LOCAL && url.pathname.startsWith('/ocr/'))) {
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
