import { assertionsDe, type Etat } from './etat.js';
import type { Assertion } from './types.js';
import { masquerNumero } from './contraventions.js';

/**
 * Avis de paiement d'un forfait post-stationnement (FPS) : ce n'est pas une amende mais une redevance de la commune.
 * Délais propres (service-public.gouv.fr, F34440) : paiement sous 3 mois et recours administratif préalable (RAPO)
 * sous 1 mois, comptés depuis la notification de l'avis ; la minoration éventuelle est fixée par la collectivité
 * et imprimée sur l'avis. L'application ne paie rien et n'envoie rien.
 */

export interface ReglesStationnement {
  paiementMois: number;
  rapoMois: number;
  tribunalMois: number;
  majorationPourcent: number;
  majorationMinCentimes: number;
  source: string;
  lienSource?: string;
  lienPaiement?: string;
}

export type SuiteStationnement = 'paye' | 'rapo';
export const SUITES_STATIONNEMENT: Record<SuiteStationnement, string> = { paye: 'Payé', rapo: 'Recours envoyé' };

export interface VueStationnement {
  /** Lot du document : identifie l'avis. */
  id: string;
  documentId: string | null;
  dateConstat: string | null;
  dateAvis: string | null;
  lieu: string | null;
  numero: string | null;
  montantCentimes: number | null;
  minoreCentimes: number | null;
  /** Date limite imprimée sur l'avis, si elle a été lue : c'est elle qui fait foi. */
  dateLimiteAvis: string | null;
  /**
   * Repères calculés depuis la date de l'avis quand la date limite n'a pas été lue. La notification (réception)
   * est postérieure à cette date : ces repères sont prudents (au plus tôt), jamais plus tardifs que la réalité.
   */
  reperes: { paiement: string; rapo: string } | null;
  suite: { type: SuiteStationnement; le: string | null; lotId: string; centimesPayes: number | null } | null;
  prochaineLimite: { date: string; libelle: string; joursRestants: number } | null;
}

const montant = (a: Assertion | undefined) => (a?.valeur.type === 'montant' ? a.valeur.centimes : null);
const date = (a: Assertion | undefined) => (a?.valeur.type === 'date' ? a.valeur.date : null);
const texte = (a: Assertion | undefined) => (a?.valeur.type === 'texte' ? a.valeur.texte : null);
const jours = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);
export function ajouterMois(d: string, n: number): string {
  const [a, m, j] = d.split('-').map(Number) as [number, number, number];
  const cible = new Date(Date.UTC(a, m - 1 + n, 1));
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(j, dernier));
  return cible.toISOString().slice(0, 10);
}

export const valeurSuiteStationnement = (type: SuiteStationnement, avisId: string) => `${type}:${avisId}`;

export function vueStationnement(etat: Etat, vehiculeId: string, aujourdhui: string, r: ReglesStationnement): VueStationnement[] {
  const lots = new Map<string, Assertion[]>();
  // Ce que dit l'avis est montré même encore à vérifier : c'est une information, pas une dépense.
  for (const a of assertionsDe(etat, vehiculeId, undefined, 'toutes').filter((x) => x.predicat.startsWith('stationnement.') && x.predicat !== 'stationnement.suite')) {
    lots.set(a.lotId, [...(lots.get(a.lotId) ?? []), a]);
  }
  const suites = new Map<string, VueStationnement['suite']>();
  for (const s of assertionsDe(etat, vehiculeId, 'stationnement.suite')) {
    if (s.valeur.type !== 'texte') continue;
    const [type, avis] = s.valeur.texte.split(':');
    const paye = assertionsDe(etat, vehiculeId, 'cout.depense').find((d) => d.lotId === s.lotId);
    if (avis && type && type in SUITES_STATIONNEMENT) suites.set(avis, { type: type as SuiteStationnement, le: s.dateEffet, lotId: s.lotId, centimesPayes: montant(paye) });
  }
  return [...lots.entries()].map(([id, faits]): VueStationnement => {
    const de = (p: string) => faits.find((f) => f.predicat === p);
    const dateAvis = date(de('stationnement.date_avis'));
    const dateLimiteAvis = date(de('stationnement.date_limite'));
    const reperes = dateAvis ? { paiement: ajouterMois(dateAvis, r.paiementMois), rapo: ajouterMois(dateAvis, r.rapoMois) } : null;
    const suite = suites.get(id) ?? null;
    const limite = dateLimiteAvis ?? reperes?.paiement ?? null;
    const numero = texte(de('stationnement.numero'));
    return {
      id, documentId: faits[0]?.preuve?.documentId ?? null,
      dateConstat: date(de('stationnement.date_constat')), dateAvis, lieu: texte(de('stationnement.lieu')),
      numero: numero ? masquerNumero(numero) : null,
      montantCentimes: montant(de('stationnement.montant')), minoreCentimes: montant(de('stationnement.montant_minore')),
      dateLimiteAvis, reperes, suite,
      prochaineLimite: !suite && limite ? { date: limite, libelle: dateLimiteAvis ? 'Date limite de paiement (indiquée sur l’avis)' : 'Paiement : 3 mois après réception de l’avis (au plus tôt)', joursRestants: jours(aujourdhui, limite) } : null,
    };
  });
}
