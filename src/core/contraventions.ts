import { assertionsDe, type Etat } from './etat.js';
import type { Assertion } from './types.js';

/**
 * Avis de contravention : ce que dit chaque avis, et les dates limites calculées à partir de sa date d'envoi.
 * L'application ne paie rien et ne conteste rien : elle rappelle les délais, puis l'utilisateur indique la suite donnée.
 */

export interface ReglesContravention {
  minoreeJours: number;
  minoreeJoursTelepaiement: number;
  forfaitaireJours: number;
  forfaitaireJoursTelepaiement: number;
  contestationJours: number;
  source: string;
  lienSource?: string;
  paiement: string;
  contestation: string;
  lienContestation?: string;
  /** Payer vaut reconnaissance de l'infraction. */
  avertissementPaiement?: string;
}

export type SuiteContravention = 'payee' | 'contestee' | 'conducteur_designe';
export const SUITES: Record<SuiteContravention, string> = { payee: 'Payée', contestee: 'Contestée', conducteur_designe: 'Conducteur désigné' };

export interface VueContravention {
  /** Lot du document : identifie l'avis. */
  id: string;
  documentId: string | null;
  infraction: string | null;
  dateInfraction: string | null;
  dateEnvoi: string | null;
  /** Numéro masqué : seuls les 3 derniers chiffres sont visibles. */
  numero: string | null;
  minoreeCentimes: number | null;
  forfaitaireCentimes: number | null;
  majoreeCentimes: number | null;
  points: number | null;
  /** Dates limites, absentes si la date d'envoi n'a pas été lue (on ne devine pas). */
  limites: { minoree: string | null; minoreeTelepaiement: string | null; forfaitaire: string; forfaitaireTelepaiement: string; contestation: string } | null;
  /** Suite indiquée ; centimesPayes = montant déclaré par l'utilisateur (jamais déduit de l'avis). */
  suite: { type: SuiteContravention; le: string | null; lotId: string; centimesPayes: number | null } | null;
  /**
   * Montant applicable aujourd'hui selon les délais. « …_en_ligne » : le délai du paiement par courrier ou au guichet est passé,
   * mais le même montant reste payable en ligne (télépaiement) jusqu'à la date prolongée.
   */
  etape: 'minoree' | 'minoree_en_ligne' | 'forfaitaire' | 'forfaitaire_en_ligne' | 'majoree_possible' | 'inconnue' | 'traitee';
  prochaineLimite: { date: string; libelle: string; joursRestants: number } | null;
}

const ajouterJours = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const jours = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);
export const masquerNumero = (n: string) => (n.length <= 3 ? '•••' : `••• ${n.slice(-3)}`);

const montant = (a: Assertion | undefined) => (a?.valeur.type === 'montant' ? a.valeur.centimes : null);
const date = (a: Assertion | undefined) => (a?.valeur.type === 'date' ? a.valeur.date : null);

/** Valeur enregistrée pour la suite d'un avis : « type:lotIdDeLAvis ». */
export const valeurSuite = (type: SuiteContravention, avisId: string) => `${type}:${avisId}`;

export function vueContraventions(etat: Etat, vehiculeId: string, aujourdhui: string, r: ReglesContravention): VueContravention[] {
  const lots = new Map<string, Assertion[]>();
  for (const a of assertionsDe(etat, vehiculeId).filter((x) => x.predicat.startsWith('contravention.') && x.predicat !== 'contravention.suite')) {
    lots.set(a.lotId, [...(lots.get(a.lotId) ?? []), a]);
  }
  const suites = new Map<string, VueContravention['suite']>();
  for (const s of assertionsDe(etat, vehiculeId, 'contravention.suite')) {
    if (s.valeur.type !== 'texte') continue;
    const [type, avis] = s.valeur.texte.split(':');
    const paye = assertionsDe(etat, vehiculeId, 'cout.depense').find((d) => d.lotId === s.lotId);
    if (avis && type && type in SUITES) suites.set(avis, { type: type as SuiteContravention, le: s.dateEffet, lotId: s.lotId, centimesPayes: montant(paye) });
  }
  return [...lots.entries()]
    .map(([id, faits]): VueContravention => {
      const de = (p: string) => faits.find((f) => f.predicat === p);
      const envoi = date(de('contravention.date_envoi'));
      const minoree = montant(de('contravention.montant_minore'));
      const limites = envoi
        ? {
            minoree: minoree !== null ? ajouterJours(envoi, r.minoreeJours) : null,
            minoreeTelepaiement: minoree !== null ? ajouterJours(envoi, r.minoreeJoursTelepaiement) : null,
            forfaitaire: ajouterJours(envoi, r.forfaitaireJours),
            forfaitaireTelepaiement: ajouterJours(envoi, r.forfaitaireJoursTelepaiement),
            contestation: ajouterJours(envoi, r.contestationJours),
          }
        : null;
      const suite = suites.get(id) ?? null;
      let etape: VueContravention['etape'] = 'inconnue';
      let prochaineLimite: VueContravention['prochaineLimite'] = null;
      if (suite) etape = 'traitee';
      else if (limites) {
        // La majoration ne s'applique qu'au-delà du délai du paiement en ligne (30 jours pour la minorée, 60 pour la forfaitaire).
        if (limites.minoree && aujourdhui <= limites.minoree) {
          etape = 'minoree';
          prochaineLimite = { date: limites.minoree, libelle: 'Fin du tarif minoré', joursRestants: jours(aujourdhui, limites.minoree) };
        } else if (limites.minoreeTelepaiement && aujourdhui <= limites.minoreeTelepaiement) {
          etape = 'minoree_en_ligne';
          prochaineLimite = { date: limites.minoreeTelepaiement, libelle: 'Fin du tarif minoré en paiement en ligne', joursRestants: jours(aujourdhui, limites.minoreeTelepaiement) };
        } else if (aujourdhui <= limites.forfaitaire) {
          etape = 'forfaitaire';
          prochaineLimite = { date: limites.forfaitaire, libelle: "Fin du délai de paiement de l'amende forfaitaire", joursRestants: jours(aujourdhui, limites.forfaitaire) };
        } else if (aujourdhui <= limites.forfaitaireTelepaiement) {
          etape = 'forfaitaire_en_ligne';
          prochaineLimite = { date: limites.forfaitaireTelepaiement, libelle: "Fin du délai de paiement en ligne de l'amende forfaitaire", joursRestants: jours(aujourdhui, limites.forfaitaireTelepaiement) };
        } else {
          etape = 'majoree_possible';
          prochaineLimite = { date: limites.forfaitaireTelepaiement, libelle: "Délai de paiement de l'amende forfaitaire dépassé", joursRestants: jours(aujourdhui, limites.forfaitaireTelepaiement) };
        }
      }
      const numero = de('contravention.numero');
      const points = de('contravention.points');
      const infraction = de('contravention.infraction');
      return {
        id, documentId: faits[0]?.preuve?.documentId ?? null,
        infraction: infraction?.valeur.type === 'texte' ? infraction.valeur.texte : null,
        dateInfraction: date(de('contravention.date_infraction')), dateEnvoi: envoi,
        numero: numero?.valeur.type === 'texte' ? masquerNumero(numero.valeur.texte) : null,
        minoreeCentimes: minoree, forfaitaireCentimes: montant(de('contravention.montant_forfaitaire')), majoreeCentimes: montant(de('contravention.montant_majore')),
        points: points?.valeur.type === 'nombre' ? points.valeur.nombre : null,
        limites, suite, etape, prochaineLimite,
      };
    })
    .sort((a, b) => (a.etape === 'traitee' ? 1 : 0) - (b.etape === 'traitee' ? 1 : 0) || (b.dateEnvoi ?? b.dateInfraction ?? '').localeCompare(a.dateEnvoi ?? a.dateInfraction ?? ''));
}
