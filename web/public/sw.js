/*
 * Service worker de Cockpit automobile.
 * Il ne met en cache que l'interface (pages, scripts, styles, icônes), jamais les réponses de l'API :
 * aucune donnée du véhicule ni aucun document ne se retrouve dans le cache du navigateur.
 * Si le serveur local est arrêté, une page explique comment le démarrer.
 */
const CACHE = 'cockpit-interface-v1';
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
  // API, coffre et pages partagées : toujours le réseau, jamais de cache (un lien coupé l'est aussitôt).
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/partage/')) return;

  // Navigation : le réseau d'abord (l'interface la plus récente), sinon la page « serveur arrêté ».
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/hors-ligne.html')));
    return;
  }

  // Fichiers versionnés par leur empreinte : cache d'abord, ils ne changent jamais.
  if (url.pathname.startsWith('/assets/')) {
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
