/**
 * Invitation à mettre l'application sur l'écran d'accueil.
 * Le navigateur n'annonce qu'une fois qu'il sait l'installer (Chrome sur Android) : on garde cette annonce
 * dès le démarrage, pour ne la proposer qu'après le premier bénéfice. Un refus est définitif sur cet appareil.
 */
interface EvenementInstallation extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const CLE = 'cockpit.installer.refus';
let annonce: EvenementInstallation | null = null;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); annonce = e as EvenementInstallation; prevenir(); });
  window.addEventListener('appinstalled', () => { annonce = null; prevenir(); });
}

export const surInstallation = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
export const installable = () => annonce !== null;
export const refusee = () => { try { return localStorage.getItem(CLE) === '1'; } catch { return false; } };
export const refuser = () => { try { localStorage.setItem(CLE, '1'); } catch { /* stockage indisponible : le refus vaut pour la session */ } annonce = null; prevenir(); };

/** Ouvre la fenêtre d'installation du navigateur ; quelle que soit la réponse, on ne redemande plus. */
export async function installer(): Promise<boolean> {
  const e = annonce;
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  refuser();
  return outcome === 'accepted';
}
