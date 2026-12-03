import { CATALOGUE } from './catalogue.js';
import type { Assertion, DocumentRecu, EntreeJournal, Lot, Statut } from './types.js';

/**
 * Projection : l'état courant est recalculé en rejouant le journal.
 * Rien ici n'écrit ; on peut tout reconstruire à tout moment.
 */
export interface VehiculeProjete {
  id: string;
  confirme: boolean;
  creeLe: string;
}

export interface Etat {
  documents: Map<string, DocumentRecu>;
  lots: Map<string, Lot>;
  vehicules: Map<string, VehiculeProjete>;
  assertions: Map<string, Assertion>;
  /** Ordre d'arrivée des lots, pour « dernières informations ajoutées ». */
  ordreLots: string[];
}

export function projeter(entrees: readonly EntreeJournal[]): Etat {
  const etat: Etat = { documents: new Map(), lots: new Map(), vehicules: new Map(), assertions: new Map(), ordreLots: [] };
  for (const e of entrees) {
    switch (e.type) {
      case 'document':
        etat.documents.set(e.document.id, e.document);
        break;
      case 'vehicule_cree':
        etat.vehicules.set(e.vehiculeId, { id: e.vehiculeId, confirme: e.confirme, creeLe: e.le });
        break;
      case 'vehicule_confirme': {
        const v = etat.vehicules.get(e.vehiculeId);
        if (v) v.confirme = true;
        break;
      }
      case 'lot':
        etat.lots.set(e.lot.id, { ...e.lot });
        etat.ordreLots.push(e.lot.id);
        break;
      case 'lot_etat': {
        const l = etat.lots.get(e.lotId);
        if (l) {
          l.etat = e.etat;
          if (e.vehiculeId) l.vehiculeId = e.vehiculeId;
          if (e.vehiculeId && e.deplacer) {
            for (const a of etat.assertions.values()) if (a.lotId === e.lotId) a.vehiculeId = e.vehiculeId;
          }
          l.explication = e.motif;
        }
        break;
      }
      case 'assertion':
        etat.assertions.set(e.assertion.id, { ...e.assertion });
        break;
      case 'assertion_statut': {
        const a = etat.assertions.get(e.assertionId);
        if (a) a.statut = e.statut;
        break;
      }
      case 'vehicule_supprime':
        etat.vehicules.delete(e.vehiculeId);
        break;
    }
  }
  // Le véhicule d'une assertion peut être fixé plus tard, au rattachement de son lot.
  for (const a of etat.assertions.values()) {
    if (!a.vehiculeId) a.vehiculeId = etat.lots.get(a.lotId)?.vehiculeId ?? null;
  }
  return etat;
}

const STATUTS_ACTIFS: Statut[] = ['auto_appliquee', 'confirmee'];

/** Assertion prise en compte dans les calculs : lot appliqué et statut actif. */
export function estActive(etat: Etat, a: Assertion): boolean {
  return STATUTS_ACTIFS.includes(a.statut) && etat.lots.get(a.lotId)?.etat === 'applique';
}

/** Assertion qui attend une décision humaine. */
export function estEnAttente(etat: Etat, a: Assertion): boolean {
  const lot = etat.lots.get(a.lotId);
  if (!lot || lot.etat === 'annule') return false;
  return a.statut === 'proposee' || (lot.etat === 'en_attente' && STATUTS_ACTIFS.includes(a.statut));
}

export function assertionsDe(etat: Etat, vehiculeId: string, predicat?: string, filtre: 'actives' | 'toutes' = 'actives'): Assertion[] {
  return [...etat.assertions.values()].filter(
    (a) =>
      a.vehiculeId === vehiculeId &&
      (!predicat || a.predicat === predicat) &&
      (filtre === 'toutes' ? etat.lots.get(a.lotId)?.etat !== 'annule' && a.statut !== 'retiree' && a.statut !== 'corrigee' : estActive(etat, a)),
  );
}

const rangStatut = (s: Statut) => (s === 'confirmee' ? 2 : s === 'auto_appliquee' ? 1 : 0);

/** Valeur retenue pour un prédicat unique : humain > automatique, puis confiance, puis fraîcheur. */
export function meilleure(assertions: Assertion[]): Assertion | null {
  const triees = [...assertions].sort(
    (a, b) =>
      rangStatut(b.statut) - rangStatut(a.statut) ||
      b.confiance - a.confiance ||
      (b.dateEffet ?? '').localeCompare(a.dateEffet ?? ''),
  );
  return triees[0] ?? null;
}

export interface Identite {
  [predicat: string]: { valeur: string; assertion: Assertion; contradictoire: boolean } | undefined;
}

export const LIBELLES_CATEGORIES: Record<string, string> = {
  entretien: 'Entretien et réparations',
  energie: 'Énergie',
  assurance: 'Assurance',
  taxes: 'Taxes et administratif',
  peage_stationnement: 'Péages et stationnement',
  accessoires: 'Accessoires',
  lavage: 'Lavage',
  amende: 'Amendes',
  achat: 'Achat',
  autre: 'Autres',
};

export const LIBELLES_POSITIONS: Record<string, string> = {
  avant: 'avant', arriere: 'arrière', avant_gauche: 'avant gauche', avant_droit: 'avant droit',
  arriere_gauche: 'arrière gauche', arriere_droit: 'arrière droit', tous: 'tous les pneus',
};
const SAISONS: Record<string, string> = { ete: 'été', hiver: 'hiver', toutes_saisons: 'toutes saisons' };

const RESULTATS_CT: Record<string, string> = {
  favorable: 'Favorable',
  favorable_declare: 'non indiqué (date donnée par vous)',
  favorable_declare_cv: 'passée (d’après vous)',
  contre_visite_passee: 'contre-visite demandée, passée ensuite (d’après vous)',
  defavorable_majeure: 'Défavorable (contre-visite)',
  defavorable_critique: 'Défavorable, défaillance critique',
};

export const texteValeur = (a: Assertion): string => {
  const v = a.valeur;
  if (a.predicat === 'ct.resultat' && v.type === 'texte') return `Résultat : ${RESULTATS_CT[v.texte] ?? v.texte}`;
  if (a.predicat === 'ct.rappel_constructeur' && v.type === 'texte') return v.texte === 'arret_immediat' ? 'Rappel grave non réparé : ne plus rouler, réparation gratuite chez la marque' : 'Rappel du constructeur signalé : contacter la marque';
  if (a.predicat === 'ct.nature' && v.type === 'texte') return v.texte === 'contre_visite' ? 'Contre-visite' : 'Contrôle périodique';
  if (a.predicat === 'ct.defaut_clos' && v.type === 'texte') return `Défaillance ${v.texte.split(':').at(-1)} réparée`;
  if (a.predicat === 'contravention.suite' && v.type === 'texte') return ({ payee: 'Amende payée', contestee: 'Avis contesté', conducteur_designe: 'Conducteur désigné' } as Record<string, string>)[v.texte.split(':')[0] ?? ''] ?? 'Suite indiquée';
  if (a.predicat === 'contravention.numero' && v.type === 'texte') return `Avis n° ••• ${v.texte.slice(-3)}`;
  if (a.predicat === 'ct.date_limite_contre_visite' && v.type === 'date') return `Contre-visite au plus tard le ${v.date.split('-').reverse().join('/')}`;
  switch (v.type) {
    case 'texte':
      return v.texte;
    case 'nombre':
      if (v.unite === 'points') return `${v.nombre} point${v.nombre > 1 ? 's' : ''}`;
      return v.unite === 'euro' ? `Euro ${v.nombre}` : `${v.nombre.toLocaleString('fr-FR')} ${v.unite}`;
    case 'montant':
      return `${v.categorie && a.predicat === 'cout.depense' ? `${LIBELLES_CATEGORIES[v.categorie]} · ` : ''}${(v.centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} ${v.devise === 'EUR' ? '€' : v.devise}`;
    case 'date':
      return v.date.split('-').reverse().join('/');
    case 'defaut_ct':
      return `${v.code} ${v.libelle} (${v.gravite})`;
    case 'operation':
      return v.libelle;
    case 'plein': {
      const q = `${v.quantite.toLocaleString('fr-FR')} ${v.unite} ${v.vecteur === 'electricite' ? "d’électricité" : v.vecteur}`;
      const prix = v.centimes !== null ? ` · ${(v.centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €` : '';
      return `${v.unite === 'kWh' ? 'Recharge' : v.complet ? 'Plein' : 'Appoint'} ${q}${prix}`;
    }
    case 'intervalle': {
      const parts = [v.mois ? `${v.mois} mois` : '', v.km ? `${v.km.toLocaleString('fr-FR')} km` : ''].filter(Boolean);
      return parts.length ? `${v.libelle} : rappel tous les ${parts.join(' ou ')}` : `${v.libelle} : repère général rétabli`;
    }
    case 'echeance_entretien': {
      const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
      const quand = !v.date ? '' : v.precision === 'annee' ? `en ${v.date.slice(0, 4)}` : v.precision === 'mois' ? `en ${mois[Number(v.date.slice(5, 7)) - 1]} ${v.date.slice(0, 4)}` : `le ${v.date.split('-').reverse().join('/')}`;
      const parts = [v.km ? `à ${v.km.toLocaleString('fr-FR')} km` : '', quand].filter(Boolean);
      return `${v.libelle}${parts.length ? ` ${parts.join(' ou ')}` : ''}`;
    }
    case 'pense_bete': {
      if (v.ref) return `Fait : ${v.texte}`;
      const quand = [v.date ? `le ${v.date.split('-').reverse().join('/')}` : '', v.km ? `à ${v.km.toLocaleString('fr-FR')} km` : ''].filter(Boolean);
      return `${v.texte}${quand.length ? ` (${quand.join(' ou ')})` : ''}`;
    }
    case 'frein': {
      const n = v.valeur.toLocaleString('fr-FR');
      if (v.element === 'liquide') return `Liquide de frein : ${n} % d'eau`;
      const ou = v.essieu === 'tous' ? '' : ` ${LIBELLES_POSITIONS[v.essieu]}`;
      return `${v.element === 'plaquettes' ? 'Plaquettes' : 'Disques'}${ou} : ${n} mm${v.minimum ? ` (minimum ${v.minimum.toLocaleString('fr-FR')} mm)` : ''}`;
    }
    case 'pneu': {
      const ou = LIBELLES_POSITIONS[v.position];
      if (v.mesure === 'montage') return `Pneus ${SAISONS[v.saison ?? 'ete']} montés${v.position === 'tous' ? '' : ` (${ou})`}`;
      const n = v.valeur === null ? '?' : v.valeur.toLocaleString('fr-FR');
      return v.mesure === 'profondeur' ? `Profondeur ${ou} : ${n} mm` : `Pression ${ou} : ${n} bar`;
    }
  }
};

/** Valeur comparable : dates ISO, textes bruts. */
const valeurBrute = (a: Assertion): string => (a.valeur.type === 'date' ? a.valeur.date : a.valeur.type === 'texte' ? a.valeur.texte : texteValeur(a));

/** Identité du véhicule : une valeur par prédicat « unique », avec signalement des contradictions. */
export function identite(etat: Etat, vehiculeId: string, inclureEnAttente = false): Identite {
  const res: Identite = {};
  for (const [predicat, def] of Object.entries(CATALOGUE)) {
    if (def.cardinalite !== 'unique') continue;
    const candidates = assertionsDe(etat, vehiculeId, predicat, inclureEnAttente ? 'toutes' : 'actives');
    const m = meilleure(candidates);
    if (!m) continue;
    const valeurs = new Set(candidates.map(valeurBrute));
    res[predicat] = { valeur: valeurBrute(m), assertion: m, contradictoire: valeurs.size > 1 };
  }
  return res;
}
