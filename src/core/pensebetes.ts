import { assertionsDe, type Etat } from './etat.js';
import { vueKilometrage } from './vues.js';

/**
 * Pense-bêtes : notes libres de l'utilisateur, avec une échéance en date et/ou en kilométrage.
 * Ce sont des déclarations : l'application ne les rattache à aucun document et ne les ferme jamais d'elle-même.
 */
export interface PenseBete {
  id: string;
  lotId: string;
  texte: string;
  date: string | null;
  km: number | null;
  noteLe: string | null;
  fait: { le: string | null; lotId: string } | null;
  /** du : la date est passée ou le kilométrage connu est atteint. */
  etat: 'du' | 'a_venir' | 'sans_echeance' | 'fait';
  joursRestants: number | null;
  kmRestants: number | null;
}

export function vuePenseBetes(etat: Etat, vehiculeId: string, aujourdhui: string): PenseBete[] {
  const kmActuel = vueKilometrage(etat, vehiculeId, aujourdhui).dernier?.km ?? null;
  const faits = new Map<string, { le: string | null; lotId: string }>();
  for (const f of assertionsDe(etat, vehiculeId, 'pense_bete.fait')) {
    if (f.valeur.type === 'pense_bete' && f.valeur.ref) faits.set(f.valeur.ref, { le: f.dateEffet, lotId: f.lotId });
  }
  const ordre = { du: 0, a_venir: 1, sans_echeance: 2, fait: 3 } as const;
  return assertionsDe(etat, vehiculeId, 'pense_bete.note')
    .filter((a) => a.valeur.type === 'pense_bete')
    .map((a): PenseBete => {
      const v = a.valeur as Extract<typeof a.valeur, { type: 'pense_bete' }>;
      const joursRestants = v.date ? Math.round((Date.parse(v.date) - Date.parse(aujourdhui)) / 86_400_000) : null;
      const kmRestants = v.km !== null && kmActuel !== null ? v.km - kmActuel : null;
      const fait = faits.get(a.id) ?? null;
      const du = (joursRestants !== null && joursRestants <= 0) || (kmRestants !== null && kmRestants <= 0);
      return {
        id: a.id, lotId: a.lotId, texte: v.texte, date: v.date, km: v.km, noteLe: a.dateEffet, fait, joursRestants, kmRestants,
        etat: fait ? 'fait' : du ? 'du' : v.date || v.km !== null ? 'a_venir' : 'sans_echeance',
      };
    })
    .sort((x, y) => ordre[x.etat] - ordre[y.etat] || (x.date ?? '9999').localeCompare(y.date ?? '9999') || (x.km ?? 1e12) - (y.km ?? 1e12) || (y.noteLe ?? '').localeCompare(x.noteLe ?? ''));
}
