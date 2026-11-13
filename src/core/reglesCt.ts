import PACK_FR from '../../packs/fr/pack.json' with { type: 'json' };
import type { Identite } from './etat.js';

/**
 * Règles du contrôle technique selon le véhicule : voiture ou utilitaire léger (M1, N1),
 * deux-roues, tricycle ou quadricycle à moteur (catégorie L), véhicule de collection.
 * Toutes les dates sont calculées ici, une seule fois, pour le cockpit, le dossier, les démarches et le budget.
 */

export interface ReglesCtPeriodique {
  premierCtAns: number;
  periodiciteAns: number;
  rappelJoursAvant: number;
  source: string;
  deux_roues?: {
    premierCtAns: number;
    periodiciteAns: number;
    source: string;
    /** Calendrier de mise en place : véhicules immatriculés avant `immatriculeAvant`, contrôlés pendant `annee`. */
    transitoire: { immatriculeAvant: string; annee: number }[];
    /** Le contrôle transitoire se fait au plus tard ce nombre de mois après la date anniversaire, et au plus tard le 31/12. */
    transitoireMoisApresAnniversaire: number;
  };
  collection?: { periodiciteAns: number; dispenseAvant: string; source: string };
  pollution_utilitaire?: {
    delaiMois: number;
    fenetreMois: number;
    source: string;
    energiesExemptees: string[];
    essenceAvant: string;
    dieselAvant: string;
  };
}

/** Règles du pack France, pour les vues qui ne reçoivent pas le pack. */
export const reglesCtParDefaut = (): ReglesCtPeriodique => structuredClone(PACK_FR.regles.ct_periodique) as ReglesCtPeriodique;

const ISO = (d: Date) => d.toISOString().slice(0, 10);
const joursDansMois = (annee: number, mois0: number) => new Date(Date.UTC(annee, mois0 + 1, 0)).getUTCDate();

/**
 * Ajoute des mois sans déborder : un quantième qui n'existe pas dans le mois d'arrivée
 * devient le dernier jour de ce mois (31/12 + 2 mois → 28/02, jamais 03/03).
 */
export function ajouterMois(date: string, mois: number): string {
  const [a, m, j] = date.split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + mois;
  const annee = Math.floor(total / 12);
  const mois0 = total - annee * 12;
  return ISO(new Date(Date.UTC(annee, mois0, Math.min(j, joursDansMois(annee, mois0)))));
}

export const ajouterJours = (date: string, n: number) => ISO(new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000));

/**
 * Échéance « jusqu'à la veille de l'anniversaire » : un contrôle du 14/05/2025 valable 2 ans l'est jusqu'au 13/05/2027.
 * Quand l'anniversaire n'existe pas (29 février), la validité s'arrête au dernier jour du mois : 29/02/2024 → 28/02/2026.
 */
export function echeanceAnniversaire(date: string, mois: number): string {
  const anniversaire = ajouterMois(date, mois);
  return anniversaire.slice(8) !== date.slice(8) ? anniversaire : ajouterJours(anniversaire, -1);
}

export type FamilleCt = 'voiture' | 'utilitaire' | 'deux_roues';

export interface ProfilCt {
  famille: FamilleCt;
  /** Ni la catégorie (J) ni le genre (J.1) ne sont lus : la règle des voitures est appliquée par défaut. */
  categorieInconnue: boolean;
  collection: boolean;
  /** Cyclomoteur (genre CL) : Crit'Air 1 seulement à partir de 2018. */
  cyclomoteur: boolean;
  datePremiere: string | null;
  energie: string | null;
}

/** Genres nationaux (J.1) des deux-roues, tricycles et quadricycles à moteur. */
const GENRES_L = new Set(['MTL', 'MTT1', 'MTT2', 'MTTE', 'MOTO', 'CL', 'CYCL', 'QM', 'TM', 'TRI', 'QUAD']);
const GENRES_N1 = new Set(['CTTE', 'DERIV-VP', 'DERIVVP', 'DERIV.VP']);

export function profilCt(id: Identite): ProfilCt {
  const texte = (p: string) => {
    const v = id[p]?.valeur;
    return v === undefined || v === null ? null : String(v).toUpperCase().trim();
  };
  const categorie = texte('vehicule.categorie');
  const genre = texte('vehicule.genre');
  const deuxRoues = (categorie?.startsWith('L') ?? false) || (genre !== null && GENRES_L.has(genre));
  const utilitaire = !deuxRoues && ((categorie?.startsWith('N1') ?? false) || (genre !== null && GENRES_N1.has(genre)));
  const premiere = id['vehicule.date_premiere_immatriculation']?.valeur;
  return {
    famille: deuxRoues ? 'deux_roues' : utilitaire ? 'utilitaire' : 'voiture',
    categorieInconnue: !categorie && !genre,
    collection: texte('vehicule.collection') === 'OUI',
    cyclomoteur: genre === 'CL' || /^L[12]E?$/.test(categorie ?? ''),
    datePremiere: typeof premiere === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(premiere) ? premiere : null,
    energie: texte('vehicule.energie'),
  };
}

export interface RegimeCt {
  premierMois: number;
  periodiciteMois: number;
  source: string;
  /** Ce qui justifie la règle appliquée, à afficher avec l'échéance. */
  explication: string;
  /** Véhicule dispensé de contrôle technique : raison, sinon null. */
  dispense: string | null;
}

export function regimeCt(p: ProfilCt, R: ReglesCtPeriodique): RegimeCt {
  const L = p.famille === 'deux_roues' ? R.deux_roues : undefined;
  let premier = 12 * (L?.premierCtAns ?? R.premierCtAns);
  let periode = 12 * (L?.periodiciteAns ?? R.periodiciteAns);
  let source = L?.source ?? R.source;
  let explication = L
    ? `Deux-roues, tricycle ou quadricycle à moteur : 1er contrôle avant le ${L.premierCtAns}e anniversaire, puis tous les ${L.periodiciteAns} ans.`
    : `${p.famille === 'utilitaire' ? 'Utilitaire léger' : 'Voiture'} : 1er contrôle avant le ${R.premierCtAns}e anniversaire, puis tous les ${R.periodiciteAns} ans.`;
  if (p.categorieInconnue) explication += ' Règle des voitures appliquée faute de catégorie lue (champs J et J.1 de la carte grise).';
  let dispense: string | null = null;
  if (p.collection && R.collection) {
    source = R.collection.source;
    periode = 12 * R.collection.periodiciteAns;
    premier = periode;
    explication = `Véhicule de collection : contrôle tous les ${R.collection.periodiciteAns} ans.`;
    if (p.datePremiere && p.datePremiere < R.collection.dispenseAvant) {
      dispense = `Véhicule de collection mis en circulation avant le ${R.collection.dispenseAvant.split('-').reverse().join('/')} : dispensé de contrôle technique.`;
    }
  }
  return { premierMois: premier, periodiciteMois: periode, source, explication, dispense };
}

/** Date limite du 1er contrôle (veille de l'anniversaire), ou du contrôle prévu par le calendrier transitoire des deux-roues. */
export function premierCt(p: ProfilCt, R: ReglesCtPeriodique): { date: string; transitoire: boolean } | null {
  if (!p.datePremiere) return null;
  const regime = regimeCt(p, R);
  if (regime.dispense) return null;
  const L = p.famille === 'deux_roues' && !p.collection ? R.deux_roues : undefined;
  const groupe = L?.transitoire.find((g) => p.datePremiere! < g.immatriculeAvant);
  if (L && groupe) {
    // Anniversaire de la mise en circulation pendant l'année prévue, plus le délai, sans dépasser le 31 décembre.
    const anniversaire = ajouterMois(p.datePremiere, 12 * (groupe.annee - Number(p.datePremiere.slice(0, 4))));
    const limite = ajouterMois(anniversaire, L.transitoireMoisApresAnniversaire);
    const finAnnee = `${groupe.annee}-12-31`;
    return { date: limite < finAnnee ? limite : finAnnee, transitoire: true };
  }
  return { date: echeanceAnniversaire(p.datePremiere, regime.premierMois), transitoire: false };
}

/**
 * Un CT est exigé à la vente : voiture ou utilitaire de plus de 4 ans, deux-roues de plus de 5 ans.
 * Date de 1re immatriculation inconnue : oui, par prudence.
 */
export function ctExigeALaVente(p: ProfilCt, R: ReglesCtPeriodique, aujourdhui: string): boolean {
  const regime = regimeCt(p, R);
  if (regime.dispense) return false;
  if (!p.datePremiere) return true;
  const ans = p.famille === 'deux_roues' ? R.deux_roues?.premierCtAns ?? R.premierCtAns : R.premierCtAns;
  return aujourdhui >= ajouterMois(p.datePremiere, 12 * ans);
}

/** Contrôle pollution complémentaire d'un utilitaire léger : fenêtre des 2 mois avant la fin de l'année qui suit chaque contrôle. */
export function pollutionUtilitaire(p: ProfilCt, R: ReglesCtPeriodique, dateCt: string): { debut: string; fin: string; source: string } | null {
  const P = R.pollution_utilitaire;
  if (!P || p.famille !== 'utilitaire' || p.collection) return null;
  const e = p.energie ?? '';
  if (P.energiesExemptees.includes(e)) return null;
  const diesel = /^G[OHL]$/.test(e);
  if (p.datePremiere && p.datePremiere < (diesel ? P.dieselAvant : P.essenceAvant)) return null;
  return { debut: ajouterMois(dateCt, P.delaiMois - P.fenetreMois), fin: echeanceAnniversaire(dateCt, P.delaiMois), source: P.source };
}
