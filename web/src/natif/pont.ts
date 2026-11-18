/**
 * Pont vers le téléphone quand l'application est installée depuis un store (emballage Capacitor).
 * Dans un navigateur, `estNatif()` est faux et rien d'ici n'est chargé : la version web ne change pas.
 * Tout reste sur le téléphone : les notifications sont programmées localement, aucun serveur ne les envoie.
 */
import { planifier, type AlerteAPlanifier } from './plan';
import { ecranDuRaccourci } from './raccourcis';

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

/**
 * Canal Android des rappels : son et vibration de notification ordinaires (le canal « Default » du module sonne comme une
 * alarme, même en silencieux), nom lisible dans les réglages du téléphone, contenu visible écran verrouillé (sans plaque).
 */
const CANAL = { id: 'echeances', name: 'Échéances de la voiture', description: 'Contrôle technique, vidange, pneus… un peu avant la date.', importance: 3 as const, visibility: 1 as const, vibration: true };
const CLE_CANAL = 'notifications-canal';
/** Numéro réservé à la notification d'essai : hors de la plage des alertes (plan.ts), donc jamais confondu avec une vraie. */
const NUMERO_ESSAI = 0x7fffffff;
const lireLocal = (cle: string) => { try { return localStorage.getItem(cle); } catch { return null; } };
const ecrireLocal = (cle: string, valeur: string) => { try { localStorage.setItem(cle, valeur); } catch { /* sans stockage : migration refaite, sans gravité */ } };

/** Redonne au téléphone la liste entière des alertes : annule celles qui n'ont plus lieu d'être, programme les autres. */
export async function synchroniserNotifications(alertes: AlerteAPlanifier[], maintenant = new Date()): Promise<number> {
  const n = (await module()).LocalNotifications;
  let enAttente = (await n.getPending()).notifications.map((x) => x.id);
  if (plateformeNative() === 'android') {
    // Android 7 n'a pas de canaux (le module refuse l'appel) : on programme quand même, sur le canal par défaut.
    await n.createChannel(CANAL).catch(() => undefined);
    // Alertes programmées avant ce canal : elles sonneraient sur le canal « Default » du module (son d'alarme, même
    // téléphone en silencieux). On les annule une fois, et le plan les reprogramme toutes sur « Échéances ».
    if (lireLocal(CLE_CANAL) !== CANAL.id) {
      const anciennes = enAttente.filter((id) => id !== NUMERO_ESSAI);
      if (anciennes.length) await n.cancel({ notifications: anciennes.map((id) => ({ id })) });
      enAttente = enAttente.filter((id) => id === NUMERO_ESSAI);
      ecrireLocal(CLE_CANAL, CANAL.id);
    }
  }
  const plan = planifier(alertes, enAttente, maintenant);
  if (plan.aAnnuler.length) await n.cancel({ notifications: plan.aAnnuler.map((id) => ({ id })) });
  // Heure approximative (sans autorisation « alarme exacte ») : pour un rappel à quatre semaines, c'est suffisant.
  // isExactNotification à false est indispensable : par défaut, le module Android ouvrirait à chaque programmation
  // l'écran des réglages « Alarmes et rappels » pour demander une autorisation que l'application ne déclare pas.
  if (plan.aProgrammer.length) await n.schedule({ notifications: plan.aProgrammer.map((x) => ({ id: x.id, title: x.title, body: x.body, schedule: { at: x.at, allowWhileIdle: true }, isExactNotification: false, channelId: CANAL.id, extra: x.extra })) });
  return plan.aProgrammer.length;
}

/**
 * Diagnostic : programme une notification d'essai dans quelques secondes, pour vérifier que ce téléphone les affiche
 * (autorisation, mode « ne pas déranger », économie de batterie). Elle n'annonce aucune échéance.
 */
export async function essayerNotification(dansSecondes = 10): Promise<boolean> {
  if (!(await demanderPermissionNative())) return false;
  const n = (await module()).LocalNotifications;
  if (plateformeNative() === 'android') await n.createChannel(CANAL).catch(() => undefined);
  await n.schedule({ notifications: [{ id: NUMERO_ESSAI, title: 'Essai de notification', body: 'Tout va bien : ce téléphone vous préviendra avant vos échéances.', schedule: { at: new Date(Date.now() + dansSecondes * 1000), allowWhileIdle: true }, isExactNotification: false, channelId: CANAL.id }] });
  return true;
}

export async function annulerNotifications(): Promise<void> {
  const n = (await module()).LocalNotifications;
  const enAttente = (await n.getPending()).notifications;
  if (enAttente.length) await n.cancel({ notifications: enAttente.map((x) => ({ id: x.id })) });
}

let ecoute = false;
/**
 * Un toucher sur une notification ouvre l'application sur la voiture concernée, application fermée comprise (le
 * système garde l'événement jusqu'à ce que la page l'écoute). La voiture est retenue comme voiture choisie.
 */
export function ecouterNotifications() {
  if (ecoute || !estNatif()) return;
  ecoute = true;
  void module().then((m) => m.LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const vehiculeId = (action?.notification?.extra as { vehiculeId?: unknown } | undefined)?.vehiculeId;
    if (typeof vehiculeId === 'string' && vehiculeId) {
      try { localStorage.setItem('vehicule', vehiculeId); } catch { /* stockage refusé : la page suit l'événement */ }
      window.dispatchEvent(new CustomEvent('cockpit:choisir-vehicule', { detail: vehiculeId }));
    }
    location.hash = '#/cockpit';
  })).then(() => undefined).catch(() => { ecoute = false; });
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

/**
 * Scanner de documents de Google (ML Kit) sur Android : coupé. Il lit sur le téléphone, mais envoie à Google des
 * mesures d'usage (modèle du téléphone, version de l'application, identifiant d'installation), ce qui contredit
 * « rien n'est envoyé » et devrait être déclaré sur Google Play. Ben a choisi le 16/11/2026 de le garder coupé.
 * Pour l'activer un jour : passer ceci à vrai ET retirer le
 * module de la liste `android.includePlugins` de capacitor.config.ts.
 */
const SCANNER_ANDROID = false;
let scannerEnPanne = false;
/**
 * Vrai quand l'application installée peut ouvrir le scanner de documents du système (VisionKit sur iPhone, qui ne
 * transmet rien). Il trouve les bords de la page, redresse la perspective et recadre : le moteur de lecture reçoit
 * une page nette au lieu d'une photo de travers. Tout se passe sur le téléphone.
 */
export const scannerDisponible = () => !scannerEnPanne && (plateformeNative() === 'ios' || (SCANNER_ANDROID && plateformeNative() === 'android'));

/** Erreur du scanner qui veut dire « pas ici » (téléphone sans services Google, émulateur, module absent). */
const indisponible = (message: string) => /not ?(supported|available|implemented)|unavailable|unimplemented|play services|emulator|simulator/i.test(message);

/**
 * Ouvre le scanner du système. Rend les pages scannées (JPEG), une liste vide si la personne a refermé le scanner,
 * ou null s'il ne peut pas servir sur ce téléphone : l'appelant ouvre alors l'appareil photo ordinaire. Après un
 * échec, le scanner n'est plus proposé jusqu'à la prochaine ouverture de l'application.
 */
export async function scannerDocument(maintenant = new Date()): Promise<File[] | null> {
  let chemins: string[];
  try {
    const m = await import('@capgo/capacitor-document-scanner');
    // Le module natif n'est jamais la valeur d'une promesse (voir plus haut) : on garde le résultat, pas le module.
    const r = await m.DocumentScanner.scanDocument({
      // Une page à la fois sur Android : le scanner se referme dès la page validée (un geste de moins).
      // L'iPhone (VisionKit) laisse prendre plusieurs pages : toutes sont gardées, chacune lue comme un document.
      ...(plateformeNative() === 'android' ? { maxNumDocuments: 1 } : {}),
      // Pas de filtre ni de « nettoyage » : le moteur de lecture préfère la page telle quelle, simplement redressée.
      scannerMode: m.ScannerMode.Base,
      croppedImageQuality: 95,
      responseType: m.ResponseType.ImageFilePath,
    });
    if (r.status === 'cancel') return [];
    chemins = r.scannedImages ?? [];
  } catch (e) {
    const message = (e as Error)?.message ?? String(e);
    if (/cancel/i.test(message)) return [];
    scannerEnPanne = true;
    if (!indisponible(message)) console.warn('Scanner de documents', message);
    return null;
  }
  const versAdresse = (chemin: string) => {
    const c = capacitor() as (CapacitorGlobal & { convertFileSrc?: (p: string) => string }) | undefined;
    return c?.convertFileSrc ? c.convertFileSrc(chemin) : chemin;
  };
  const jour = maintenant.toISOString().slice(0, 10);
  const pages = await Promise.all(chemins.map(async (chemin, i) => {
    const reponse = await fetch(versAdresse(chemin));
    if (!reponse.ok) throw new Error(`Page scannée illisible (${reponse.status})`);
    const blob = await reponse.blob();
    return new File([blob], `scan-${jour}${chemins.length > 1 ? `-${i + 1}` : ''}.jpg`, { type: 'image/jpeg', lastModified: maintenant.getTime() });
  }));
  return pages;
}

/** Module propre à l'application Android (android/app/…/PartageRecu.java) : documents reçus par « Partager ». */
type PartageRecuModule = {
  recuperer(): Promise<{ fichiers: { chemin: string; nom: string; type: string }[] }>;
  addListener(evenement: 'recu', rappel: () => void): Promise<unknown>;
};
let partageRecu: PartageRecuModule | undefined;
// Le module natif reste dans cette variable et n'est jamais rendu par une promesse (voir plus haut).
async function avecPartage<T>(f: (m: PartageRecuModule) => Promise<T>): Promise<T> {
  const { registerPlugin } = await import('@capacitor/core');
  partageRecu ??= registerPlugin<PartageRecuModule>('PartageRecu');
  return f(partageRecu);
}

// iPhone : « Ouvrir dans Cockpit » (types de documents déclarés dans ios/App/App/Info.plist). iOS recopie le
// document dans l'application et la prévient par une adresse file:// ; elles attendent ici d'être lues.
const recusIos: string[] = [];

/**
 * Application installée : documents reçus d'une autre application, remis une seule fois. Android : « Partager vers
 * Cockpit » (module PartageRecu). iPhone : « Ouvrir dans Cockpit ». Liste vide dans un navigateur (le service
 * worker s'en charge).
 */
export async function documentsPartagesNatifs(): Promise<File[]> {
  const plateforme = plateformeNative();
  if (!plateforme) return [];
  const fichiers = plateforme === 'android'
    ? (await avecPartage((m) => m.recuperer())).fichiers
    : recusIos.splice(0).map((adresse) => {
      let nom = '';
      try { nom = decodeURIComponent(adresse.split('/').pop() ?? ''); } catch { /* nom illisible : on s'en passe */ }
      return { chemin: adresse, nom, type: '' };
    });
  const c = capacitor() as (CapacitorGlobal & { convertFileSrc?: (p: string) => string }) | undefined;
  const recus: File[] = [];
  for (const f of fichiers) {
    try {
      const reponse = await fetch(c?.convertFileSrc ? c.convertFileSrc(f.chemin) : f.chemin);
      if (!reponse.ok) continue;
      const contenu = await reponse.blob();
      recus.push(new File([contenu], f.nom || 'document partagé', { type: f.type || contenu.type }));
    } catch { /* copie illisible : les autres documents passent quand même */ }
  }
  return recus;
}

let rappelPartage: (() => void) | undefined;
/** Un document reçu pendant que l'application est ouverte (ou qui l'a ouverte) : `rappel` va le chercher. */
export function ecouterPartagesNatifs(rappel: () => void) {
  const plateforme = plateformeNative();
  if (!plateforme) return;
  // Une seule écoute, qui appelle toujours le dernier rappel donné.
  const premiere = !rappelPartage;
  rappelPartage = rappel;
  if (!premiere) return;
  if (plateforme === 'android') {
    void avecPartage((m) => m.addListener('recu', () => rappelPartage?.())).then(() => undefined).catch(() => { rappelPartage = undefined; });
    return;
  }
  const recevoir = (adresse: string | undefined) => {
    if (!adresse || !/^file:/i.test(adresse) || recusIos.includes(adresse)) return;
    recusIos.push(adresse);
    rappelPartage?.();
  };
  void import('@capacitor/app').then(async (m) => {
    await m.App.addListener('appUrlOpen', ({ url }) => recevoir(url));
    // Application lancée par le document : l'adresse est celle du lancement.
    recevoir((await m.App.getLaunchUrl())?.url);
  }).catch(() => { rappelPartage = undefined; });
}

let raccourcisEcoutes = false;
/** Appui long sur l'icône de l'application installée : le raccourci choisi ouvre son écran, lancement compris. */
export function ecouterRaccourcis() {
  if (raccourcisEcoutes || !estNatif()) return;
  raccourcisEcoutes = true;
  const aller = (adresse: string | undefined) => {
    const ecran = ecranDuRaccourci(adresse);
    if (ecran && location.hash !== ecran) location.hash = ecran;
  };
  void import('@capacitor/app').then(async (m) => {
    await m.App.addListener('appUrlOpen', ({ url }) => aller(url));
    aller((await m.App.getLaunchUrl())?.url);
  }).catch(() => { raccourcisEcoutes = false; });
}
