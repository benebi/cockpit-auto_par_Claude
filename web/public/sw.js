/*
 * Service worker de Cockpit automobile.
 * Il ne met en cache que l'interface (pages, scripts, styles, icônes), jamais les réponses de l'API :
 * aucune donnée du véhicule ni aucun document ne se retrouve dans le cache du navigateur.
 * Si le serveur local est arrêté, une page explique comment le démarrer.
 */
// Version téléphone (enregistrée avec ?local=1) : l'application tourne entièrement dans la page, hors ligne.
const LOCAL = new URL(self.location.href).searchParams.get('local') === '1';
const CACHE = LOCAL ? 'cockpit-local-v1' : 'cockpit-interface-v1';
const PRECACHE = ['/hors-ligne.html', '/icone.svg', '/icone-192.png', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k.startsWith('cockpit-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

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

  // Version téléphone : l'interface et le moteur OCR sont gardés pour fonctionner sans réseau.
  if (LOCAL && e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((rep) => {
      if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put('/', copie)); }
      return rep;
    }).catch(() => caches.match('/').then((r) => r ?? caches.match('/hors-ligne.html'))));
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
        if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
        return rep;
      })),
    );
    return;
  }

  // Le reste (icônes, manifeste) : le réseau, puis le cache.
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then((r) => r ?? Response.error())));
});

/** Fait répondre une fenêtre de l'application déjà chargée (pas l'onglet qui s'ouvre pour un téléchargement). */
async function relayer(e) {
  const fenetres = await self.clients.matchAll({ type: 'window' });
  const cible = fenetres.find((c) => c.id === e.clientId) ?? fenetres.find((c) => c.id !== e.resultingClientId);
  if (!cible) {
    return new Response("<!doctype html><meta charset=utf-8><title>Cockpit automobile</title><p style=\"font:16px system-ui;margin:24px\">Ouvrez d'abord l'application, puis réessayez.</p>", { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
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
