/**
 * Taille du texte choisie dans l'appli, en plus du réglage du téléphone (essai à froid du 17/11 : Bernard, 81 ans).
 * Toutes les tailles sont en rem : « Normal » suit le téléphone (sur iPhone, Dynamic Type par -apple-system-body).
 * « Grand » et « Très grand » partent de cette taille et l'agrandissent, pour qui n'a pas trouvé le réglage du système
 * ou dont le téléphone ne le transmet pas à l'appli.
 */
export type TailleTexte = 'normal' | 'grand' | 'tres-grand';
const CLE = 'cockpit-taille-texte';
const FACTEUR: Record<TailleTexte, number> = { normal: 1, grand: 1.15, 'tres-grand': 1.3 };
let poseeParNous = false;

export const lireTailleTexte = (): TailleTexte => {
  try {
    const t = localStorage.getItem(CLE);
    return t === 'grand' || t === 'tres-grand' ? t : 'normal';
  } catch {
    return 'normal';
  }
};

export function appliquerTailleTexte(t: TailleTexte) {
  const html = document.documentElement;
  // Taille de base du téléphone : relue sans notre réglage, pour suivre un changement fait entre-temps dans le système.
  if (poseeParNous) { html.style.fontSize = ''; poseeParNous = false; }
  if (t === 'normal') return;
  const base = parseFloat(getComputedStyle(html).fontSize) || 16;
  // Les deux réglages se cumulent : le téléphone déjà très agrandi (200 % sur Android, 32 px) n'est pas agrandi encore.
  const cible = Math.min(base * FACTEUR[t], Math.max(base, 32));
  html.style.fontSize = `${Math.round(cible * 10) / 10}px`;
  poseeParNous = true;
}

export function choisirTailleTexte(t: TailleTexte) {
  appliquerTailleTexte(t);
  try { localStorage.setItem(CLE, t); } catch { /* stockage indisponible : le choix vaut pour la session */ }
}

appliquerTailleTexte(lireTailleTexte());
// Retour dans l'appli après un passage par les réglages du téléphone : on repart de la nouvelle taille du système.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && poseeParNous) appliquerTailleTexte(lireTailleTexte()); });
