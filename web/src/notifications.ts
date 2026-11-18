import { api } from './api';
import { aNotifier, type EtatNotifications as DejaMontrees } from './notifications-regles';
import { filtrerAlertes } from './prevenir';
import { annulerNotifications, demanderPermissionNative, ecouterNotifications, estNatif, lirePermissionNative, permissionNative, synchroniserNotifications } from './natif/pont';

// Application installée (stores) : les notifications sont programmées dans le téléphone lui-même, à partir des
// alertes du cœur (un mois puis une semaine avant chaque échéance). Elles arrivent application fermée, sans serveur.
// Dans un navigateur, rien ne change : notification du navigateur, seulement quand l'application est ouverte.

const CLE_ACTIVE = 'cockpit:notifications';
const CLE_ETAT = 'cockpit:notifications-etat';

const lire = (cle: string) => { try { return localStorage.getItem(cle); } catch { return null; } };
const ecrire = (cle: string, v: string | null) => { try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, v); } catch { /* stockage indisponible : rien à retenir */ } };

export const notificationsPossibles = () => estNatif() || (typeof window !== 'undefined' && 'Notification' in window);
export const permission = (): NotificationPermission | 'indisponible' => (estNatif() ? permissionNative() : notificationsPossibles() ? Notification.permission : 'indisponible');
export const notificationsActives = () => permission() === 'granted' && lire(CLE_ACTIVE) === 'oui';

/** Annonce un changement (activées, refusées, coupées) : la page Réglages et l'accueil se mettent à jour. */
const annoncer = () => { try { window.dispatchEvent(new Event('cockpit:notifications')); } catch { /* hors navigateur */ } };

/**
 * Où en sont les notifications de ce téléphone, en clair pour l'écran :
 * « actives », « a-activer » (jamais activées ici : premier lancement, ou nouveau téléphone après restauration),
 * « bloquees » (refusées dans les réglages du téléphone), « indisponible » (navigateur sans notifications).
 */
export type EtatNotifications = 'actives' | 'a-activer' | 'bloquees' | 'indisponible';
export async function etatNotifications(): Promise<EtatNotifications> {
  if (!notificationsPossibles()) return 'indisponible';
  // Le module natif peut tarder (ou manquer) : au-delà d'une seconde et demie, la dernière autorisation connue suffit pour l'écran.
  const p = estNatif()
    ? await Promise.race([lirePermissionNative(), new Promise<ReturnType<typeof permissionNative>>((ok) => setTimeout(() => ok(permissionNative()), 1500))]).catch(() => permissionNative())
    : Notification.permission;
  if (p === 'denied') return 'bloquees';
  return p === 'granted' && lire(CLE_ACTIVE) === 'oui' ? 'actives' : 'a-activer';
}

export async function activerNotifications(): Promise<boolean> {
  try { return await activer(); } finally { annoncer(); }
}

async function activer(): Promise<boolean> {
  if (!notificationsPossibles()) return false;
  if (estNatif()) {
    if (!(await demanderPermissionNative())) return false;
    ecrire(CLE_ACTIVE, 'oui');
    await verifierEcheances();
    return true;
  }
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (p !== 'granted') return false;
  ecrire(CLE_ACTIVE, 'oui');
  await verifierEcheances();
  return true;
}

export function desactiverNotifications() {
  ecrire(CLE_ACTIVE, null);
  annoncer();
  ecrire(CLE_ETAT, null);
  if (estNatif()) void annulerNotifications().catch(() => undefined);
}

/** Compare les échéances aux notifications déjà montrées, et affiche les nouvelles. Tout reste sur cet ordinateur. */
export async function verifierEcheances() {
  if (estNatif()) {
    ecouterNotifications();
    // L'autorisation peut avoir été retirée dans les réglages du téléphone : on la relit avant de programmer.
    if ((await lirePermissionNative()) !== 'granted' || lire(CLE_ACTIVE) !== 'oui') return;
    // Toutes les alertes, jour même compris, puis seulement celles que ce téléphone doit sonner (réglage « Me prévenir »).
    await synchroniserNotifications(filtrerAlertes(await api.alertes({ jourMeme: true })));
    return;
  }
  if (!notificationsActives()) return;
  let etat: DejaMontrees = {};
  try { etat = JSON.parse(lire(CLE_ETAT) ?? '{}') as DejaMontrees; } catch { etat = {}; }
  const r = aNotifier(await api.rappels(30), etat);
  ecrire(CLE_ETAT, JSON.stringify(r.etat));
  // Chrome Android et iOS refusent « new Notification() » (TypeError « Illegal constructor ») : seul le service
  // worker peut montrer une notification. On l'attend quelques secondes s'il s'active encore.
  const sw = 'serviceWorker' in navigator
    ? await Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((ok) => setTimeout(() => ok(undefined), 3000))]).catch(() => undefined)
    : undefined;
  for (const n of r.notifications) {
    const options: NotificationOptions = { body: n.corps, tag: n.cle, icon: '/icone-192.png', data: { url: '/#/agenda' } };
    try {
      if (sw) await sw.showNotification(n.titre, options);
      else new Notification(n.titre, options).onclick = () => { window.focus(); location.hash = '#/agenda'; };
    } catch (e) {
      console.warn('Notification non affichée', e);
    }
  }
}

/** Vérifie à l'ouverture, puis toutes les 6 heures tant que l'application reste ouverte. */
export function surveillerEcheances() {
  void verifierEcheances().catch(() => undefined);
  const id = window.setInterval(() => void verifierEcheances().catch(() => undefined), 6 * 3600_000);
  // Un changement de « Me prévenir » reprogramme tout de suite les notifications du téléphone.
  const auChoix = () => void verifierEcheances().catch(() => undefined);
  window.addEventListener('cockpit:prevenir', auChoix);
  return () => { window.clearInterval(id); window.removeEventListener('cockpit:prevenir', auChoix); };
}
