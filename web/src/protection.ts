/**
 * Protection des données de l'appareil contre l'effacement par le navigateur (version téléphone).
 *
 * - « Stockage persistant » (navigator.storage.persist) : sans lui, le navigateur peut tout effacer quand il
 *   manque de place. Chrome l'accorde seul (site installé, très utilisé…), sans rien demander.
 * - Safari sur iPhone, dans un onglet : tout ce que le site a enregistré est effacé après 7 jours d'utilisation
 *   de Safari sans ouvrir l'application. Une web app ajoutée à l'écran d'accueil n'est pas concernée.
 * - Navigation privée : tout disparaît à la fermeture ; on le repère à un espace disponible très réduit.
 * L'état est dit tel quel dans Sauvegarde, jamais supposé.
 */
export const IOS = typeof navigator !== 'undefined'
  && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export const installee = () =>
  // Application venue d'un store (emballage Capacitor) : elle est installée par définition.
  (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true
  || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export interface EtatProtection {
  /** null : le navigateur ne dit pas si le stockage est persistant. */
  persiste: boolean | null;
  installee: boolean;
  ios: boolean;
  usage: number | null;
  quota: number | null;
  /** Espace très réduit : probablement une fenêtre de navigation privée. */
  espaceReduit: boolean;
}

export async function etatProtection(): Promise<EtatProtection> {
  const s = navigator.storage;
  const persiste = s?.persisted ? await s.persisted().catch(() => null) : null;
  const est = s?.estimate ? await s.estimate().catch(() => null) : null;
  const quota = est?.quota ?? null;
  return { persiste, installee: installee(), ios: IOS, usage: est?.usage ?? null, quota, espaceReduit: quota !== null && quota < 300 * 1024 * 1024 };
}

const abonnes = new Set<() => void>();
export const surProtection = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };

/** Demande le stockage persistant ; renvoie la réponse du navigateur (false s'il ne sait pas le faire). */
export async function demanderProtection(): Promise<boolean> {
  const s = navigator.storage;
  if (!s?.persist) return false;
  if (await s.persisted?.().catch(() => false)) return true;
  const r = await s.persist().catch(() => false);
  for (const f of abonnes) f();
  return r;
}

let surveille = false;
/** Après une installation, le navigateur accorde souvent la persistance : on la redemande. */
export function surveillerInstallation() {
  if (surveille || typeof window === 'undefined') return;
  surveille = true;
  window.addEventListener('appinstalled', () => { void demanderProtection(); });
}

/**
 * À chaque ouverture, s'il y a déjà des données à soi et que le navigateur ne s'est pas encore engagé à les garder,
 * on le lui redemande : Chrome et Safari répondent sans rien afficher (ils accordent selon l'usage, l'installation
 * sur l'écran d'accueil…), donc un refus d'hier peut devenir un accord aujourd'hui. Firefox, lui, pose la question
 * à l'utilisateur : on ne la déclenche pas à l'ouverture, seulement depuis la page Sauvegarde.
 */
export function redemanderProtectionAuDemarrage() {
  if (typeof window === 'undefined' || /Firefox|FxiOS/.test(navigator.userAgent)) return;
  let aDesDonnees = false;
  try { aDesDonnees = localStorage.getItem('cockpit.donnees') !== null || localStorage.getItem('cockpit.debut') !== null; } catch { /* stockage indisponible */ }
  if (!aDesDonnees) return;
  const demander = () => { void navigator.storage?.persisted?.().then((ok) => { if (!ok) void demanderProtection(); }).catch(() => undefined); };
  if (document.readyState === 'complete') demander(); else window.addEventListener('load', demander, { once: true });
}
