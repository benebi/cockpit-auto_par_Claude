import { assertionsDe, type Etat } from './etat.js';
import { vueKilometrage } from './vues.js';
import { MOTS_RENDEZ_VOUS } from './phraseEntretien.js';

/**
 * Pense-bêtes : notes libres de l'utilisateur, avec une échéance en date et/ou en kilométrage.
 * Ce sont des déclarations : l'application ne les rattache à aucun document et ne les ferme jamais d'elle-même.
 */
export interface PenseBete {
  id: string;
  /** note : pense-bête écrit comme tel ; remarque : observation saisie dans « Noter » (« bruit en freinant »). */
  origine: 'note' | 'remarque';
  lotId: string;
  texte: string;
  date: string | null;
  km: number | null;
  noteLe: string | null;
  fait: { le: string | null; lotId: string } | null;
  /** du : la date est passée ou le kilométrage connu est atteint. passe : un rendez-vous dont le jour est passé, il n'y a plus rien à faire. */
  etat: 'du' | 'a_venir' | 'sans_echeance' | 'passe' | 'fait';
  joursRestants: number | null;
  kmRestants: number | null;
}

export function vuePenseBetes(etat: Etat, vehiculeId: string, aujourdhui: string): PenseBete[] {
  const kmActuel = vueKilometrage(etat, vehiculeId, aujourdhui).dernier?.km ?? null;
  const faits = new Map<string, { le: string | null; lotId: string }>();
  for (const f of assertionsDe(etat, vehiculeId, 'pense_bete.fait')) {
    if (f.valeur.type === 'pense_bete' && f.valeur.ref && !faits.has(f.valeur.ref)) faits.set(f.valeur.ref, { le: f.dateEffet, lotId: f.lotId });
  }
  const ordre = { du: 0, a_venir: 1, sans_echeance: 2, passe: 3, fait: 4 } as const;
  const notes = assertionsDe(etat, vehiculeId, 'pense_bete.note')
    .filter((a) => a.valeur.type === 'pense_bete')
    .map((a): PenseBete => {
      const v = a.valeur as Extract<typeof a.valeur, { type: 'pense_bete' }>;
      const joursRestants = v.date ? Math.round((Date.parse(v.date) - Date.parse(aujourdhui)) / 86_400_000) : null;
      const kmRestants = v.km !== null && kmActuel !== null ? v.km - kmActuel : null;
      const fait = faits.get(a.id) ?? null;
      const du = (joursRestants !== null && joursRestants <= 0) || (kmRestants !== null && kmRestants <= 0);
      const rdvPasse = joursRestants !== null && joursRestants < 0 && v.km === null && MOTS_RENDEZ_VOUS.test(v.texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' '));
      return {
        id: a.id, origine: 'note', lotId: a.lotId, texte: v.texte, date: v.date, km: v.km, noteLe: a.dateEffet, fait, joursRestants, kmRestants,
        // « rdv garage mardi 14h » : le lendemain, le rendez-vous a eu lieu (ou non), ce n'est pas une tâche en retard.
        etat: fait ? 'fait' : rdvPasse ? 'passe' : du ? 'du' : v.date || v.km !== null ? 'a_venir' : 'sans_echeance',
      };
    });
  // Les remarques libres rejoignent les notes : sans échéance, fermées seulement par l'utilisateur.
  const remarques = assertionsDe(etat, vehiculeId, 'observation.symptome')
    .filter((a) => a.valeur.type === 'texte')
    .map((a): PenseBete => {
      const fait = faits.get(a.id) ?? null;
      return {
        id: a.id, origine: 'remarque', lotId: a.lotId, texte: (a.valeur as { texte: string }).texte, date: null, km: null, noteLe: a.enregistreeLe?.slice(0, 10) ?? a.dateEffet,
        fait, joursRestants: null, kmRestants: null, etat: fait ? 'fait' : 'sans_echeance',
      };
    });
  return [...notes, ...remarques]
    .sort((x, y) => ordre[x.etat] - ordre[y.etat] || (x.date ?? '9999').localeCompare(y.date ?? '9999') || (x.km ?? 1e12) - (y.km ?? 1e12) || (y.noteLe ?? '').localeCompare(x.noteLe ?? ''));
}
