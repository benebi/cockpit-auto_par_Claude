/**
 * Pont vers le téléphone quand l'application est installée depuis un store (emballage Capacitor).
 * Dans un navigateur, `estNatif()` est faux et rien d'ici n'est chargé : la version web ne change pas.
 * Tout reste sur le téléphone : les notifications sont programmées localement, aucun serveur ne les envoie.
 */
import { planifier, type AlerteAPlanifier } from './plan';

type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string };
const capacitor = () => (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor;

/** Vrai dans l'application installée (Android ou iPhone), faux dans un navigateur. */
export const estNatif = () => capacitor()?.isNativePlatform?.() === true;
/** « android » ou « ios » dans l'application installée, null dans un navigateur. */
export const plateformeNative = (): 'android' | 'ios' | null => (estNatif() ? (capacitor()?.getPlatform?.() === 'ios' ? 'ios' : 'android') : null);

// Le module natif est un objet « magique » (toute propriété y est un appel au téléphone, `then` compris) : il ne doit
// jamais être la valeur d'une promesse. On rend donc le module JavaScript qui le contient.
const module = () => import('@capacitor/local-notifications');

export type PermissionNative = 'granted' | 'denied' | 'default';
let permissionConnue: PermissionNative = 'default';
/** Dernière autorisation connue, sans attendre (relue à l'ouverture et après chaque demande). */
export const permissionNative = () => permissionConnue;
const retenir = (etat: string): PermissionNative => (permissionConnue = etat === 'granted' ? 'granted' : etat === 'denied' ? 'denied' : 'default');

export async function lirePermissionNative(): Promise<PermissionNative> {
  return retenir((await (await module()).LocalNotifications.checkPermissions()).display);
}

/** Demande l'autorisation au système (Android 13 et plus, iPhone) : à n'appeler que sur un geste de l'utilisateur. */
export async function demanderPermissionNative(): Promise<boolean> {
  const n = (await module()).LocalNotifications;
  const actuel = retenir((await n.checkPermissions()).display);
  if (actuel === 'granted') return true;
  return retenir((await n.requestPermissions()).display) === 'granted';
}

/** Redonne au téléphone la liste entière des alertes : annule celles qui n'ont plus lieu d'être, programme les autres. */
export async function synchroniserNotifications(alertes: AlerteAPlanifier[], maintenant = new Date()): Promise<number> {
  const n = (await module()).LocalNotifications;
  const enAttente = (await n.getPending()).notifications.map((x) => x.id);
  const plan = planifier(alertes, enAttente, maintenant);
  if (plan.aAnnuler.length) await n.cancel({ notifications: plan.aAnnuler.map((id) => ({ id })) });
  // Heure approximative (sans autorisation « alarme exacte ») : pour un rappel à quatre semaines, c'est suffisant.
  if (plan.aProgrammer.length) await n.schedule({ notifications: plan.aProgrammer.map((x) => ({ id: x.id, title: x.title, body: x.body, schedule: { at: x.at, allowWhileIdle: true }, extra: x.extra })) });
  return plan.aProgrammer.length;
}

/** Numéro réservé à la notification d'essai : hors de la plage des alertes (plan.ts), donc jamais confondu avec une vraie. */
const NUMERO_ESSAI = 0x7fffffff;
/**
 * Diagnostic : programme une notification d'essai dans quelques secondes, pour vérifier que ce téléphone les affiche
 * (autorisation, mode « ne pas déranger », économie de batterie). Elle n'annonce aucune échéance.
 */
export async function essayerNotification(dansSecondes = 10): Promise<boolean> {
  if (!(await demanderPermissionNative())) return false;
  const n = (await module()).LocalNotifications;
  await n.schedule({ notifications: [{ id: NUMERO_ESSAI, title: 'Essai de notification', body: 'Tout va bien : ce téléphone vous préviendra avant vos échéances.', schedule: { at: new Date(Date.now() + dansSecondes * 1000), allowWhileIdle: true } }] });
  return true;
}

export async function annulerNotifications(): Promise<void> {
  const n = (await module()).LocalNotifications;
  const enAttente = (await n.getPending()).notifications;
  if (enAttente.length) await n.cancel({ notifications: enAttente.map((x) => ({ id: x.id })) });
}

let ecoute = false;
/** Un toucher sur une notification ouvre l'application sur la voiture concernée. */
export function ecouterNotifications() {
  if (ecoute || !estNatif()) return;
  ecoute = true;
  void module().then((m) => m.LocalNotifications.addListener('localNotificationActionPerformed', () => { location.hash = '#/cockpit'; })).then(() => undefined).catch(() => undefined);
}

/**
 * Remet un fichier (sauvegarde, export) par la feuille de partage du système : une vue web embarquée ne sait pas
 * « télécharger ». Le fichier est écrit dans le dossier temporaire de l'application, puis proposé au partage.
 */
export async function remettreNatif(fichier: File): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const octets = new Uint8Array(await fichier.arrayBuffer());
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  const { uri } = await Filesystem.writeFile({ path: fichier.name, data: btoa(binaire), directory: Directory.Cache });
  try {
    await Share.share({ title: fichier.name, files: [uri] });
  } catch (e) {
    // Partage refermé sans rien choisir : ce n'est pas une erreur.
    if (!/cancel/i.test((e as Error).message ?? '')) throw e;
  }
}

let retourEcoute = false;
/**
 * Bouton Retour d'Android dans l'application installée. Sans ce branchement, il fermerait l'application depuis
 * n'importe quel écran. Règle unique, la même que dans un navigateur : il ferme la feuille ouverte, sinon revient à
 * l'écran précédent ; quand il n'y a plus rien derrière, l'application passe en arrière-plan (elle n'est pas tuée).
 */
export function ecouterRetour() {
  if (retourEcoute || plateformeNative() !== 'android') return;
  retourEcoute = true;
  void import('@capacitor/app').then((m) => m.App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) history.back();
    else void m.App.minimizeApp();
  })).catch(() => { retourEcoute = false; });
}
