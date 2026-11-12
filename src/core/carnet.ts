import { vueEntretien, type RepereEntretien } from './composants.js';
import { assertionsDe, identite, texteValeur, type Etat } from './etat.js';
import type { Assertion } from './types.js';
import { vueKilometrage } from './vues.js';

/**
 * Carnet d'entretien : ce que les documents prouvent, présenté comme un carnet papier.
 * Rien n'est déduit : une intervention n'y figure que si une facture ou une saisie la rapporte,
 * et chaque ligne dit d'où elle vient (facture, procès-verbal, déclaration).
 */

export interface InterventionCarnet {
  lotId: string;
  date: string | null;
  km: number | null;
  atelier: string | null;
  operations: string[];
  recommandations: string[];
  montantCentimes: number | null;
  source: 'facture' | 'declaration';
}

export interface ControleCarnet {
  lotId: string;
  date: string | null;
  km: number | null;
  centre: string | null;
  nature: string;
  resultat: string | null;
  defauts: string[];
  contreVisiteAvant: string | null;
}

export interface MesureCarnet {
  date: string | null;
  texte: string;
  nature: Assertion['nature'];
}

export interface VueCarnet {
  vehicule: { titre: string; plaque: string | null; vin: string | null; premiereImmatriculation: string | null; energie: string | null };
  kmActuel: { km: number; date: string } | null;
  interventions: InterventionCarnet[];
  controles: ControleCarnet[];
  mesures: MesureCarnet[];
  organes: { libelle: string; derniere: string | null; km: number | null; nb: number; statut: string; raison: string }[];
  /** Coût total des interventions dont la facture donne un montant. */
  totalCentimes: number;
}

export function vueCarnet(
  etat: Etat,
  vehiculeId: string,
  aujourdhui: string,
  masquerVin: (vin: string) => string,
  reperes?: Record<string, RepereEntretien>,
  sourceReperes?: string,
): VueCarnet {
  const id = identite(etat, vehiculeId);
  const actives = assertionsDe(etat, vehiculeId);
  const parLot = new Map<string, Assertion[]>();
  for (const a of actives) parLot.set(a.lotId, [...(parLot.get(a.lotId) ?? []), a]);

  const premier = (as: Assertion[], p: string) => as.find((a) => a.predicat === p);
  const dateDe = (as: Assertion[]) =>
    (premier(as, 'ct.date') ?? premier(as, 'document.date'))?.dateEffet ?? as.map((a) => a.dateEffet).filter((d): d is string => !!d).sort()[0] ?? null;
  const kmDe = (as: Assertion[]) => {
    const r = premier(as, 'odometre.releve');
    return r && r.valeur.type === 'nombre' ? r.valeur.nombre : null;
  };
  const texte = (a: Assertion | undefined) => (a ? texteValeur(a) : null);

  const interventions: InterventionCarnet[] = [];
  const controles: ControleCarnet[] = [];
  const mesures: MesureCarnet[] = [];
  for (const lotId of etat.ordreLots) {
    const as = parLot.get(lotId);
    if (!as) continue;
    const doc = etat.documents.get(etat.lots.get(lotId)!.documentId);
    const ops = as.filter((a) => a.predicat === 'operation.realisee');
    if (as.some((a) => a.predicat.startsWith('ct.')) && (doc?.type === 'pv_ct' || premier(as, 'ct.date'))) {
      const nature = premier(as, 'ct.nature');
      controles.push({
        lotId,
        date: dateDe(as),
        km: kmDe(as),
        centre: texte(premier(as, 'ct.centre')),
        nature: nature ? texteValeur(nature) : 'Contrôle technique',
        resultat: texte(premier(as, 'ct.resultat'))?.replace(/^Résultat : /, '') ?? null,
        defauts: as.filter((a) => a.predicat === 'ct.defaut').map(texteValeur),
        contreVisiteAvant: premier(as, 'ct.date_limite_contre_visite')?.valeur.type === 'date' ? (premier(as, 'ct.date_limite_contre_visite')!.valeur as { date: string }).date : null,
      });
    } else if (ops.length) {
      const montant = premier(as, 'cout.facture') ?? premier(as, 'cout.depense');
      interventions.push({
        lotId,
        date: dateDe(as),
        km: kmDe(as),
        atelier: texte(premier(as, 'atelier.nom')),
        operations: ops.map(texteValeur),
        recommandations: as.filter((a) => a.predicat === 'recommandation.atelier').map(texteValeur).map((t) => t.replace(/^Recommandation\s*:\s*/i, '')),
        montantCentimes: montant?.valeur.type === 'montant' ? montant.valeur.centimes : null,
        source: doc?.type === 'facture' ? 'facture' : 'declaration',
      });
    }
    for (const a of as.filter((x) => x.predicat === 'pneu.mesure' || x.predicat === 'pneu.montage' || x.predicat === 'frein.mesure')) {
      mesures.push({ date: a.dateEffet, texte: texteValeur(a), nature: a.nature });
    }
  }
  const parDate = <T extends { date: string | null }>(l: T[]) => l.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));

  const entretien = vueEntretien(etat, vehiculeId, aujourdhui, reperes, sourceReperes);
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  const vin = id['vehicule.vin']?.valeur;
  return {
    vehicule: {
      titre: [id['vehicule.marque']?.valeur, id['vehicule.modele']?.valeur].filter(Boolean).join(' ') || 'Véhicule',
      plaque: id['vehicule.plaque']?.valeur ?? null,
      vin: vin ? masquerVin(vin) : null,
      premiereImmatriculation: id['vehicule.date_premiere_immatriculation']?.valeur ?? null,
      energie: id['vehicule.energie']?.valeur ?? null,
    },
    kmActuel: km.dernier ? { km: km.dernier.km, date: km.dernier.date } : null,
    interventions: parDate(interventions),
    controles: parDate(controles),
    mesures: parDate(mesures),
    organes: entretien.composants.map((c) => ({
      libelle: c.libelle,
      derniere: c.derniere?.date ?? null,
      km: c.derniere?.km ?? null,
      nb: c.nbInterventions,
      statut: c.statut,
      raison: c.raison,
    })),
    totalCentimes: interventions.reduce((s, i) => s + (i.montantCentimes ?? 0), 0),
  };
}
