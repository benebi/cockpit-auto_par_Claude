/**
 * Modèle de données universel.
 *
 * Tout ce que l'application sait d'un véhicule est une Assertion : un fait daté,
 * rattaché à une preuve, avec sa nature, sa méthode d'obtention et sa confiance.
 * Les écritures passent toutes par le journal (append-only) ; l'état affiché est
 * une projection recalculée à partir du journal.
 */

/** Ce que l'assertion prétend être. Une estimation n'est jamais un relevé. */
export type Nature =
  | 'releve' // lu sur un document ou un compteur
  | 'declaration_utilisateur' // dit par l'utilisateur sans preuve
  | 'declaration_tiers' // affirmé par un tiers sur un document (ex. « acquittée »)
  | 'estimation' // calculé par interpolation, jamais confirmé
  | 'calcul';

/** Comment la valeur a été obtenue. */
export type Methode = 'texte_pdf' | 'ocr' | 'texte_libre' | 'humain';

/** Cycle de vie d'une assertion. */
export type Statut =
  | 'proposee' // attend une validation humaine
  | 'auto_appliquee' // appliquée automatiquement, visible et annulable
  | 'confirmee' // validée par l'utilisateur
  | 'corrigee' // remplacée par une correction de l'utilisateur
  | 'contestee' // contredit une autre assertion fiable
  | 'retiree'; // annulée (undo) ou supprimée

/** Classe de sensibilité : décide ce qui peut sortir de l'appareil ou d'un export. */
export type Sensibilite = 'identite' | 'financier' | 'identifiant_vehicule' | 'administratif' | 'technique';

export type Valeur =
  | { type: 'texte'; texte: string }
  | { type: 'nombre'; nombre: number; unite: string }
  | { type: 'montant'; centimes: number; devise: string }
  | { type: 'date'; date: string } // AAAA-MM-JJ
  | { type: 'defaut_ct'; code: string; libelle: string; gravite: 'mineure' | 'majeure' | 'critique' }
  | { type: 'operation'; libelle: string };

/** Zone de preuve : un extrait exact du document source. */
export interface Preuve {
  documentId: string;
  page: number;
  /** Texte original tel que lu. */
  extrait: string;
  /** Position (caractères) de l'extrait dans le texte de la page. */
  debut: number;
  fin: number;
}

export interface Assertion {
  id: string;
  lotId: string;
  vehiculeId: string | null;
  /** Identifiant du catalogue, neutre et indépendant de la langue (ex. `odometre.releve`). */
  predicat: string;
  valeur: Valeur;
  /** Date à laquelle le fait était vrai (distincte de la date d'enregistrement). */
  dateEffet: string | null;
  nature: Nature;
  methode: Methode;
  confiance: number;
  statut: Statut;
  sensibilite: Sensibilite;
  preuve: Preuve | null;
  /** Assertion corrigée par celle-ci. */
  remplace?: string;
  enregistreeLe: string;
}

export type TypeDocument = 'carte_grise' | 'facture' | 'devis' | 'pv_ct' | 'texte_libre' | 'inconnu';

export interface DocumentRecu {
  id: string;
  /** Empreinte SHA-256 de l'original ; sert de nom dans le coffre. */
  empreinte: string;
  nomOriginal: string;
  typeMime: string;
  type: TypeDocument;
  confianceType: number;
  pages: string[];
  recuLe: string;
}

export type EtatLot = 'applique' | 'en_attente' | 'annule';

/** Un lot = tout ce qu'un document (ou une saisie) a produit. C'est l'unité d'undo. */
export interface Lot {
  id: string;
  documentId: string;
  vehiculeId: string | null;
  etat: EtatLot;
  /** Explication lisible de la décision prise. */
  explication: string;
  /** Contradictions qui bloquent l'application. */
  contradictions: string[];
}

export type EntreeJournal =
  | { seq: number; le: string; type: 'document'; document: DocumentRecu }
  | { seq: number; le: string; type: 'vehicule_cree'; vehiculeId: string; confirme: boolean; lotId: string }
  | { seq: number; le: string; type: 'vehicule_confirme'; vehiculeId: string }
  | { seq: number; le: string; type: 'lot'; lot: Lot }
  | { seq: number; le: string; type: 'lot_etat'; lotId: string; etat: EtatLot; vehiculeId?: string; motif: string }
  | { seq: number; le: string; type: 'assertion'; assertion: Assertion }
  | { seq: number; le: string; type: 'assertion_statut'; assertionId: string; statut: Statut; motif: string };

/** Distribue `Omit` sur chaque variante de l'union. */
export type SansMeta<T> = T extends unknown ? Omit<T, 'seq' | 'le'> : never;
export type NouvelleEntree = SansMeta<EntreeJournal>;
