/** Client de l'API locale. Toutes les écritures portent l'en-tête X-Cockpit (protection CSRF côté serveur). */
import { estRedressee, netteteDe } from './photo';
import { formatDate, formatNombre } from './formatsFr';

export interface Vehicule {
  id: string;
  confirme: boolean;
  marque: string | null;
  modele: string | null;
  plaque: string | null;
  vin: string | null;
  energie: string | null;
  premiereImmatriculation: string | null;
  usage: 'possede' | 'etude' | 'vendue';
  /** Véhicule créé par la démonstration. */
  demo?: boolean;
}

/** Ce que l'espace contient côté démonstration, déduit des données par le moteur. */
export interface EtatDemo { presente: boolean; seule: boolean; vehicules: string[]; vehiculesPerso: number; documentsPerso: number }

export interface Action {
  id: string;
  titre: string;
  pourquoi: string;
  fermeture: string;
  gravite: 'securite' | 'legal' | 'financier' | 'donnees' | 'confort';
  nature: string;
  source?: string;
  echeance?: string;
  joursRestants?: number;
  retardKm?: number;
  retardKmEnviron?: boolean;
  effort: number;
  score: number;
}

export interface Releve {
  date: string;
  km: number;
  nature: string;
  assertionId: string;
}

export interface LigneEssentiel {
  cle: 'vidange' | 'ct' | 'plaquettes' | 'pneus';
  libelle: string;
  statut: 'ok' | 'bientot' | 'depasse' | 'inconnu';
  quand: string;
  restant: string | null;
  aCeRythme?: string;
  /** Jours avant l’échéance, kilomètres convertis d’après le rythme : dit ce qui vient en premier. */
  joursEstimes?: number | null;
  detail: string;
  repere?: { mois: number | null; km: number | null; personnel: boolean };
  /** Réponse « Je ne sais pas » : la ligne ne réclame plus, sans date inventée. */
  sansReponse?: true;
  /** Réponse donnée à peu près : le jour n’est jamais affiché. */
  approx?: true;
  /** Réponse « D’origine ». */
  origine?: true;
  /** Contrôle technique : date du dernier contrôle périodique connu. */
  dernierControle?: string;
  dernierAuMois?: true;
  /** Ce que l’écran affiche à la place de `quand` (date de vérification, date du changement). */
  affiche?: string;
  /** Précision sous la ligne : la mesure, ou « date par défaut ». */
  precision?: string;
  /** « Je ne sais pas » : jour de vérification par défaut. */
  dateVerification?: string;
  dateChangement?: string;
  aChangerDit?: string;
  urgenceJours?: number | null;
  /** Où cela a été fait la dernière fois (procès-verbal, facture) : coordonnées imprimées. */
  lieu?: { chez: string; nom: string; adresse?: string; ville?: string; telephone?: string; site?: string };
}
export interface Essentiel { lignes: LigneEssentiel[]; kmPropose: number | null; kmSur: boolean; kmRecent?: boolean; prochain?: { cle: LigneEssentiel['cle']; libelle: string; restant: string } | null; source: string; electrique?: { id: string; libelle: string; texte: string }[]; voiture?: { miseEnCirculation: string | null; utilitaire: boolean; utilitaireModifiable: boolean; deuxRoues?: boolean; genreModifiable?: boolean; energie?: string | null; vin?: string } }

export interface TableauDeBord {
  essentiel: Essentiel | null;
  vehiculeId: string;
  confirme: boolean;
  resume: string;
  prioritaire: Action | null;
  suivantes: Action[];
  autres: Action[];
  echeances: { libelle: string; date: string; joursRestants: number; estimee?: boolean; auMois?: boolean; retardKm?: number; retardKmEnviron?: boolean }[];
  kilometrage: {
    releves: Releve[];
    dernier: { date: string; km: number; ageJours: number; nature: string } | null;
    rythmeJournalier: number | null;
    estimationAujourdhui: number | null;
    incoherences: string[];
  };
  couts: { factureCentimes: number; nbFactures: number; paiementsConfirmesCentimes: number; mentionsAcquittees: number; devisCentimes: number };
  depenses: { totalCentimes: number; coutParKm: number | null; parCategorie: { categorie: string; centimes: number; libelle: string }[] };
  energie: { consommation: { unite: string; parCent: number; kmMesures: number; methode: string }[]; coutParCentKm: number | null; nbPleins: number };
  ct: { date: string; resultat: string | null; dateLimiteContreVisite: string | null; /** Le dernier passage est une contre-visite : date du contrôle qu'elle suit. */ contreVisite?: boolean; dateControle?: string; /** Contrôle périodique donné au mois (« vers juin 2026 »). */ periodiqueAuMois?: boolean; defauts: { code: string; libelle: string; gravite: string; clos: boolean; assertionId: string }[] } | null;
  dernieres: { titre: string; date: string | null; explication: string; lotId: string; etat: string; saisie?: boolean; document?: boolean }[];
  manques: string[];
  alertes: string[];
  enAttente: number;
  critair: Critair | null;
  assurance: Assurance | null;
  usage: 'possede' | 'etude' | 'vendue';
}

export interface Assurance {
  assureur: string | null;
  contrat: string | null;
  debut: string;
  fin: string;
  joursRestants: number;
  statut: 'valide' | 'bientot' | 'expiree';
  cotisationCentimes: number | null;
  documentId: string | null;
  assertionId: string;
}

export interface Critair {
  classe: number | null;
  nonClasse: boolean;
  base: 'energie' | 'norme_euro' | 'date_immatriculation' | null;
  raison: string;
  preuves: string[];
  source: string;
  avertissement: string;
}

export interface RapportEffacement { nbDocuments: number; entreesReecrites: number; fichiersSupprimes: number; fichiersRestants: number; temoinsCherches: number; temoinsTrouves: number; instantanesEffaces?: number; portee?: 'fichier' | 'enregistrements'; verifie: boolean }
export interface Instantane { nom: string; jour: string; creeLe: string; nbEntrees: number; octets: number }

export const texteRapport = (r: RapportEffacement) =>
  `${r.nbDocuments} document${r.nbDocuments > 1 ? 's' : ''} effacé${r.nbDocuments > 1 ? 's' : ''}, ${r.fichiersSupprimes} fichier${r.fichiersSupprimes > 1 ? 's originaux' : ' original'} supprimé${r.fichiersSupprimes > 1 ? 's' : ''}, ${r.entreesReecrites} entrées du journal réécrites${r.instantanesEffaces ? `, ${r.instantanesEffaces} instantané${r.instantanesEffaces > 1 ? 's' : ''} automatique${r.instantanesEffaces > 1 ? 's' : ''} supprimé${r.instantanesEffaces > 1 ? 's' : ''} puis refait${r.instantanesEffaces > 1 ? 's' : ''} sans ce contenu` : ''}. ` +
  (r.verifie ? (r.portee === 'enregistrements' ? `Vérification : aucune trace retrouvée dans les données de l'application (${r.temoinsCherches} extraits recherchés). Le navigateur peut en garder des fragments techniques dans ses fichiers internes jusqu'à son propre nettoyage, ce que l'application ne peut pas vérifier ; pour les supprimer tout de suite : réglages du navigateur › Données des sites.` : `Vérification : aucune trace retrouvée dans la base (${r.temoinsCherches} extraits recherchés).`) : `Vérification : ${r.temoinsTrouves} extrait(s) et ${r.fichiersRestants} fichier(s) subsistent.`);

/**
 * Version courte pour un message éphémère : le détail reste dans le journal.
 * Sur téléphone, seule la vérification de ce que l'application relit est possible : le navigateur peut garder
 * des fragments dans ses fichiers internes jusqu'à son propre nettoyage, ce que le message dit sans le cacher.
 */
export const texteRapportCourt = (r: RapportEffacement) =>
  `${r.nbDocuments} document${r.nbDocuments > 1 ? 's' : ''} effacé${r.nbDocuments > 1 ? 's' : ''}. ` +
  (r.verifie
    ? (r.portee === 'enregistrements'
      ? "Effacé de l'application et de ses copies automatiques. Le navigateur peut en garder des fragments techniques jusqu'à son nettoyage interne ; pour les supprimer tout de suite : réglages du navigateur › Données des sites."
      : 'Vérification faite : aucune trace retrouvée dans la base.')
    : `Attention : ${r.temoinsTrouves + r.fichiersRestants} trace(s) subsistent, voir le journal.`);

/** Ce qui est dit d'un « Tout effacer » sur téléphone : la base est supprimée, mais le navigateur décide du nettoyage de ses fichiers. */
export const TEXTE_TOUT_EFFACE =
  "La base de l'application est supprimée de cet appareil. Le navigateur peut garder des fragments techniques jusqu'à son nettoyage interne ; pour les supprimer tout de suite : réglages du navigateur › Données des sites.";

export interface Contravention {
  id: string; documentId: string | null; infraction: string | null; dateInfraction: string | null; dateEnvoi: string | null; numero: string | null;
  minoreeCentimes: number | null; forfaitaireCentimes: number | null; majoreeCentimes: number | null; points: number | null;
  limites: { minoree: string | null; minoreeTelepaiement: string | null; forfaitaire: string; forfaitaireTelepaiement: string; contestation: string } | null;
  suite: { type: 'payee' | 'contestee' | 'conducteur_designe'; le: string | null; lotId: string; centimesPayes: number | null } | null;
  etape: 'minoree' | 'minoree_en_ligne' | 'forfaitaire' | 'forfaitaire_en_ligne' | 'majoree_possible' | 'inconnue' | 'traitee';
  prochaineLimite: { date: string; libelle: string; joursRestants: number } | null;
}

export interface LigneBudget { id: string; categorie: 'entretien' | 'energie' | 'assurance'; libelle: string; centimes: number | null; mois: string | null; base: 'document' | 'historique' | 'non_chiffre'; explication: string; documentId: string | null }
export interface Budget { debut: string; fin: string; lignes: LigneBudget[]; totalCentimes: number; nbNonChiffres: number; parCategorie: { categorie: string; centimes: number }[]; avertissement: string; usage: 'possede' | 'etude' | 'vendue' }

export interface Possession {
  achat: { centimes: number; date: string | null; km: number | null; source: 'declaration' | 'depense' } | null;
  revente: { centimes: number; date: string | null } | null;
  depensesCentimes: number;
  parCategorie: { categorie: string; centimes: number }[];
  kmParcourus: number | null;
  mois: number | null;
  coutNetCentimes: number | null;
  coutParKm: number | null;
  coutMensuelCentimes: number | null;
  manque: string[];
  avertissement: string;
}

export interface ResultatRecherche { type: 'vehicule' | 'information' | 'document'; titre: string; detail: string; vehiculeId: string | null; documentId: string | null; assertionId: string | null; date: string | null }

/** Une ligne de « À dire au garage », avec la date où elle a été notée. */
export interface LigneGarage { texte: string; date: string | null }

export interface Rappel { vehiculeId: string; vehicule: string; libelle: string; date: string; joursRestants: number; estimee?: boolean; /** Échéance dite au mois, sans jour. */ auMois?: boolean; /** Contrôle conseillé dont le repère est passé : à faire dès que possible, sans date. */ desQuePossible?: boolean; /** En retard au compteur, en kilomètres. */ retardKm?: number; retardKmEnviron?: boolean }

export interface AssertionVue {
  id: string;
  predicat: string;
  libelle: string;
  valeur: string;
  type: string;
  dateEffet: string | null;
  nature: string;
  methode: string;
  confiance: number;
  statut: string;
  active: boolean;
  sensibilite: string;
  documentId: string | null;
  lotId: string;
  vehiculeId: string | null;
  remplace: string | null;
  extrait?: string | null;
  preuve?: { documentId: string; page: number; extrait: string; debut: number; fin: number } | null;
}

export interface EvenementHistorique {
  lotId: string;
  date: string | null;
  titre: string;
  /** Réponse « à peu près » : dite au mois. */
  auMois?: boolean;
  details: string[];
  etat: string;
  type: string;
  documentId: string | null;
  nomDocument: string | null;
  explication: string;
  contradictions: string[];
  assertions: AssertionVue[];
}

export interface LigneDepense {
  assertionId: string;
  date: string | null;
  categorie: string;
  libelle: string;
  centimes: number;
  statut: string;
  paiement: 'confirme' | 'acquittee_declaree' | 'inconnu' | 'sans_objet';
  lotId: string;
}

export interface Plein {
  assertionId: string;
  date: string;
  km: number | null;
  vecteur: string;
  quantite: number;
  unite: string;
  centimes: number | null;
  complet: boolean;
  lieu?: string;
  conso: number | null;
}

export interface Depenses {
  parCategorie: { categorie: string; centimes: number }[];
  parAnCategorie: { annee: string; categorie: string; centimes: number }[];
  lignes: LigneDepense[];
  totalCentimes: number;
  coutParKm: number | null;
  distance: number;
  libelles: Record<string, string>;
  energie: {
    pleins: Plein[];
    totaux: { unite: string; quantite: number; centimes: number }[];
    consommation: { unite: string; parCent: number; kmMesures: number; methode: string }[];
    coutParCentKm: number | null;
    couverture: number | null;
  };
}

export interface DocumentResume {
  id: string;
  nom: string;
  type: string;
  recuLe: string;
  typeMime: string;
  ocr: number | null;
  nbPages: number;
  lotId: string;
  etat: string;
  nbInformations: number;
  sensible: boolean;
}

export interface DocumentDetail {
  id: string;
  nom: string;
  type: string;
  typeMime: string;
  recuLe: string;
  confianceType: number;
  confianceOcr: number | null;
  pages: string[];
  mots: { debut: number; fin: number; x0: number; y0: number; x1: number; y1: number }[][] | null;
  images: (string | null)[] | null;
  original: string | null;
  lot?: { id: string; etat: string; explication: string; contradictions: string[]; vehiculeId: string | null };
  assertions: AssertionVue[];
  /** Travaux proposés par le garage : ce que disent les autres documents (jamais un avis). */
  avantDevis?: { nature: 'devis' | 'conseil'; lignes: { libelle: string; constats: string[] }[]; rappel: string } | null;
}

/** Avis de paiement d'un forfait post-stationnement (FPS) : redevance de la commune, pas une amende. */
export interface AvisStationnement {
  id: string;
  documentId: string | null;
  dateConstat: string | null;
  dateAvis: string | null;
  lieu: string | null;
  numero: string | null;
  montantCentimes: number | null;
  minoreCentimes: number | null;
  dateLimiteAvis: string | null;
  reperes: { paiement: string; rapo: string } | null;
  suite: { type: 'paye' | 'rapo'; le: string | null; lotId: string; centimesPayes: number | null } | null;
  prochaineLimite: { date: string; libelle: string; joursRestants: number } | null;
}

/** Ce qu'un export de Drivvo, Fuelio ou Simply Auto va ajouter : montré avant d'enregistrer. */
export interface ApercuReprise {
  appli: 'Drivvo' | 'Fuelio' | 'Simply Auto';
  voitureDuFichier: string | null;
  cible: ResumeVehicule | null;
  pleins: number;
  entretiens: { date: string; libelle: string; km: number | null }[];
  nbEntretiens: number;
  depenses: number;
  periode: { debut: string; fin: string } | null;
  dernierKm: { date: string; km: number } | null;
  dejaLa: number;
  ignorees: number;
  autresVoitures: number;
}

export interface ResultatImport {
  documentId: string;
  lotId: string | null;
  doublon: boolean;
  type: string;
  etat: string | null;
  vehiculeId: string | null;
  explication: string;
  contradictions: string[];
  nbAppliques: number;
  nbProposes: number;
  /** Note qui met plusieurs rappels à jour d'un coup : tous les lots créés, pour tout annuler d'un geste. */
  lots?: string[];
  /** Note comprise à un doute près : rien n'est appliqué, la question se pose en un geste. */
  proposition?: { question: string; entretiens: { type: string; date: string; km: string; ou: string; remplace?: boolean }[] };
  /** Photo trop floue pour être lue : proposer de la reprendre. */
  photoIllisible?: boolean;
  vehicule?: ResumeVehicule | null;
}

export interface ResumeVehicule {
  id: string;
  nouveau: boolean;
  confirme: boolean;
  plaque: string | null;
  vin: string | null;
  marque: string | null;
  modele: string | null;
  /** Lu sur le document, montré avant de créer la voiture. */
  miseEnCirculation?: string | null;
  energie?: string | null;
  /** Contrôle technique tiré de la carte grise : case X.1 lue, premier contrôle à venir, ou déjà contrôlée. */
  ct?: { sorte: 'lue' | 'premier' | 'deja'; date: string | null } | null;
}

export interface Attente {
  lots: { id: string; explication: string; contradictions: string[]; vehiculeId: string | null; documentId: string; nomDocument: string | null; type: string; vehiculeAConfirmer: boolean; assertions: AssertionVue[] }[];
  assertions: AssertionVue[];
  total: number;
}

export interface Composant {
  id: string;
  libelle: string;
  famille: 'moteur' | 'freinage' | 'liaison_sol' | 'electrique' | 'confort';
  derniere: { date: string | null; km: number | null; libelle: string; lotId: string; documentId: string | null; assertionId: string } | null;
  nbInterventions: number;
  depuis: { jours: number | null; km: number | null };
  repere: { mois?: number; km?: number; source: string; personnel: boolean } | null;
  prochaine: { date: string | null; km: number | null } | null;
  statut: 'inconnu' | 'a_jour' | 'a_verifier';
  raison: string;
  recommandations: { libelle: string; date: string | null; assertionId: string }[];
  defautsCt: { code: string; libelle: string; gravite: string }[];
}

export interface Entretien {
  electrique: boolean;
  composants: Composant[];
  autres: { date: string | null; libelle: string; assertionId: string }[];
}

export interface ControleDossier {
  points: { id: string; niveau: 'ok' | 'attention' | 'info'; titre: string; detail: string }[];
  couverture: { premiereAnnee: number; annees: number; couvertes: number; manquantes: string[] } | null;
  avertissement: string;
}

export interface EtapeDemarche {
  id: string;
  titre: string;
  detail: string;
  preuve: string;
  delaiJours?: number;
  statut: 'a_faire' | 'declaree' | 'prouvee' | 'verifiee';
  explication: string;
  preuveDocument: { id: string; nom: string } | null;
  lots: string[];
  echeance: string | null;
  joursRestants: number | null;
}

export interface Demarche {
  id: string;
  titre: string;
  resume: string;
  source: string;
  lien: string;
  verifieLe: string | null;
  ouverte: { date: string; lotId: string } | null;
  etapes: EtapeDemarche[];
  close: boolean;
  avancement: { prouvees: number; declarees: number; total: number };
}

export type Roue = 'avant_gauche' | 'avant_droit' | 'arriere_gauche' | 'arriere_droit';
export interface Pneus {
  roues: { roue: Roue; profondeur: { mm: number; date: string | null; assertionId: string; documentId: string | null } | null; pression: { bar: number; date: string | null } | null; statut: 'sous_minimum' | 'a_surveiller' | 'ok' | 'inconnu' }[];
  saison: { saison: 'ete' | 'hiver' | 'toutes_saisons'; date: string | null; source: string } | null;
  loiMontagne: { periode: boolean; texte: string; source: string };
  remplacements: { date: string | null; libelle: string }[];
  regles: { minimumLegalMm: number; sourceMinimum: string; conseilMm: number; sourceConseil: string };
}

export interface Freins {
  mesures: { element: 'plaquettes' | 'disques' | 'liquide'; essieu: 'avant' | 'arriere' | 'tous'; valeur: number; unite: 'mm' | '%'; minimum: number | null; date: string | null; assertionId: string; documentId: string | null; statut: 'sous_minimum' | 'a_surveiller' | 'ok'; explication: string }[];
  regles: { plaquettesConseilMm: number; liquideEauMaxPourcent: number; source: string };
}

export interface VehiculeGarage extends Vehicule {
  resume: string;
  /** Rang d'urgence, plus petit = plus urgent. */
  urgence?: number;
  kilometrage: { date: string; km: number; ageJours: number; nature: string } | null;
  prioritaire: { titre: string; gravite: Action['gravite']; joursRestants: number | null; retardKm?: number; retardKmEnviron?: boolean } | null;
  nbActions: number;
  prochaine: { libelle: string; date: string; joursRestants: number; estimee?: boolean; auMois?: boolean } | null;
  /** Lignes de « L'essentiel » en retard, à la date ou au kilométrage (estimé compris). */
  enRetard?: { libelle: string; restant: string | null }[];
  depenses12Mois: number;
  consommation: { unite: string; parCent: number } | null;
  enAttente: number;
  alertes: number;
  critair: { classe: number | null; nonClasse: boolean } | null;
  budget12Mois: number | null;
}

export interface LigneComparaison {
  id: string; marque: string | null; modele: string | null; plaque: string | null; energie: string | null; usage: 'possede' | 'etude' | 'vendue';
  critair: { classe: number | null; nonClasse: boolean } | null;
  ageAnnees: number | null;
  kilometrage: { km: number; date: string } | null;
  kmParAn: number | null;
  depenses12Mois: number; depensesTotal: number; coutParKm: number | null;
  consommation: { unite: string; parCent: number } | null;
  energieParCentKm: number | null;
  budget12Mois: number | null;
  coutNetPossession: number | null; coutPossessionParKm: number | null;
  entretienAVerifier: number; entretienProuve: number; entretienTotal: number;
  dernierCt: { date: string | null; resultat: string | null } | null;
  prochaine: { libelle: string; date: string; joursRestants: number; estimee?: boolean; auMois?: boolean } | null;
  couverture: { couvertes: number; annees: number } | null;
  nbActions: number;
}

export interface Rapprochement {
  suggestions: { vehiculeId: string; vehicule: string; assertionId: string; date: string | null; libelle: string; centimes: number; candidats: { date: string; libelle: string; ecartJours: number }[] }[];
  releve: { nbLignes: number; nbDebits: number; du: string | null; au: string | null };
}

export interface PenseBete {
  id: string;
  origine: 'note' | 'remarque';
  lotId: string;
  texte: string;
  date: string | null;
  km: number | null;
  noteLe: string | null;
  fait: { le: string | null; lotId: string } | null;
  etat: 'du' | 'a_venir' | 'sans_echeance' | 'passe' | 'fait';
  joursRestants: number | null;
  kmRestants: number | null;
}

export interface Atelier {
  cle: string;
  nom: string;
  variantes: string[];
  genre: 'atelier' | 'controle';
  vehicules: { id: string; titre: string; plaque: string | null; etude: boolean }[];
  nbVisites: number;
  nbDevis: number;
  premiere: string | null;
  derniere: string | null;
  totalCentimes: number;
  visites: { lotId: string; documentId: string; vehiculeId: string; date: string | null; km: number | null; nature: 'intervention' | 'devis' | 'controle'; resume: string[]; montantCentimes: number | null }[];
}

export interface Partage {
  id: string;
  lien: string;
  sections: string[];
  libelle: string;
  creeLe: string;
  expireLe: string;
  revoqueLe: string | null;
  consultations: number;
  derniereConsultation: string | null;
  etat: 'actif' | 'expire' | 'revoque';
}

export interface Bilan {
  annee: number;
  anneesDisponibles: number[];
  enCours: boolean;
  kilometres: { km: number; du: string; au: string } | null;
  depenses: { totalCentimes: number; precedenteCentimes: number; parCategorie: { categorie: string; centimes: number; precedenteCentimes: number }[]; nbLignes: number };
  coutParKm: number | null;
  energie: { unite: string; quantite: number; centimes: number; nbPleins: number }[];
  interventions: { date: string | null; km: number | null; atelier: string | null; operations: string[]; montantCentimes: number | null }[];
  controles: { date: string | null; nature: string; resultat: string | null; nbDefauts: number }[];
  avertissement: string;
  libelles: Record<string, string>;
}

export interface AnalyseEnergie {
  unites: {
    unite: string;
    habituelle: number | null;
    nbMesures: number;
    inhabituels: { assertionId: string; date: string; conso: number; ecartPourcent: number }[];
    alerte: { ecartPourcent: number; mesures: { date: string; conso: number }[] } | null;
    prix: { moyen: number; min: { valeur: number; date: string }; max: { valeur: number; date: string }; dernier: { valeur: number; date: string }; nbPleins: number } | null;
  }[];
  parMois: { mois: string; centimes: number; quantite: Record<string, number> }[];
  explication: string;
}

export interface Achat {
  usage: 'possede' | 'etude' | 'vendue';
  annonce: { centimes: number | null; km: number | null; date: string | null } | null;
  alertes: string[];
  points: { id: string; niveau: 'ok' | 'attention' | 'info'; titre: string; detail: string }[];
  questions: { theme: string; question: string; raison: string }[];
  travaux: { libelle: string; centimes: number; date: string | null }[];
  coutTotal: number | null;
  avertissement: string;
}

export interface Candidat extends Vehicule {
  annonce: Achat['annonce'];
  alertes: number;
  questions: number;
  pointsAttention: number;
  travauxCentimes: number;
  coutTotal: number | null;
  kmDocumente: number | null;
  couverture: { annees: number; couvertes: number } | null;
}

export class ErreurApi extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

/** Version téléphone : l'application tourne dans la page, les données restent sur l'appareil (build « local »). */
export const LOCAL = import.meta.env.VITE_LOCAL === '1';
/** Désignation de l'appareil dans les textes : les données sont « sur ce téléphone » ou « sur cet ordinateur ». */
export const APPAREIL = LOCAL ? 'cet appareil' : 'cet ordinateur';

/**
 * Vrai seulement si tout ce que contient l'espace vient de la démonstration (aucune donnée à vous).
 * La valeur vient du moteur (GET /vehicules), qui la déduit du journal ; elle est seulement mémorisée ici
 * pour les écrans qui la lisent sans attendre. Dans le doute, faux : rien n'est alors traité comme jetable.
 */
let derniereDemo: EtatDemo | null = null;
export const enDemo = () => derniereDemo?.seule === true;
/** Des voitures de démonstration sont présentes (bandeau « Démo »). */
export const demoPresente = () => derniereDemo?.presente === true;
const retenirDemo = (d: EtatDemo | null | undefined) => {
  derniereDemo = d ?? null;
  // Ancien drapeau stocké à part : il pouvait survivre à la suppression des voitures de démo. Il n'est plus lu.
  try { localStorage.removeItem('demo'); } catch { /* stockage indisponible */ }
};

const appeler = (url: string, init: RequestInit): Promise<Response> =>
  LOCAL ? import('./local/moteur').then((m) => m.moteurLocal()).then((m) => m.traiter(new Request(new URL(url, location.origin), init))) : fetch(url, init);

async function requete<T>(chemin: string, init?: RequestInit): Promise<T> {
  const r = await appeler(`/api${chemin}`, { ...init, headers: { 'X-Cockpit': '1', ...(init?.headers ?? {}) } });
  if (!r.ok) {
    const corps = await r.json().catch(() => ({ erreur: r.statusText }));
    throw new ErreurApi(corps.erreur ?? 'Erreur', corps.code);
  }
  return r.json() as Promise<T>;
}

const post = <T,>(chemin: string, corps?: unknown) =>
  requete<T>(chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps ?? {}) });

export const api = {
  vehicules: async () => {
    const r = await requete<{ vehicules: Vehicule[]; vide: boolean; aujourdhui: string; demo?: EtatDemo }>('/vehicules');
    retenirDemo(r.demo);
    return r;
  },
  /** État de la base : « corrompu » quand le téléphone est en mode secours. */
  sante: () => requete<{ etat: 'ok' | 'corrompu'; raison?: string | null }>('/sante'),
  cockpit: (id: string) => requete<TableauDeBord>(`/vehicules/${id}/cockpit`),
  historique: (id: string) => requete<EvenementHistorique[]>(`/vehicules/${id}/historique`),
  depenses: (id: string) => requete<Depenses>(`/vehicules/${id}/depenses`),
  entretien: (id: string) => requete<Entretien>(`/vehicules/${id}/entretien`),
  controle: (id: string) => requete<ControleDossier>(`/vehicules/${id}/controle`),
  freins: (id: string) => requete<Freins>(`/vehicules/${id}/freins`),
  pneus: (id: string) => requete<Pneus>(`/vehicules/${id}/pneus`),
  demarches: (id: string) => requete<Demarche[]>(`/vehicules/${id}/demarches`),
  agirDemarche: (id: string, demarche: string, action: 'ouvrir' | 'declarer' | 'prouver', etape?: string, documentId?: string) =>
    post<{ lotId: string }>(`/vehicules/${id}/demarches/${demarche}`, { action, etape, documentId }),
  dossier: (id: string) => requete<DocumentResume[]>(`/vehicules/${id}/dossier`),
  achat: (id: string) => requete<Achat>(`/vehicules/${id}/achat`),
  achats: () => requete<Candidat[]>('/achats'),
  definirUsage: (id: string, usage: 'possede' | 'etude' | 'vendue') => post(`/vehicules/${id}/usage`, { usage }),
  annonce: (id: string, prix: string, km: string, source: string) => post(`/vehicules/${id}/annonce`, { prix, km, source }),
  garage: () => requete<VehiculeGarage[]>('/garage'),
  comparer: (ids: string[]) => requete<LigneComparaison[]>(`/comparaison?ids=${ids.map(encodeURIComponent).join(',')}`),
  instantanes: () => requete<Instantane[]>('/instantanes'),
  alertes: (options: { jourMeme?: boolean } = {}) => requete<{ id: string; vehiculeId: string; date: string; echeance: string; joursAvant: number; titre: string; texte: string }[]>(options.jourMeme ? '/alertes?jourMeme=1' : '/alertes'),
  rappels: (horizon?: number) => requete<Rappel[]>(`/rappels${horizon ? `?horizon=${horizon}` : ''}`),
  rechercher: (q: string) => requete<ResultatRecherche[]>(`/recherche?q=${encodeURIComponent(q)}`),
  analyseEnergie: (id: string) => requete<AnalyseEnergie>(`/vehicules/${id}/energie`),
  bilan: (id: string, annee?: number) => requete<Bilan>(`/vehicules/${id}/bilan${annee ? `?annee=${annee}` : ''}`),
  budget: (id: string) => requete<Budget>(`/vehicules/${id}/budget`),
  possession: (id: string) => requete<Possession>(`/vehicules/${id}/possession`),
  declarerAchat: (id: string, prix: string, date: string, km: string) => post<{ lotId: string }>(`/vehicules/${id}/achat`, { prix, date, km }),
  rapprochement: (csv: string) => requete<Rapprochement>('/rapprochement', { method: 'POST', headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: csv }),
  stationnement: (id: string) => requete<AvisStationnement[]>(`/vehicules/${id}/stationnement`),
  suiteStationnement: (id: string, avisId: string, type: 'paye' | 'rapo', centimes: number | null = null) => post<{ lotId: string }>(`/vehicules/${id}/stationnement/${encodeURIComponent(avisId)}/suite`, { type, centimes }),
  contraventions: (id: string) => requete<Contravention[]>(`/vehicules/${id}/contraventions`),
  suiteContravention: (id: string, avisId: string, type: 'payee' | 'contestee' | 'conducteur_designe', centimes: number | null = null) => post<{ lotId: string }>(`/vehicules/${id}/contraventions/${encodeURIComponent(avisId)}/suite`, { type, centimes }),
  penseBetes: (id: string) => requete<PenseBete[]>(`/vehicules/${id}/pense-betes`),
  aDireAuGarage: (id: string) => requete<{ voiture: string; km: number | null; atelier: LigneGarage[]; remarques: LigneGarage[]; autres: LigneGarage[]; texte: string; vide: boolean }>(`/vehicules/${id}/a-dire-au-garage`),
  noterPenseBete: (id: string, texte: string, date: string, km: string) => post<{ lotId: string }>(`/vehicules/${id}/pense-betes`, { texte, date, km }),
  penseBeteFait: (id: string, noteId: string) => post<{ lotId: string }>(`/vehicules/${id}/pense-betes/${encodeURIComponent(noteId)}/fait`),
  ateliers: () => requete<Atelier[]>('/ateliers'),
  partages: (id: string) => requete<{ partages: Partage[]; sections: Record<string, string>; durees: number[] }>(`/vehicules/${id}/partages`),
  creerPartage: (id: string, sections: string[], jours: number, libelle: string) => post<Partage>(`/vehicules/${id}/partages`, { sections, jours, libelle }),
  revoquerPartage: (partageId: string) => post<{ ok: true }>(`/partages/${partageId}/revoquer`),
  entretienFait: (id: string, corps: { type: string; date?: string; km?: string; ou?: string; mm?: string; remplace?: boolean; oui?: boolean; approx?: boolean; origine?: boolean; energie?: string; marque?: string; dateParKm?: boolean; nouveau?: boolean; cvPassee?: boolean }) => post<{ lotId: string }>(`/vehicules/${id}/entretien-fait`, corps),
  definirIntervalle: (id: string, composant: string, mois: string, km: string) => post<{ lotId: string }>(`/vehicules/${id}/intervalles`, { composant, mois, km }),
  declarerRevente: (id: string, prix: string) => post<{ lotId: string }>(`/vehicules/${id}/revente`, { prix }),
  /** Sauvegarde complète en octets, pour la chiffrer sur l'appareil avant de la proposer. */
  sauvegardeBrute: async (): Promise<{ zip: Uint8Array; aujourdhui: string }> => {
    const r = await appeler('/api/sauvegarde', { method: 'GET' });
    if (!r.ok) throw new ErreurApi((await r.json().catch(() => ({ erreur: r.statusText }))).erreur ?? 'Erreur');
    const nom = /filename="cockpit-sauvegarde-([0-9-]+)\.zip"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? new Date().toISOString().slice(0, 10);
    return { zip: new Uint8Array(await r.arrayBuffer()), aujourdhui: nom };
  },
  restaurer: (fichier: Blob) => requete<{ nbEntrees: number; nbFichiers: number; creeLe: string }>('/restauration', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: fichier }),
  reclasserDocument: (id: string, type: string) => post<ResultatImport>(`/documents/${id}/type`, { type }),
  abandonnerImport: (id: string) => post<RapportEffacement & { vehiculesRetires: string[] }>(`/documents/${id}/abandonner`),
  effacerDocument: (id: string) => post<RapportEffacement>(`/documents/${id}/effacer`, { confirmation: true }),
  supprimerVehicule: (id: string) => post<RapportEffacement>(`/vehicules/${id}/supprimer`, { confirmation: 'SUPPRIMER' }),
  attente: () => requete<Attente>('/attente'),
  journal: () => requete<{ seq: number; le: string; type: string; resume: string }[]>('/journal'),
  document: (id: string) => requete<DocumentDetail>(`/documents/${id}`),
  documentCaviarde: (id: string) =>
    requete<{ exclu: boolean; raison: string | null; pages: { page: number; texte: string; nbMasques: number; image: string | null }[] }>(`/documents/${id}/caviarde`),
  importer: (fichier: File, vehiculeId?: string) =>
    requete<ResultatImport>('/import', {
      method: 'POST',
      headers: { 'X-Nom-Fichier': encodeURIComponent(fichier.name), ...(vehiculeId ? { 'X-Vehicule': vehiculeId } : {}), ...(estRedressee(fichier) ? { 'X-Redressee': '1' } : {}), ...(netteteDe(fichier) !== undefined ? { 'X-Nettete': String(netteteDe(fichier)) } : {}) },
      body: fichier,
    }),
  importerPages: (nom: string, pages: string[], original?: string) => post<ResultatImport>('/import-pages', { nom, pages, original }),
  noter: (texte: string, vehiculeId?: string) => post<ResultatImport>('/noter', { texte, vehiculeId }),
  apercuReprise: (texte: string, vehiculeId?: string) => post<ApercuReprise>('/reprise/apercu', { texte, vehiculeId }),
  reprendreHistorique: (texte: string, vehiculeId?: string) => post<ResultatImport>('/reprise', { texte, vehiculeId }),
  creerVehicule: (corps: { marque: string; modele: string; plaque?: string; energie?: string; km?: string; miseEnCirculation?: string; utilitaire?: boolean }) => post<{ vehiculeId: string; lotId: string; vehicule: ResumeVehicule | null }>('/vehicules', corps),
  reconnaitreVehicule: (propose: string, vehiculeId: string) => post<{ vehicule: ResumeVehicule | null }>(`/vehicules/${propose}/reconnaitre`, { vehiculeId }),
  completerKilometrage: (documentId: string, km: string) => post<{ assertionId: string }>(`/documents/${documentId}/kilometrage`, { km }),
  defaireReconnaissance: (id: string) => post<{ vehiculeId: string }>(`/vehicules/${id}/defaire-reconnaissance`),
  identifierVehicule: (id: string, plaque: string, usage?: 'etude') => post<{ appliques: string[]; vehicule: ResumeVehicule | null }>(`/vehicules/${id}/identifier`, { plaque, usage }),
  confirmerVehicule: (id: string) => post<{ appliques: string[] }>(`/vehicules/${id}/confirmer`),
  /** Annule un lot, puis le signale aux fenêtres ouvertes (fenêtre d'import) pour qu'elles ne montrent plus un état périmé. */
  annulerLot: async (id: string) => {
    const r = await post<{ ok: true; vehiculesRetires?: string[] }>(`/lots/${id}/annuler`);
    window.dispatchEvent(new CustomEvent('cockpit:lot-annule', { detail: id }));
    return r;
  },
  retablirLot: (id: string) => post(`/lots/${id}/retablir`),
  autreVoiture: (id: string) => post<ResultatImport & { lotsAnnules: string[] }>(`/lots/${id}/autre-voiture`),
  rattacherLot: (id: string, vehiculeId: string) => post(`/lots/${id}/rattacher`, { vehiculeId }),
  confirmer: (id: string) => post(`/assertions/${id}/confirmer`),
  ignorer: (id: string) => post(`/assertions/${id}/ignorer`),
  remettreAValider: (id: string) => post(`/assertions/${id}/remettre`),
  corriger: (id: string, valeur: string) => post<{ id: string }>(`/assertions/${id}/corriger`, { valeur }),
  paiement: (vehiculeId: string, montant: string, date: string, justificatif: string) => post('/paiements', { vehiculeId, montant, date, justificatif }),
  demo: () => post('/demo'),
  /**
   * Quitter la démo sans jamais effacer de vraies données : si tout vient de la démo, l'espace est vidé ;
   * sinon, seules les voitures de démo sont supprimées (l'interface a demandé une confirmation explicite).
   */
  quitterDemo: async (): Promise<'tout' | 'demo'> => {
    const { demo } = await api.vehicules();
    if (demo?.seule) {
      await api.toutEffacer();
      return 'tout';
    }
    for (const id of demo?.vehicules ?? []) await post(`/vehicules/${id}/supprimer`, { confirmation: 'SUPPRIMER' });
    await api.vehicules();
    return 'demo';
  },
  /**
   * Mode secours (téléphone) : remplace une base illisible par une sauvegarde. La sauvegarde est d'abord
   * entièrement vérifiée ; la base n'est effacée qu'ensuite, puis la sauvegarde est restaurée.
   */
  /** Vérifie une sauvegarde en entier (empreintes, journal, affichage à l'essai) sans rien écrire. */
  verifierSauvegarde: (fichier: Blob) => requete<{ nbEntrees: number; creeLe: string }>('/restauration/verifier', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: fichier }),
  /**
   * Téléphone : remplace ce qui est sur l'appareil par une sauvegarde (mode secours, ou restauration acceptée par-dessus
   * des données). La sauvegarde est d'abord vérifiée en entier, jusqu'à son affichage à l'essai ; la base n'est effacée
   * qu'ensuite. Un échec après l'effacement (place manquante, écriture refusée) est dit comme tel : `apresEffacement`.
   */
  remplacerParSauvegarde: async (fichier: Blob) => {
    const m = await import('./local/moteur');
    try {
      await api.verifierSauvegarde(fichier);
    } catch (e) {
      // Base illisible (mode secours) : le moteur ne répond plus, la sauvegarde est vérifiée sans lui.
      if (!(e instanceof ErreurApi) || e.code !== 'corrompu') throw e;
      const { lireSauvegardeAsync } = await import('../../src/sauvegarde.js');
      try { await lireSauvegardeAsync(new Uint8Array(await fichier.arrayBuffer())); } catch (err) { throw new ErreurApi((err as Error).message); }
    }
    await m.effacerToutLocal();
    retenirDemo(null);
    try { localStorage.removeItem('vehicule'); } catch { /* stockage indisponible */ }
    try {
      return await api.restaurer(fichier);
    } catch (e) {
      throw Object.assign(new ErreurApi(`${(e as Error).message} Les données de l’appareil avaient déjà été effacées : choisissez de nouveau la sauvegarde pour la restaurer.`), { apresEffacement: true });
    }
  },
  /**
   * Efface tout ce qui est enregistré dans l'application. Sur téléphone, la base de l'appareil est supprimée
   * entièrement ; sur ordinateur, chaque véhicule est supprimé avec ses documents (effacement vérifié).
   */
  toutEffacer: async (): Promise<void> => {
    if (LOCAL) {
      const m = await import('./local/moteur');
      await m.effacerToutLocal();
    } else {
      const { vehicules } = await requete<{ vehicules: Vehicule[] }>('/vehicules');
      for (const v of vehicules) await post(`/vehicules/${v.id}/supprimer`, { confirmation: 'SUPPRIMER' });
    }
    retenirDemo(null);
    try { localStorage.removeItem('vehicule'); } catch { /* stockage indisponible */ } try { localStorage.removeItem('cockpit-brouillon-note'); } catch { /* stockage indisponible */ }
  },
};

export const euros = (centimes: number, decimales = 2) =>
  formatNombre({ style: 'currency', currency: 'EUR', minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(centimes / 100);
// « 1er nov. 2026 » et non « 1 nov. 2026 » : le premier du mois s'écrit avec l'ordinal.
export const dateFr = (iso: string | null | undefined) => (iso ? formatDate({ day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`)).replace(/^1 /, '1er ') : 'date inconnue');
export const kmFr = (km: number) => `${formatNombre().format(Math.round(km))} km`;
