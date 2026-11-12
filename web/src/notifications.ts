import { api } from './api';
import { aNotifier, type EtatNotifications } from './notifications-regles';

const CLE_ACTIVE = 'cockpit:notifications';
const CLE_ETAT = 'cockpit:notifications-etat';

const lire = (cle: string) => { try { return localStorage.getItem(cle); } catch { return null; } };
const ecrire = (cle: string, v: string | null) => { try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, v); } catch { /* stockage indisponible : rien à retenir */ } };

export const notificationsPossibles = () => typeof window !== 'undefined' && 'Notification' in window;
export const permission = (): NotificationPermission | 'indisponible' => (notificationsPossibles() ? Notification.permission : 'indisponible');
export const notificationsActives = () => notificationsPossibles() && Notification.permission === 'granted' && lire(CLE_ACTIVE) === 'oui';

export async function activerNotifications(): Promise<boolean> {
  if (!notificationsPossibles()) return false;
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (p !== 'granted') return false;
  ecrire(CLE_ACTIVE, 'oui');
  await verifierEcheances();
  return true;
}

export function desactiverNotifications() {
  ecrire(CLE_ACTIVE, null);
  ecrire(CLE_ETAT, null);
}

/** Compare les échéances aux notifications déjà montrées, et affiche les nouvelles. Tout reste sur cet ordinateur. */
export async function verifierEcheances() {
  if (!notificationsActives()) return;
  let etat: EtatNotifications = {};
  try { etat = JSON.parse(lire(CLE_ETAT) ?? '{}') as EtatNotifications; } catch { etat = {}; }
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
  return () => window.clearInterval(id);
}
