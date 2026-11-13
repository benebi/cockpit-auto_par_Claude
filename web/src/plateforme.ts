/**
 * Intégration au téléphone : service worker et mises à jour, clavier virtuel, modules périmés après un déploiement.
 */

/** Une nouvelle version est installée et attend : la page l'annonce (bandeau) au lieu de basculer en silence. */
export const EVENEMENT_MISE_A_JOUR = 'cockpit:mise-a-jour';
let enAttente: ServiceWorker | null = null;
export const versionEnAttente = () => enAttente;

function annoncer(sw: ServiceWorker) {
  enAttente = sw;
  window.dispatchEvent(new CustomEvent(EVENEMENT_MISE_A_JOUR));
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
      if (reg.waiting && reg.active && navigator.serviceWorker.controller) annoncer(reg.waiting);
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
