import { IOS } from './protection';
import { estNatif, plateformeNative, remettreNatif } from './natif/pont';
import { estTelechargement, nomDuFichier } from './formats';
import { phraseVerifiee, PHRASE_ILLISIBLE, relireSauvegarde, type SauvegardeVerifiee } from './relireSauvegarde';

export { estTelechargement, nomDuFichier } from './formats';

/**
 * Téléchargements de la version téléphone (sauvegarde, exports, instantanés, agendas .ics).
 *
 * Un lien /api/… ne peut pas être une vraie navigation : il n'y a pas de serveur, le fichier est fabriqué par
 * le moteur de la page. Passer par le service worker échoue souvent sur iPhone (fenêtre suspendue, web app
 * installée dont les liens s'ouvrent dans un autre espace de stockage). Le fichier est donc préparé ici, puis :
 * - sur iPhone et iPad, proposé par la feuille de partage du système (« Enregistrer dans Fichiers », Mail…) ;
 * - ailleurs, ou si le partage de fichiers n'existe pas, téléchargé par un lien local (blob:).
 */
type Notifier = (t: { type: 'danger' | 'info' | 'ok'; titre: string; texte?: string; action?: { libelle: string; faire: () => void } }) => void;
const notifier: Notifier = (detail) => window.dispatchEvent(new CustomEvent('cockpit:notifier', { detail }));

/** Lien local : l'adresse blob: est gardée une minute (Safari lit le fichier après le clic). */
function parLien(fichier: File) {
  const url = URL.createObjectURL(fichier);
  const a = Object.assign(document.createElement('a'), { href: url, download: fichier.name, rel: 'noopener' });
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function partager(fichier: File): Promise<boolean> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!IOS || typeof nav.share !== 'function' || !nav.canShare?.({ files: [fichier] })) return false;
  try {
    await nav.share({ files: [fichier], title: fichier.name });
  } catch (e) {
    const nom = (e as { name?: string }).name;
    if (nom === 'AbortError') return true; // partage annulé par l'utilisateur
    if (nom === 'NotAllowedError') {
      // Le geste de l'utilisateur a expiré pendant la préparation : un nouveau toucher suffit.
      notifier({ type: 'info', titre: `${fichier.name} est prêt`, action: { libelle: 'Enregistrer', faire: () => { void nav.share({ files: [fichier], title: fichier.name }).catch(() => parLien(fichier)); } } });
      return true;
    }
    return false;
  }
  return true;
}

/** Remet un fichier déjà prêt : feuille de partage du système sur iPhone et iPad, sinon téléchargement par lien local. */
export async function remettre(fichier: File): Promise<void> {
  // Application installée : la vue web ne sait pas télécharger, le fichier passe par le partage du système.
  if (estNatif()) return remettreNatif(fichier);
  if (!(await partager(fichier))) parLien(fichier);
}

/** Prépare le fichier dans la page et le remet à l'utilisateur. */
export async function livrer(href: string): Promise<void> {
  const url = new URL(href, location.origin);
  try {
    // Application installée : « Me prévenir » programme les notifications du téléphone, sans passer par le calendrier.
    if (estNatif() && url.pathname.endsWith('.ics')) {
      const { activerNotifications } = await import('./notifications');
      if (await activerNotifications()) notifier({ type: 'ok', titre: 'Rappels activés', texte: 'Ce téléphone vous préviendra un mois puis une semaine avant chaque échéance.' });
      else { const { cheminReglagesTelephone } = await import('./composants/EtatNotifications'); notifier({ type: 'info', titre: 'Notifications non autorisées', texte: `Pour être prévenu, autorisez-les : ${cheminReglagesTelephone()}.` }); }
      return;
    }
    const { reponseLocale } = await import('./local/moteur');
    const r = await reponseLocale(url.pathname + url.search);
    if (!r.ok) {
      const corps = await r.text().catch(() => '');
      let message = corps;
      try { message = (JSON.parse(corps) as { erreur?: string }).erreur ?? corps; } catch { /* texte brut */ }
      throw new Error(message || `Erreur ${r.status}`);
    }
    const fichier = new File([await r.blob()], nomDuFichier(r.headers.get('content-disposition'), url.pathname), { type: r.headers.get('content-type') ?? 'application/octet-stream' });
    await remettre(fichier);
    // Sauvegarde : relue aussitôt, comme pour une restauration, pour dire ce qu'elle contient (ou qu'elle est à refaire).
    let verification: SauvegardeVerifiee | undefined;
    let illisible = false;
    if (url.pathname === '/api/sauvegarde') {
      try { verification = await relireSauvegarde(new Uint8Array(await fichier.arrayBuffer())); } catch { illisible = true; }
      notifier(verification ? { type: 'ok', titre: phraseVerifiee(verification), texte: 'Relue en entier : elle se restaurera.' } : { type: 'danger', titre: 'Sauvegarde à refaire', texte: PHRASE_ILLISIBLE });
    }
    // Le fichier existe vraiment : la page peut le noter (date de la dernière sauvegarde…).
    window.dispatchEvent(new CustomEvent(EVENEMENT_FICHIER_PRODUIT, { detail: { chemin: url.pathname, nom: fichier.name, verification, illisible } }));
  } catch (e) {
    notifier({ type: 'danger', titre: 'Fichier non préparé', texte: (e as Error).message });
  }
}

/** Émis une fois un fichier réellement produit et remis à l'utilisateur ; detail : { chemin, nom, verification?, illisible? } (sauvegarde relue). */
export const EVENEMENT_FICHIER_PRODUIT = 'cockpit:fichier-produit';

let installe = false;
/** Intercepte les liens de téléchargement /api/… de toute l'interface (version téléphone). */
export function intercepterTelechargements() {
  if (installe) return;
  installe = true;
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const url = new URL(a.href, location.origin);
    if (url.origin !== location.origin) return;
    // Application iPhone : pas de service worker dans la vue web embarquée, donc tout lien /api/… (original d'un
    // document, page imprimable) est préparé ici et remis par la feuille de partage (Imprimer, Enregistrer…).
    const sansRelais = plateformeNative() === 'ios' && url.pathname.startsWith('/api/');
    if (!sansRelais && !estTelechargement(url.pathname, a.hasAttribute('download'))) return;
    e.preventDefault();
    void livrer(url.href);
  });
}
