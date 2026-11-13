import { assertionsDe, texteValeur, type Etat } from './etat.js';

/**
 * Assurance : ce que dit la dernière attestation connue. Une attestation expirée ne prouve pas
 * que le véhicule n'est plus assuré (le contrat peut avoir été reconduit) ; elle prouve seulement
 * qu'aucun document plus récent n'a été ajouté.
 */

export interface ReglesAssurance { rappelJoursAvant: number; source: string; resiliation: string; obligation?: string }

export interface VueAssurance {
  assureur: string | null;
  /** Numéro de contrat masqué : seuls les 3 derniers caractères sont visibles. */
  contrat: string | null;
  debut: string;
  fin: string;
  joursRestants: number;
  statut: 'valide' | 'bientot' | 'expiree';
  cotisationCentimes: number | null;
  documentId: string | null;
  assertionId: string;
}

const jours = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);
export const masquerContrat = (c: string) => (c.length <= 3 ? '•••' : `••• ${c.replace(/\s+/g, '').slice(-3)}`);

export function vueAssurance(etat: Etat, vehiculeId: string, aujourdhui: string, regles: ReglesAssurance): VueAssurance | null {
  const fins = assertionsDe(etat, vehiculeId, 'assurance.fin').filter((a) => a.valeur.type === 'date');
  // La plus récente par date de fin ; à égalité, la dernière enregistrée.
  const derniere = fins.sort((a, b) => (a.valeur.type === 'date' && b.valeur.type === 'date' ? a.valeur.date.localeCompare(b.valeur.date) : 0) || a.enregistreeLe.localeCompare(b.enregistreeLe)).at(-1);
  if (!derniere || derniere.valeur.type !== 'date') return null;
  const memeLot = (p: string) => assertionsDe(etat, vehiculeId, p).find((a) => a.lotId === derniere.lotId);
  const debut = memeLot('assurance.debut');
  const fin = derniere.valeur.date;
  const restants = jours(aujourdhui, fin);
  const cotisation = memeLot('assurance.cotisation');
  const contrat = memeLot('assurance.contrat');
  return {
    assureur: memeLot('assurance.assureur') ? texteValeur(memeLot('assurance.assureur')!) : null,
    contrat: contrat ? masquerContrat(texteValeur(contrat)) : null,
    debut: debut?.valeur.type === 'date' ? debut.valeur.date : derniere.dateEffet ?? fin,
    fin,
    joursRestants: restants,
    statut: restants < 0 ? 'expiree' : restants <= regles.rappelJoursAvant ? 'bientot' : 'valide',
    cotisationCentimes: cotisation?.valeur.type === 'montant' ? cotisation.valeur.centimes : null,
    documentId: derniere.preuve?.documentId ?? null,
    assertionId: derniere.id,
  };
}
