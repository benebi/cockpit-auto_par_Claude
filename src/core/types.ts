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
  | { type: 'montant'; centimes: number; devise: string; categorie?: CategorieCout }
  | { type: 'date'; date: string } // AAAA-MM-JJ
  | { type: 'defaut_ct'; code: string; libelle: string; gravite: 'mineure' | 'majeure' | 'critique' }
  | { type: 'operation'; libelle: string }
  | {
      type: 'plein';
      /** essence, gazole, gpl, gnv, e85, electricite, hydrogene… */
      vecteur: string;
      quantite: number;
      unite: 'L' | 'kWh' | 'kg';
      centimes: number | null;
      /** Plein complet (ou charge à 100 %) : nécessaire au calcul plein-à-plein. */
      complet: boolean;
      lieu?: 'domicile' | 'travail' | 'public' | 'station';
    }
  | {
      type: 'pneu';
      /** Mesure de l'utilisateur ou de l'atelier : jamais une estimation d'usure. */
      mesure: 'profondeur' | 'pression' | 'montage';
      position: PositionPneu;
      valeur: number | null;
      unite: 'mm' | 'bar' | null;
      saison?: 'ete' | 'hiver' | 'toutes_saisons';
    }
  /** Rappel d'entretien réglé par l'utilisateur ; mois et km nuls = retour au repère général. */
  | { type: 'intervalle'; composant: string; libelle: string; mois: number | null; km: number | null }
  /**
   * Prochaine échéance d'entretien annoncée par l'atelier (étiquette collée dans la voiture, « Prochaine vidange : 113 450 km
   * ou 03/2027 »). La date peut n'être connue qu'au mois ou à l'année : elle est alors le premier jour de ce mois ou de cette année.
   */
  | { type: 'echeance_entretien'; composant: string; libelle: string; km: number | null; date: string | null; precision: 'jour' | 'mois' | 'annee' }
  | { type: 'pense_bete'; texte: string; date: string | null; km: number | null; /** Sur « pense_bete.fait » : l'assertion du pense-bête concerné. */ ref?: string }
  | {
      type: 'frein';
      element: ElementFrein;
      essieu: 'avant' | 'arriere' | 'tous';
      /** Épaisseur en mm, ou teneur en eau du liquide en %. */
      valeur: number;
      unite: 'mm' | '%';
      /** Épaisseur minimale gravée sur le disque, quand l'utilisateur la donne. */
      minimum?: number;
    };

export type ElementFrein = 'plaquettes' | 'disques' | 'liquide';

export type PositionPneu = 'avant' | 'arriere' | 'avant_gauche' | 'avant_droit' | 'arriere_gauche' | 'arriere_droit' | 'tous';

export type CategorieCout = 'entretien' | 'energie' | 'assurance' | 'taxes' | 'peage_stationnement' | 'accessoires' | 'lavage' | 'amende' | 'achat' | 'autre';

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

export type TypeDocument = 'carte_grise' | 'facture' | 'devis' | 'pv_ct' | 'attestation_assurance' | 'avis_contravention' | 'avis_fps' | 'ticket_energie' | 'etiquette_entretien' | 'carnet_entretien' | 'releve_csv' | 'texte_libre' | 'inconnu';

/** Mot reconnu par OCR avec sa position dans l'image et dans le texte de la page. */
export interface MotOcr {
  debut: number;
  fin: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Assurance du moteur sur ce morceau de ligne (0 à 1), quand il la donne (PP-OCR). */
  score?: number;
  /** Positions, dans le morceau, des caractères dont le moteur est peu sûr (PP-OCR) : un chiffre mal lu s'y trouve. */
  doutes?: number[];
}

export interface DocumentRecu {
  id: string;
  /** Empreinte SHA-256 de l'original ; sert de nom dans le coffre. */
  empreinte: string;
  nomOriginal: string;
  typeMime: string;
  type: TypeDocument;
  confianceType: number;
  pages: string[];
  /** Positions des mots par page, pour surligner une preuve sur une photo ou un scan. */
  mots?: MotOcr[][];
  /** Confiance moyenne de l'OCR (0–1), absente pour un texte lu directement. */
  confianceOcr?: number;
  /** Extension du fichier original dans le coffre. */
  extension?: string;
  recuLe: string;
  /** Contenu effacé définitivement à la demande de l'utilisateur : il ne reste que l'identifiant. */
  efface?: boolean;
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
  | { seq: number; le: string; type: 'lot_etat'; lotId: string; etat: EtatLot; vehiculeId?: string; /** Les informations du lot suivent le lot vers ce véhicule (proposition fondue dans une voiture existante). */ deplacer?: boolean; motif: string }
  | { seq: number; le: string; type: 'assertion'; assertion: Assertion }
  | { seq: number; le: string; type: 'assertion_statut'; assertionId: string; statut: Statut; motif: string }
  /** Trace d'un effacement définitif : seule entrée qui atteste qu'un contenu a été réécrit. */
  | { seq: number; le: string; type: 'effacement'; documentIds: string[]; vehiculeId?: string; nbEntrees: number; motif: string }
  | { seq: number; le: string; type: 'vehicule_supprime'; vehiculeId: string };

/** Distribue `Omit` sur chaque variante de l'union. */
export type SansMeta<T> = T extends unknown ? Omit<T, 'seq' | 'le'> : never;
export type NouvelleEntree = SansMeta<EntreeJournal>;
