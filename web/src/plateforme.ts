import { estNatif } from './natif/pont';

/**
 * Intégration au téléphone : service worker et mises à jour, clavier virtuel, modules périmés après un déploiement.
 */

/**
 * Une nouvelle version est installée et attend. Elle est prise sans rien demander au seul moment où cela ne dérange
 * personne : à l'ouverture de l'application, avant tout geste, et seulement si aucune autre fenêtre ne l'utilise.
 * Sinon la page l'annonce (bandeau) : jamais de bascule sous les doigts de l'utilisateur, ni pendant une photo.
 */
export const EVENEMENT_MISE_A_JOUR = 'cockpit:mise-a-jour';
let enAttente: ServiceWorker | null = null;
export const versionEnAttente = () => enAttente;

function annoncer(sw: ServiceWorker) {
  enAttente = sw;
  window.dispatchEvent(new CustomEvent(EVENEMENT_MISE_A_JOUR));
}

/** Nombre de fenêtres de l'application, demandé au service worker qui tourne ; null s'il ne sait pas répondre. */
function compterFenetres(): Promise<number | null> {
  const sw = navigator.serviceWorker.controller;
  if (!sw) return Promise.resolve(null);
  return new Promise((repondre) => {
    const canal = new MessageChannel();
    const delai = setTimeout(() => repondre(null), 1000);
    canal.port1.onmessage = (m) => { clearTimeout(delai); repondre(typeof (m.data as { fenetres?: unknown }).fenetres === 'number' ? (m.data as { fenetres: number }).fenetres : null); };
    sw.postMessage({ type: 'cockpit-fenetres' }, [canal.port2]);
  });
}

const CLE_SILENCE = 'cockpit-maj-silencieuse';
/** Une seule bascule silencieuse par ouverture : si elle ne prend pas, le bandeau reste le recours (jamais de boucle). */
function basculerEnSilence(): boolean {
  try {
    if (sessionStorage.getItem(CLE_SILENCE) === '1') return false;
    sessionStorage.setItem(CLE_SILENCE, '1');
  } catch { return false; }
  appliquerMiseAJour();
  return true;
}

let rechargerAuChangement = false;
/** Active la version en attente puis recharge la page sur la nouvelle interface. */
export function appliquerMiseAJour() {
  if (!enAttente) { location.reload(); return; }
  rechargerAuChangement = true;
  enAttente.postMessage({ type: 'cockpit-activer' });
}

export function enregistrerServiceWorker(url: string) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (rechargerAuChangement) location.reload(); });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(url).then((reg) => {
      // Une « nouvelle version » suppose qu'une version tournait déjà quand celle-ci a commencé à s'installer.
      // À la toute première installation (Safari surtout), la page est prise en charge pendant que le service worker
      // passe par l'état « installé » : sans cette précaution, le bandeau s'affichait à tort dès la première visite.
      const suivre = (sw: ServiceWorker | null) => {
        if (!sw || !reg.active || reg.active === sw) return;
        const verifier = () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) annoncer(sw); };
        sw.addEventListener('statechange', verifier);
        verifier();
      };
      // Version déjà prête à l'ouverture : on la prend tout de suite si cette fenêtre est la seule, l'utilisateur
      // n'a encore rien touché. Dans tous les autres cas, le bandeau la propose.
      if (reg.waiting && reg.active && navigator.serviceWorker.controller) {
        const prete = reg.waiting;
        enAttente = prete;
        void compterFenetres().then((n) => { if (n !== 1 || !basculerEnSilence()) annoncer(prete); });
      }
      suivre(reg.installing);
      reg.addEventListener('updatefound', () => suivre(reg.installing));
    }).catch(() => undefined);
  });
}

/**
 * Après un déploiement, une page restée ouverte peut demander un morceau de l'ancienne version, qui n'existe plus :
 * on recharge une fois sur la nouvelle (jamais en boucle).
 */
export function rechargerSiModulePerime() {
  const CLE = 'cockpit-recharge-module';
  window.addEventListener('vite:preloadError', (e) => {
    let deja = false;
    try { deja = sessionStorage.getItem(CLE) === '1'; sessionStorage.setItem(CLE, '1'); } catch { deja = true; }
    if (deja) return;
    e.preventDefault();
    location.reload();
  });
  // Chargement réussi : un prochain module périmé pourra de nouveau provoquer un rechargement.
  window.addEventListener('load', () => setTimeout(() => { try { sessionStorage.removeItem(CLE); } catch { /* indisponible */ } }, 10_000));
}

/**
 * Clavier virtuel : sur iPhone, il recouvre le bas de l'écran sans réduire la page, et les feuilles fixées en bas
 * (« Noter ») passent dessous. La hauteur cachée est publiée dans --clavier (utilisée par correctifs-tactiles.css),
 * et html.clavier-ouvert masque la barre du bas. Sur Android, viewport interactive-widget=resizes-content fait
 * déjà réduire la page : --clavier reste à 0.
 */
export function suivreClavier() {
  const vv = window.visualViewport;
  if (!vv) return;
  let hauteurPleine = window.innerHeight;
  const maj = () => {
    if (!document.activeElement || !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) hauteurPleine = Math.max(window.innerHeight, vv.height);
    const cache = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    const racine = document.documentElement;
    racine.style.setProperty('--clavier', `${cache}px`);
    racine.classList.toggle('clavier-ouvert', cache > 80 || vv.height < hauteurPleine * 0.72);
  };
  vv.addEventListener('resize', maj);
  vv.addEventListener('scroll', maj);
  window.addEventListener('orientationchange', () => { hauteurPleine = 0; setTimeout(maj, 300); });
  maj();
}

/** Vrai quand le moteur de lecture des photos (24 Mo) est déjà enregistré sur le téléphone. */
export async function moteurLecturePret(): Promise<boolean> {
  // Application installée : le moteur fait partie du paquet, il n'y a rien à télécharger.
  if (estNatif()) return true;
  try {
    const cles = await (await caches.open('cockpit-ocr-2')).keys();
    return cles.some((r) => new URL(r.url).pathname === '/ocr/paddle/reconnaissance-latin.onnx');
  } catch { return false; }
}

/**
 * Demande au service worker de télécharger le moteur de lecture en arrière-plan, une fois l'application affichée
 * et prise en charge : la première ouverture n'attend jamais ces 24 Mo. Avec l'économiseur de données du téléphone,
 * rien n'est téléchargé d'avance : le moteur arrive à la première photo (l'iPhone n'expose pas ce réglage :
 * le moteur y est toujours préchargé).
 */
export function prechargerMoteurLecture() {
  if (estNatif()) return;
  if (!('serviceWorker' in navigator)) return;
  const econome = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  if (econome) return;
  let etat: 'libre' | 'demande' | 'pret' = 'libre';
  let tour = 0;
  const demander = () => {
    const sw = navigator.serviceWorker.controller;
    if (!sw || etat !== 'libre' || !navigator.onLine) return;
    etat = 'demande';
    const moi = ++tour;
    const canal = new MessageChannel();
    // Coupure pendant le téléchargement : on le redemandera au retour du réseau.
    canal.port1.onmessage = (m) => { if (moi === tour) etat = (m.data as { pret?: boolean }).pret ? 'pret' : 'libre'; };
    sw.postMessage({ type: 'cockpit-moteur-lecture' }, [canal.port2]);
    // Sans réponse (le téléphone a arrêté le service worker, application en arrière-plan) : la demande est libérée.
    setTimeout(() => { if (moi === tour && etat === 'demande') etat = 'libre'; }, 5 * 60_000);
  };
  const lancer = () => setTimeout(demander, 1500);
  if (document.readyState === 'complete') lancer(); else window.addEventListener('load', lancer);
  navigator.serviceWorker.addEventListener('controllerchange', lancer);
  window.addEventListener('online', lancer);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lancer(); });
}
