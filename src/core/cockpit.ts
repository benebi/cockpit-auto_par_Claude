import { ressembleASymptome } from './symptome.js';
import { sha256Hex } from '../plateforme/empreinte.js';
import { definition } from './catalogue.js';
import { assertionsDe, estActive, identite, projeter, texteValeur, type Etat } from './etat.js';
import { nouvelId, type Journal } from './journal.js';
import type { Assertion, DocumentRecu, EntreeJournal, EtatLot, Methode, MotOcr, Nature, TypeDocument, Valeur } from './types.js';
import { vueDernierCt, vueKilometrage } from './vues.js';
import { premierCt, profilCt, reglesCtParDefaut } from './reglesCt.js';
import { classer } from '../extraction/classifier.js';
import { extraire, extraireTexteLibre, selonLesMots } from '../extraction/extracteurs.js';
import { detecterVehicule } from '../extraction/reperage.js';
import { masquerVin, type FaitExtrait } from '../extraction/outils.js';

/** En dessous, une lecture est trop douteuse pour être acceptée sans que l'utilisateur la regarde. */
/** Motif d'un lot retiré parce qu'une réponse plus juste le remplace : annuler la correction le rétablit. */
export const MOTIF_CORRIGE = 'Remplacé par une correction.';

export const SEUIL_LECTURE_ACCEPTEE = 0.6;

/** Date lisible dans les messages : « 12 nov. 2026 ». */
const jourFr = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');

export interface EntreeDocument {
  nom: string;
  typeMime: string;
  /** Octets de l'original, pour l'empreinte. À défaut, l'empreinte porte sur le texte. */
  octets?: Uint8Array;
  pages: string[];
  methode: Methode;
  mots?: MotOcr[][];
  confianceOcr?: number;
  /** Véhicule choisi explicitement par l'utilisateur (document sans plaque ni VIN, relevé CSV…). */
  vehiculeId?: string;
  /** Véhicule affiché au moment de l'import : utilisé seulement si le document ne porte ni plaque ni VIN. */
  vehiculeSuggere?: string;
  /** Empreinte SHA-256 des octets, déjà calculée par l'appelant (SHA-256 natif, asynchrone). */
  empreinte?: string;
}

const extensionDe = (nom: string) => (nom.includes('.') ? nom.slice(nom.lastIndexOf('.')).toLowerCase() : '');

export interface ResultatImport {
  documentId: string;
  lotId: string | null;
  doublon: boolean;
  type: TypeDocument;
  etat: EtatLot | null;
  vehiculeId: string | null;
  explication: string;
  contradictions: string[];
  nbAppliques: number;
  nbProposes: number;
  /** Note qui met plusieurs rappels à jour d'un coup : tous les lots créés, pour tout annuler d'un geste. */
  lots?: string[];
  /** Note comprise à un doute près : rien n'est appliqué, la question se pose en un geste. */
  proposition?: { question: string; entretiens: { type: string; date: string; km: string; ou: string; remplace?: boolean; approx?: boolean; mm?: string }[] };
  /** Vrai si la photo était trop floue pour être lue : l'interface peut proposer de la reprendre plutôt que de montrer une lecture pauvre. */
  photoIllisible?: boolean;
  /** Véhicule auquel le document est rattaché, tel qu'il est connu après l'import (pour le parcours du premier document). */
  vehicule?: ResumeVehicule | null;
}

export interface ResumeVehicule {
  id: string;
  /** Créé à partir de ce document. */
  nouveau: boolean;
  confirme: boolean;
  plaque: string | null;
  /** VIN masqué (4 derniers caractères lisibles). */
  vin: string | null;
  marque: string | null;
  modele: string | null;
  /** Lu sur le document (carte grise surtout), montré avant de créer la voiture. */
  miseEnCirculation?: string | null;
  energie?: string | null;
  /**
   * Contrôle technique tiré de la carte grise : `lue` (case X.1 « visite avant le »), `premier` (moins de 4 ans : jamais contrôlée,
   * premier contrôle avant cette date), `deja` (plus de 4 ans : déjà contrôlée, le dernier n'est pas sur la carte grise).
   */
  ct?: { sorte: 'lue' | 'premier' | 'deja'; date: string | null } | null;
}

/**
 * Point d'entrée du noyau : toutes les écritures passent par ici et deviennent
 * des entrées du journal. Chaque décision automatique est expliquée et annulable.
 */
// Apostrophe droite gardée : ce motif est relu dans les journaux déjà enregistrés.
const MOTIF_RECONNU = "Identité du véhicule confirmée par l'utilisateur (voiture décrite à la main).";
const MOTIF_REMPLACE = 'Remplacée par ce que dit le document rattaché.';

/** Action refusée pour une raison à dire telle quelle à l'utilisateur. */
export class Refus extends Error {}

/** Voitures dont la plaque connue ne diffère que d'un caractère d'une plaque lue, quand aucun numéro de série lu ne les contredit. */
function presqueLaPlaque(etat: Etat, plaques: string[], vins: string[]): string[] {
  const unCaractere = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
  return [...etat.vehicules.values()]
    .filter((v) => {
      const id = identite(etat, v.id, true);
      const connue = id['vehicule.plaque']?.valeur;
      const vinConnu = id['vehicule.vin']?.valeur;
      if (!connue || (vins.length && vinConnu && !vins.includes(vinConnu))) return false;
      return plaques.some((p) => unCaractere(p, connue));
    })
    .map((v) => v.id);
}

export class Cockpit {
  constructor(
    readonly journal: Journal,
    private horloge: () => Date = () => new Date(),
  ) {}

  etat(): Etat {
    return projeter(this.journal.toutes());
  }

  /** L'heure du téléphone (« 07:05 »), pour un rendez-vous dit le jour même (« vendredi 8h30 » écrit le vendredi à 7 h). */
  heure(): string {
    const d = this.horloge();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  aujourdhui(): string {
    // Le jour du téléphone, pas celui de Greenwich : à minuit et demi en France, on est déjà demain pour l'utilisateur,
    // et une échéance du jour ne doit pas rester « aujourd'hui » une ou deux heures de trop.
    const d = this.horloge();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  importerDocument(entree: EntreeDocument): ResultatImport {
    const empreinte = entree.empreinte ?? sha256Hex(entree.octets ?? entree.pages.join('\f'));
    const etat = this.etat();
    const existant = [...etat.documents.values()].find((d) => d.empreinte === empreinte);
    if (existant) {
      return {
        documentId: existant.id, lotId: null, doublon: true, type: existant.type, etat: null, vehiculeId: null,
        explication: `Document déjà importé (${existant.nomOriginal}) : rien n'a été ajouté.`,
        contradictions: [], nbAppliques: 0, nbProposes: 0,
      };
    }
    const { type, confiance } = entree.methode === 'texte_libre' ? { type: 'texte_libre' as const, confiance: 1 } : classer(entree.pages);
    const document: DocumentRecu = {
      id: nouvelId('doc'), empreinte, nomOriginal: entree.nom, typeMime: entree.typeMime, type, confianceType: confiance,
      pages: entree.pages, recuLe: this.horloge().toISOString(),
      ...(entree.mots ? { mots: entree.mots } : {}),
      ...(entree.confianceOcr !== undefined ? { confianceOcr: entree.confianceOcr } : {}),
      extension: extensionDe(entree.nom),
    };
    this.journal.ajouter({ type: 'document', document });
    let faits = type === 'texte_libre' ? extraireTexteLibre(entree.pages.join('\n'), this.aujourdhui()) : extraire(type, entree.pages, this.aujourdhui());
    // Quel que soit le document (même non reconnu), une plaque ou un VIN lisible identifie le véhicule.
    if (type !== 'texte_libre' && type !== 'releve_csv' && !faits.some((f) => f.predicat === 'vehicule.plaque' || f.predicat === 'vehicule.vin')) {
      faits = [...faits, ...detecterVehicule(entree.pages)];
    }
    if (entree.methode === 'ocr') {
      // Une lecture optique est moins sûre qu'un texte numérique : la confiance est abaissée
      // selon la qualité de l'OCR, ce qui fait basculer les valeurs douteuses en « à vérifier ».
      const facteur = Math.min(1, (entree.confianceOcr ?? 0.5) / 0.95) * 0.97;
      faits = selonLesMots(faits, entree.mots, undefined, entree.pages).map((f) => ({ ...f, confiance: Math.round(f.confiance * facteur * 1000) / 1000 }));
    }
    return this.appliquer(document, faits, entree.methode, entree.vehiculeId, entree.vehiculeSuggere);
  }

  /**
   * L'utilisateur dit ce qu'est un document (non reconnu, ou mal classé) : ce que l'ancienne lecture avait apporté
   * est annulé, puis le document est relu comme le type choisi, sur le même véhicule.
   */
  reclasserDocument(documentId: string, type: TypeDocument): ResultatImport {
    const etat = this.etat();
    const doc = etat.documents.get(documentId);
    if (!doc || doc.efface) throw new Error(`Document inconnu : ${documentId}`);
    if (type === 'texte_libre' || type === 'releve_csv') throw new Error(`Type non proposé : ${type}`);
    const lots = [...etat.lots.values()].filter((l) => l.documentId === documentId && l.etat !== 'annule');
    const vehiculeId = lots.map((l) => l.vehiculeId).find((v): v is string => !!v && etat.vehicules.has(v));
    const nouveauVehicule = !!vehiculeId && !etat.vehicules.get(vehiculeId)!.confirme;
    for (const l of lots) this.journal.ajouter({ type: 'lot_etat', lotId: l.id, etat: 'annule', motif: `Document reclassé : ${type}.` });
    const document: DocumentRecu = { ...doc, type, confianceType: 1 };
    this.journal.ajouter({ type: 'document', document });
    let faits = extraire(type, doc.pages, this.aujourdhui());
    if (!faits.some((f) => f.predicat === 'vehicule.plaque' || f.predicat === 'vehicule.vin')) faits = [...faits, ...detecterVehicule(doc.pages)];
    const ocr = doc.confianceOcr !== undefined;
    if (ocr) {
      const facteur = Math.min(1, doc.confianceOcr! / 0.95) * 0.97;
      faits = selonLesMots(faits, doc.mots, undefined, doc.pages).map((f) => ({ ...f, confiance: Math.round(f.confiance * facteur * 1000) / 1000 }));
    }
    const r = this.appliquer(document, faits, ocr ? 'ocr' : 'texte_pdf', vehiculeId);
    return nouveauVehicule && r.vehiculeId ? { ...r, vehicule: this.resumeVehicule(r.vehiculeId, true) } : r;
  }

  /**
   * « C'est une autre voiture » : un document rapproché d'une voiture connue parce que sa plaque en diffère d'un caractère
   * appartient en fait à un véhicule encore inconnu. Le rapprochement est annulé et un nouveau véhicule est proposé avec
   * la plaque lue, à confirmer une fois. Annulable : annuler le nouveau lot puis rétablir ceux de `lotsAnnules`.
   */
  autreVoiture(lotId: string): ResultatImport & { lotsAnnules: string[] } {
    const etat = this.etat();
    const lot = etat.lots.get(lotId);
    if (!lot) throw new Error(`Lot inconnu : ${lotId}`);
    // Seulement pour un document encore en attente, rapproché d'une voiture connue à un caractère près :
    // un second appui, ou un document déjà rangé, ne crée jamais de véhicule en trop.
    if (lot.etat !== 'en_attente' || !lot.contradictions.some((c) => /diffère d'un caractère/u.test(c))) throw new Error("Ce document n'attend plus ce choix : il a déjà été rangé ou retiré.");
    const doc = etat.documents.get(lot.documentId);
    if (!doc || doc.efface) throw new Error(`Document inconnu : ${lot.documentId}`);
    let faits = extraire(doc.type, doc.pages, this.aujourdhui());
    if (!faits.some((f) => f.predicat === 'vehicule.plaque' || f.predicat === 'vehicule.vin')) faits = [...faits, ...detecterVehicule(doc.pages)];
    if (!faits.some((f) => f.predicat === 'vehicule.plaque' || f.predicat === 'vehicule.vin')) throw new Error('Aucune plaque ni numéro de série lu sur ce document : impossible de proposer un autre véhicule.');
    const ocr = doc.confianceOcr !== undefined;
    if (ocr) {
      const facteur = Math.min(1, doc.confianceOcr! / 0.95) * 0.97;
      faits = faits.map((f) => ({ ...f, confiance: Math.round(f.confiance * facteur * 1000) / 1000 }));
    }
    const lots = [...etat.lots.values()].filter((l) => l.documentId === doc.id && l.etat !== 'annule');
    for (const l of lots) this.journal.ajouter({ type: 'lot_etat', lotId: l.id, etat: 'annule', motif: "Ce n'est pas cette voiture : un autre véhicule est proposé." });
    const r = this.appliquer(doc, faits, ocr ? 'ocr' : 'texte_pdf', undefined, undefined, true);
    return { ...r, ...(r.vehiculeId ? { vehicule: this.resumeVehicule(r.vehiculeId, true) } : {}), lotsAnnules: lots.map((l) => l.id) };
  }

  /** Saisie en langage naturel (« 87 452 km », « vibration au freinage »). */
  noter(texte: string, vehiculeId?: string, sansCompteur = false): ResultatImport {
    const etat = this.etat();
    const cible = vehiculeId ?? (etat.vehicules.size === 1 ? [...etat.vehicules.keys()][0] : undefined);
    const document: DocumentRecu = {
      id: nouvelId('note'),
      empreinte: sha256Hex(`${this.horloge().toISOString()}\n${texte}`),
      nomOriginal: 'saisie', typeMime: 'text/plain', type: 'texte_libre', confianceType: 1, pages: [texte],
      recuLe: this.horloge().toISOString(),
    };
    this.journal.ajouter({ type: 'document', document });
    const faits = extraireTexteLibre(texte, this.aujourdhui(), sansCompteur);
    const r = this.appliquer(document, faits, 'texte_libre', cible);
    // Une simple remarque rejoint les notes du cockpit : on le dit, plutôt que de la laisser perdue dans l'historique.
    if (r.etat === 'applique' && faits.every((f) => f.predicat === 'observation.symptome')) {
      return { ...r, explication: ressembleASymptome(texte) ? 'Ajouté à vos notes, sur le cockpit. Elle vous sera rappelée pour le prochain passage au garage.' : 'Ajouté à vos notes, sur le cockpit.' };
    }
    return r;
  }

  private appliquer(document: DocumentRecu, faits: FaitExtrait[], methode: Methode, vehiculeImpose?: string, vehiculeSuggere?: string, autreVoiture = false): ResultatImport {
    const etat = this.etat();
    const lotId = nouvelId('lot');
    const base = { documentId: document.id, lotId, doublon: false, type: document.type, nbAppliques: 0, nbProposes: 0 };

    if (document.type === 'inconnu' && !faits.length) {
      const explication = `Type de document non reconnu (confiance ${document.confianceType.toFixed(2)}) : rien n'a été appliqué. Le document reste dans le coffre, à classer.`;
      this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: document.id, vehiculeId: null, etat: 'en_attente', explication, contradictions: [] } });
      return { ...base, etat: 'en_attente', vehiculeId: null, explication, contradictions: [] };
    }

    // 1. Identification du véhicule.
    const valeurs = (p: string) => faits.filter((f) => f.predicat === p && f.valeur.type === 'texte').map((f) => (f.valeur as { texte: string }).texte);
    const plaques = valeurs('vehicule.plaque');
    const vins = valeurs('vehicule.vin');
    const contradictions: string[] = [];
    let vehiculeId: string | null = vehiculeImpose ?? null;
    let etatLot: EtatLot = 'en_attente';
    let explication = '';
    /** Kilométrages lus qui sautent trop loin des relevés déjà connus : proposés, jamais appliqués d'office. */
    const kmDouteux = new Set<FaitExtrait>();
    let creerVehicule = false;
    let plaqueApprochee = false;

    if (autreVoiture) {
      // L'utilisateur l'a dit : ce n'est aucune des voitures connues.
      creerVehicule = true;
    } else if (!vehiculeId) {
      const candidats = [...etat.vehicules.values()].filter((v) => {
        const id = identite(etat, v.id, true);
        return (id['vehicule.plaque'] && plaques.includes(id['vehicule.plaque'].valeur)) || (id['vehicule.vin'] && vins.includes(id['vehicule.vin'].valeur));
      });
      if (candidats.length === 1) {
        vehiculeId = candidats[0]!.id;
      } else if (candidats.length > 1) {
        explication = `${candidats.length} véhicules correspondent : choisissez celui auquel rattacher ce document.`;
      } else if (presqueLaPlaque(etat, plaques, vins).length === 1) {
        // Plaque lue à un caractère près de celle d'une voiture connue, sans numéro de série qui dise le contraire :
        // une lettre mal lue sur la photo, pas une autre voiture. Rattaché à elle, à confirmer.
        vehiculeId = presqueLaPlaque(etat, plaques, vins)[0]!;
        plaqueApprochee = true;
      } else if (plaques.length || vins.length || etat.vehicules.size === 0) {
        creerVehicule = true;
      } else if (vehiculeSuggere && etat.vehicules.has(vehiculeSuggere)) {
        vehiculeId = vehiculeSuggere;
        vehiculeImpose = vehiculeSuggere;
      } else {
        explication = "Aucune plaque ni VIN lisible sur ce document : choisissez le véhicule concerné.";
      }
    }

    if (creerVehicule) {
      vehiculeId = nouvelId('veh');
      this.journal.ajouter({ type: 'vehicule_cree', vehiculeId, confirme: false, lotId });
      explication = 'Nouveau véhicule proposé à partir de ce document : confirmez son identité une seule fois, les documents suivants seront rattachés automatiquement.';
    } else if (vehiculeId) {
      const v = etat.vehicules.get(vehiculeId);
      const id = identite(etat, vehiculeId, true);
      const vinConnu = id['vehicule.vin']?.valeur;
      if (vinConnu && vins.length && !vins.includes(vinConnu)) {
        contradictions.push(`Le numéro de série du document (case E de la carte grise) ne correspond pas à celui de votre voiture, pour la même plaque.`);
      }
      const plaqueConnue = id['vehicule.plaque']?.valeur;
      if (plaqueApprochee && plaqueConnue) {
        contradictions.push(`La plaque lue sur le document (${plaques[0]}) diffère d'un caractère de celle de votre voiture (${plaqueConnue}) : sans doute une lettre mal lue. Vérifiez que c'est bien elle.`);
      } else if (plaqueConnue && plaques.length && !plaques.includes(plaqueConnue) && vinConnu && vins.includes(vinConnu)) {
        contradictions.push(`La plaque du document (${plaques[0]}) diffère de la plaque connue (${plaqueConnue}) : changement d'immatriculation ?`);
      }
      const km = vueKilometrage(etat, vehiculeId, this.aujourdhui());
      for (const f of faits) {
        if (f.predicat !== 'odometre.releve' || f.valeur.type !== 'nombre' || !f.dateEffet) continue;
        const nouveau = f.valeur.nombre;
        for (const r of km.releves) {
          if ((r.date < f.dateEffet && r.km > nouveau) || (r.date > f.dateEffet && r.km < nouveau)) {
            contradictions.push(`Kilométrage incohérent : ${nouveau.toLocaleString('fr-FR')} km le ${jourFr(f.dateEffet)}, c’est ${r.km > nouveau ? 'moins' : 'plus'} que les ${r.km.toLocaleString('fr-FR')} km relevés le ${jourFr(r.date)}. Vérifiez le kilométrage et la date du document (une année mal lue donne le même écart).`);
            break;
          }
          // Le même jour, un compteur ne recule pas de plus de quelques kilomètres : c'est une faute de frappe,
          // dans ce chiffre ou dans l'ancien. On ne dit pas « mis à jour » pour un chiffre que le suivi ignorerait.
          if (r.date === f.dateEffet && r.km - nouveau > 200) {
            contradictions.push(`Kilométrage incohérent : ${nouveau.toLocaleString('fr-FR')} km, mais ${r.km.toLocaleString('fr-FR')} km déjà noté le même jour (${jourFr(r.date)}). Si c’est l’ancien chiffre qui est faux, retirez-le d’abord dans « Derniers ajouts ».`);
            break;
          }
        }
        // Un chiffre en trop (153 200 devenu 1 532 000) : plus de 1 000 km par jour depuis le relevé précédent, sur plus de 20 000 km.
        const avant = km.releves.filter((r) => r.date <= f.dateEffet! && r.km < nouveau).sort((x, y) => y.date.localeCompare(x.date))[0];
        // Le même jour, c'est une correction (« 148 000 » tapé pour l'autre voiture, puis le bon chiffre) : la confirmation a déjà été demandée à l'écran.
        if (avant && !(avant.date === f.dateEffet && nouveau < avant.km * 1.5) && !contradictions.some((c) => c.startsWith('Kilométrage incohérent'))) {
          const ecart = nouveau - avant.km;
          const jours = Math.max(1, Math.round((Date.parse(f.dateEffet) - Date.parse(avant.date)) / 86_400_000));
          if (ecart > 20_000 && ecart / jours > 1000) contradictions.push(`Kilométrage incohérent : ${nouveau.toLocaleString('fr-FR')} km, c’est ${ecart.toLocaleString('fr-FR')} km de plus que le ${jourFr(avant.date)} (${avant.km.toLocaleString('fr-FR')} km). Un chiffre en trop ? Vérifiez.`);
        }
        // Bond invraisemblable par rapport au relevé voisin (« 88 760 » lu pour « 38 760 ») : le chiffre est seulement proposé.
        // Seulement pour un document lu : un relevé que l'utilisateur tape ou confirme lui-même reste le sien.
        if (methode !== 'texte_libre' && f.nature !== 'declaration_utilisateur' && kmInvraisemblable(km.releves, f.dateEffet, nouveau)) kmDouteux.add(f);
      }
      if (contradictions.length) {
        explication = 'Mis en attente : ' + contradictions.join(' ');
      } else if (!v?.confirme) {
        explication = "Rangé avec la voiture proposée, en attendant que vous confirmiez que c’est bien la vôtre.";
      } else {
        etatLot = 'applique';
        explication = vehiculeImpose
          ? vehiculeSuggere === vehiculeImpose && !plaques.length && !vins.length && document.type !== 'texte_libre'
            ? 'Rangé avec la voiture affichée : le document ne porte ni plaque ni numéro de série.'
            : document.type === 'texte_libre' ? 'Noté par vous.' : 'Ajouté au véhicule.'
          : `Rangé avec cette voiture : ${plaques.length && id['vehicule.plaque']?.valeur && plaques.includes(id['vehicule.plaque'].valeur) ? `la plaque ${plaques[0]} lue sur le document est la sienne` : 'le numéro de série lu sur le document est le sien'}.`;
      }
    }

    // Un kilométrage déjà signalé comme incohérent (document mis en attente) n'a pas besoin d'une seconde phrase.
    if (!contradictions.some((c) => c.startsWith('Kilométrage incohérent'))) for (const f of kmDouteux) {
      if (f.valeur.type === 'nombre') explication = `${explication} Le kilométrage lu (${f.valeur.nombre.toLocaleString('fr-FR')} km) est très loin de vos derniers relevés : vérifiez-le avant de le garder.`.trim();
    }
    if (document.type === 'inconnu') {
      // On dit ce qu'on a lu, sans inventer ce qu'est le document : l'utilisateur choisit son type d'un geste.
      const lu = plaques[0] ? `la plaque ${plaques[0]}` : vins.length ? 'le numéro de série (VIN)' : 'quelques informations';
      explication = `J'ai lu ${lu}, mais je ne reconnais pas ce document : dites-moi ce que c'est. ${explication}`.trim();
    }
    this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: document.id, vehiculeId, etat: etatLot, explication, contradictions } });

    // 2. Écriture des assertions. Le statut dépend de la règle propre à chaque prédicat.
    // Une plaque mal lue d'un caractère ne doit jamais remplacer la vraie : elle n'est pas proposée.
    if (plaqueApprochee) faits = faits.filter((f) => f.predicat !== 'vehicule.plaque');
    const connue = vehiculeId && etat.vehicules.get(vehiculeId)?.confirme ? identite(etat, vehiculeId, true) : null;
    const identifiantsConnus = new Set([connue?.['vehicule.plaque']?.valeur, connue?.['vehicule.vin']?.valeur].filter((x): x is string => !!x));
    let nbAppliques = 0;
    let nbProposes = 0;
    const maintenant = this.horloge().toISOString();
    for (const f of faits) {
      const def = definition(f.predicat);
      // Une valeur lue est acceptée par défaut : l'utilisateur corrige s'il le veut, il ne valide pas champ par champ.
      // Restent proposées : ce qui n'est jamais automatique (paiement, défaut réparé), les identifiants du véhicule
      // sous leur seuil (confirmés d'un geste à la création), et une lecture vraiment douteuse.
      const seuil = def.sensibilite === 'identifiant_vehicule' ? def.seuilAuto : Math.min(def.seuilAuto, SEUIL_LECTURE_ACCEPTEE);
      // Une plaque ou un numéro de série identique à celui du véhicule déjà confirmé ne demande rien de plus.
      const dejaConnu = def.sensibilite === 'identifiant_vehicule' && f.valeur.type === 'texte' && identifiantsConnus.has(f.valeur.texte);
      const auto = !def.jamaisAuto && !kmDouteux.has(f) && (dejaConnu || f.confiance >= seuil);
      const assertion: Assertion = {
        id: nouvelId('as'), lotId, vehiculeId, predicat: f.predicat, valeur: f.valeur, dateEffet: f.dateEffet,
        nature: f.nature, methode, confiance: f.confiance, statut: auto ? 'auto_appliquee' : 'proposee',
        sensibilite: def.sensibilite,
        preuve: f.preuve ? { documentId: document.id, ...f.preuve } : null,
        enregistreeLe: maintenant,
      };
      this.journal.ajouter({ type: 'assertion', assertion });
      if (auto && etatLot === 'applique') nbAppliques++;
      else nbProposes++;
    }

    // 3. Un contrôle favorable rend inutiles les propositions de clôture de défaillances antérieures.
    if (vehiculeId && etatLot === 'applique' && document.type === 'pv_ct' && faits.some((f) => f.predicat === 'ct.resultat' && f.valeur.type === 'texte' && f.valeur.texte === 'favorable')) {
      for (const a of this.etat().assertions.values()) {
        if (a.vehiculeId === vehiculeId && a.predicat === 'ct.defaut_clos' && a.statut === 'proposee') {
          this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'retiree', motif: 'Rendu inutile par un contrôle technique favorable plus récent.' });
        }
      }
    }

    // 4. Une facture peut proposer la clôture d'une défaillance de CT, jamais la déclarer résolue.
    if (vehiculeId && document.type === 'facture') {
      nbProposes += this.proposerClotures(vehiculeId, lotId, document.id, faits);
    }

    return { ...base, etat: etatLot, vehiculeId, explication, contradictions, nbAppliques, nbProposes, vehicule: vehiculeId ? this.resumeVehicule(vehiculeId, creerVehicule) : null };
  }

  private proposerClotures(vehiculeId: string, lotId: string, documentId: string, faits: FaitExtrait[]): number {
    const ct = vueDernierCt(this.etat(), vehiculeId);
    if (!ct) return 0;
    // Rapprochement prudent par racines de mots (« disque » ~ « disques »), positions exclues.
    const GENERIQUES = new Set(['avant', 'arrie', 'gauch', 'droit', 'rempl', 'contr', 'verif']);
    const mots = (s: string) =>
      new Set((s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').match(/[a-z]{5,}/g) ?? []).map((m) => m.slice(0, 5)).filter((m) => !GENERIQUES.has(m)));
    let n = 0;
    for (const d of ct.defauts.filter((x) => !x.clos)) {
      const md = mots(d.libelle);
      const op = faits.find((f) => f.predicat === 'operation.realisee' && f.valeur.type === 'operation' && [...mots(f.valeur.libelle)].some((m) => md.has(m)));
      if (!op || !op.preuve) continue;
      this.journal.ajouter({
        type: 'assertion',
        assertion: {
          id: nouvelId('as'), lotId, vehiculeId, predicat: 'ct.defaut_clos',
          valeur: { type: 'texte', texte: `${d.assertion.lotId}:${d.code}` }, dateEffet: op.dateEffet, nature: 'declaration_tiers',
          methode: 'texte_pdf', confiance: 0.6, statut: 'proposee', sensibilite: 'technique',
          preuve: { documentId, ...op.preuve }, enregistreeLe: this.horloge().toISOString(),
        },
      });
      n++;
    }
    return n;
  }

  /** L'utilisateur confirme une fois l'identité du véhicule : ses lots en attente sans contradiction s'appliquent. */
  resumeVehicule(vehiculeId: string, nouveau = false): ResumeVehicule | null {
    const etat = this.etat();
    const v = etat.vehicules.get(vehiculeId);
    if (!v) return null;
    const id = identite(etat, vehiculeId, true);
    const vin = id['vehicule.vin']?.valeur;
    return {
      id: vehiculeId, nouveau, confirme: v.confirme, plaque: id['vehicule.plaque']?.valeur ?? null, vin: vin ? masquerVin(vin) : null,
      marque: id['vehicule.marque']?.valeur ?? null, modele: id['vehicule.modele']?.valeur ?? null,
      ...this.ctDeLaCarteGrise(vehiculeId, id),
    };
  }

  /** Ce que la carte grise dit du contrôle technique, sans rien deviner : la case X.1, sinon l'âge de la voiture. */
  private ctDeLaCarteGrise(vehiculeId: string, id: ReturnType<typeof identite>): Pick<ResumeVehicule, 'miseEnCirculation' | 'energie' | 'ct'> {
    const etat = this.etat();
    const aujourdhui = this.aujourdhui();
    const premiere = id['vehicule.date_premiere_immatriculation']?.valeur;
    const miseEnCirculation = typeof premiere === 'string' ? premiere : null;
    const energie = id['vehicule.energie']?.valeur;
    const lue = assertionsDe(etat, vehiculeId, 'ct.date_validite', 'toutes').map((a) => (a.valeur.type === 'date' ? a.valeur.date : '')).filter((d) => d >= aujourdhui).sort().at(-1);
    const premier = miseEnCirculation ? premierCt(profilCt(id), reglesCtParDefaut()) : null;
    const ct: ResumeVehicule['ct'] = lue ? { sorte: 'lue', date: lue }
      : premier && premier.date >= aujourdhui ? { sorte: 'premier', date: premier.date }
      : miseEnCirculation ? { sorte: 'deja', date: null } : null;
    return { miseEnCirculation, energie: typeof energie === 'string' ? energie : null, ct };
  }

  /**
   * Crée pour de bon le véhicule proposé par un document : la plaque saisie ou corrigée par l'utilisateur
   * remplace celle qui a été lue (l'ancienne reste dans l'historique), puis l'identité est confirmée.
   */
  identifierVehicule(vehiculeId: string, plaque: string | null): string[] {
    const etat = this.etat();
    if (!etat.vehicules.has(vehiculeId)) throw new Error(`Véhicule inconnu : ${vehiculeId}`);
    if (plaque) {
      const actuelle = identite(etat, vehiculeId, true)['vehicule.plaque'];
      if (actuelle && actuelle.valeur !== plaque) {
        this.corriger(actuelle.assertion.id, { type: 'texte', texte: plaque });
      } else if (!actuelle) {
        const maintenant = this.horloge().toISOString();
        const document: DocumentRecu = {
          id: nouvelId('note'), empreinte: sha256Hex(`${maintenant}|plaque|${plaque}`), nomOriginal: 'saisie de la plaque',
          typeMime: 'text/plain', type: 'texte_libre', confianceType: 1, pages: [`Plaque : ${plaque}`], recuLe: maintenant,
        };
        this.journal.ajouter({ type: 'document', document });
        const lotId = nouvelId('lot');
        this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: document.id, vehiculeId, etat: 'applique', explication: "Plaque saisie par l’utilisateur.", contradictions: [] } });
        this.journal.ajouter({
          type: 'assertion',
          assertion: {
            id: nouvelId('as'), lotId, vehiculeId, predicat: 'vehicule.plaque', valeur: { type: 'texte', texte: plaque }, dateEffet: this.aujourdhui(),
            nature: 'declaration_utilisateur', methode: 'humain', confiance: 1, statut: 'confirmee', sensibilite: definition('vehicule.plaque').sensibilite,
            preuve: { documentId: document.id, page: 1, extrait: plaque, debut: 9, fin: 9 + plaque.length }, enregistreeLe: maintenant,
          },
        });
      }
    }
    return this.confirmerVehicule(vehiculeId);
  }

  confirmerVehicule(vehiculeId: string): string[] {
    const etat = this.etat();
    if (!etat.vehicules.has(vehiculeId)) throw new Error(`Véhicule inconnu : ${vehiculeId}`);
    this.journal.ajouter({ type: 'vehicule_confirme', vehiculeId });
    // Confirmer l'identité vaut confirmation des valeurs d'identité proposées (plaque, VIN, marque…).
    for (const a of etat.assertions.values()) {
      if (a.vehiculeId === vehiculeId && a.statut === 'proposee' && a.predicat.startsWith('vehicule.')) {
        this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'confirmee', motif: "Identité du véhicule confirmée par l’utilisateur." });
      }
    }
    const appliques: string[] = [];
    for (const lot of etat.lots.values()) {
      if (lot.vehiculeId === vehiculeId && lot.etat === 'en_attente' && lot.contradictions.length === 0) {
        this.journal.ajouter({ type: 'lot_etat', lotId: lot.id, etat: 'applique', motif: "Appliqué après confirmation de l’identité du véhicule." });
        appliques.push(lot.id);
      }
    }
    return appliques;
  }

  /**
   * Le véhicule proposé par un document est en réalité une voiture que l'utilisateur avait décrite à la main,
   * sans plaque ni numéro de série : ses documents la rejoignent, elle prend la plaque lue, et la proposition disparaît.
   * Réservé à une voiture sans plaque ni VIN. Ce que le document officiel dit (énergie, date de première mise
   * en circulation) remplace ce qui avait été déclaré de mémoire : une échéance ne se calcule pas sur une date approximative.
   */
  reconnaitreVehicule(proposeId: string, cibleId: string): void {
    const etat = this.etat();
    const propose = etat.vehicules.get(proposeId);
    const cible = etat.vehicules.get(cibleId);
    if (!propose || !cible || proposeId === cibleId) throw new Error('Véhicule inconnu.');
    if (propose.confirme) throw new Error('Ce véhicule est déjà dans votre garage.');
    const id = identite(etat, cibleId, true);
    if (!cible.confirme || id['vehicule.plaque'] || id['vehicule.vin']) throw new Error('Cette voiture a déjà une plaque : le document ne peut pas lui être rattaché ainsi.');
    const lots = [...etat.lots.values()].filter((l) => l.vehiculeId === proposeId && l.etat !== 'annule');
    for (const lot of lots) {
      this.journal.ajouter({ type: 'lot_etat', lotId: lot.id, etat: lot.contradictions.length ? lot.etat : 'applique', vehiculeId: cibleId, deplacer: true, motif: 'Rattaché par vous à votre voiture décrite à la main.' });
    }
    const concernes = new Set(lots.map((l) => l.id));
    for (const a of etat.assertions.values()) {
      if (concernes.has(a.lotId) && a.statut === 'proposee' && a.predicat.startsWith('vehicule.')) {
        this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'confirmee', motif: MOTIF_RECONNU });
      }
    }
    const lus = new Set([...etat.assertions.values()].filter((a) => concernes.has(a.lotId) && a.statut !== 'retiree' && a.statut !== 'corrigee').map((a) => a.predicat));
    for (const a of etat.assertions.values()) {
      if (a.vehiculeId === cibleId && a.nature === 'declaration_utilisateur' && (a.predicat === 'vehicule.energie' || a.predicat === 'vehicule.date_premiere_immatriculation')
        && lus.has(a.predicat) && (a.statut === 'confirmee' || a.statut === 'proposee')) {
        this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'corrigee', motif: MOTIF_REMPLACE });
      }
    }
    this.journal.ajouter({ type: 'vehicule_supprime', vehiculeId: proposeId });
  }

  /**
   * Défait le dernier « c'est ma voiture » (mauvais toucher) : les documents rattachés quittent la voiture décrite
   * à la main et proposent de nouveau leur propre véhicule ; ce qui avait été dit de mémoire reprend sa place.
   */
  defaireReconnaissance(cibleId: string): { vehiculeId: string } {
    const etat = this.etat();
    if (!etat.vehicules.get(cibleId)?.confirme) throw new Error('Véhicule inconnu.');
    const entrees = this.journal.toutes();
    const deplaces = new Map<string, EtatLot>();
    const duRattachement = (e: EntreeJournal) => e.type === 'lot_etat' && e.deplacer === true && e.vehiculeId === cibleId;
    let debut = entrees.length - 1;
    while (debut >= 0 && !duRattachement(entrees[debut]!)) debut--;
    while (debut > 0 && duRattachement(entrees[debut - 1]!)) debut--;
    for (let i = Math.max(debut, 0); i < entrees.length && debut >= 0; i++) {
      const e = entrees[i]!;
      if (!duRattachement(e) || e.type !== 'lot_etat') break;
      const lot = etat.lots.get(e.lotId);
      if (lot && lot.vehiculeId === cibleId && lot.etat !== 'annule') deplaces.set(e.lotId, 'en_attente');
    }
    if (!deplaces.size) throw new Refus('Rien à annuler pour cette voiture.');
    const vehiculeId = nouvelId('veh');
    this.journal.ajouter({ type: 'vehicule_cree', vehiculeId, confirme: false, lotId: [...deplaces.keys()][0]! });
    for (const lotId of deplaces.keys()) {
      this.journal.ajouter({ type: 'lot_etat', lotId, etat: 'en_attente', vehiculeId, deplacer: true, motif: "Rattaché au véhicule proposé, en attente de la confirmation de son identité." });
    }
    for (const e of entrees.slice(Math.max(debut, 0))) {
      if (e.type !== 'assertion_statut') continue;
      const a = etat.assertions.get(e.assertionId);
      if (!a) continue;
      if (e.motif === MOTIF_RECONNU && deplaces.has(a.lotId) && a.statut === 'confirmee') this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'proposee', motif: 'Rattachement annulé par vous.' });
      if (e.motif === MOTIF_REMPLACE && a.vehiculeId === cibleId && a.statut === 'corrigee') this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'confirmee', motif: 'Rattachement annulé par vous.' });
    }
    return { vehiculeId };
  }

  /** Rattache un lot en attente à un véhicule choisi par l'utilisateur (contradiction levée par un humain). */
  rattacherLot(lotId: string, vehiculeId: string): void {
    const etat = this.etat();
    const lot = etat.lots.get(lotId);
    if (!lot) throw new Error(`Lot inconnu : ${lotId}`);
    if (!etat.vehicules.has(vehiculeId)) throw new Error(`Véhicule inconnu : ${vehiculeId}`);
    // Rangé avec une autre voiture que celle de la saisie : ses faits (compteur, vidange…) la suivent, celle d'origine ne change pas.
    const deplacer = !!lot.vehiculeId && lot.vehiculeId !== vehiculeId;
    this.journal.ajouter({ type: 'lot_etat', lotId, etat: 'applique', vehiculeId, ...(deplacer ? { deplacer: true } : {}), motif: "Rattaché par l’utilisateur." });
  }

  /**
   * Effacement définitif : le contenu des documents (texte, positions, nom du fichier, empreinte),
   * les valeurs qu'ils ont produites et leurs extraits sont réécrits dans le journal.
   * Les lots sont d'abord annulés : plus rien n'en dépend. Une trace « effacement » est ajoutée.
   * Retourne les empreintes (pour supprimer les originaux du coffre) et des fragments témoins
   * du texte effacé, qu'on peut rechercher ensuite pour vérifier qu'il n'en reste rien.
   */
  effacerDocuments(documentIds: string[], motif: string, vehiculeId?: string): { empreintes: { empreinte: string; extension?: string }[]; nbEntrees: number; temoins: string[] } {
    const etat = this.etat();
    const docs = documentIds.map((id) => etat.documents.get(id)).filter((d): d is DocumentRecu => !!d && !d.efface);
    if (!docs.length) throw new Error('Aucun document à effacer.');
    const ids = new Set(docs.map((d) => d.id));
    const lots = new Set([...etat.lots.values()].filter((l) => ids.has(l.documentId)).map((l) => l.id));
    for (const l of lots) {
      if (etat.lots.get(l)!.etat !== 'annule') this.journal.ajouter({ type: 'lot_etat', lotId: l, etat: 'annule', motif: 'Document effacé définitivement.' });
    }
    const concerne = (e: EntreeJournal) =>
      (e.type === 'document' && ids.has(e.document.id)) ||
      (e.type === 'lot' && lots.has(e.lot.id)) ||
      (e.type === 'lot_etat' && lots.has(e.lotId)) ||
      (e.type === 'assertion' && (lots.has(e.assertion.lotId) || (e.assertion.preuve !== null && ids.has(e.assertion.preuve.documentId))));
    const entrees = this.journal.toutes();
    // Témoins : lignes du texte effacé absentes de tout le reste du journal.
    const reste = entrees.filter((e) => !concerne(e)).map((e) => JSON.stringify(e)).join('\n');
    const temoins = [...new Set(docs.flatMap((d) => d.pages.flatMap((p) => p.split('\n')).map((l) => l.trim())))]
      .filter((l) => l.length >= 8 && !/["\\]/.test(l) && !reste.includes(l))
      .slice(0, 12);
    const remplacements = new Map<number, EntreeJournal>();
    for (const e of entrees) {
      if (!concerne(e)) continue;
      switch (e.type) {
        case 'document': {
          const { mots: _mots, confianceOcr: _c, ...d } = e.document;
          remplacements.set(e.seq, { ...e, document: { ...d, nomOriginal: 'document effacé', empreinte: '', pages: [], efface: true } });
          break;
        }
        case 'lot':
          remplacements.set(e.seq, { ...e, lot: { ...e.lot, explication: 'Document effacé définitivement.', contradictions: [] } });
          break;
        case 'lot_etat':
          remplacements.set(e.seq, { ...e, motif: 'Document effacé définitivement.' });
          break;
        case 'assertion':
          remplacements.set(e.seq, {
            ...e,
            assertion: { ...e.assertion, valeur: { type: 'texte', texte: '[effacé]' }, preuve: e.assertion.preuve && { documentId: e.assertion.preuve.documentId, page: 0, extrait: '', debut: 0, fin: 0 } },
          });
          break;
      }
    }
    this.journal.purger(remplacements, { type: 'effacement', documentIds: docs.map((d) => d.id), ...(vehiculeId ? { vehiculeId } : {}), nbEntrees: remplacements.size, motif });
    return { empreintes: docs.filter((d) => d.empreinte).map((d) => ({ empreinte: d.empreinte, ...(d.extension ? { extension: d.extension } : {}) })), nbEntrees: remplacements.size, temoins };
  }

  /** Supprime un véhicule : tous ses documents sont effacés définitivement, puis il disparaît du garage. */
  supprimerVehicule(vehiculeId: string): ReturnType<Cockpit['effacerDocuments']> & { nbDocuments: number } {
    const etat = this.etat();
    if (!etat.vehicules.has(vehiculeId)) throw new Error(`Véhicule inconnu : ${vehiculeId}`);
    const docs = [...new Set([...etat.lots.values()].filter((l) => l.vehiculeId === vehiculeId).map((l) => l.documentId))].filter((id) => !etat.documents.get(id)?.efface);
    const r = docs.length ? this.effacerDocuments(docs, 'Véhicule supprimé par l’utilisateur.', vehiculeId) : { empreintes: [], nbEntrees: 0, temoins: [] };
    this.journal.ajouter({ type: 'vehicule_supprime', vehiculeId });
    return { ...r, nbDocuments: docs.length };
  }

  /**
   * Abandon d'un document qu'on vient d'importer (lecture ratée, mauvais fichier) : rien n'en reste.
   * Le document est effacé définitivement, et le véhicule qu'il avait fait proposer disparaît aussi
   * s'il n'a aucun autre document.
   */
  abandonnerDocument(documentId: string): ReturnType<Cockpit['effacerDocuments']> & { vehiculesRetires: string[] } {
    const etat = this.etat();
    const lots = new Set([...etat.lots.values()].filter((l) => l.documentId === documentId).map((l) => l.id));
    // Tous les véhicules que ce document touchait, pas seulement celui qu'il a fait créer : quand on retire
    // un import entier document par document (carte grise d'abord), le dernier retiré doit emporter le véhicule.
    const touches = new Set([...etat.lots.values()].filter((l) => lots.has(l.id) && l.vehiculeId).map((l) => l.vehiculeId!));
    for (const e of this.journal.toutes()) if (e.type === 'vehicule_cree' && lots.has(e.lotId)) touches.add(e.vehiculeId);
    const vehiculesRetires = [...touches].filter((v) => etat.vehicules.has(v) && ![...etat.lots.values()].some((l) => l.vehiculeId === v && !lots.has(l.id) && l.etat !== 'annule'));
    const r = this.effacerDocuments([documentId], "Import abandonné par l’utilisateur.");
    for (const v of vehiculesRetires) this.journal.ajouter({ type: 'vehicule_supprime', vehiculeId: v });
    return { ...r, vehiculesRetires };
  }

  /**
   * Undo : annule tout ce qu'un document a apporté. Rien n'est effacé du journal.
   * Si ce document avait fait créer un véhicule qui ne repose sur rien d'autre, le véhicule part avec lui :
   * sinon il resterait un « Véhicule » vide, et le bouton Annuler semblerait ne rien faire.
   */
  annulerLot(lotId: string, motif = "Annulé par l’utilisateur."): { vehiculesRetires: string[] } {
    const etat = this.etat();
    const lot = etat.lots.get(lotId);
    if (!lot) throw new Error(`Lot inconnu : ${lotId}`);
    if (lot.etat === 'annule') return { vehiculesRetires: [] };
    const crees = this.journal.toutes().flatMap((e) => (e.type === 'vehicule_cree' && e.lotId === lotId ? [e.vehiculeId] : []));
    const autres = (v: string) => [...etat.lots.values()].filter((l) => l.vehiculeId === v && l.id !== lotId && l.etat !== 'annule');
    // Voiture décrite à la main : son nom ne tient qu'à ce lot. L'annuler seul laisserait une voiture sans nom ;
    // ce qui a été dit d'elle depuis (entretien, compteur) part donc avec elle, mais jamais un document rangé.
    const declarees = this.journal.toutes().flatMap((e) => (e.type === 'vehicule_cree' && e.lotId === lotId && e.confirme && etat.vehicules.has(e.vehiculeId) ? [e.vehiculeId] : []));
    const suite = declarees.flatMap(autres);
    if (suite.some((l) => etat.documents.get(l.documentId)?.type !== 'texte_libre')) {
      throw new Refus('Cette voiture a déjà des documents rangés. Pour la retirer, supprimez-la depuis « Mes véhicules ».');
    }
    for (const l of suite) this.journal.ajouter({ type: 'lot_etat', lotId: l.id, etat: 'annule', motif: 'Annulé avec la voiture décrite à la main.' });
    const vehiculesRetires = crees.filter((v) => etat.vehicules.has(v) && (declarees.includes(v) || !autres(v).length));
    this.journal.ajouter({ type: 'lot_etat', lotId, etat: 'annule', motif });
    for (const v of vehiculesRetires) this.journal.ajouter({ type: 'vehicule_supprime', vehiculeId: v });
    // Une correction annulée rend la réponse qu'elle avait remplacée : « Annuler » remet l'état d'avant, pas un trou.
    // Seulement quand c'est la correction qu'on annule : remplacée à son tour par une autre, elle ne ressuscite pas ce qu'elle corrigeait.
    if (motif !== MOTIF_CORRIGE) for (const l of this.remplacesPar(lotId)) if (this.etat().lots.get(l)?.etat === 'annule') this.retablirLot(l, false);
    return { vehiculesRetires };
  }

  /** Lots retirés juste avant la création de `lotId` parce qu'il les corrigeait (motif `MOTIF_CORRIGE`). */
  private remplacesPar(lotId: string): string[] {
    const entrees = this.journal.toutes();
    const i = entrees.findIndex((e) => e.type === 'lot' && e.lot.id === lotId);
    const lots: string[] = [];
    for (let j = i - 1; j >= 0; j--) {
      const e = entrees[j]!;
      if (e.type === 'lot') break;
      if (e.type === 'lot_etat' && e.etat === 'annule' && e.motif === MOTIF_CORRIGE) lots.push(e.lotId);
    }
    return i < 0 ? [] : lots;
  }

  /** Rétablit un lot annulé par erreur : il reprend l'état et l'explication qu'il avait juste avant l'annulation. */
  retablirLot(lotId: string, suite = true): void {
    const lot = this.etat().lots.get(lotId);
    if (!lot) throw new Error(`Lot inconnu : ${lotId}`);
    if (lot.etat !== 'annule') return;
    const entrees = this.journal.toutes();
    const derniere = entrees.findLastIndex((e) => e.type === 'lot_etat' && e.lotId === lotId && e.etat === 'annule');
    let avant: { etat: EtatLot; explication: string } | null = null;
    for (const e of entrees.slice(0, derniere)) {
      if (e.type === 'lot' && e.lot.id === lotId) avant = { etat: e.lot.etat, explication: e.lot.explication };
      if (e.type === 'lot_etat' && e.lotId === lotId) avant = { etat: e.etat, explication: e.motif };
    }
    if (!avant || avant.etat === 'annule') return;
    this.journal.ajouter({ type: 'lot_etat', lotId, etat: avant.etat, motif: avant.explication });
    // « Rétablir » une correction retire de nouveau la réponse qu'elle corrigeait.
    if (suite) for (const l of this.remplacesPar(lotId)) if (this.etat().lots.get(l)?.etat !== 'annule') this.journal.ajouter({ type: 'lot_etat', lotId: l, etat: 'annule', motif: 'Remplacé de nouveau par sa correction.' });
  }

  confirmerAssertion(assertionId: string): void {
    const a = this.etat().assertions.get(assertionId);
    if (!a) throw new Error(`Information inconnue : ${assertionId}`);
    this.journal.ajouter({ type: 'assertion_statut', assertionId, statut: 'confirmee', motif: "Confirmé par l’utilisateur." });
  }

  /** « Ignorer » : une information proposée est mise de côté, sans effet ; annulable par remettreAValider. */
  ignorerAssertion(assertionId: string): void {
    const a = this.etat().assertions.get(assertionId);
    if (!a) throw new Error(`Information inconnue : ${assertionId}`);
    if (a.statut !== 'proposee') throw new Error('Seule une information en attente peut être ignorée.');
    this.journal.ajouter({ type: 'assertion_statut', assertionId, statut: 'retiree', motif: "Ignoré par l’utilisateur." });
  }

  /** Annule un « Ignorer » : l'information revient parmi celles à valider. */
  remettreAValider(assertionId: string): void {
    const a = this.etat().assertions.get(assertionId);
    if (!a) throw new Error(`Information inconnue : ${assertionId}`);
    this.journal.ajouter({ type: 'assertion_statut', assertionId, statut: 'proposee', motif: "Remis à valider par l’utilisateur." });
  }

  /** Correction humaine : une nouvelle assertion remplace l'ancienne, qui reste dans l'historique. */
  corriger(assertionId: string, valeur: Valeur): string {
    const a = this.etat().assertions.get(assertionId);
    if (!a) throw new Error(`Information inconnue : ${assertionId}`);
    const id = nouvelId('as');
    this.journal.ajouter({
      type: 'assertion',
      assertion: { ...a, id, valeur, statut: 'confirmee', methode: 'humain', confiance: 1, remplace: a.id, enregistreeLe: this.horloge().toISOString() },
    });
    this.journal.ajouter({ type: 'assertion_statut', assertionId: a.id, statut: 'corrigee', motif: `Remplacé par ${id}.` });
    return id;
  }

  /**
   * Le kilométrage que la facture ne portait pas, dit par l'utilisateur : il rejoint le lot du document, à la date
   * du document, pour compter avec l'opération facturée (un relevé à part ne servirait pas au rappel).
   */
  completerKilometrage(documentId: string, km: number): string {
    const etat = this.etat();
    const lot = [...etat.lots.values()].find((l) => l.documentId === documentId && l.etat !== 'annule' && l.vehiculeId);
    const date = lot && [...etat.assertions.values()].find((a) => a.lotId === lot.id && a.predicat === 'document.date' && a.statut !== 'retiree' && a.statut !== 'corrigee');
    if (!lot || !date?.dateEffet) throw new Refus('Ce document n’a pas de date lue : ajoutez le kilométrage depuis « Corriger ».');
    const id = nouvelId('as');
    this.journal.ajouter({
      type: 'assertion',
      assertion: {
        ...date, id, predicat: 'odometre.releve', valeur: { type: 'nombre', nombre: km, unite: 'km' }, nature: 'declaration_utilisateur', methode: 'humain',
        confiance: 1, statut: 'confirmee', sensibilite: definition('odometre.releve').sensibilite, enregistreeLe: this.horloge().toISOString(),
      },
    });
    return id;
  }

  /** Confirmation explicite d'un paiement : seule voie vers « dépense certaine ». */
  confirmerPaiement(vehiculeId: string, centimes: number, date: string, justificatif: string): string {
    const document: DocumentRecu = {
      id: nouvelId('note'), empreinte: sha256Hex(`${date}|${centimes}|${justificatif}|${this.horloge().toISOString()}`),
      nomOriginal: 'confirmation de paiement', typeMime: 'text/plain', type: 'texte_libre', confianceType: 1, pages: [justificatif],
      recuLe: this.horloge().toISOString(),
    };
    this.journal.ajouter({ type: 'document', document });
    const lotId = nouvelId('lot');
    this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: document.id, vehiculeId, etat: 'applique', explication: "Paiement confirmé par l’utilisateur.", contradictions: [] } });
    const id = nouvelId('as');
    this.journal.ajouter({
      type: 'assertion',
      assertion: {
        id, lotId, vehiculeId, predicat: 'paiement.confirme', valeur: { type: 'montant', centimes, devise: 'EUR' }, dateEffet: date,
        nature: 'declaration_utilisateur', methode: 'humain', confiance: 1, statut: 'confirmee', sensibilite: 'financier',
        preuve: { documentId: document.id, page: 1, extrait: justificatif, debut: 0, fin: justificatif.length }, enregistreeLe: this.horloge().toISOString(),
      },
    });
    return id;
  }

  /**
   * Déclaration explicite de l'utilisateur sur une démarche. Une preuve, quand elle est fournie,
   * pointe vers un document déjà présent dans le coffre. Chaque déclaration forme un lot annulable.
   */
  declarerDemarche(
    vehiculeId: string,
    predicat: 'demarche.ouverte' | 'demarche.etape_declaree' | 'demarche.etape_prouvee' | 'vehicule.usage',
    cle: string,
    explication: string,
    documentPreuve?: string,
  ): string {
    const etat = this.etat();
    if (!etat.vehicules.has(vehiculeId)) throw new Error('Véhicule inconnu.');
    const docPreuve = documentPreuve ? etat.documents.get(documentPreuve) : undefined;
    if (documentPreuve && !docPreuve) throw new Error('Document de preuve inconnu.');
    const maintenant = this.horloge().toISOString();
    const note: DocumentRecu = {
      id: nouvelId('note'), empreinte: sha256Hex(`${predicat}|${cle}|${maintenant}`),
      nomOriginal: 'démarche', typeMime: 'text/plain', type: 'texte_libre', confianceType: 1, pages: [explication], recuLe: maintenant,
    };
    this.journal.ajouter({ type: 'document', document: note });
    const lotId = nouvelId('lot');
    this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: note.id, vehiculeId, etat: 'applique', explication, contradictions: [] } });
    const id = nouvelId('as');
    const extrait = docPreuve ? docPreuve.nomOriginal : explication;
    this.journal.ajouter({
      type: 'assertion',
      assertion: {
        id, lotId, vehiculeId, predicat, valeur: { type: 'texte', texte: cle }, dateEffet: maintenant.slice(0, 10),
        nature: 'declaration_utilisateur', methode: 'humain', confiance: 1, statut: 'confirmee', sensibilite: 'administratif',
        preuve: { documentId: docPreuve ? docPreuve.id : note.id, page: 1, extrait, debut: 0, fin: docPreuve ? 0 : explication.length },
        enregistreeLe: maintenant,
      },
    });
    return lotId;
  }

  /**
   * Annonce d'un véhicule envisagé à l'achat : prix demandé et kilométrage annoncé sont des déclarations
   * du vendeur. Le kilométrage annoncé n'est jamais enregistré comme relevé.
   */
  declarerAnnonce(vehiculeId: string, centimes: number | null, km: number | null, source: string): string {
    if (!this.etat().vehicules.has(vehiculeId)) throw new Error('Véhicule inconnu.');
    const maintenant = this.horloge().toISOString();
    const texte = `Annonce : ${[centimes !== null ? `${(centimes / 100).toLocaleString('fr-FR')} €` : '', km !== null ? `${km.toLocaleString('fr-FR')} km` : ''].filter(Boolean).join(', ')}${source ? ` (${source})` : ''}`;
    const note: DocumentRecu = {
      id: nouvelId('note'), empreinte: sha256Hex(`annonce|${texte}|${maintenant}`),
      nomOriginal: 'annonce', typeMime: 'text/plain', type: 'texte_libre', confianceType: 1, pages: [texte], recuLe: maintenant,
    };
    this.journal.ajouter({ type: 'document', document: note });
    const lotId = nouvelId('lot');
    this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: note.id, vehiculeId, etat: 'applique', explication: "Informations de l’annonce, déclarées par le vendeur.", contradictions: [] } });
    const ajouter = (predicat: string, valeur: Valeur, sensibilite: 'financier' | 'technique') =>
      this.journal.ajouter({
        type: 'assertion',
        assertion: {
          id: nouvelId('as'), lotId, vehiculeId, predicat, valeur, dateEffet: maintenant.slice(0, 10), nature: 'declaration_tiers', methode: 'humain',
          confiance: 1, statut: 'confirmee', sensibilite, preuve: { documentId: note.id, page: 1, extrait: texte, debut: 0, fin: texte.length }, enregistreeLe: maintenant,
        },
      });
    if (centimes !== null) ajouter('annonce.prix', { type: 'montant', centimes, devise: 'EUR', categorie: 'achat' }, 'financier');
    if (km !== null) ajouter('annonce.kilometrage', { type: 'nombre', nombre: km, unite: 'km' }, 'technique');
    return lotId;
  }

  /**
   * Déclaration structurée de l'utilisateur (achat, estimation de revente) : une note, un lot, des assertions confirmées.
   * Chaque déclaration forme un lot annulable.
   */
  private declarer(vehiculeId: string, nom: string, texte: string, explication: string, faits: { predicat: string; valeur: Valeur; nature: Nature; dateEffet: string }[], creer = false): string {
    if (creer === this.etat().vehicules.has(vehiculeId)) throw new Error(creer ? 'Véhicule déjà créé.' : 'Véhicule inconnu.');
    const maintenant = this.horloge().toISOString();
    const note: DocumentRecu = {
      id: nouvelId('note'), empreinte: sha256Hex(`${nom}|${texte}|${maintenant}`),
      nomOriginal: nom, typeMime: 'text/plain', type: 'texte_libre', confianceType: 1, pages: [texte], recuLe: maintenant,
    };
    this.journal.ajouter({ type: 'document', document: note });
    const lotId = nouvelId('lot');
    // Voiture décrite à la main : créée par ce lot (l'annuler la retire), et déjà confirmée puisque c'est l'utilisateur qui la décrit.
    if (creer) this.journal.ajouter({ type: 'vehicule_cree', vehiculeId, confirme: true, lotId });
    this.journal.ajouter({ type: 'lot', lot: { id: lotId, documentId: note.id, vehiculeId, etat: 'applique', explication, contradictions: [] } });
    for (const f of faits) {
      this.journal.ajouter({
        type: 'assertion',
        assertion: {
          id: nouvelId('as'), lotId, vehiculeId, predicat: f.predicat, valeur: f.valeur, dateEffet: f.dateEffet, nature: f.nature, methode: 'humain',
          confiance: 1, statut: 'confirmee', sensibilite: definition(f.predicat).sensibilite, preuve: { documentId: note.id, page: 1, extrait: texte, debut: 0, fin: texte.length }, enregistreeLe: maintenant,
        },
      });
    }
    return lotId;
  }

  /**
   * Historique repris d'une autre appli (export CSV) : des faits datés chacun, dans un lot que l'on annule d'un geste.
   * Ce que la personne avait saisi dans Drivvo, Fuelio ou Simply Auto reste sa déclaration : ce n'est pas un relevé lu sur
   * un document, ni la preuve d'un entretien.
   */
  declarerReprise(vehiculeId: string, texte: string, explication: string, faits: { predicat: string; valeur: Valeur; dateEffet: string }[]): string {
    return this.declarer(vehiculeId, 'reprise d’une autre appli', texte, explication, faits.map((f) => ({ ...f, nature: 'declaration_utilisateur' as const })));
  }

  /** Voiture décrite à la main, sans aucun document : identité déclarée par l'utilisateur. */
  creerVehiculeDeclare(texte: string, faits: { predicat: string; valeur: Valeur }[]): { vehiculeId: string; lotId: string } {
    const vehiculeId = nouvelId('veh');
    const jour = this.aujourdhui();
    const lotId = this.declarer(vehiculeId, 'voiture décrite à la main', texte, 'Voiture décrite par vous, sans document.',
      faits.map((f) => ({ ...f, nature: 'declaration_utilisateur' as const, dateEffet: jour })), true);
    return { vehiculeId, lotId };
  }

  /** Rappel d'entretien réglé par l'utilisateur pour un organe ; mois et km nuls = retour au repère général. */
  declarerIntervalle(vehiculeId: string, composant: string, libelle: string, mois: number | null, km: number | null): string {
    const parts = [mois ? `${mois} mois` : '', km ? `${km.toLocaleString('fr-FR')} km` : ''].filter(Boolean);
    const texte = parts.length ? `${libelle} : rappel tous les ${parts.join(' ou ')}` : `${libelle} : repère général rétabli`;
    return this.declarer(vehiculeId, 'rappel', texte, "Rappel d’entretien réglé par vous.", [
      { predicat: 'entretien.intervalle', valeur: { type: 'intervalle', composant, libelle, mois, km }, nature: 'declaration_utilisateur', dateEffet: this.aujourdhui() },
    ]);
  }

  /** Entretien déclaré par l'utilisateur (« c'est fait ») : opérations, mesures et, s'il est donné, le kilométrage du jour. */
  declarerEntretien(vehiculeId: string, texte: string, date: string, km: number | null, faits: { predicat: string; valeur: Valeur }[], dateKm?: string): string {
    // Deux touchers de suite sur la même réponse : une seule entrée, pas un doublon dans l'historique.
    const explication = `Déclaré par vous : ${texte}.`;
    const dernier = [...this.etat().lots.values()].filter((l) => l.vehiculeId === vehiculeId).at(-1);
    if (dernier && dernier.etat === 'applique' && dernier.explication === explication) {
      // Seulement un vrai double toucher : même réponse, à l'instant, et toujours en vigueur (ni corrigée ni annulée depuis).
      const siennes = [...this.etat().assertions.values()].filter((a) => a.lotId === dernier.id);
      const instant = this.horloge().getTime();
      if (siennes.length && siennes.every((a) => (a.statut === 'confirmee' || a.statut === 'auto_appliquee') && Math.abs(instant - Date.parse(a.enregistreeLe)) < 10_000)) return dernier.id;
    }
    return this.declarer(vehiculeId, 'entretien', texte, `Déclaré par vous : ${texte}.`, [
      ...faits.map((f) => ({ ...f, nature: 'declaration_utilisateur' as const, dateEffet: date })),
      ...(km !== null ? [{ predicat: 'odometre.releve', valeur: { type: 'nombre' as const, nombre: km, unite: 'km' }, nature: 'declaration_utilisateur' as const, dateEffet: dateKm ?? date }] : []),
    ]);
  }

  /** Pense-bête libre, avec une date et/ou un kilométrage d'échéance, ou sans échéance. */
  noterPenseBete(vehiculeId: string, texte: string, date: string | null, km: number | null): string {
    const valeur = { type: 'pense_bete' as const, texte, date, km };
    const resume = `Note : ${texte}`;
    return this.declarer(vehiculeId, 'pense-bête', resume, `Note écrite par vous : ${texte}.`, [
      { predicat: 'pense_bete.note', valeur, nature: 'declaration_utilisateur', dateEffet: this.aujourdhui() },
    ]);
  }

  /** Marque un pense-bête comme fait : un lot séparé, donc annulable sans perdre le pense-bête. */
  marquerPenseBeteFait(vehiculeId: string, noteId: string): string {
    const note = this.etat().assertions.get(noteId);
    const texte = note && note.vehiculeId === vehiculeId && ((note.predicat === 'pense_bete.note' && note.valeur.type === 'pense_bete') || (note.predicat === 'observation.symptome' && note.valeur.type === 'texte')) ? note.valeur.texte : null;
    if (texte === null) throw new Error('Note inconnue.');
    return this.declarer(vehiculeId, 'pense-bête', `Fait : ${texte}`, `Note « ${texte} » marquée faite par vous.`, [
      { predicat: 'pense_bete.fait', valeur: { type: 'pense_bete', texte, date: null, km: null, ref: noteId }, nature: 'declaration_utilisateur', dateEffet: this.aujourdhui() },
    ]);
  }

  /** Changement de saison des pneus (« Remettre les pneus été » coché fait) : un montage, sans mesure. */
  declarerMontageSaison(vehiculeId: string, saison: 'ete' | 'hiver'): string {
    const libelle = saison === 'ete' ? 'Pneus été montés' : 'Pneus hiver montés';
    return this.declarer(vehiculeId, 'pneus', libelle, `${libelle} : indiqué par vous.`, [
      { predicat: 'pneu.montage', valeur: { type: 'pneu', mesure: 'montage', position: 'tous', valeur: null, unite: null, saison }, nature: 'declaration_utilisateur', dateEffet: this.aujourdhui() },
    ]);
  }

  /** Suite donnée par l'utilisateur à un avis de contravention : un lot séparé, donc annulable. */
  /**
   * Un avis porte plusieurs montants (minoré, forfaitaire, majoré) : on ne suppose jamais celui qui a été payé.
   * Seul le montant indiqué par l'utilisateur devient une dépense ; sans montant, l'amende est payée mais ne compte pas dans les coûts.
   */
  declarerSuiteContravention(vehiculeId: string, avisId: string, type: 'payee' | 'contestee' | 'conducteur_designe', centimesPayes: number | null = null): string {
    const avis = [...this.etat().assertions.values()].find((a) => a.lotId === avisId && a.vehiculeId === vehiculeId && a.predicat.startsWith('contravention.'));
    if (!avis) throw new Error('Avis de contravention inconnu.');
    if (centimesPayes !== null && (type !== 'payee' || !Number.isInteger(centimesPayes) || centimesPayes <= 0)) throw new Error('Montant payé invalide.');
    const libelle = { payee: 'Amende payée', contestee: 'Avis contesté', conducteur_designe: 'Conducteur désigné' }[type];
    const montant = centimesPayes !== null ? ` : ${(centimesPayes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimesPayes % 100 ? 2 : 0 })} €` : '';
    const jour = this.aujourdhui();
    return this.declarer(vehiculeId, 'contravention', `${libelle}${montant} (déclaré)`, `${libelle}${montant} : indiqué par vous.`, [
      { predicat: 'contravention.suite', valeur: { type: 'texte', texte: `${type}:${avisId}` }, nature: 'declaration_utilisateur', dateEffet: jour },
      ...(centimesPayes !== null ? [{ predicat: 'cout.depense', valeur: { type: 'montant' as const, centimes: centimesPayes, devise: 'EUR', categorie: 'amende' as const }, nature: 'declaration_utilisateur' as const, dateEffet: jour }] : []),
    ]);
  }

  /** Suite donnée à un avis de paiement de stationnement (FPS) : payé (montant choisi par l'utilisateur) ou recours envoyé. */
  declarerSuiteStationnement(vehiculeId: string, avisId: string, type: 'paye' | 'rapo', centimesPayes: number | null = null): string {
    const avis = [...this.etat().assertions.values()].find((a) => a.lotId === avisId && a.vehiculeId === vehiculeId && a.predicat.startsWith('stationnement.'));
    if (!avis) throw new Error('Avis de stationnement inconnu.');
    if (centimesPayes !== null && (type !== 'paye' || !Number.isInteger(centimesPayes) || centimesPayes <= 0)) throw new Error('Montant payé invalide.');
    const libelle = { paye: 'Forfait de stationnement payé', rapo: 'Recours (RAPO) envoyé' }[type];
    const montant = centimesPayes !== null ? ` : ${(centimesPayes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimesPayes % 100 ? 2 : 0 })} €` : '';
    const jour = this.aujourdhui();
    return this.declarer(vehiculeId, 'stationnement', `${libelle}${montant} (déclaré)`, `${libelle}${montant} : indiqué par vous.`, [
      { predicat: 'stationnement.suite', valeur: { type: 'texte', texte: `${type}:${avisId}` }, nature: 'declaration_utilisateur', dateEffet: jour },
      ...(centimesPayes !== null ? [{ predicat: 'cout.depense', valeur: { type: 'montant' as const, centimes: centimesPayes, devise: 'EUR', categorie: 'peage_stationnement' as const }, nature: 'declaration_utilisateur' as const, dateEffet: jour }] : []),
    ]);
  }

  /** Achat déclaré : prix, date et, si connu, kilométrage au compteur ce jour-là. */
  declarerAchat(vehiculeId: string, centimes: number, date: string, km: number | null): string {
    const texte = `Achat : ${(centimes / 100).toLocaleString('fr-FR')} € le ${date.split('-').reverse().join('/')}${km !== null ? ` à ${km.toLocaleString('fr-FR')} km` : ''}`;
    return this.declarer(vehiculeId, 'achat', texte, "Prix d’achat déclaré par vous.", [
      { predicat: 'achat.prix', valeur: { type: 'montant', centimes, devise: 'EUR', categorie: 'achat' }, nature: 'declaration_utilisateur', dateEffet: date },
      { predicat: 'achat.date', valeur: { type: 'date', date }, nature: 'declaration_utilisateur', dateEffet: date },
      ...(km !== null ? [{ predicat: 'odometre.releve', valeur: { type: 'nombre' as const, nombre: km, unite: 'km' }, nature: 'declaration_utilisateur' as const, dateEffet: date }] : []),
    ]);
  }

  /** Valeur de revente : toujours une estimation de l'utilisateur, jamais une cote. */
  declarerRevente(vehiculeId: string, centimes: number): string {
    const date = this.aujourdhui();
    const texte = `Valeur de revente estimée : ${(centimes / 100).toLocaleString('fr-FR')} €`;
    return this.declarer(vehiculeId, 'estimation', texte, 'Estimation de revente déclarée par vous.', [
      { predicat: 'revente.estimation', valeur: { type: 'montant', centimes, devise: 'EUR' }, nature: 'estimation', dateEffet: date },
    ]);
  }

  /** Lots et informations en attente d'une décision humaine. */
  enAttente(): { lots: { id: string; explication: string; vehiculeId: string | null }[]; assertions: { id: string; libelle: string; valeur: string; vehiculeId: string | null }[] } {
    const etat = this.etat();
    return {
      lots: [...etat.lots.values()].filter((l) => l.etat === 'en_attente').map((l) => ({ id: l.id, explication: l.explication, vehiculeId: l.vehiculeId })),
      assertions: [...etat.assertions.values()]
        .filter((a) => a.statut === 'proposee' && etat.lots.get(a.lotId)?.etat === 'applique')
        .map((a) => ({ id: a.id, libelle: definition(a.predicat).libelle, valeur: texteValeur(a), vehiculeId: a.vehiculeId })),
    };
  }
}

export { estActive, assertionsDe };

/** Au-delà, un écart entre deux relevés n'est pas un trajet : 400 km par jour, c'est près de 150 000 km par an. */
const KM_PAR_JOUR_MAX = 400;
/** Écart toujours plausible, quel que soit le délai (vacances, erreur de date d'un jour). */
const ECART_KM_TOLERE = 10_000;

/**
 * Un kilométrage lu qui s'éloigne de ses relevés voisins (le précédent et le suivant dans le temps) plus vite qu'une
 * voiture ne roule : un chiffre mal lu (« 8 » pour « 3 ») plutôt qu'un vrai trajet.
 */
export function kmInvraisemblable(releves: { date: string; km: number }[], date: string, km: number): boolean {
  const jours = (a: string, b: string) => Math.abs(Date.parse(b) - Date.parse(a)) / 864e5;
  const avant = releves.filter((r) => r.date <= date).at(-1);
  const apres = releves.find((r) => r.date > date);
  const trop = (r: { date: string; km: number } | undefined) => {
    if (!r) return false;
    const ecart = Math.abs(km - r.km);
    return ecart > ECART_KM_TOLERE && ecart > KM_PAR_JOUR_MAX * jours(r.date, date);
  };
  return trop(avant) || trop(apres);
}
