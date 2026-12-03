/**
 * « Me prévenir » (Réglages) : quand le téléphone sonne avant une échéance.
 * Réglage propre à ce téléphone, gardé dans son stockage : un mois avant et une semaine avant par défaut,
 * le jour même sur demande. Les notifications locales appliquent ce choix avant d'être programmées.
 */
export interface ChoixPrevenir { unMois: boolean; uneSemaine: boolean; jourMeme: boolean }

const CLE = 'prevenir';
export const PREVENIR_PAR_DEFAUT: ChoixPrevenir = { unMois: true, uneSemaine: true, jourMeme: false };

export function lirePrevenir(): ChoixPrevenir {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partial<ChoixPrevenir> | null;
    return { ...PREVENIR_PAR_DEFAUT, ...(brut && typeof brut === 'object' ? brut : {}) };
  } catch { return { ...PREVENIR_PAR_DEFAUT }; }
}

export function ecrirePrevenir(choix: ChoixPrevenir): void {
  try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch { /* stockage indisponible : le choix vaut pour la session */ }
  window.dispatchEvent(new CustomEvent('cockpit:prevenir', { detail: choix }));
}

/** Garde les alertes que ce téléphone doit sonner (alertes demandées avec `jourMeme: true`, puis filtrées ici). */
export function filtrerAlertes<T extends { joursAvant: number; rappelDuJour?: boolean }>(alertes: T[], choix: ChoixPrevenir = lirePrevenir()): T[] {
  return alertes.filter((a) => a.rappelDuJour || (a.joursAvant === 30 ? choix.unMois : a.joursAvant === 7 ? choix.uneSemaine : a.joursAvant === 0 ? choix.jourMeme : true));
}
