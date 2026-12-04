import { avantDevis } from '../core/devis.js';
import { alertesEcheances, titreEcheance, type Alerte } from '../core/alertes.js';
import { analyserEnergie } from '../core/energie.js';
import { COMPOSANTS } from '../core/composants.js';
import { vueBilan } from '../core/bilan.js';
import { vueAteliers } from '../core/ateliers.js';
import { vuePenseBetes } from '../core/pensebetes.js';
import { lireReleve, rapprocher, ReleveIllisible } from '../core/rapprochement.js';
import { vueCarnet } from '../core/carnet.js';
import { carnetHtml } from '../carnet.js';
import { bilanHtml } from '../bilanHtml.js';
import { DUREES_PARTAGE, Partages, partageHtml, partageIndisponibleHtml, SECTIONS_PARTAGE, type SectionPartage } from '../partage.js';
import { base64, sha256Hex, sha256HexAsync } from '../plateforme/empreinte.js';
import { DepotMemoire, ecrireJson, extension, lireJson, type Depot } from '../plateforme/depot.js';
import { entreeValide, JournalMemoire } from '../core/journal.js';
import type { Journal } from '../core/journal.js';
import { CATALOGUE, definition } from '../core/catalogue.js';
import { Cockpit, MOTIF_CORRIGE, type ResultatImport } from '../core/cockpit.js';
import { assertionsDe, estActive, identite, texteValeur, LIBELLES_CATEGORIES } from '../core/etat.js';
import { estApprox, estOrigine, estProvisoire, type LigneEssentiel } from '../core/essentiel.js';
import { ajouterMois, profilCt, regimeCt } from '../core/reglesCt.js';
import type { Assertion, DocumentRecu, TypeDocument, Valeur } from '../core/types.js';

/** Jour du téléphone d'un instant enregistré (ISO, en UTC) : à minuit et demi en France, une réponse « de tout à l'heure » est déjà d'aujourd'hui. */
const jourLocal = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Types qu'on peut choisir pour un document non reconnu. */
export const TYPES_RECLASSABLES = ['carte_grise', 'facture', 'devis', 'pv_ct', 'attestation_assurance', 'ticket_energie', 'inconnu'] as const;
import { chronologie, vueDepenses, vueDernierCt, vueEnergie, vueKilometrage } from '../core/vues.js';
import { caviarderDocument, imageCaviardee, imagesDuDocument, masquer, plagesSensibles, texteCaviarde, valeursIdentite } from '../caviardage.js';
import { ecrirePng, type ImageRgba } from '../plateforme/png.js';
import { controlerDossier } from '../core/coherence.js';
import { usageDe, vueAchat, type Usage } from '../core/achat.js';
import { vueEntretien } from '../core/composants.js';
import { dateDot, dotsDuTexte, moisDot } from '../core/pneusAge.js';
import { lireExportAppli, type ExportAppli } from '../extraction/exportsApplis.js';
import { ressembleASymptome } from '../core/symptome.js';
import { remarqueAvecLeReleve } from '../extraction/langage.js';
import { chargerDemarches, vueDemarches } from '../core/demarches.js';
import { vuePneus } from '../core/pneus.js';
import { MOTS_RENDEZ_VOUS, chiffresDits, compteurDit, contreVisiteDite, dateMesureDite, intervalleVidangeDit, kmParAnDit, dateRefusee, heureDite, heureFr, lirePhrasesEntretien, rendezVous, rendezVousPasse, type PhraseEntretien } from '../core/phraseEntretien.js';
import { vueFreins } from '../core/freins.js';
import { vueCritair } from '../core/critair.js';
import { vueContraventions } from '../core/contraventions.js';
import { vueStationnement } from '../core/stationnement.js';
import { vueAssurance } from '../core/assurance.js';
import { vueBudget } from '../core/budget.js';
import { vuePossession } from '../core/possession.js';
import { rechercher } from '../core/recherche.js';
import { exporterZip, type ModeExport } from '../export.js';
import { Instantanes } from '../instantanes.js';
import { creerSauvegarde, ecrireSauvegarde, EXT_COFFRE, lireSauvegardeAsync, NOM_COFFRE, SauvegardeInvalide, type SauvegardeLue } from '../sauvegarde.js';
import { FormatNonPrisEnCharge, lireOctets, lirePagesImages, type Lecteur } from '../extraction/lecture.js';
import { masquerVin } from '../extraction/outils.js';
import { normaliserSaisiePlaque } from '../extraction/reperage.js';
import { calculerCockpit, chargerPack } from '../rules/moteur.js';

/** Ce que la plateforme fournit : sur l'ordinateur, des fichiers ; sur le téléphone, IndexedDB. */
export interface Ports {
  journal: Journal & { fermer?(): void };
  /** Originaux des documents, nommés par empreinte. */
  coffre: Depot;
  /** Petits fichiers de l'espace (partages). */
  donnees: Depot;
  instantanes: Depot;
  lecteur: Lecteur;
  horloge?: () => Date;
  /** Octets bruts du stockage du journal, pour vérifier qu'un texte effacé n'y subsiste pas. */
  octetsStockage?: () => Uint8Array[];
  /**
   * Exécute un travail après la réponse (instantané automatique). Par défaut, une tâche différée :
   * la réponse d'une écriture n'attend jamais la copie complète de l'espace.
   */
  differer?: (travail: () => void) => void;
  /**
   * Décodage d'image natif de la plateforme (navigateur : createImageBitmap), réduit à `coteMax` :
   * l'aperçu caviardé ne décode plus le JPEG en JS. `echelle` = taille obtenue / taille d'origine.
   */
  decoderImage?: (octets: Uint8Array, coteMax: number) => Promise<{ image: ImageRgba; echelle: number } | null>;
}

/** Fichier (dans `donnees`) qui dit quelles entrées du journal viennent de la démonstration. */
const FICHIER_DEMO = 'demo.json';
/** « jeudi 26/11/2026 » : le jour de la semaine dit avec la date, pour qu'un « vendredi prochain » mal compris se voie tout de suite. */
const jourSemaine = (iso: string) => `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${iso.split('-').reverse().join('/')}`;
const differerParDefaut = (travail: () => void) => { setTimeout(travail, 0); };

/**
 * Façade applicative, identique sur l'ordinateur et sur le téléphone : elle relie le noyau, le coffre
 * des originaux et les vues, et ne renvoie que des données prêtes à afficher.
 */
/** « 6 mm à l'arrière, 4,5 et 4 mm à l'avant » : chaque mesure de la note, à sa place. */
function ditesMm(mesures: { valeur: Valeur }[]): string {
  const par = new Map<string, number[]>();
  for (const a of mesures) {
    const v = a.valeur as { valeur: number; position?: string; essieu?: string };
    const o = String(v.position ?? v.essieu ?? '').split('_')[0] || 'tous';
    par.set(o, [...(par.get(o) ?? []), v.valeur]);
  }
  return [...par].map(([o, vs]) => `${vs.map((x) => x.toLocaleString('fr-FR')).join(' et ')} mm${o === 'avant' ? ' à l’avant' : o === 'arriere' ? ' à l’arrière' : ''}`).join(', ');
}

/** « révision faite » rangée comme vidange : on dit pourquoi, et comment en être sûr. */
const revisionDite = (texte: string): string => (/r[ée]vision/i.test(texte) ? ' Une révision comprend presque toujours la vidange : la facture du garage le confirme.' : '');

export class ApplicationCommune {
  readonly cockpit: Cockpit;
  readonly journal: Ports['journal'];
  readonly coffre: Depot;
  readonly instantanes: Instantanes;
  readonly partages: Partages;
  protected readonly lecteur: Lecteur;
  private readonly octetsStockage: () => Uint8Array[];
  /** « fichier » : les octets bruts de la base sont fouillés ; « enregistrements » : seulement ce que l'application relit (navigateur). */
  readonly porteeVerification: 'fichier' | 'enregistrements';
  private pack = chargerPack();
  readonly differer: (travail: () => void) => void;
  private readonly decoderImage: Ports['decoderImage'];
  private readonly donnees: Depot;
  private readonly cacheCaviarde = new Map<string, ApercuCaviarde>();
  private definitionsDemarches = chargerDemarches();

  constructor(ports: Ports) {
    const horloge = ports.horloge ?? (() => new Date());
    this.journal = ports.journal;
    this.coffre = ports.coffre;
    this.donnees = ports.donnees;
    this.differer = ports.differer ?? differerParDefaut;
    this.decoderImage = ports.decoderImage;
    this.lecteur = ports.lecteur;
    this.octetsStockage = ports.octetsStockage ?? (() => [new TextEncoder().encode(JSON.stringify(this.journal.toutes()))]);
    this.porteeVerification = ports.octetsStockage ? 'fichier' : 'enregistrements';
    this.cockpit = new Cockpit(this.journal, horloge);
    this.partages = new Partages(ports.donnees, horloge);
    this.instantanes = new Instantanes(ports.instantanes, this.journal, this.coffre, horloge);
  }

  fermer() {
    this.journal.fermer?.();
  }

  /** Range un original dans le coffre, nommé par son empreinte et une extension admise (jamais exécutable). */
  private ranger(octets: Uint8Array, nom: string, empreinte = sha256Hex(octets)) {
    const ext = extension(nom);
    const dest = `${empreinte}${(EXT_COFFRE as readonly string[]).includes(ext) ? ext : ''}`;
    if (!this.coffre.lire(dest)) this.coffre.ecrire(dest, octets);
  }

  /** Import d'un fichier depuis l'interface (PDF texte, photo, TXT, CSV). `redressee` : photo déjà recadrée par l'interface. */
  async importer(nom: string, octets: Uint8Array, vehiculeSuggere?: string, options: { redressee?: boolean; nettete?: number } = {}): Promise<ResultatImport> {
    const [lu, empreinte] = await Promise.all([lireOctets(nom, octets, this.lecteur, options), sha256HexAsync(octets)]);
    const r = this.cockpit.importerDocument({ nom, typeMime: lu.typeMime, octets, empreinte, pages: lu.pages, methode: lu.methode, ...(vehiculeSuggere ? { vehiculeSuggere } : {}), ...(lu.mots ? { mots: lu.mots } : {}), ...(lu.confianceOcr !== undefined ? { confianceOcr: lu.confianceOcr } : {}) });
    if (!r.doublon) this.ranger(octets, nom, empreinte);
    return lu.photoIllisible ? { ...r, photoIllisible: true } : r;
  }

  /** Document formé de plusieurs images (scan multipage, PDF scanné rendu en images par l'interface). */
  async importerPages(nom: string, original: Uint8Array | null, images: Uint8Array[]): Promise<ResultatImport> {
    const lu = await lirePagesImages(images, this.lecteur);
    const octets = original ?? concatener(images);
    const empreinte = await sha256HexAsync(octets);
    const r = this.cockpit.importerDocument({ nom, typeMime: original ? 'application/pdf' : 'image/*', octets, empreinte, pages: lu.pages, methode: 'ocr', mots: lu.mots, confianceOcr: lu.confianceOcr });
    if (!r.doublon) {
      if (original) this.ranger(original, nom.toLowerCase().endsWith('.pdf') ? nom : `${nom}.pdf`, empreinte);
      // Les pages rendues sont gardées pour afficher les preuves surlignées.
      const doc = this.cockpit.etat().documents.get(r.documentId);
      images.forEach((img, i) => doc && this.coffre.ecrire(`${doc.empreinte}.page${i + 1}.png`, img));
    }
    return r;
  }

  vehicules() {
    const etat = this.cockpit.etat();
    const demo = this.vehiculesDemo();
    return [...etat.vehicules.values()].map((v) => {
      const id = identite(etat, v.id, true);
      const vin = id['vehicule.vin']?.valeur;
      return {
        id: v.id,
        confirme: v.confirme,
        marque: id['vehicule.marque']?.valeur ?? null,
        modele: id['vehicule.modele']?.valeur ?? null,
        plaque: id['vehicule.plaque']?.valeur ?? null,
        vin: vin ? masquerVin(vin) : null,
        energie: id['vehicule.energie']?.valeur ?? null,
        premiereImmatriculation: id['vehicule.date_premiere_immatriculation']?.valeur ?? null,
        usage: usageDe(etat, v.id),
        demo: demo.has(v.id),
      };
    });
  }

  /** Note que tout le journal actuel vient de la démonstration (appelé juste après son chargement). */
  marquerDemo() {
    ecrireJson(this.donnees, FICHIER_DEMO, { jusquA: this.journal.toutes().length });
  }

  /**
   * Dernière entrée du journal chargée par la démonstration, ou 0. Déduit des données, jamais d'un drapeau à part :
   * une démo chargée avant ce marquage est reconnue à ses documents fictifs, écrits d'un seul coup au début du journal.
   */
  private finDemo(): number {
    const marque = lireJson<{ jusquA?: unknown }>(this.donnees, FICHIER_DEMO);
    const entrees = this.journal.toutes();
    if (marque && typeof marque.jusquA === 'number') return Math.min(marque.jusquA, entrees.length);
    const premiere = entrees[0];
    if (premiere?.type !== 'document' || premiere.document.nomOriginal !== 'carte-grise-308.txt' || !premiere.document.pages.join('').includes('document fictif de démonstration')) return 0;
    const t0 = Date.parse(premiere.le);
    let n = 0;
    while (n < entrees.length && Math.abs(Date.parse(entrees[n]!.le) - t0) < 10_000) n++;
    return n;
  }

  /** Véhicules créés par la démonstration et toujours présents. */
  private vehiculesDemo(): Set<string> {
    const fin = this.finDemo();
    if (!fin) return new Set();
    return new Set(this.journal.toutes().slice(0, fin).flatMap((e) => (e.type === 'vehicule_cree' ? [e.vehiculeId] : [])));
  }

  /**
   * Ce que contient l'espace côté démonstration : `presente` (des voitures de démo existent encore) et `seule`
   * (rien d'autre : aucun véhicule ni document ajouté depuis). « Quitter la démo » ne vide l'espace que si `seule`.
   */
  etatDemo(): { presente: boolean; seule: boolean; vehicules: string[]; vehiculesPerso: number; documentsPerso: number } {
    const fin = this.finDemo();
    const etat = this.cockpit.etat();
    const demo = this.vehiculesDemo();
    const vivants = [...etat.vehicules.keys()];
    const vehicules = vivants.filter((v) => demo.has(v));
    const vehiculesPerso = vivants.length - vehicules.length;
    // Essai du 4/12 : ce qui a été noté dans une voiture de démo part avec elle ; ce n'est pas « à vous ». Seul compte ce qui reste après.
    const surDemo = new Set([...etat.lots.values()].filter((l) => l.vehiculeId && demo.has(l.vehiculeId)).map((l) => l.documentId));
    const documentsPerso = this.journal.toutes().slice(fin).filter((e) => e.type === 'document' && !etat.documents.get(e.document.id)?.efface && !surDemo.has(e.document.id)).length;
    return { presente: vehicules.length > 0, seule: vehicules.length > 0 && vehiculesPerso === 0 && documentsPerso === 0, vehicules, vehiculesPerso, documentsPerso };
  }

  tableauDeBord(vehiculeId: string) {
    const etat = this.cockpit.etat();
    const vue = calculerCockpit(etat, vehiculeId, this.cockpit.aujourdhui(), this.pack, vueDemarches(etat, vehiculeId, this.cockpit.aujourdhui(), this.definitionsDemarches));
    const dep = vueDepenses(etat, vehiculeId);
    const ener = vueEnergie(etat, vehiculeId);
    const ct = vueDernierCt(etat, vehiculeId);
    // Voiture vendue : son historique reste consultable, mais plus aucun rappel, ni à l'écran, ni au calendrier, ni en notification.
    const vendue = usageDe(etat, vehiculeId) === 'vendue';
    return {
      ...vue,
      ...(vendue ? { prioritaire: null, suivantes: [], autres: [], echeances: [], essentiel: null } : {}),
      kilometrage: { ...vue.kilometrage, releves: vue.kilometrage.releves.map((r) => ({ date: r.date, km: r.km, nature: r.assertion.nature, assertionId: r.assertion.id })) },
      depenses: { totalCentimes: dep.totalCentimes, coutParKm: dep.coutParKm, parCategorie: dep.parCategorie.map((c) => ({ ...c, libelle: LIBELLES_CATEGORIES[c.categorie] ?? c.categorie })) },
      energie: { consommation: ener.consommation, coutParCentKm: ener.coutParCentKm, nbPleins: ener.pleins.length },
      ct: ct && { date: ct.date, resultat: ct.resultat, dateLimiteContreVisite: ct.dateLimiteContreVisite, ...(ct.periodiqueAuMois ? { periodiqueAuMois: true } : {}), ...(ct.estContreVisite ? { contreVisite: true, dateControle: ct.dateControlePeriodique } : {}), defauts: ct.defauts.map(({ assertion, ...d }) => ({ ...d, assertionId: assertion.id })) },
      enAttente: this.attente(vehiculeId).total,
      critair: this.critair(vehiculeId),
      usage: usageDe(etat, vehiculeId),
      assurance: this.pack.regles.assurance ? vueAssurance(etat, vehiculeId, this.cockpit.aujourdhui(), this.pack.regles.assurance) : null,
    };
  }

  rechercher(q: string) {
    return rechercher(this.cockpit.etat(), q.slice(0, 200), masquerVin);
  }

  possession(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    return vuePossession(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui());
  }

  private lireEuros(brut: string): number {
    const centimes = Math.round(Number(brut.replace(/[\s€]/g, '').replace(',', '.')) * 100);
    if (!Number.isFinite(centimes) || centimes <= 0 || centimes > 10_000_000_00) throw new ErreurUtilisateur('Montant invalide.');
    return centimes;
  }

  declarerAchat(vehiculeId: string, prix: string, date: string, km: string) {
    this.verifierVehicule(vehiculeId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > this.cockpit.aujourdhui()) throw new ErreurUtilisateur("Date d’achat invalide.");
    const kilometres = km.trim() ? Number(km.replace(/\D/g, '')) : null;
    if (kilometres !== null && !(kilometres >= 0 && kilometres < 2_000_000)) throw new ErreurUtilisateur('Kilométrage invalide.');
    return this.cockpit.declarerAchat(vehiculeId, this.lireEuros(prix), date, kilometres);
  }

  declarerRevente(vehiculeId: string, prix: string) {
    this.verifierVehicule(vehiculeId);
    return this.cockpit.declarerRevente(vehiculeId, this.lireEuros(prix));
  }

  budget(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const etat = this.cockpit.etat();
    const r = this.pack.regles;
    return { ...vueBudget(etat, vehiculeId, this.cockpit.aujourdhui(), { ...(r.assurance ? { assurance: r.assurance } : {}), ct: r.ct_periodique }), usage: usageDe(etat, vehiculeId) };
  }

  /** Avis de contravention du véhicule, avec leurs délais. */
  contraventions(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const r = this.pack.regles.contravention;
    return r ? vueContraventions(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), r) : [];
  }

  suiteContravention(vehiculeId: string, avisId: string, type: string, centimes: unknown = null) {
    this.verifierVehicule(vehiculeId);
    if (type !== 'payee' && type !== 'contestee' && type !== 'conducteur_designe') throw new ErreurUtilisateur('Suite inconnue.');
    const montant = centimes === null || centimes === undefined || centimes === '' ? null : Number(centimes);
    if (montant !== null && (type !== 'payee' || !Number.isInteger(montant) || montant <= 0 || montant > 1_000_000)) throw new ErreurUtilisateur('Montant payé invalide.');
    try {
      return this.cockpit.declarerSuiteContravention(vehiculeId, avisId, type, montant);
    } catch (e) {
      throw new ErreurUtilisateur((e as Error).message);
    }
  }

  /** Avis de paiement de stationnement (FPS) du véhicule, avec leurs délais. */
  stationnement(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const r = this.pack.regles.stationnement;
    return r ? vueStationnement(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), r) : [];
  }

  suiteStationnement(vehiculeId: string, avisId: string, type: string, centimes: unknown = null) {
    this.verifierVehicule(vehiculeId);
    if (type !== 'paye' && type !== 'rapo') throw new ErreurUtilisateur('Suite inconnue.');
    const montant = centimes === null || centimes === undefined || centimes === '' ? null : Number(centimes);
    if (montant !== null && (type !== 'paye' || !Number.isInteger(montant) || montant <= 0 || montant > 1_000_000)) throw new ErreurUtilisateur('Montant payé invalide.');
    try {
      return this.cockpit.declarerSuiteStationnement(vehiculeId, avisId, type, montant);
    } catch (e) {
      throw new ErreurUtilisateur((e as Error).message);
    }
  }

  /** Classe Crit'Air probable, ou null si le pack ne contient pas la règle. */
  critair(vehiculeId: string) {
    const r = this.pack.regles.critair;
    return r ? vueCritair(this.cockpit.etat(), vehiculeId, r) : null;
  }

  private assertionVue(a: Assertion) {
    const etat = this.cockpit.etat();
    return {
      id: a.id,
      predicat: a.predicat,
      libelle: CATALOGUE[a.predicat]?.libelle ?? a.predicat,
      valeur: a.predicat === 'vehicule.vin' && a.valeur.type === 'texte' ? masquerVin(a.valeur.texte) : texteValeur(a),
      type: a.valeur.type,
      dateEffet: a.dateEffet,
      nature: a.nature,
      methode: a.methode,
      confiance: a.confiance,
      statut: a.statut,
      active: estActive(etat, a),
      sensibilite: a.sensibilite,
      documentId: a.preuve?.documentId ?? null,
      lotId: a.lotId,
      vehiculeId: a.vehiculeId,
      remplace: a.remplace ?? null,
    };
  }

  historique(vehiculeId: string) {
    const etat = this.cockpit.etat();
    return chronologie(etat, vehiculeId).map((e) => {
      const lot = etat.lots.get(e.lotId)!;
      const doc = etat.documents.get(lot.documentId);
      const assertions = [...etat.assertions.values()].filter((a) => a.lotId === e.lotId && a.statut !== 'retiree');
      return {
        ...e,
        type: doc?.type ?? 'inconnu',
        documentId: doc?.id ?? null,
        nomDocument: doc?.nomOriginal ?? null,
        explication: lot.explication,
        // Réponse « il y a 6 mois » : datée au mois, jamais au jour.
        ...(estApprox(etat, lot.id) ? { auMois: true } : {}),
        contradictions: lot.contradictions,
        assertions: assertions.filter((a) => a.statut !== 'corrigee').map((a) => this.assertionVue(a)),
      };
    });
  }

  entretien(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const R = this.pack.regles;
    return vueEntretien(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), R.entretien_reperes?.composants, R.entretien_reperes?.source);
  }

  /** Carnet d'entretien imprimable : page HTML autonome, générée localement. */
  carnet(vehiculeId: string): string {
    this.verifierVehicule(vehiculeId);
    const R = this.pack.regles;
    const vue = vueCarnet(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), masquerVin, R.entretien_reperes?.composants, R.entretien_reperes?.source);
    return carnetHtml(vue, this.tableauDeBord(vehiculeId).echeances, this.cockpit.aujourdhui());
  }

  /** Rapproche un relevé bancaire CSV des factures non payées. Le relevé n'est ni écrit sur disque ni journalisé. */
  rapprochement(texte: string) {
    try {
      const vehicules = this.vehicules().filter((v) => v.confirme && v.usage !== 'etude')
        .map((v) => ({ id: v.id, titre: [[v.marque, v.modele].filter(Boolean).join(' ') || 'Véhicule', v.plaque].filter(Boolean).join(' · ') }));
      return rapprocher(this.cockpit.etat(), vehicules, lireReleve(texte));
    } catch (e) {
      if (e instanceof ReleveIllisible) throw new ErreurUtilisateur(e.message);
      throw e;
    }
  }

  penseBetes(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    return vuePenseBetes(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui());
  }

  /**
   * « À dire au garage » : ce que les documents et vous-même avez noté pour le prochain passage. Recommandations d'atelier
   * sans suite connue, remarques (bruit, voyant…), notes ouvertes. Aucun diagnostic : seulement ce qui est écrit, avec sa date.
   */
  aDireAuGarage(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const etat = this.cockpit.etat();
    const aujourdhui = this.cockpit.aujourdhui();
    const jourFr = (d: string | null) => (d ? d.split('-').reverse().join('/') : null);
    const atelier = vueEntretien(etat, vehiculeId, aujourdhui).composants.flatMap((c) => c.recommandations.map((r) => ({ texte: `${c.libelle} : ${r.libelle}`, date: r.date })));
    const plat = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    // Ce qui est réglé ne se redit pas au garage : « crevé réparé », un entretien noté (« ct ok jusqu’au 12/2027 »),
    // ni un bruit de freins remarqué avant le changement des plaquettes.
    // « ça fait un bruit » n'est pas « fait » : le verbe suivi d'un bruit, d'un à-coup, se dit au garage.
    const regle = /\b(reparee?s?|regle|reglee?s?|resolue?|changee?s?|remplacee?s?|faite?(?! (?:un|une|des|du|de|comme|bizarre|mal)\b)|refaite?s?|ok|plus de)\b/;
    const ORGANES: [RegExp, RegExp][] = [[/\b(frein\w*|plaquettes?|disques?)\b/, /plaquette|frein|disque/i], [/\bpneus?\b|\bcreve/, /pneu/i], [/\b(huile|vidange)\b/, /vidange|huile/i]];
    const operations = assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => a.dateEffet).map((a) => ({ libelle: texteValeur(a), date: a.dateEffet! }));
    const traite = (texte: string, le: string | null) => ORGANES.some(([mot, op]) => mot.test(plat(texte)) && operations.some((o) => op.test(o.libelle) && (!le || o.date >= le)));
    const vus = new Set<string>();
    const notes = vuePenseBetes(etat, vehiculeId, aujourdhui).filter((p) => {
      if (p.etat === 'fait' || p.etat === 'passe' || rendezVous(p.texte, p.noteLe ?? aujourdhui)) return false;
      if (regle.test(plat(p.texte)) || lirePhrasesEntretien(p.texte, p.noteLe ?? aujourdhui) || traite(p.texte, p.noteLe)) return false;
      const cle = plat(p.texte);
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    });
    // « bruit à l'avant en freinant » est une remarque, qu'elle ait été écrite dans « Ajouter » ou dans la carte Notes.
    const remarques = notes.filter((p) => ressembleASymptome(p.texte)).map((p) => ({ texte: p.texte, date: p.noteLe }));
    const autres = notes.filter((p) => !ressembleASymptome(p.texte)).map((p) => ({ texte: p.texte, date: p.noteLe }));
    const voiture = this.tableauDeBord(vehiculeId).resume;
    const km = vueKilometrage(etat, vehiculeId, aujourdhui).dernier?.km ?? null;
    const bloc = (titre: string, l: { texte: string; date: string | null }[]) => (l.length ? [titre, ...l.map((x) => `- ${x.texte}${x.date ? ` (${jourFr(x.date)})` : ''}`), ''] : []);
    const texte = [`${voiture}${km !== null ? `, ${km.toLocaleString('fr-FR')} km` : ''}`, '', ...bloc('Conseillé lors d’un précédent passage :', atelier), ...bloc('Ce que j’ai remarqué :', remarques), ...bloc('À voir aussi :', autres)].join('\n').trim();
    return { voiture, km, atelier, remarques, autres, texte, vide: !atelier.length && !remarques.length && !autres.length };
  }

  noterPenseBete(vehiculeId: string, texte: string, date: string, km: string) {
    this.verifierVehicule(vehiculeId);
    const t = texte.replace(/\s+/g, ' ').trim();
    if (!t) throw new ErreurUtilisateur('Écrivez le pense-bête.');
    if (t.length > LONGUEUR_NOTE) throw new ErreurUtilisateur(`Note trop longue (${LONGUEUR_NOTE} caractères au plus) : coupez-la en deux notes.`);
    const d = date.trim();
    if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))) throw new ErreurUtilisateur('Date invalide.');
    const k = km.replace(/[\s.]/g, '');
    if (k && !/^\d{1,7}$/.test(k)) throw new ErreurUtilisateur('Kilométrage invalide.');
    return this.cockpit.noterPenseBete(vehiculeId, t, d || null, k ? Number(k) : null);
  }

  penseBeteFait(vehiculeId: string, noteId: string) {
    this.verifierVehicule(vehiculeId);
    try {
      const texte = this.cockpit.etat().assertions.get(noteId)?.valeur;
      const lotId = this.cockpit.marquerPenseBeteFait(vehiculeId, noteId);
      // « Remettre les pneus été » fait : les pneus été roulent, et le changement suivant est rappelé (1er novembre, 1er avril).
      const rappel = texte && texte.type === 'pense_bete' ? texte.texte : '';
      if (rappel === 'Remettre les pneus été' || rappel === 'Remonter les pneus hiver') {
        const ete = rappel === 'Remettre les pneus été';
        this.cockpit.declarerMontageSaison(vehiculeId, ete ? 'ete' : 'hiver');
        const auj = this.cockpit.aujourdhui();
        const an = Number(auj.slice(0, 4));
        const md = ete ? '11-01' : '04-01';
        const date = auj.slice(5) < md ? `${an}-${md}` : `${an + 1}-${md}`;
        const suite = ete ? 'Remonter les pneus hiver' : 'Remettre les pneus été';
        if (!vuePenseBetes(this.cockpit.etat(), vehiculeId, auj).some((p) => !p.fait && p.texte === suite)) this.noterPenseBete(vehiculeId, suite, date, '');
      }
      return lotId;
    } catch (e) {
      throw new ErreurUtilisateur((e as Error).message);
    }
  }

  /** Partages de consultation d'un véhicule, actifs ou non (le propriétaire voit tout l'historique). */
  listePartages(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    return {
      partages: this.partages.lister(vehiculeId).map((p) => ({ ...p, lien: `/partage/${p.jeton}` })),
      sections: SECTIONS_PARTAGE,
      durees: DUREES_PARTAGE,
    };
  }

  creerPartage(vehiculeId: string, sections: unknown, jours: unknown, libelle: unknown) {
    this.verifierVehicule(vehiculeId);
    const liste = Array.isArray(sections) ? sections.filter((s): s is SectionPartage => typeof s === 'string' && s in SECTIONS_PARTAGE) : [];
    if (!liste.length) throw new ErreurUtilisateur('Choisissez au moins une section à partager.');
    if (!DUREES_PARTAGE.includes(Number(jours) as (typeof DUREES_PARTAGE)[number])) throw new ErreurUtilisateur('Durée de validité non prévue.');
    const p = this.partages.creer(vehiculeId, liste, Number(jours), typeof libelle === 'string' ? libelle : '');
    return { ...p, lien: `/partage/${p.jeton}` };
  }

  revoquerPartage(id: string) {
    if (!this.partages.revoquer(id)) throw new ErreurUtilisateur('Partage inconnu.');
  }

  /** Page de consultation d'un lien partagé ; null si le lien est inconnu, expiré ou coupé. */
  pagePartage(jeton: string): string | null {
    const r = this.partages.consulter(jeton);
    if (!r || r.etat !== 'actif' || !this.cockpit.etat().vehicules.has(r.partage.vehiculeId)) return null;
    const id = r.partage.vehiculeId;
    const R = this.pack.regles;
    const vue = vueCarnet(this.cockpit.etat(), id, this.cockpit.aujourdhui(), masquerVin, R.entretien_reperes?.composants, R.entretien_reperes?.source);
    return partageHtml(vue, r.partage, this.kilometrage(id).releves, this.cockpit.aujourdhui());
  }

  static pageIndisponible() {
    return partageIndisponibleHtml();
  }

  /** Règle (ou rétablit, avec mois et km vides) le rappel d'entretien d'un organe suivi. */
  definirIntervalle(vehiculeId: string, composant: string, mois: string, km: string) {
    this.verifierVehicule(vehiculeId);
    const def = COMPOSANTS.find((c) => c.id === composant);
    if (!def) throw new ErreurUtilisateur('Organe inconnu.');
    const lire = (brut: string, max: number) => {
      const t = brut.replace(/\s/g, '');
      if (!t) return null;
      const n = Number(t);
      if (!Number.isInteger(n) || n <= 0 || n > max) throw new ErreurUtilisateur('Indiquez un nombre entier de mois (1 à 240) et/ou de kilomètres (1 à 500 000).');
      return n;
    };
    const kmLu = lire(km, 500_000);
    const moisLu = lire(mois, 240);
    // « 150 000 » pour « 15 000 » : aucun moteur ne va aussi loin entre deux vidanges.
    if (def.id === 'vidange' && kmLu !== null && kmLu > 50_000) throw new ErreurUtilisateur('Un chiffre en trop ? Une vidange se fait au plus tous les 50 000 km.');
    // Chaque essai de réglage ne laisse pas sa ligne : le réglage précédent, fait ici, est remplacé.
    const etat = this.cockpit.etat();
    for (const a of etat.assertions.values()) {
      if (a.vehiculeId === vehiculeId && a.predicat === 'entretien.intervalle' && a.valeur.type === 'intervalle' && a.valeur.composant === def.id && etat.lots.get(a.lotId)?.etat === 'applique' && /^Rappel d['’]entretien réglé par vous\.$/.test(etat.lots.get(a.lotId)?.explication ?? '')) this.cockpit.annulerLot(a.lotId);
    }
    return this.cockpit.declarerIntervalle(vehiculeId, def.id, def.libelle, moisLu, kmLu);
  }

  /**
   * Saisie libre. Une phrase qui dit sans ambiguïté qu'un entretien essentiel est fait, avec sa date
   * (« vidange faite hier », « ct passé le 02/11/2026 »), met à jour le rappel comme le ferait la carte
   * « L'essentiel ». Sans date, rien n'est deviné : la phrase reste une note, et on dit comment la compléter.
   */
  /** « plaquettes ok », « pneus vus, bons » dits dans une note : le contrôle est déclaré, et redit. */
  private noterControlesBons(cible: string, texte: string, faits: Assertion[], aujourdhui: string): string[] {
    const p = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const ajouts: string[] = [];
    // « plaquettes ok », « freins contrôlés » à la révision : un contrôle sans mesure, daté du jour dit. Le rappel de contrôle repart de là.
    // « le garage a contrôlé pneus et freins à la révision, tout est bon » : le verbe avant, et « tout est bon » pour l'ensemble.
    const toutBon = (sujet: RegExp) => sujet.test(p) && (/\b(?:controle\w*|verifie\w*|regarde\w*)\b[^.;]{0,30}$/.test(p.slice(0, p.search(sujet))) || /\btout (?:est |etait )?(?:bon|ok|nickel|impec\w*)\b|\brien a signaler\b|\bras\b/.test(p));
    // Jugé par morceau de phrase : « pneus arrière à 5 mm, plaquettes arrière bonnes » dit les plaquettes bonnes, la mesure est celle des pneus.
    const sansNegation = (x: string) => x.replace(/\b(?:rien|pas|aucun\w*|nul\w*) (?:besoin )?(?:de |a )?(?:changer|remplacer|faire|signaler)\b|\bpas de (?:souci|probleme)\b/g, ' ');
    const MAUVAIS = /\d ?mm\b|\b(a changer|a remplacer|usee?s?|bruit|pas|limite)\b/;
    const morceaux = p.split(/[,;.]|\b(?:et|mais)\b/);
    // « pneus et plaquettes vérifiés hier, bons » : le jugement porte sur les deux sujets dits ensemble.
    const paire = p.match(/\b((?:pneus?|plaquettes?|freins?)(?: (?:av|avant|ar|arriere))?) et ((?:les )?(?:pneus?|plaquettes?|freins?))\b[^.;]{0,30}?\b(?:ok|bons?|bonnes?|controle\w*|verifie\w*|regarde\w*|ras|nickel)\b[^.;]*/)?.[0] ?? '';
    const jugeBon = (sujet: RegExp, dit: RegExp) => morceaux.some((m) => sujet.test(m) && dit.test(m) && !MAUVAIS.test(sansNegation(m))) || (toutBon(sujet) && !MAUVAIS.test(sansNegation(p))) || (sujet.test(paire) && !MAUVAIS.test(sansNegation(paire)));
    const ok = jugeBon(/\b(plaquettes?|freins?)\b/, /\b(plaquettes?|freins?)\b[^,.;]{0,20}\b(ok|bonne?s?|bons?|controlee?s?|verifiee?s?|ras|nickel)\b/) && !faits.some((a) => a.predicat === 'frein.mesure');
    // Daté seulement au mois (« en mai ») : le jour n'est pas connu, rien n'est posé comme un contrôle du jour.
    if (ok && !dateMesureDite(texte, aujourdhui)?.approx) {
      const d = dateMesureDite(texte, aujourdhui);
      const date = d && d.date <= aujourdhui ? d.date : aujourdhui;
      const km = faits.find((a) => a.predicat === 'odometre.releve' && a.dateEffet === date)?.valeur;
      // « plaquettes AV OK » : le côté dit est gardé, l'autre n'est pas déclaré bon.
      const cote = p.match(/\b(?:plaquettes?|freins?) (av|avant|ar|arriere)\b/)?.[1];
      const dit = cote ? (cote.startsWith('av') ? ' avant' : ' arrière') : '';
      this.cockpit.declarerEntretien(cible, `Plaquettes de frein${dit} contrôlées`, date, km?.type === 'nombre' ? km.nombre : null, [{ predicat: 'operation.realisee', valeur: { type: 'operation', libelle: `Contrôle des plaquettes de frein${dit}` } as Valeur }]);
      const l = this.tableauDeBord(cible).essentiel?.lignes.find((x) => x.cle === 'plaquettes');
      ajouts.push(`Plaquettes${dit} : contrôle noté${l ? `, ${l.quand.charAt(0).toLowerCase()}${l.quand.slice(1)}` : ''}.`);
    }
    // « pneus ok », « pneus vus, bons » : un contrôle des pneus sans mesure, le rappel de contrôle repart de là.
    const okPneus = jugeBon(/\bpneus?\b/, /\bpneus?\b[^,.;]{0,20}\b(ok|bons?|controles?|verifies?|ras|nickel)\b/) && !faits.some((a) => a.predicat === 'pneu.mesure');
    if (okPneus && !dateMesureDite(texte, aujourdhui)?.approx && !/\b(?:pneus?|freins?|plaquettes?)\b[^.;]{0,15}\b(?:change|remplace|neu[fv])/.test(p)) {
      const d = dateMesureDite(texte, aujourdhui);
      const date = d && d.date <= aujourdhui ? d.date : aujourdhui;
      const km = faits.find((a) => a.predicat === 'odometre.releve' && a.dateEffet === date)?.valeur;
      this.cockpit.declarerEntretien(cible, 'Pneus contrôlés', date, km?.type === 'nombre' ? km.nombre : null, [{ predicat: 'operation.realisee', valeur: { type: 'operation', libelle: 'Contrôle des pneus' } as Valeur }]);
      const l = this.tableauDeBord(cible).essentiel?.lignes.find((x) => x.cle === 'pneus');
      ajouts.push(`Pneus : contrôle noté${l ? `, ${l.quand.charAt(0).toLowerCase()}${l.quand.slice(1)}` : ''}.`);
    }
    return ajouts;
  }

  noter(texteDit: string, vehiculeId?: string): ResultatImport {
    // « vidange le 2026-06-18 » (date au format AAAA-MM-JJ, copiée d'un tableur) : lue comme le 18/06/2026.
    const r = this.noterTexte(texteDit.replace(/\b((?:19|20)\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/g, '$3/$2/$1'), vehiculeId);
    // « garagiste dit plaquettes ar à changer bientôt » : l'avis passe la ligne « à changer bientôt » ; la réponse le dit, avec la date du rappel.
    const cible = r.vehiculeId ?? vehiculeId;
    // « c grave si les pneus sont lisses ? », « la vidange c koi ? c obligatoire ? » : une question reçoit une réponse courte,
    // ce qui est obligatoire dit comme tel, le reste comme un conseil. La note reste.
    const pq = texteDit.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
    if (cible && r.etat === 'applique' && !r.proposition && /^Ajouté à vos notes/.test(r.explication) && !/\d ?mm\b/.test(pq) && (/\?/.test(pq) || /\b(?:c ?koi|c ?quoi|c est quoi|obligatoire|oblige)\b/.test(pq))) {
      const sujet = /\b(?:ct|controle technique|controle tech)\b/.test(pq) ? 'ct' : /\bpneus?\b/.test(pq) ? 'pneus' : /\bvidange\b/.test(pq) ? 'vidange' : /\b(?:plaquettes?|freins?)\b/.test(pq) ? 'plaquettes' : null;
      const ligne = sujet ? this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === sujet) : undefined;
      const votre = ligne && ligne.statut !== 'inconnu' ? ` Pour votre voiture : ${ligne.quand.charAt(0).toLowerCase()}${ligne.quand.slice(1)}${ligne.restant ? ` (${ligne.restant})` : ''}.` : '';
      const reponse = sujet === 'ct' ? `Le contrôle technique est obligatoire : tous les 2 ans (le premier avant les 4 ans de la voiture), dans un centre agréé.${votre}`
        : sujet === 'pneus' ? `Des pneus lisses, c’est interdit et dangereux : le minimum légal est 1,6 mm (le témoin d’usure au fond des rainures). Sous la pluie, l’adhérence baisse dès 3 mm.${votre}`
        : sujet === 'vidange' ? (this.entretien(cible).electrique ? 'Une voiture électrique n’a pas de vidange.' : `La vidange, c’est le changement de l’huile du moteur. La loi ne l’impose pas, mais sans elle le moteur s’use : en général tous les 15 000 km ou tous les ans.${votre}`)
        : sujet === 'plaquettes' ? `Les plaquettes serrent les roues pour freiner. La loi n’impose pas de date : on les change vers 3 mm, et à 2 mm c’est urgent.${votre}` : null;
      if (reponse) return { ...r, explication: `${reponse} Votre question est gardée dans vos notes.` };
    }
    // « plein 42 L 76,50 € », « adblue 10 L 15 € » : la réponse redit ce qui est compris (quantité, prix payé, prix au litre).
    if (r.etat === 'applique' && r.lotId && /^Noté par vous\.?$/.test(r.explication)) {
      const faits = [...this.cockpit.etat().assertions.values()].filter((a) => a.lotId === r.lotId);
      const eur = (c: number) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
      const releve = faits.find((a) => a.predicat === 'odometre.releve');
      const compteur = releve?.valeur.type === 'nombre' ? ` Compteur : ${releve.valeur.nombre.toLocaleString('fr-FR')} km.` : '';
      const plein = faits.find((a) => a.predicat === 'energie.plein');
      if (plein?.valeur.type === 'plein') {
        const p = plein.valeur;
        const unite = p.unite === 'kWh' ? 'kWh' : 'L';
        const prix = p.centimes ? `, ${eur(p.centimes)} (${(p.centimes / 100 / p.quantite).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} €/${unite})` : '';
        const quoi = p.unite === 'kWh' ? 'Recharge notée' : p.complet ? 'Plein noté' : 'Appoint noté';
        const remise = /\b(?:remise|reduc\w*|ristourne|fidelite|cagnotte|avoir)\b|(?:^|\s)-\s?\d/.test(texteDit.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && p.centimes ? ' après remise' : '';
        return { ...r, explication: `${quoi} : ${p.quantite.toLocaleString('fr-FR')} ${unite}${prix.replace(/ \(/, `${remise} (`)}.${compteur}` };
      }
      const carburant = faits.length === 1 ? faits.find((a) => a.predicat === 'cout.depense' && a.valeur.type === 'montant' && a.valeur.categorie === 'energie') : undefined;
      if (carburant?.valeur.type === 'montant') return { ...r, explication: `Carburant noté : ${eur(carburant.valeur.centimes)}. Avec les litres (« plein 42 L 76,50 € »), l’appli calcule aussi la consommation.` };
      const adblue = faits.find((a) => a.predicat === 'operation.realisee' && /AdBlue/.test(texteValeur(a)));
      if (adblue) {
        const cout = faits.find((a) => a.predicat === 'cout.depense');
        const q = /\(([\d,\s]+) L\)/.exec(texteValeur(adblue))?.[1];
        return { ...r, explication: `AdBlue noté${q || cout ? ' : ' : ''}${[q ? `${q} L` : '', cout?.valeur.type === 'montant' ? eur(cout.valeur.centimes) : ''].filter(Boolean).join(', ')}.${compteur}` };
      }
    }
    // « DOT 2319 avant » : la réponse dit tout de suite l'âge du pneu (fabriqué en juin 2019, 7 ans).
    const dot = cible && r.etat === 'applique' ? dotsDuTexte(texteDit).map((c) => ({ c, d: dateDot(c, this.cockpit.aujourdhui()) })).filter((x) => x.d).sort((x, y) => x.d!.localeCompare(y.d!))[0] : undefined;
    if (dot) {
      const ans = Math.floor((Date.parse(this.cockpit.aujourdhui()) - Date.parse(dot.d!)) / (365.25 * 86_400_000));
      return { ...r, explication: `${r.explication.replace(/\s*$/, '')} Pneu fabriqué en ${moisDot(dot.d!)} : ${ans < 1 ? 'moins d’un an' : `${ans} an${ans > 1 ? 's' : ''}`}${ans >= 6 ? ', à faire vérifier' : ''}.` };
    }
    if (!cible || r.etat !== 'applique' || /à changer bientôt/.test(r.explication)) return r;
    const signalees = (this.tableauDeBord(cible).essentiel?.lignes ?? []).filter((l) => l.quand === 'À changer bientôt' && l.dateChangement && /signalée?s/.test(l.aChangerDit ?? '') && l.dateChangement === ajouterMois(this.cockpit.aujourdhui(), 1));
    if (!signalees.length) return r;
    const dits = signalees.map((l) => `${l.libelle} : à changer bientôt, rappel vers le ${l.dateChangement!.split('-').reverse().join('/')}.`);
    return { ...r, explication: `${r.explication.replace(/\s*$/, '')} ${dits.join(' ')}`.trim() };
  }

  private noterTexte(texteDit: string, vehiculeId?: string): ResultatImport {
    // « correction km vidange 233540 et pas 233450 » : une note ne corrige pas une saisie en silence. Elle est gardée, et la réponse dit comment corriger.
    const platCorr = texteDit.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const sujetCorr = /^\s*(?:correction|corrige[rz]?|erreur|je me suis trompee?|faute de frappe)\b/.test(platCorr) ? /\b(vidange|plaquettes?|pneus?|ct|controle technique)\b/.exec(platCorr)?.[1] : undefined;
    if (sujetCorr) {
      const cibleCorr = vehiculeId ?? (this.vehicules().length === 1 ? this.vehicules()[0]!.id : undefined);
      if (cibleCorr) {
        const lotId = this.cockpit.noterPenseBete(cibleCorr, texteDit.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
        const fiche = /^vidange/.test(sujetCorr) ? 'Vidange' : /^plaquette/.test(sujetCorr) ? 'Plaquettes de frein' : /^pneu/.test(sujetCorr) ? 'Pneus' : 'Contrôle technique';
        return { documentId: '', lotId, lots: [lotId], doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cibleCorr, explication: `Ajouté à vos notes, sans rien changer. Pour corriger, ouvrez « ${fiche} » dans L’essentiel et ressaisissez-la avec la bonne valeur : la nouvelle saisie du même jour remplace l’ancienne.`, contradictions: [], nbAppliques: 0, nbProposes: 0 };
      }
    }
    // « prochaine vidange 245 000 » (écrit par le garage sur l'étiquette) : gardé comme l'étiquette lue en photo, et le reste de la phrase est lu à part.
    const annonceDite = /\bprochaine\s+vidange\s*(?:a|à|:|vers|au|pr[ée]vue\s+[àa])?\s*(\d{2,3}(?:[\s.\u202f\u00a0]\d{3})|\d{4,6})\s*(?:km\b)?/i.exec(texteDit);
    const cibleAnnonce = vehiculeId ?? (this.vehicules().length === 1 ? this.vehicules()[0]!.id : undefined);
    const dernierKm = cibleAnnonce ? vueKilometrage(this.cockpit.etat(), cibleAnnonce, this.cockpit.aujourdhui()).dernier ?? null : null;
    const kmConnu = dernierKm?.km ?? null;
    // « vidange dans 4200 km d'après la voiture », « entretien dans 4 200 km » : compté depuis un compteur récent (un mois au plus).
    const dansDit = annonceDite ? null : /\b(?:vidange|entretien|r[ée]vision|service)\s+(?:[àa]\s+faire\s+|pr[ée]vue?\s+)?dans\s+(\d{1,3}(?:[\s.\u202f\u00a0]\d{3})|\d{3,6}|\d{1,3}\s?k)\s*(?:kms?\b)?/i.exec(texteDit);
    const kmDans = dansDit ? lireKmSaisi(dansDit[1]!.replace(/\s?k$/i, 'k')) : null;
    const relatif = !!dansDit && typeof kmDans === 'number' && kmDans > 0 && kmDans <= 50_000 && kmConnu !== null && dernierKm!.ageJours <= 31;
    const kmAnnonce = annonceDite ? Number(annonceDite[1]!.replace(/\D/g, '')) : relatif ? kmConnu! + (kmDans as number) : null;
    const parLaVoiture = relatif && /voiture|ordi|tableau|bord|compteur|affiche/i.test(texteDit);
    const trouve = annonceDite ?? (relatif ? dansDit : null);
    if (trouve && kmAnnonce && cibleAnnonce && (kmConnu === null || (kmAnnonce > kmConnu && kmAnnonce - kmConnu <= 60_000))) {
      const annonceDite_ = trouve;
      const reste = (texteDit.slice(0, annonceDite_.index) + texteDit.slice(annonceDite_.index + annonceDite_[0].length)).replace(/\b(?:d.?apr[èe]s|selon)\s+(?:la voiture|l.?ordi\w*(?: de bord)?|le tableau de bord|le compteur)\b/i, '').replace(/^[\s,;.]+|[\s,;.]+$/g, '').replace(/\(\s*\)/g, '').trim();
      const source = relatif ? (parLaVoiture ? 'ordinateur de bord' : 'indiquée par vous') : 'garage';
      const lot = this.cockpit.declarerEntretien(cibleAnnonce, `Prochaine vidange (${source}) : à ${kmAnnonce.toLocaleString('fr-FR')} km (note)`, this.cockpit.aujourdhui(), null, [
        { predicat: 'entretien.prochain_annonce', valeur: { type: 'echeance_entretien', composant: 'vidange', libelle: `Prochaine vidange (${source})`, km: kmAnnonce, date: null, precision: 'jour' } as never },
      ]);
      const dit = `Prochaine vidange à ${kmAnnonce.toLocaleString('fr-FR')} km${relatif ? ` (${kmConnu!.toLocaleString('fr-FR')} + ${(kmDans as number).toLocaleString('fr-FR')})` : ', comme l’a écrit le garage'} : le rappel la suit.`;
      if (reste.replace(/[^a-z0-9]/gi, '').length >= 3 && !/^\(?\s*(?:etiquette|étiquette|garage|du garage|sur l.?étiquette)[^a-z]*\)?$/i.test(reste)) {
        const r = this.noter(reste, cibleAnnonce);
        return { ...r, explication: `${r.explication} ${dit}` };
      }
      return { documentId: '', lotId: lot, lots: [lot], doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cibleAnnonce, explication: dit, contradictions: [], nbAppliques: 1, nbProposes: 0 };
    }
    const r0 = this.noterSurPlace(texteDit, vehiculeId);
    // Taxi, VTC, contrôle « tous les ans » : l'appli compte le cas général (tous les 2 ans) et ne lit pas l'usage dans une note. Elle le dit, et dit quoi faire.
    const annuel = /\b(?:vtc|taxis?|ambulances?|auto[- ]?[ée]coles?)\b/i.test(texteDit) || /\b(?:ct|contr[ôo]les? techniques?)\b[^.]{0,30}\b(?:tous les ans|chaque ann[ée]e|annuel)/i.test(texteDit);
    // « pneus avant 29 mm » : la mesure impossible n'est pas notée, et on le dit (la virgule oubliée est la cause la plus courante).
    const sansAccents = texteDit.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const tropPneu = /pneu/.test(sansAccents) && !/plaquette|disque|frein/.test(sansAccents)
      ? [...sansAccents.matchAll(/(?:(\d{2})\s*mm\b|\b(?:avant|arriere|av|ar)\s*:?\s*(?:a\s+)?(\d{2})\b(?![.,]?\s*\d|\s*(?:km|000)))/g)].map((m) => Number(m[1] ?? m[2])).find((v) => v > 10)
      : undefined;
    const r1 = tropPneu ? { ...r0, explication: `${r0.explication} « ${tropPneu} mm » n’est pas noté : un pneu a 10 mm au plus. Une virgule oubliée (${String(tropPneu).split('').join(',')} mm) ? Redites cette mesure.` } : r0;
    const r = annuel && !/tous les 2 ans/.test(r1.explication) ? { ...r1, explication: `${r1.explication} Le contrôle technique est compté ici tous les 2 ans. S’il est annuel pour votre voiture (taxi, VTC…), indiquez dans « Contrôle technique » la date limite écrite sur la vignette : les rappels suivront cette date.` } : r1;
    // Un compteur « incohérent » qui va bien à une autre de vos voitures : c'est sans doute elle, on le dit (le choix de la voiture est dans « À vérifier »).
    if (r.etat === 'en_attente' && r.vehiculeId && r.contradictions.some((c) => /^Kilométrage incohérent/.test(c)) && !/peut-être le compteur de la/.test(r.explication)) {
      const km = [...this.cockpit.etat().assertions.values()].find((a) => a.lotId === r.lotId && a.predicat === 'odometre.releve')?.valeur;
      const aujourdhui = this.cockpit.aujourdhui();
      const autre = km?.type === 'nombre' ? this.vehicules().find((v) => {
        if (v.id === r.vehiculeId) return false;
        const dernier = vueKilometrage(this.cockpit.etat(), v.id, aujourdhui).dernier;
        return !!dernier && km.nombre >= dernier.km && km.nombre - dernier.km <= 3000 + 100 * dernier.ageJours;
      }) : undefined;
      if (autre) {
        const nom = [autre.marque, autre.modele].filter(Boolean).join(' ') || 'votre autre voiture';
        return { ...r, explication: `${r.explication} C’est peut-être le compteur de la ${nom} : dans « À vérifier », vous pouvez le ranger avec elle.` };
      }
    }
    return r;
  }

  private noterSurPlace(texteDit: string, vehiculeId?: string): ResultatImport {
    // Dictée : « à cent quatre vingt dix mille », « le dix janvier » sont lus (et gardés) en chiffres, comme s'ils avaient été tapés.
    const texte = chiffresDits(texteDit);
    const etat = this.cockpit.etat();
    const aujourdhui = this.cockpit.aujourdhui();
    // Retour après des mois, tout rattrapé d'une traite (« Pneus avant changés en mai. Le CT passé le 12 juin. La vidange en mars à 99 800 km.
    // Compteur aujourd'hui 102 650. ») : trop long pour être lu d'un bloc, chaque phrase est lue comme si elle avait été notée seule.
    const phrasesNote = texte.split(/(?<=[.!;])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
    if (phrasesNote.length >= 2 && !lirePhrasesEntretien(texte, aujourdhui)) {
      const utiles = phrasesNote.filter((x) => lirePhrasesEntretien(x, aujourdhui) || compteurDit(x) !== null);
      if (utiles.length >= 2) {
        const resultats: ResultatImport[] = [];
        const refus: string[] = [];
        for (const x of utiles) {
          try { resultats.push(this.noter(x, vehiculeId)); } catch (e) { refus.push(`« ${x.replace(/[.!;]$/, '')} » : ${(e as Error).message}`); }
        }
        if (resultats.length) {
          const props = resultats.flatMap((r) => (r.proposition ? [r.proposition] : []));
          const { proposition: _p, ...dernier } = resultats.at(-1)!;
          return {
            ...dernier,
            // Les questions de chaque phrase n'en font qu'une, dite à la fin : un seul « Oui » répond à tout.
            explication: [...resultats.map((r) => r.explication.replace(/^Ajouté à vos notes\. /, '')).filter((x) => !props.some((q) => x === q.question || x.endsWith(q.question))), ...refus,
              ...(props.length ? [props.length === 1 ? props[0]!.question : `Mettre à jour vos rappels : ${props.map((q) => q.question.replace(/^Mettre à jour vos rappels : /, '').replace(/ ?\?$/, '')).join(' ; ')} ?`] : [])].join(' '),
            lots: resultats.flatMap((r) => r.lots ?? (r.lotId ? [r.lotId] : [])),
            ...(props.length ? { proposition: { question: props.length === 1 ? props[0]!.question : `Mettre à jour vos rappels : ${props.map((q) => q.question.replace(/^Mettre à jour vos rappels : /, '').replace(/ ?\?$/, '')).join(' ; ')} ?`, entretiens: props.flatMap((q) => q.entretiens) } } : {}),
          } as ResultatImport;
        }
      }
    }
    const cible = vehiculeId ?? (etat.vehicules.size === 1 ? [...etat.vehicules.keys()][0] : undefined);
    // « vidange faite hier à 106300, garage dit plaquettes av 8mm ar 7mm » : les mesures ne doivent pas faire perdre la vidange.
    // La phrase est relue sans ses morceaux de mesures (en mm) ; les mesures, elles, restent lues avec la note.
    const sansMesures = texte.split(/[,;.](?!\d)/).filter((x) => !/\d\s*mm\b/i.test(x)).join(', ');
    const comprise = cible && etat.vehicules.has(cible) ? lirePhrasesEntretien(texte, aujourdhui) ?? (sansMesures.trim() && sansMesures !== texte ? lirePhrasesEntretien(sansMesures, aujourdhui) : null) : null;
    // La même note retapée le même jour (proposition perdue en rechargeant la page) : l'ancienne est remplacée, pas doublée.
    // Seulement une note seule (rien d'autre n'est parti avec elle) : la nouvelle redonne la même proposition.
    if (cible && etat.vehicules.has(cible)) {
      const memeTexte = (x: string) => x.trim().toLowerCase() === texte.trim().toLowerCase();
      for (const p of vuePenseBetes(etat, cible, aujourdhui)) {
        if (!memeTexte(p.texte) || p.fait || p.noteLe !== aujourdhui || etat.lots.get(p.lotId)?.etat !== 'applique') continue;
        const siennes = [...etat.assertions.values()].filter((a) => a.lotId === p.lotId && a.statut !== 'retiree');
        if (siennes.every((a) => a.predicat === 'pense_bete.note' || a.predicat === 'observation.symptome')) this.cockpit.annulerLot(p.lotId, MOTIF_CORRIGE);
      }
    }
    // « vidange de la clio faite hier » écrit sur la fiche de la 208 : la note nomme une autre voiture du garage, aucun rappel ne change ici.
    const plat = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const nomsDe = (v: string) => ['vehicule.marque', 'vehicule.modele'].flatMap((p) => plat(String(identite(etat, v, true)[p]?.valeur ?? '')).split(/[^a-z0-9]+/)).filter((m) => m.length >= 2);
    const motsNote = new Set(plat(texte).split(/[^a-z0-9]+/));
    // Toute note est concernée (« zoé : pneus avant 3,5 mm » n'est pas un entretien fait, mais une mesure qui doit aller sur la Zoé).
    // Seuls comptent les mots propres à chaque voiture : « Renault » ne distingue pas une Clio d'une Zoé.
    // Un nom tout en chiffres (« 308 ») ne compte que pour un entretien : « j'ai fait 308 km » ne parle pas de la Peugeot.
    // « pneus avant du 3008 à 2,5 mm » : un nom en chiffres précédé de « du », « de la », « sur le »… désigne bien la voiture, mesure comprise.
    const nommeEnChiffres = (m: string) => new RegExp(`\\b(?:du|de|la|le|sur|pour|ma|mon|au|a)\\s+${m}\\b(?!\\s*(?:km|kms|bornes|kilometres?|€|eur|euros?|l|litres?)\\b)`).test(plat(texte));
    const nomme = (m: string) => motsNote.has(m) && (!!comprise || !/^\d+$/.test(m) || nommeEnChiffres(m));
    const nommees = cible && etat.vehicules.size > 1 ? [...etat.vehicules.keys()].filter((v) => v !== cible && nomsDe(v).some((m) => nomme(m) && !nomsDe(cible).includes(m))) : [];
    if (nommees.length === 1 && !nomsDe(cible!).some((m) => motsNote.has(m) && !nomsDe(nommees[0]!).includes(m))) {
      // Une seule autre voiture est nommée, et pas celle-ci : la note va chez elle, et on le dit. La voiture étant nommée, rien n'est appliqué sans un oui.
      const r = this.noter(texte, nommees[0]!);
      const nom = ['vehicule.marque', 'vehicule.modele'].map((p) => String(identite(etat, nommees[0]!, true)[p]?.valeur ?? '')).filter(Boolean).join(' ');
      return { ...r, explication: `Pour ${nom || 'votre autre voiture'} : ${r.explication.replace(/^Ajouté à vos notes\. /, 'ajouté à ses notes. ').replace(/^./, (c) => c.toLowerCase())}`, ...(r.proposition ? { proposition: { ...r.proposition, question: `${nom} : ${r.proposition.question.replace(/^Mettre/, 'mettre')}` } } : {}) };
    }
    if (nommees.length && comprise) return { ...this.cockpit.noter(texte, vehiculeId, true), explication: 'Ajouté à vos notes. Elle nomme une autre de vos voitures : aucun rappel n’est modifié ici.' };
    const lue = comprise;
    // « vidange tous les 20 000 km » : le rappel de vidange réglé en une phrase, comme dans la carte. Ce qui n'est pas dit est gardé.
    const intervalle = cible && !this.entretien(cible).electrique ? intervalleVidangeDit(texte) : null;
    if (intervalle && cible) {
      const avant = this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === 'vidange')?.repere;
      const mois = intervalle.mois ?? (intervalle.km ? avant?.mois ?? null : null);
      const km = intervalle.km ?? (intervalle.mois ? avant?.km ?? null : null);
      const lot = this.definirIntervalle(cible, 'vidange', mois ? String(mois) : '', km ? String(km) : '');
      const vidange = this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === 'vidange');
      const duree = (n: number) => (n % 12 === 0 ? `${n / 12 === 1 ? '1 an' : `${n / 12} ans`}` : `${n} mois`);
      const regle = [km ? `${km.toLocaleString('fr-FR')} km` : '', mois ? duree(mois) : ''].filter(Boolean).join(' ou ');
      // « vidange tous les 10000 km, je roule beaucoup » : ce qui dit autre chose que le réglage est gardé en note.
      const MOTS_REGLAGE = /^(vidanges?|tous|toutes|tout|ts|les|le|la|l|ma|mon|c|est|ou|et|un|une|fois|par|an|ans|annee|chaque|mois|km|kms|kilometres?|bornes|k|non|en|fait|finalement|plutot|garage|garagiste|dit|il|faut|faire|a|au|maximum|max|deux|trois|\d+)$/;
      const reste = plat(texte).split(/[^a-z0-9]+/).filter((m) => m && !MOTS_REGLAGE.test(m));
      const note = reste.length >= 2 ? this.cockpit.noter(texte, cible, true) : null;
      const lots = [lot, ...(note?.lotId ? [note.lotId] : [])];
      return { documentId: '', lotId: lot, lots, doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cible, contradictions: [], nbAppliques: 1, nbProposes: 0,
        explication: `${note ? 'Ajouté à vos notes. ' : ''}Rappel de vidange : tous les ${regle}.${vidange && vidange.statut !== 'inconnu' ? ` Prochaine vidange : ${vidange.quand.charAt(0).toLowerCase()}${vidange.quand.slice(1)}${vidange.restant ? ` (${vidange.restant})` : ''}.` : ''}` };
    }
    // « rdv garage mardi 14h, j'ai 72500 au compteur » : le relevé (ou le rythme) est pris, et le rendez-vous dit dans la même phrase n'est pas perdu.
    const avecRdv = (r: ResultatImport): ResultatImport => {
      const rv = cible && texte.trim().length <= LONGUEUR_NOTE ? rendezVous(texte, aujourdhui, this.cockpit.heure()) : null;
      if (!rv || !cible) return r;
      const lot = this.noterPenseBete(cible, texte, rv.date, '');
      return { ...r, lots: [...(r.lots ?? (r.lotId ? [r.lotId] : [])), lot], explication: `${r.explication} Rendez-vous noté, avec un rappel pour ${jourSemaine(rv.date)}${rv.heure ? ` à ${heureFr(rv.heure)}` : ''}.` };
    };
    // « je roule environ 25 000 km par an » : le rythme qui manque tant qu'il n'y a pas deux relevés. Les rappels en kilomètres en tiennent compte.
    const parAn = !lue && cible ? kmParAnDit(texte) : null;
    if (parAn !== null && cible) {
      this.cockpit.declarerEntretien(cible, `Environ ${parAn.toLocaleString('fr-FR')} km par an`, aujourdhui, null, [{ predicat: 'usage.km_annuel', valeur: { type: 'nombre', nombre: parAn, unite: 'km' } }]);
      const r = this.cockpit.noter(texte, vehiculeId, true);
      const vidange = this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === 'vidange');
      return avecRdv({ ...r, explication: `Noté : environ ${parAn.toLocaleString('fr-FR')} km par an. Vos rappels en kilomètres en tiennent compte jusqu’à vos prochains relevés.${vidange && vidange.statut !== 'inconnu' ? ` Vidange : ${vidange.quand.charAt(0).toLowerCase()}${vidange.quand.slice(1)}${vidange.restant ? ` (${vidange.restant})` : ''}.` : ''}` });
    }
    // « j'ai 72500 au compteur » : c'est un relevé, enregistré comme tel et dit en clair.
    const releve = !lue && cible ? compteurDit(texte) : null;
    if (releve !== null && cible) {
      const dernier = vueKilometrage(etat, cible, aujourdhui).dernier;
      // Moins que le dernier relevé : rien n'est enregistré comme compteur, la phrase reste une note et on dit pourquoi.
      if (dernier && releve < dernier.km) return { ...this.cockpit.noter(texte, vehiculeId, true), explication: `Ajouté à vos notes. C’est moins que votre dernier relevé (${dernier.km.toLocaleString('fr-FR')} km) : le compteur n’est pas modifié.` };
      const r = this.cockpit.noter(`${releve} km`, cible);
      if (r.etat === 'applique' && r.nbAppliques) {
        // « compteur 62 100, bruit au freinage » : la remarque reste dans les notes, à côté du relevé.
        if (remarqueAvecLeReleve(texte) && !(texte.trim().length <= LONGUEUR_NOTE && rendezVous(texte, aujourdhui, this.cockpit.heure()))) {
          const n = this.cockpit.noter(texte, cible, true);
          return avecRdv({ ...r, lots: [r.lotId, n.lotId].filter((x): x is string => !!x), explication: `Compteur mis à jour : ${releve.toLocaleString('fr-FR')} km. Le reste est ajouté à vos notes.` });
        }
        return avecRdv({ ...r, explication: `Compteur mis à jour : ${releve.toLocaleString('fr-FR')} km.` });
      }
      // Refusé (un chiffre en trop) : rien ne reste en attente, la phrase est gardée comme note.
      if (r.lotId) this.cockpit.annulerLot(r.lotId);
      return { ...this.cockpit.noter(texte, vehiculeId, true), explication: `Ajouté à vos notes. ${releve.toLocaleString('fr-FR')} km, c’est très loin de votre dernier relevé${dernier ? ` (${dernier.km.toLocaleString('fr-FR')} km)` : ''} : le compteur n’est pas modifié. Un chiffre en trop ?` };
    }
    // « rdv garage mardi pr les freins », « vidange prévue le 20/12 » : un rappel à cette date, qui part aussi au calendrier.
    // « rdv décalé à jeudi », « rdv reporté au 3 décembre » : le rendez-vous noté se déplace, l'ancien rappel ne doit plus sonner.
    // Il faut parler d'un rendez-vous (« j'ai changé d'avis » ou « pneus changés » ne déplacent rien).
    const deplace = !lue && cible && /\b(rdv|rendez[- ]?vous|rendezvous)\b/.test(plat(texte)) && /\b(decale|deplace|reporte|repousse|avance|change)e?s?\b/.test(plat(texte)) && !/\bchange\w* d ?avis\b/.test(plat(texte)) && !/\b(annule|decommande)/.test(plat(texte));
    const nouveau = deplace ? rendezVous(plat(texte).replace(/\b(decale|deplace|reporte|repousse|avance|change)e?s?\b/, 'prevu'), aujourdhui) : null;
    if (deplace && nouveau && cible) {
      const rdvs = vuePenseBetes(etat, cible, aujourdhui).filter((p) => p.origine === 'note' && !p.fait && p.date && p.date >= aujourdhui && rendezVous(p.texte, p.noteLe ?? aujourdhui));
      const mots = (x: string) => plat(x).split(/[^a-z]+/).filter((m) => m.length >= 4 && !/^(rendez|vous|decale\w*|deplace\w*|reporte\w*|repousse\w*|avance\w*|change\w*|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|prochaine?|semaine|heures?)$/.test(m));
      // Les mots dits (« pour les pneus ») doivent être ceux du rendez-vous noté, même s'il est seul : sinon c'en est un autre.
      const vises = rdvs.filter((p) => (rdvs.length === 1 || mots(texte).length) && mots(texte).every((m) => mots(p.texte).includes(m)));
      if (vises.length === 1) {
        const ancien = vises[0]!;
        // L'heure n'est pas redite : celle du rendez-vous d'origine est gardée.
        const heureGardee = !nouveau.heure ? heureDite(ancien.texte) : null;
        const heure = nouveau.heure ?? heureGardee;
        // « rdv garage mardi 14h (déplacé au jeudi 19/11/2026 à 14 h) » : l'ancienne heure est retirée, seule la nouvelle se lit.
        const sujet = ancien.texte.slice(0, 90).replace(/\s*\(déplacé au [^)]*\)$/, '').replace(/\s*(?:à\s*)?\b\d{1,2} ?(?:h|heures?)(?: ?\d{2})?\b|\s*\b\d{1,2}:\d{2}\b/gi, '').trim();
        this.cockpit.annulerLot(ancien.lotId, MOTIF_CORRIGE);
        const lotId = this.noterPenseBete(cible, `${sujet} (déplacé au ${jourSemaine(nouveau.date)}${heure ? ` à ${heureFr(heure)}` : ''})`, nouveau.date, '');
        return { documentId: '', lotId, lots: [lotId], doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cible, explication: `Rendez-vous déplacé au ${jourSemaine(nouveau.date)}${heure ? ` à ${heureFr(heure)}` : ''}. L’ancien rappel du ${ancien.date!.split('-').reverse().join('/')} est retiré.`, contradictions: [], nbAppliques: 1, nbProposes: 0 };
      }
      // Plusieurs rendez-vous notés et rien ne dit lequel : on ne devine pas, et on n'en crée pas un troisième.
      if (vises.length > 1 || (rdvs.length > 1 && !mots(texte).length)) {
        return { ...this.cockpit.noter(texte, vehiculeId, true), explication: `Ajouté à vos notes. Vous avez ${rdvs.length} rendez-vous notés : pour en déplacer un, supprimez-le dans vos notes et notez la nouvelle date, ou nommez-le (« rdv pneus décalé à jeudi »).` };
      }
    }
    // « pneus hiver montés », « remis les pneus été » : un changement de saison, pas une usure. La note est gardée, avec le rappel
    // de l'autre saison (fin de la période hiver : 1er avril ; début : 1er novembre), qui se coche ou se retire comme tout pense-bête.
    const saison = !lue && cible ? /\bpneus? (?:d |de |a |)(hiver|neige|ete)\b/.exec(plat(texte)) : null;
    const MONTE = /\b(montee?s?|monte|remontee?s?|remonte|mis|mise?s?|remise?s?|posee?s?|pose|installee?s?|chausse\w*|montage|passe\w*|change\w*)\b/;
    // « pneus hiver démontés » sans autre montage dit : ce sont les pneus été qui roulent désormais.
    const demonte = saison && !MONTE.test(plat(texte)) && /\bdemont\w*/.test(plat(texte));
    if (saison && cible && (MONTE.test(plat(texte)) || demonte) && !/\?|\b(a (?:faire|monter|mettre|changer|demonter)|faut|faudra|prevoir|bientot|demain|rdv|rendez)\b/.test(plat(texte))) {
      const hiver = demonte ? saison[1] === 'ete' : saison[1] !== 'ete';
      // « pneus été montés le 05/04/2026 », noté en novembre : la saison suivante part du montage dit, pas d'aujourd'hui.
      // Déjà passée (le 1er novembre 2026 est derrière nous) : c'est maintenant, pas dans un an.
      const monteLe = dateMesureDite(texte, aujourdhui);
      const ref = monteLe && monteLe.date <= aujourdhui ? monteLe.date : aujourdhui;
      const an = Number(ref.slice(0, 4));
      // « on remet les été mi-avril » : le moment dit pour le prochain changement remplace le 1er du mois.
      const ditPour = /\b(?:remet\w*|remont\w*|repass\w*|rechang\w*|remettre|change\w*|mett\w*)\b[^.;]*?\b(debut|mi|fin|en|courant|vers) ?-?(?:le mois d |le mois de )?(mars|avril|mai|octobre|novembre|decembre)\b/.exec(plat(texte).replace(/^[^.;]*\b(?:montee?s?|monte|demontee?s?)\b[^.;]*/, ''));
      const moisDit = ditPour ? String(['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'].indexOf(ditPour[2]!) + 1).padStart(2, '0') : null;
      const jourDit = ditPour ? ({ mi: '15', fin: '25' } as Record<string, string>)[ditPour[1]!] ?? '01' : '01';
      const mdFin = hiver ? (moisDit && ['03', '04', '05'].includes(moisDit) ? `${moisDit}-${jourDit}` : '04-01') : (moisDit && ['10', '11', '12'].includes(moisDit) ? `${moisDit}-${jourDit}` : '11-01');
      const suivante = ref.slice(5) < mdFin ? `${an}-${mdFin}` : `${an + 1}-${mdFin}`;
      const date = suivante < aujourdhui ? aujourdhui : suivante;
      const r = this.cockpit.noter(texte, cible, true);
      const rappel = hiver ? 'Remettre les pneus été' : 'Remonter les pneus hiver';
      // Dit deux fois (« pneus hiver montés », puis « changé les pneus hiver ») : un seul rappel.
      const dejaLa = vuePenseBetes(this.cockpit.etat(), cible, aujourdhui).some((p) => !p.fait && p.texte === rappel && p.date === date);
      const lots = [r.lotId, ...(dejaLa ? [] : [this.noterPenseBete(cible, rappel, date, '')])].filter(Boolean) as string[];
      // Le changement qui vient d'être fait était rappelé : ce rappel est fait.
      const fait = hiver ? 'Remonter les pneus hiver' : 'Remettre les pneus été';
      for (const p of vuePenseBetes(this.cockpit.etat(), cible, aujourdhui).filter((x) => !x.fait && x.texte === fait)) { try { this.cockpit.marquerPenseBeteFait(cible, p.id); } catch { /* déjà fermé */ } }
      return { ...r, lots, explication: `Ajouté à vos notes${dejaLa ? `. Le rappel « ${rappel} » du ${date.split('-').reverse().join('/')} est déjà prévu.` : `, avec un rappel « ${rappel} » le ${date.split('-').reverse().join('/')}.`}` };
    }
    // « contre-visite à refaire avant le 12 décembre » alors que le dernier contrôle, récent, est noté sans contre-visite :
    // c'est ce contrôle qui en demande une. La question est posée ; sans elle, la carte resterait au vert.
    if (!lue && cible && /\bcontre[- ]?visite\b/.test(plat(texte)) && /\b(a (?:re)?faire|a (?:re)?passer|a prendre|avant le|au plus tard|jusqu)\b/.test(plat(texte)) && !/\?/.test(texte)) {
      const ct = vueDernierCt(etat, cible);
      const delai = this.pack.regles.contre_visite?.delaiMois ?? 2;
      if (ct && !ct.estContreVisite && !/^defavorable/.test(ct.resultat ?? '') && ct.dateControlePeriodique <= aujourdhui && ajouterMois(ct.dateControlePeriodique, delai) >= aujourdhui) {
        const r = this.cockpit.noter(texte, vehiculeId, true);
        const jourFr = (d: string) => d.split('-').reverse().join('/');
        const question = `Votre contrôle technique du ${jourFr(ct.dateControlePeriodique)} demande une contre-visite, à passer au plus tard le ${jourFr(ajouterMois(ct.dateControlePeriodique, delai))} : l’enregistrer ?`;
        return { ...r, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: 'ct-defavorable', date: ct.dateControlePeriodique, km: '', ou: 'tous' }] } };
      }
    }
    // « contre visite ok ce matin » : une contre-visite passée, pas un rendez-vous pour aujourd'hui.
    const rdv = !lue && cible && (texte.trim().length <= 140 || /\battendue?s? le\b/.test(plat(texte))) && !contreVisiteDite(texte, aujourdhui) ? rendezVous(texte, aujourdhui, this.cockpit.heure()) : null;
    if (rdv && cible) {
      const lotId = this.noterPenseBete(cible, texte, rdv.date, '');
      const jour = rdv.date === aujourdhui ? 'aujourd’hui' : `pour ${jourSemaine(rdv.date)}`;
      const heure = rdv.heure ? ` à ${heureFr(rdv.heure)}` : '';
      const explication = rdv.debutDeSemaine ? `Noté, avec un rappel lundi ${rdv.date.split('-').reverse().join('/')}, au début de la semaine : le jour n’est pas dit.` : `Noté, avec un rappel ${jour}${heure}.`;
      return { documentId: '', lotId, lots: [lotId], doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cible, explication, contradictions: [], nbAppliques: 1, nbProposes: 0 };
    }
    // « contre-visite ok le 5 novembre », « ct fait le 20/10, contre-visite le 5/11 » : la contre-visite lève les défaillances,
    // la validité part du contrôle initial. « ct le 20 octobre avec contre-visite » : contrôle défavorable, la question est posée.
    const cv = !lue && cible ? contreVisiteDite(texte, aujourdhui) : null;
    // « ct refusé hier pour les pneus », « contrôle technique défavorable le 3 mars » : un contrôle avec contre-visite à passer. Proposé, jamais appliqué seul.
    const pRefus = plat(texte).replace(/[’']/g, ' ');
    const refusDit = !cv && !lue && cible && texte.length <= 120 && !/\d ?mm\b/.test(pRefus) && /\b(?:ct|controle technique|controle tech)\b/.test(pRefus) && (/\b(?:refuse|defavorable|recale|rate|contre ?visite a (?:faire|passer))e?s?\b/.test(pRefus) || (/\b(?:fait|passe)e?\b/.test(pRefus) && /\bcontre ?visite\b/.test(pRefus) && !/\bcontre ?visite\s+(?:ok|faite?|passee?|validee?|bonne|reussie)\b/.test(pRefus))) && !/\?/.test(texte) ? (dateMesureDite(texte, aujourdhui) ?? (/\b(?:ajd|aujourd hui|auj|ce matin|cet apres midi)\b/.test(pRefus) ? { date: aujourdhui, approx: false } : /\bhier\b/.test(pRefus) ? { date: new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10), approx: false } : null)) : null;
    if (refusDit && !refusDit.approx && refusDit.date <= aujourdhui && cible) {
      const r = this.cockpit.noter(texte, vehiculeId, true);
      const jf = (d: string) => d.split('-').reverse().join('/');
      const limite = ajouterMois(refusDit.date, this.pack.regles.contre_visite?.delaiMois ?? 2);
      const question = `Contrôle technique du ${jf(refusDit.date)} avec contre-visite à passer au plus tard le ${jf(limite)} : l’enregistrer ?`;
      return { ...r, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: 'ct-defavorable', date: refusDit.date, km: '', ou: 'tous' }] } };
    }
    if (cv && cible) {
      const jourFr = (d: string) => d.split('-').reverse().join('/');
      if (!cv.contreVisite) {
        const r = this.cockpit.noter(texte, vehiculeId, true);
        const limite = ajouterMois(cv.controle!, this.pack.regles.contre_visite?.delaiMois ?? 2);
        const question = `Contrôle technique du ${jourFr(cv.controle!)} avec contre-visite à passer au plus tard le ${jourFr(limite)} : l’enregistrer ?`;
        return { ...r, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: 'ct-defavorable', date: cv.controle!, km: '', ou: 'tous' }] } };
      }
      const lots: string[] = [];
      if (cv.controle && !this.controleAvant(cible, cv.contreVisite)) lots.push(this.declarerEntretien(cible, { type: 'ct-defavorable', date: cv.controle }));
      const initial = this.controleAvant(cible, cv.contreVisite);
      if (initial) {
        lots.push(this.declarerEntretien(cible, { type: 'ct-contre-visite', date: cv.contreVisite }));
        // « contre-visite faite, feu stop changé 15 € chez Norauto » : le reste de la note n'est pas jeté.
        // La note qui la préparait (« feu stop à changer pour la contre-visite avant le 2 déc. ») a rempli son rôle : marquée faite, son rappel se retire.
        const preparees = vuePenseBetes(this.cockpit.etat(), cible, aujourdhui).filter((p) => p.origine === 'note' && !p.fait && !!p.date && /\bcontre ?visite\b/.test(plat(p.texte).replace(/-/g, ' ')));
        for (const p of preparees) { try { this.cockpit.marquerPenseBeteFait(cible, p.id); } catch { /* déjà fermée */ } }
        const gardeCv = texte.trim().length > 45 || /\d ?(?:€|eur\b|euros?\b)/i.test(texte);
        if (gardeCv) this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
        const ligne = this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === 'ct');
        return { documentId: '', lotId: lots[0]!, lots, doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cible, explication: `Contre-visite ${cv.auMois ? `de ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][Number(cv.contreVisite.slice(5, 7)) - 1]} ${cv.contreVisite.slice(0, 4)}` : `du ${jourFr(cv.contreVisite)}`} notée. La validité part du contrôle du ${jourFr(initial)}${ligne ? ` : ${ligne.quand.toLowerCase().replace(/^jusqu’au/, 'jusqu’au')}` : ''}.${preparees.length ? ` ${preparees.length > 1 ? 'Vos notes sur la contre-visite sont marquées faites' : `La note « ${preparees[0]!.texte.length > 50 ? `${preparees[0]!.texte.slice(0, 50)}…` : preparees[0]!.texte} » est marquée faite`}.` : ''}${gardeCv ? ' Votre texte est gardé dans vos notes.' : ''}`, contradictions: [], nbAppliques: lots.length, nbProposes: 0 };
      }
      return { ...this.cockpit.noter(texte, vehiculeId, true), explication: 'Ajouté à vos notes. Pour la contre-visite, il faut aussi la date du contrôle d’origine (« ct passé le 20 octobre ») : c’est elle qui compte pour la validité.' };
    }
    if (!lue && cible && rendezVousPasse(texte, aujourdhui)) {
      return { ...this.cockpit.noter(texte, vehiculeId, true), explication: 'Ajouté à vos notes. Cette date est déjà passée : aucun rappel n’est créé. Pour une date de l’an prochain, ajoutez l’année.' };
    }
    // « rdv garage annulé » : le rappel de ce rendez-vous se retire, s'il n'y en a qu'un ; sinon on dit où le retirer.
    if (!lue && cible && /\b(rdv|rendez[- ]vous)\b.*\b(annule|reporte|decommande)/.test(plat(texte))) {
      const rdvs = vuePenseBetes(etat, cible, aujourdhui).filter((p) => p.origine === 'note' && !p.fait && p.date && p.date >= aujourdhui && /\b(rdv|rendez[- ]vous|prevue?s?|reservee?s?)\b/.test(plat(p.texte)));
      const mots = (x: string) => plat(x).split(/[^a-z]+/).filter((m) => m.length >= 4 && !/^(rendez|vous|annule\w*|reporte\w*|decommande\w*)$/.test(m));
      const vises = rdvs.filter((p) => mots(texte).every((m) => mots(p.texte).includes(m)));
      const r = this.cockpit.noter(texte, vehiculeId, true);
      if (vises.length === 1) {
        this.cockpit.annulerLot(vises[0]!.lotId);
        return { ...r, explication: `Ajouté à vos notes. Le rappel du ${vises[0]!.date!.split('-').reverse().join('/')} est retiré.` };
      }
      if (rdvs.length) return { ...r, explication: 'Ajouté à vos notes. Pour retirer le rappel de ce rendez-vous, touchez-le dans vos notes.' };
      return r;
    }
    const refus = !lue && cible ? dateRefusee(texte, aujourdhui) : null;
    if (refus) {
      return { ...this.cockpit.noter(texte, vehiculeId, true), explication: refus === 'future' ? 'Ajouté à vos notes. La date est dans le futur : aucun rappel n’est modifié. Redites-le une fois que c’est fait.' : 'Ajouté à vos notes. Cette date n’existe pas : aucun rappel n’est modifié. Vérifiez le jour et le mois.' };
    }
    // « Vidange faite » sur une voiture électrique : pas de rappel à mettre à jour, la phrase reste une simple note.
    const jourFr = (d: string) => d.split('-').reverse().join('/');
    const NOMS = { vidange: 'Vidange', ct: 'Contrôle technique', plaquettes: 'Plaquettes de frein', pneus: 'Pneus', 'ct-validite': 'Contrôle technique' } as const;
    // Ce que la note dit est déjà connu, aussi bien ou mieux (même jour, ou date exacte déjà donnée là où la note dit « il y a 4 mois ») :
    // rien n'est redemandé ni doublé, et une réponse précise n'est jamais remplacée par un à-peu-près.
    const dejaNote = (e0: PhraseEntretien): string | null => {
      // Sans date dite, la proposition serait « aujourd'hui » : une vidange déjà notée aujourd'hui n'est pas redemandée (ni doublée d'un « oui »).
      const e = !e0.date && e0.type === 'vidange' ? { ...e0, date: aujourdhui } : e0;
      if (!cible || !e.date || e.type === 'ct-validite') return null;
      const motif = { vidange: /vidange/i, plaquettes: /plaquette/i, pneus: /pneu/i, ct: /^$/ }[e.type];
      const lieu = (t: string) => e.ou === 'tous' || !/avant|arri[èe]re/i.test(t) || (e.ou === 'avant' ? /avant/i.test(t) : /arri[èe]re/i.test(t));
      const dates = [...etat.assertions.values()].filter((a) => a.vehiculeId === cible && estActive(etat, a) && a.dateEffet && (e.type === 'ct' ? a.predicat === 'ct.date' : a.predicat === 'operation.realisee' && motif.test(texteValeur(a)) && lieu(texteValeur(a)))).map((a) => a.dateEffet!).sort();
      const derniere = dates.at(-1);
      if (!derniere) return null;
      // Une date limite indiquée depuis prime sur ce contrôle : le redire n’est pas « déjà à jour », c’est une correction.
      if (e.type === 'ct') {
        const connus = [...etat.assertions.values()].filter((a) => a.vehiculeId === cible && estActive(etat, a) && a.predicat === 'ct.date' && a.dateEffet === derniere);
        const ctConnu = connus.map((a) => a.enregistreeLe).sort().at(-1) ?? '';
        const lotsCt = new Set(connus.map((a) => a.lotId));
        if ([...etat.assertions.values()].some((a) => a.vehiculeId === cible && estActive(etat, a) && a.predicat === 'ct.date_validite' && !lotsCt.has(a.lotId) && a.enregistreeLe >= ctConnu)) return null;
      }
      const ecart = Math.abs(Date.parse(derniere) - Date.parse(e.date)) / 86_400_000;
      // Connue « vers mai », la note dit « en juin » : deux à-peu-près d'un mois différent, c'est une correction, pas « déjà à jour ».
      const connueAuMois = [...etat.assertions.values()].some((a) => a.vehiculeId === cible && a.dateEffet === derniere && estActive(etat, a) && estApprox(etat, a.lotId));
      if (e.approx && connueAuMois && derniere.slice(0, 7) !== e.date.slice(0, 7) && /\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b/.test(plat(texte))) return null;
      // Une vidange plus ancienne déjà notée ce jour-là (le carnet ressaisi par une note) : déjà connue, pas doublée.
      if (!e.approx && dates.includes(e.date)) return e.date;
      return derniere === e.date || (e.approx && (derniere >= e.date || ecart <= 45)) ? derniere : null;
    };
    const connus = lue ? lue.entretiens.map((e) => [e, dejaNote(e)] as const).filter(([, d]) => d) : [];
    if (lue && connus.length === lue.entretiens.length) {
      // Connue « à peu près » (« il y a 6 mois ») : elle se redit au mois, jamais à un jour qu'on n'a pas donné.
      const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
      const auMoisConnu = (d: string) => [...etat.assertions.values()].some((a) => a.vehiculeId === cible && a.dateEffet === d && estActive(etat, a) && estApprox(etat, a.lotId));
      const dire = connus.map(([e, d]) => `${NOMS[e.type].toLowerCase()} ${auMoisConnu(d!) ? `vers ${MOIS_DITS[Number(d!.slice(5, 7)) - 1]} ${d!.slice(0, 4)}` : `au ${jourFr(d!)}`}`).join(', ');
      return { ...this.cockpit.noter(texte, vehiculeId, true), explication: `Ajouté à vos notes. Vos rappels sont déjà à jour : ${dire}.${revisionDite(texte)}` };
    }
    const aGarder = lue ? { ...lue, entretiens: lue.entretiens.filter((e) => !dejaNote(e)) } : null;
    const phrases = aGarder && !(aGarder.entretiens.some((e) => e.type === 'vidange') && this.entretien(cible!).electrique) ? aGarder : null;
    // Un contrôle technique déjà noté à une autre date, à moins d'un an : lequel est le bon ? La question est posée, rien n'est remplacé d'office.
    const autreCt = phrases && cible ? phrases.entretiens.filter((e) => e.type === 'ct' && e.date).map((e) => {
      const connu = [...etat.assertions.values()].filter((a) => a.vehiculeId === cible && estActive(etat, a) && a.predicat === 'ct.date' && a.dateEffet && a.dateEffet !== e.date && Math.abs(Date.parse(a.dateEffet) - Date.parse(e.date!)) <= 400 * 86_400_000).map((a) => a.dateEffet!).sort().at(-1);
      return connu ? { e, connu } : null;
    }).find(Boolean) : null;
    if (autreCt && phrases && phrases.entretiens.length === 1) {
      const r = this.cockpit.noter(texte, vehiculeId, true);
      // Moins de deux mois après un contrôle défavorable : c'est sa contre-visite, et la question le dit (un oui l'enregistre comme telle).
      const dernierCt = vueDernierCt(etat, cible!);
      if (dernierCt && /^defavorable/.test(dernierCt.resultat ?? '') && !dernierCt.estContreVisite && this.controleAvant(cible!, autreCt.e.date!) === dernierCt.dateControlePeriodique) {
        const question = `Vous aviez noté un contrôle défavorable le ${jourFr(dernierCt.dateControlePeriodique)}. Le ${jourFr(autreCt.e.date!)}, est-ce sa contre-visite ?`;
        return { ...r, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: 'ct-contre-visite', date: autreCt.e.date!, km: '', ou: 'tous' }] } };
      }
      // « ct ok le 12/09 » sans l'année, un contrôle connu le 12/09 de l'an passé : c'est sans doute lui, puisqu'un contrôle se passe tous les deux ans.
      // Plusieurs mois après le contrôle connu, la nouvelle date n'en est pas la correction : on demande s'il y en a eu un autre, l'ancien reste.
      const nouveau = autreCt.connu < autreCt.e.date! && Date.parse(autreCt.e.date!) - Date.parse(autreCt.connu) > 120 * 86_400_000
        ? `Vous aviez déjà noté un contrôle technique le ${jourFr(autreCt.connu)}. En noter un nouveau le ${jourFr(autreCt.e.date!)} ?`
        : null;
      const question = nouveau ?? `Vous aviez noté un contrôle technique le ${jourFr(autreCt.connu)}. Le remplacer par le ${jourFr(autreCt.e.date!)} ?`;
      return { ...r, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: 'ct', date: autreCt.e.date!, km: '', ou: 'tous', ...(nouveau ? {} : { remplace: true }) }] } };
    }
    // « ct valable jusqu’au 4/11/2027 » alors qu’un contrôle connu dit autre chose : la question est posée, rien n’est écrasé en silence.
    const validiteDite = phrases && cible && phrases.entretiens.length === 1 && phrases.entretiens[0]!.type === 'ct-validite' ? phrases.entretiens[0]!.date! : null;
    const echeanceCt = validiteDite ? vueDernierCt(etat, cible!) : null;
    if (validiteDite && echeanceCt) {
      const connue = echeanceCt.dateValidite ?? new Date(Date.parse(`${ajouterMois(echeanceCt.dateControlePeriodique, 24)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      if (Math.abs(Date.parse(connue) - Date.parse(validiteDite)) > 31 * 86_400_000) {
        const r = this.cockpit.noter(texte, vehiculeId, true);
        const question = `D’après votre contrôle du ${jourFr(echeanceCt.dateControlePeriodique)}, il est valable jusqu’au ${jourFr(connue)}. Remplacer par le ${jourFr(validiteDite)} ?`;
        return { ...r, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: 'ct-validite', date: validiteDite, km: '', ou: 'tous' }] } };
      }
    }
    if (phrases && cible && !phrases.doute && phrases.entretiens.every((e) => e.date)) {
      // Tout est dit sans ambiguïté : appliqué d'un bloc (si l'un est refusé, rien n'est gardé), et annulable.
      const lots: string[] = [];
      const dejaLa = new Set(this.cockpit.etat().lots.keys());
      try {
        // « plaquettes changées » sans dire où : rien n'est inventé dans l'historique (ni avant, ni arrière), le rappel vaut pour les deux.
        for (const e of phrases.entretiens) lots.push(this.declarerEntretien(cible, { type: e.type, date: e.date, km: e.km, ou: e.ou === 'tous' && (e.type === 'plaquettes' || e.type === 'pneus') ? 'inconnu' : e.ou }));
      } catch (err) {
        // Seulement ce que cette note a créé : une saisie identique plus ancienne, rendue telle quelle, reste en place.
        for (const l of lots) if (!dejaLa.has(l)) this.cockpit.annulerLot(l);
        throw err;
      }
      // Le prix dit avec l'entretien (« vidange faite hier 189 € ») est gardé comme dépense, annulable avec le reste ;
      // une mesure dite dans la même révision (« pneus avant à 3 mm ») aussi.
      const mesureDite = /\b(pneus?|plaquettes?|freins?)\b[^.;]*?\d(?:[.,]\d+)? ?mm\b/i.test(texte);
      if (/\d ?(?:€|eur\b|euros?\b)|\b\d{2,4} ?e\b/i.test(texte) || mesureDite) {
        const d = this.cockpit.noter(texte, cible, true);
        if (d.lotId && d.type === 'texte_libre' && this.cockpit.etat().lots.get(d.lotId) && [...this.cockpit.etat().assertions.values()].some((a) => a.lotId === d.lotId && (a.predicat === 'cout.depense' || a.predicat === 'pneu.mesure' || a.predicat === 'frein.mesure'))) lots.push(d.lotId);
        else if (d.lotId) this.cockpit.annulerLot(d.lotId);
      }
      const lignes = this.tableauDeBord(cible).essentiel?.lignes ?? [];
      const explication = phrases.entretiens.map((e) => {
        const suite = lignes.find((l) => l.cle === (e.type === 'ct-validite' ? 'ct' : e.type));
        // « Plaquettes avant changées hier » : l'essieu et le jour sont redits comme ils ont été dits (« hier », « le 16 novembre »).
        const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
        const hier = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
        const jourDit = (d: string) => (d === aujourdhui ? 'aujourd’hui' : d === hier ? 'hier' : `le ${Number(d.slice(8, 10)) === 1 ? '1er' : Number(d.slice(8, 10))} ${MOIS_L[Number(d.slice(5, 7)) - 1]}${d.slice(0, 4) === aujourdhui.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`}`);
        const essieu = (e.type === 'plaquettes' || e.type === 'pneus') && (e.ou === 'avant' || e.ou === 'arriere') ? e.ou : null;
        const nom = essieu ? `${e.type === 'pneus' ? 'Pneus' : 'Plaquettes'} ${essieu === 'avant' ? 'avant' : 'arrière'}` : NOMS[e.type];
        const fait = e.type === 'ct-validite' ? `${NOMS[e.type]} : valable jusqu’au ${jourFr(e.date!)}.` : `${nom} : c’est noté, ${jourDit(e.date!)}.`;
        // L'autre essieu reste à changer : on le dit, sinon on croit que la note n'a servi à rien.
        const autreReste = essieu && suite && /^À changer/.test(suite.quand) && new RegExp(`^${essieu === 'avant' ? 'arri' : 'avant'}`).test(suite.aChangerDit ?? '');
        if (autreReste) return `${fait} L’${essieu === 'avant' ? 'arrière' : 'avant'} reste ${suite!.quand.charAt(0).toLowerCase()}${suite!.quand.slice(1)}.`;
        return `${fait}${suite && e.type !== 'ct-validite' ? ` ${suite.quand}${suite.restant ? ` (${suite.restant})` : ''}.` : ''}`;
      }).join(' ');
      const mesures = [...this.cockpit.etat().assertions.values()].filter((a) => lots.includes(a.lotId) && (a.predicat === 'pneu.mesure' || a.predicat === 'frein.mesure'));
      const ditMesures = mesures.map((a) => { const v = a.valeur as { valeur?: number }; return `${a.predicat === 'pneu.mesure' ? 'Pneus' : 'Plaquettes de frein'} : ${typeof v.valeur === 'number' ? v.valeur.toLocaleString('fr-FR') : '?'} mm mesurés.`; }).join(' ');
      // « vidange faite, il a dit plaquettes ok » : le contrôle dit bon compte aussi, comme dans une note sans entretien.
      const bons = phrases.entretiens.some((e) => e.type === 'plaquettes' || e.type === 'pneus') ? [] : this.noterControlesBons(cible, texte, mesures, aujourdhui);
      // Une note qui dit plus que l'entretien (prix, garage, conseil) : le texte reste lisible dans vos notes, au lieu d'être jeté sans le dire.
      const garde = texte.trim().length > 60 || /\b(dit|conseill\w*|norauto|midas|speedy|feu vert|point s|euromaster|filtres?|huile)\b|\b\d{1,2} ?w ?\d{2}\b|\d ?(?:€|eur\b|euros?\b)|\b\d{2,4} ?e\b/i.test(plat(texte));
      if (garde) this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
      return { documentId: '', lotId: lots[0]!, lots, doublon: false, type: 'texte_libre', etat: 'applique', vehiculeId: cible, explication: [explication, ditMesures, ...bons, ...(garde ? ['Votre texte est gardé dans vos notes.'] : [])].filter(Boolean).join(' '), contradictions: [], nbAppliques: lots.length, nbProposes: 0 };
    }
    const r = this.cockpit.noter(texte, vehiculeId, !!phrases);
    // Dit en clair plutôt que de laisser croire à un rappel mis à jour.
    if (lue && !phrases) return { ...r, explication: 'Ajouté à vos notes. Une voiture électrique n’a pas de vidange : aucun rappel n’est modifié.' };
    // « le garagiste dit plaquettes à 3 mm » : une mesure rangée sur la fiche ; on dit laquelle et ce qu'elle change, pas seulement « ajouté ».
    if (!phrases && cible && r.etat === 'applique' && r.lotId) {
      const mesure = [...this.cockpit.etat().assertions.values()].find((a) => a.lotId === r.lotId && (a.predicat === 'frein.mesure' || a.predicat === 'pneu.mesure'));
      if (mesure) {
        const pneu = mesure.predicat === 'pneu.mesure';
        // « 3mm jcrois », « peut-être 3 mm » : une mesure dont on n'est pas sûr ne devient pas un fait daté (elle déclencherait un « à changer »).
        // La note reste, et la mesure est proposée : un oui l'enregistre.
        const vDoute = mesure.valeur as { valeur?: number; position?: string; essieu?: string };
        // « est-ce que je dois changer les pneus à 3 mm ? », « le garage veut changer les plaquettes à 5 mm c'est normal ? » :
        // une question, pas une mesure. On y répond (obligatoire ou conseillé), rien n'est enregistré.
        if (/\?|\best[- ]ce\b|\bc ?est normal\b/.test(plat(texte)) && /\b(dois|doit|faut|faudrait|normal|obligatoire|oblige|necessaire|vraiment)\b/.test(plat(texte)) && typeof vDoute.valeur === 'number') {
          this.cockpit.annulerLot(r.lotId);
          const lotNote = this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
          const v = vDoute.valeur;
          const mmQ = `${v.toLocaleString('fr-FR')} mm`;
          const reponse = pneu
            ? (v < 1.6 ? `À ${mmQ}, c’est sous le minimum légal de 1,6 mm : le changement est obligatoire.` : `Le minimum légal est de 1,6 mm. À ${mmQ}, le changement est ${v <= 3 ? 'conseillé (l’adhérence baisse sous la pluie), pas obligatoire' : 'inutile pour l’instant'}.`)
            : (v <= 2 ? `À ${mmQ}, les plaquettes sont presque au métal : le changement est nécessaire.` : `Les plaquettes se changent en général vers 3 mm. À ${mmQ}, ${v > 3 ? 'rien ne presse : demandez à voir la mesure' : 'le changement est conseillé'}.`);
          return { ...r, lotId: lotNote, lots: [lotNote], nbAppliques: 1, nbProposes: 0, explication: `Ajouté à vos notes. ${reponse} Rien n’est enregistré comme mesure.` };
        }
        if (/\?|\b(j ?crois|je crois|je pense|j ?pense|il me semble|me semble|peut[- ]etre|ptet|ptetre|jsp|j ?sais pas|je sais plus|pas sur|pas sure|a peu pres|environ|apparemment|parait il|il parait)\b/.test(plat(texte)) && typeof vDoute.valeur === 'number') {
          this.cockpit.annulerLot(r.lotId);
          // Gardée comme note seule : relue comme un document, elle redonnerait la mesure.
          const lotNote = this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
          const note = { ...r, lotId: lotNote, lots: [lotNote], nbAppliques: 1, nbProposes: 0 };
          const ou = String(vDoute.position ?? vDoute.essieu ?? '').split('_')[0] || 'inconnu';
          const mmFr = `${vDoute.valeur.toLocaleString('fr-FR')} mm`;
          const lieu = ou === 'avant' ? ' à l’avant' : ou === 'arriere' ? ' à l’arrière' : '';
          // « plaquettes avant 3 mm jcrois, arrière ok » : l'autre essieu jugé bon est proposé avec la mesure, au lieu d'être oublié.
          const autre = ou === 'avant' ? 'arriere' : ou === 'arriere' ? 'avant' : null;
          const autreBon = autre && new RegExp(`(?:^|[,;.]|\\bet)\\s*(?:l )?(?:${autre === 'arriere' ? 'ar|arr|arriere' : 'av|avant'})\\b[^,.;?]{0,12}\\b(?:ok|bon(?:ne)?s?|ras|nickel|impec\\w*)\\b`).test(plat(texte).replace(/[’']/g, ' '));
          const question = `${pneu ? 'Pneus' : 'Plaquettes de frein'}${lieu} : enregistrer ${mmFr} comme mesure d’aujourd’hui${autreBon ? `, et l’${autre === 'arriere' ? 'arrière' : 'avant'} ${pneu ? 'vu bon' : 'vues bonnes'}` : ''} ? Faites-les mesurer si vous n’êtes pas sûr.`;
          return { ...note, explication: `Ajouté à vos notes. ${question}`, proposition: { question, entretiens: [{ type: pneu ? 'pneus-mesure' : 'plaquettes-mesure', date: aujourdhui, km: '', ou: ou === 'tous' ? 'inconnu' : ou, mm: String(vDoute.valeur).replace('.', ',') }, ...(autreBon ? [{ type: pneu ? 'pneus-ok' : 'plaquettes-ok', date: aujourdhui, km: '', ou: autre! }] : [])] } };
        }
        // « garage en mars : arrière 5 mm » : la mesure date de mars, pas d'aujourd'hui. Elle est reprise à sa date, sans écraser une mesure plus récente.
        const ditLe = mesure.dateEffet === aujourdhui ? dateMesureDite(texte, aujourdhui) : null;
        const v0 = mesure.valeur as { valeur?: number; position?: string; essieu?: string };
        if (ditLe && typeof v0.valeur === 'number' && (mesure.valeur as { unite?: string }).unite === 'mm' && (pneu || (mesure.valeur as { element?: string }).element === 'plaquettes')) {
          // Toutes les mesures de la note (« AR 6 mm, AV 4,5 »), pas seulement la première ; pneus et plaquettes dits ensemble
          // (« pneus AR 3mm, plaquettes AR 5mm ») gardent chacun la leur.
          const estMm = (a: { predicat: string; valeur: unknown }) => (a.valeur as { unite?: string }).unite === 'mm' && typeof (a.valeur as { valeur?: number }).valeur === 'number' && (a.predicat === 'pneu.mesure' || (a.predicat === 'frein.mesure' && (a.valeur as { element?: string }).element === 'plaquettes'));
          const toutesNote = [...this.cockpit.etat().assertions.values()].filter((a) => a.lotId === r.lotId && estMm(a));
          this.cockpit.annulerLot(r.lotId);
          // La note elle-même reste lisible dans vos notes (« à refaire avant l'été »), sans redonner les mesures.
          const lotNote = this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
          const lotsMesures: string[] = [];
          for (const a of toutesNote) {
            const va = a.valeur as { valeur: number; position?: string; essieu?: string };
            const oa = String(va.position ?? va.essieu ?? '').split('_')[0] || 'inconnu';
            lotsMesures.push(this.declarerEntretien(cible, { type: a.predicat === 'pneu.mesure' ? 'pneus-mesure' : 'plaquettes-mesure', date: ditLe.date, mm: String(va.valeur).replace('.', ','), ou: oa === 'tous' ? 'inconnu' : oa }));
          }
          const quandDit = ditLe.approx ? `en ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][Number(ditLe.date.slice(5, 7)) - 1]} ${ditLe.date.slice(0, 4)}` : `le ${jourFr(ditLe.date)}`;
          const dits = (['pneu.mesure', 'frein.mesure'] as const).flatMap((pr) => {
            const de = toutesNote.filter((a) => a.predicat === pr);
            if (!de.length) return [];
            const l2 = this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === (pr === 'pneu.mesure' ? 'pneus' : 'plaquettes'));
            return [`${pr === 'pneu.mesure' ? 'Pneus' : 'Plaquettes de frein'} : ${ditesMm(de)}, mesuré${de.length > 1 ? 's' : ''} ${quandDit}.${l2 ? ` ${l2.quand}.` : ''}`];
          });
          return { ...r, lotId: lotsMesures[0] ?? lotNote, lots: [...lotsMesures, lotNote], nbAppliques: lotsMesures.length + 1, explication: dits.join(' ') };
        }
        // Pneus et plaquettes dits dans la même note : chacun est redit, aucune mesure ne passe sous silence.
        const dits = (['pneu.mesure', 'frein.mesure'] as const).flatMap((pr) => {
          const de = [...this.cockpit.etat().assertions.values()].filter((a) => a.lotId === r.lotId && a.predicat === pr && (a.valeur as { unite?: string }).unite === 'mm' && typeof (a.valeur as { valeur?: number }).valeur === 'number');
          if (!de.length && pr !== mesure.predicat) return [];
          const ligne = this.tableauDeBord(cible).essentiel?.lignes.find((l) => l.cle === (pr === 'pneu.mesure' ? 'pneus' : 'plaquettes'));
          const quand = de[0]?.dateEffet ?? mesure.dateEffet;
          return [`${pr === 'pneu.mesure' ? 'Pneus' : 'Plaquettes de frein'} : ${de.length ? ditesMm(de) : 'mesure'} noté${de.length ? '' : 'e'}${quand ? ` au ${jourFr(quand)}` : ''}.${ligne ? ` ${ligne.quand}.` : ''}`];
        });
        const bons = this.noterControlesBons(cible, texte, [...this.cockpit.etat().assertions.values()].filter((a) => a.lotId === r.lotId), aujourdhui);
        // « le garagiste dit… » : la phrase entière reste lisible dans vos notes, pas seulement les mesures qu'on en a tirées.
        // « à revoir dans 5000 km » : le conseil devient une note qui revient à ce kilométrage-là, compté depuis le compteur du jour.
        const ptD = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const delaiDit = /\b(?:revoir|recontroler|controler|verifier|changer|remesurer|refaire)\b[^.;]{0,20}\bdans\s+(\d{1,2}[\s.\u202f\u00a0]?\d{3})\s*km\b/.exec(ptD);
        const kmJour = vueKilometrage(this.cockpit.etat(), cible, aujourdhui).estimationAujourdhui ?? vueKilometrage(this.cockpit.etat(), cible, aujourdhui).dernier?.km ?? null;
        const kmRevoir = delaiDit && kmJour !== null ? Math.round((kmJour + Number(delaiDit[1]!.replace(/\D/g, ''))) / 100) * 100 : null;
        const garde = kmRevoir !== null || (texte.trim().length > 25 && /\b(garag\w*|mecan\w*|revision|controle|dit|conseill\w*)\b/i.test(texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
        if (garde) this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, kmRevoir);
        // Une longue note dictée d'un bloc : la vidange ou le contrôle technique qu'elle cite ne sont pas lus avec les mesures. On le dit,
        // plutôt que de laisser croire que tout est noté.
        const pt = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const oublies = [...(/\bvidange\b/.test(pt) ? ['la vidange'] : []), ...(/\bct\b|controle technique|contre[- ]?visite/.test(pt) ? ['le contrôle technique'] : [])];
        const oubli = oublies.length ? `${oublies.join(' et ').replace(/^./, (c) => c.toUpperCase())} ${oublies.length > 1 ? 'ne sont pas notés' : 'n’est pas noté' + (oublies[0] === 'la vidange' ? 'e' : '')} : redites-${oublies.length > 1 ? 'les' : oublies[0] === 'la vidange' ? 'la' : 'le'} en une phrase courte, par exemple « ${oublies[0] === 'la vidange' ? 'vidange faite aujourd’hui' : 'ct passé le 25 novembre'} ».` : '';
        return { ...r, explication: [...(mesure.predicat === 'pneu.mesure' ? dits : [...dits].reverse()), ...bons, ...(garde ? [kmRevoir !== null ? `Votre note revient vers ${kmRevoir.toLocaleString('fr-FR')} km.` : 'Votre texte est gardé dans vos notes.'] : []), ...(oubli ? [oubli] : [])].join(' ') };
      }
    }
    // SMS du garage collé tel quel (« votre véhicule est prêt. Révision effectuée, plaquettes AV remplacées ») : c'est fait aujourd'hui.
    // Proposé d'un toucher, jamais appliqué seul, et le texte reste dans les notes (garage, montant).
    const pSms = plat(texte);
    if (phrases && cible && !phrases.entretiens.some((e) => e.date) && /\b(?:est|sera) (?:prete?|disponible)\b|\bpeut etre recupere/.test(pSms) && !/\b(?:a faire|a prevoir|devis|rdv|rendez)\b/.test(pSms)) {
      const entretiens = phrases.entretiens.filter((e) => e.type === 'vidange' || e.type === 'plaquettes' || e.type === 'pneus')
        .filter((e) => !(e.type === 'vidange' && this.entretien(cible).electrique))
        .map((e) => ({ type: e.type, date: aujourdhui, km: e.km ?? '', ou: e.ou === 'tous' && (e.type === 'plaquettes' || e.type === 'pneus') ? 'inconnu' : e.ou }));
      if (entretiens.length) {
        if (r.etat === 'applique' && !vuePenseBetes(this.cockpit.etat(), cible, aujourdhui).some((x) => x.texte === texte.replace(/\s+/g, ' ').trim())) this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
        const noms = entretiens.map((e) => (e.type === 'vidange' ? 'la vidange' : `${e.type === 'pneus' ? 'les pneus' : 'les plaquettes'}${e.ou === 'avant' ? ' avant' : e.ou === 'arriere' ? ' arrière' : ''}`));
        const question = `Le garage a fini : noter ${noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0]} au ${aujourdhui.split('-').reverse().join('/')} ?`;
        return { ...r, explication: `Votre texte est gardé dans vos notes. ${question}`, proposition: { question, entretiens } };
      }
    }
    // Un kilométrage ancien sans date (« vidange faite vers 150 000 km », compteur à 160 000) : ce n'était pas aujourd'hui, on ne le propose pas.
    const dernierKm = cible ? vueKilometrage(etat, cible, aujourdhui).dernier?.km ?? null : null;
    // Sans date lisible (« vidange faite au printan »), ou pour un contrôle technique dit sans date (« ct ok » : valable, pas « passé aujourd'hui ») : on ne propose pas « aujourd'hui ».
    if (phrases && phrases.entretiens.some((e) => !e.date && (phrases.dateIllisible || e.type === 'ct'))) {
      const ct = phrases.entretiens.some((e) => e.type === 'ct');
      return { ...r, explication: ct && phrases.entretiens.length === 1 ? 'Ajouté à vos notes. Pour mettre à jour le rappel, ajoutez la date du contrôle (« ct passé le 3 avril ») ou sa date limite (« ct ok jusqu’au 2 avril 2028 »).' : 'Ajouté à vos notes. Pour mettre à jour le rappel, ajoutez la date, même à peu près (« en mars », « l’an dernier »).' };
    }
    if (phrases && dernierKm !== null && phrases.entretiens.some((e) => !e.date && e.km && Number(e.km) < dernierKm - 500)) {
      return { ...r, explication: 'Ajouté à vos notes. Pour mettre à jour le rappel, ajoutez la date, même à peu près (« en mars », « l’an dernier »).' };
    }
    if (phrases && cible && r.etat === 'applique') {
      // Un point reste flou (date absente ou approximative, « révision », phrase sans verbe) : la question est posée, rien n'est supposé.
      // « en octobre », « juillet 2023 » : un mois nommé sans jour. La date est gardée et redite au mois, jamais comme un jour précis.
      const MOIS_DIT = /\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|janv|fevr?|avr|juil|sept|oct|nov|dec|printemps|ete|automne|hiver)\b/;
      // « il y a un an et demi » ne dit pas le jour non plus : redit et gardé au mois.
      const auMoisDit = (e: PhraseEntretien) => !!e.approx && !!e.date && e.type !== 'ct-validite' && (MOIS_DIT.test(plat(texte)) || /\b(?:il y a|y a|ya|ca fait|voila) (?:environ |a peu pres )?(?:\d{1,3}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|dix-huit) (?:mois|ans?|annees?)\b/.test(plat(texte))) && !/\b\d{1,2}(?:er)? (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b/.test(plat(texte));
      const dire = (e: PhraseEntretien) => {
        // Une date dite au mois (« en octobre ») est redite au mois : le 15 n'a jamais été dit.
        // « en 2023 », « vers 2023 » : l'année seule est redite, jamais un « 1er juillet » que personne n'a dit.
        const anSeul = e.approx && e.date && /\b(?:en|vers|courant) 20\d{2}\b/.test(plat(texte)) && !MOIS_DIT.test(plat(texte)) ? `vers ${e.date.slice(0, 4)}` : null;
        // « 03/2026 » : un mois, redit « vers mars 2026 », pas « vers le 15/03/2026 ».
        const moisChiffre = e.approx && e.date && /(?<![\d/])(?:0?[1-9]|1[0-2])\/20\d{2}\b/.test(plat(texte));
        const quand = anSeul ?? (e.date ? (auMoisDit(e) || moisChiffre ? `vers ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}` : `${e.approx ? 'vers le' : 'le'} ${jourFr(e.date)}`) : 'aujourd’hui');
        // « jusqu’au 12/2027 » : le mois de la vignette, sans jour. Le rappel part dès le 1er.
        if (e.type === 'ct-validite') return e.approx ? `contrôle technique à refaire en ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][Number(e.date!.slice(5, 7)) - 1]} ${e.date!.slice(0, 4)} au plus tard (rappel dès le 1er)` : `contrôle technique à refaire au plus tard le ${jourFr(e.date!)}`;
        const fait = { vidange: 'vidange faite', ct: 'contrôle technique passé', plaquettes: `plaquettes${e.ou === 'tous' ? '' : e.ou === 'avant' ? ' avant' : ' arrière'} changées`, pneus: `pneus${e.ou === 'tous' ? '' : e.ou === 'avant' ? ' avant' : ' arrière'} changés` }[e.type];
        return `${fait} ${quand}${e.km ? ` à ${Number(e.km).toLocaleString('fr-FR')} km` : ''}`;
      };
      const question = phrases.ecartCt && phrases.entretiens.length === 1
        ? `Un contrôle passé le ${jourFr(phrases.entretiens[0]!.date!)} est valable jusqu’au ${jourFr(phrases.ecartCt.attendue)}, pas le ${jourFr(phrases.ecartCt.dite)}. Vérifiez la vignette du pare-brise. Noter le contrôle du ${jourFr(phrases.entretiens[0]!.date!)} ?`
        : `${phrases.avantHier ? '« Avant hier » se lit de deux façons. Si c’était avant-hier, avant et arrière : ' : ''}${phrases.avantHier ? 'mettre' : 'Mettre'} à jour vos rappels : ${phrases.entretiens.map(dire).join(', ')} ?`;
      // Le kilométrage dit ne va pas à cette voiture (« 210 300 km » sur une Clio relevée à 148 500) : le même garde-fou que « Relever le compteur »,
      // et l'autre voiture qu'il ferait penser est nommée. La question reste posée, rien n'est appliqué sans un oui.
      const kmDitNote = Math.max(0, ...phrases.entretiens.map((e) => Number(e.km) || 0));
      const releveCible = vueKilometrage(etat, cible, aujourdhui).dernier;
      const horsRythme = kmDitNote > 0 && releveCible && kmDitNote - releveCible.km > 3000 + 100 * releveCible.ageJours;
      const autreVoiture = horsRythme ? this.vehicules().find((v) => v.id !== cible && (() => { const der = vueKilometrage(etat, v.id, aujourdhui).dernier; return !!der && Math.abs(kmDitNote - der.km) <= 3000 + 100 * der.ageJours; })()) : undefined;
      const avertir = horsRythme ? `${kmDitNote.toLocaleString('fr-FR')} km, c’est ${(kmDitNote - releveCible!.km).toLocaleString('fr-FR')} km de plus que le dernier relevé de cette voiture${autreVoiture ? ` : peut-être la ${[autreVoiture.marque, autreVoiture.modele].filter(Boolean).join(' ')} ?` : '.'} ` : '';
      // « révision faite » (pas une simple vidange) : le garage y regarde freins et pneus. Proposé avec, d'un seul oui, sinon leur rappel sonne pour rien après chaque révision.
      const vid = phrases.entretiens.length === 1 && phrases.entretiens[0]!.type === 'vidange' ? phrases.entretiens[0]! : null;
      const revisionVue = !!vid && /\brevision\b/.test(plat(texte)) && !/\b(pneus?|plaquettes?|freins?|disques?)\b/.test(plat(texte)) && !phrases.ecartCt && !phrases.avantHier;
      const vusRevision = revisionVue ? (['plaquettes-ok', 'pneus-ok'] as const).map((type) => ({ type, date: vid!.date ?? aujourdhui, km: vid!.km, ou: 'tous', ...(vid!.approx ? { approx: true } : {}) })) : [];
      const questionR = revisionVue ? question.replace(/ \?$/, ', freins et pneus vus bons à la révision ?') : question;
      return { ...r, explication: `Ajouté à vos notes. ${avertir}${questionR}`, proposition: { question: `${avertir}${questionR}`, entretiens: [...phrases.entretiens.map((e) => ({ type: e.type, date: e.type === 'ct' && auMoisDit(e) ? `${e.date!.slice(0, 8)}01` : e.date ?? aujourdhui, km: e.km, ou: e.ou === 'tous' && (e.type === 'plaquettes' || e.type === 'pneus') ? 'inconnu' : e.ou, ...(auMoisDit(e) || (e.approx && e.date && e.type !== 'ct-validite') ? { approx: true } : {}) })), ...vusRevision] } };
    }
    if (!phrases && cible && r.etat === 'applique' && r.lotId) {
      const p = plat(texte);
      const faits = [...this.cockpit.etat().assertions.values()].filter((a) => a.lotId === r.lotId);
      const ajouts: string[] = [];
      ajouts.push(...this.noterControlesBons(cible, texte, faits, aujourdhui));
      // Une note de révision dont seuls la dépense ou les kilomètres ont été repris : le texte reste lisible dans vos notes.
      if (faits.length && !faits.some((a) => a.predicat === 'observation.symptome' || a.predicat === 'pense_bete.note') && texte.trim().length > 25 && /\b(revision|entretien|liquide|freins?|plaquettes?|courroie|filtres?|pneus?|vidange|garage|controle)\b/.test(p)) {
        this.cockpit.noterPenseBete(cible, texte.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOTE), null, null);
        ajouts.push('Votre texte est gardé dans vos notes.');
      }
      // SMS du garage à la sortie d'atelier (« votre véhicule est prêt… révision ») : la révision vient d'être faite. Proposé d'un toucher, jamais appliqué seul.
      const sortieAtelier = /\b(?:est|sera) (?:prete?|disponible)\b|\bpeut etre recupere/.test(p) && /\b(?:revision|vidange)\b/.test(p) && !/\b(?:a faire|a prevoir|devis|rdv|rendez)\b/.test(p);
      const vidangeLigne = sortieAtelier ? this.tableauDeBord(cible).essentiel?.lignes.find((x) => x.cle === 'vidange') : null;
      if (vidangeLigne && !this.entretien(cible).electrique) {
        const question = `Le garage a fait la révision : noter la vidange au ${jourFr(aujourdhui)} ?`;
        return { ...r, explication: `${r.explication.replace(/\s*$/, '')} ${[...ajouts, question].join(' ')}`.trim(), proposition: { question, entretiens: [{ type: 'vidange', date: aujourdhui, km: '', ou: 'tous' }] } };
      }
      if (ajouts.length) return { ...r, explication: `${r.explication.replace(/\s*$/, '')} ${ajouts.join(' ')}`.trim() };
    }
    return r;
  }

  /**
   * Ce que l'on a dit de la voiture en la créant et qui change la date du contrôle technique : la mise en circulation
   * (oubliée ou mal tapée) et le genre (voiture ou utilitaire). Une valeur déjà connue est corrigée, pas doublée.
   */
  private preciserVoiture(vehiculeId: string, corps: Record<string, unknown>): string {
    const id = identite(this.cockpit.etat(), vehiculeId, true);
    const aujourdhui = this.cockpit.aujourdhui();
    const poser = (predicat: string, valeur: Valeur, texte: string) => {
      const connue = id[predicat]?.assertion;
      // Le lot rendu est celui où la valeur vit : pour une voiture décrite à la main, celui de sa création (à ne pas proposer d'annuler).
      if (connue) { this.cockpit.corriger(connue.id, valeur); return connue.lotId; }
      return this.cockpit.declarerEntretien(vehiculeId, texte, aujourdhui, null, [{ predicat, valeur }]);
    };
    if (String(corps.type) === 'energie') {
      // Diesel touché pour Hybride à la création : l'énergie décide s'il y a une vidange à suivre, elle se rectifie ici.
      const energie = String(corps.energie ?? '').toUpperCase();
      const NOMS: Record<string, string> = { ES: 'essence', GO: 'diesel', EH: 'hybride', EL: 'électrique' };
      if (!NOMS[energie]) throw new ErreurUtilisateur('Énergie inconnue.');
      return poser('vehicule.energie', { type: 'texte', texte: energie }, `Énergie : ${NOMS[energie]}`);
    }
    if (String(corps.type) === 'marque') {
      // Facture sans marque : dite d'un geste sur « C'est prêt ». Une marque lue sur un document n'est pas remplacée.
      const marque = String(corps.marque ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (!marque || marque.length > 40 || !/\p{L}/u.test(marque)) throw new ErreurUtilisateur('Indiquez la marque de la voiture.');
      const a = id['vehicule.marque']?.assertion;
      if (a && a.methode !== 'humain') throw new ErreurUtilisateur('La marque a été lue sur un document.');
      return poser('vehicule.marque', { type: 'texte', texte: marque }, `Marque : ${marque}`);
    }
    if (String(corps.type) === 'deux-roues') {
      // « Moto ou scooter » décoché par erreur à la création : il se remet ici (contrôle technique des deux-roues, témoin d'usure).
      const lu = ['vehicule.genre', 'vehicule.categorie'].some((p) => { const a = id[p]?.assertion; return !!a && a.methode !== 'humain'; });
      if (lu) throw new ErreurUtilisateur('Le genre de ce véhicule a été lu sur sa carte grise : corrigez-le depuis le document.');
      const oui = corps.oui === true || corps.oui === 'oui';
      return poser('vehicule.genre', { type: 'texte', texte: oui ? 'MOTO' : 'VP' }, oui ? 'Moto ou scooter' : 'Voiture');
    }
    if (String(corps.type) === 'utilitaire') {
      const lu = ['vehicule.genre', 'vehicule.categorie'].some((p) => { const a = id[p]?.assertion; return !!a && a.methode !== 'humain'; });
      if (lu) throw new ErreurUtilisateur('Le genre de ce véhicule a été lu sur sa carte grise : corrigez-le depuis le document.');
      const oui = corps.oui === true || corps.oui === 'oui';
      return poser('vehicule.genre', { type: 'texte', texte: oui ? 'CTTE' : 'VP' }, oui ? 'Véhicule utilitaire (camionnette)' : 'Voiture particulière');
    }
    const date = lireDateSaisie(String(corps.date ?? '').trim());
    if (!date || date > aujourdhui || date < '1900-01-01') throw new ErreurUtilisateur('Date de 1re mise en circulation invalide : elle se lit case B de la carte grise.');
    // Rien de ce qui est déjà noté ne peut précéder la mise en circulation : c'est alors l'année qui est à revoir.
    const etat = this.cockpit.etat();
    const avant = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.nature === 'declaration_utilisateur' && estActive(etat, a)
      && (a.predicat === 'operation.realisee' || a.predicat === 'ct.date') && !!a.dateEffet && a.dateEffet < date).map((a) => a.dateEffet!).sort()[0];
    if (avant) throw new ErreurUtilisateur(`Date à vérifier : vous avez noté un entretien le ${avant.split('-').reverse().join('/')}, avant cette mise en circulation. Si c’est lui qui est faux, retirez-le dans « Derniers ajouts », en bas de l’écran.`);
    return poser('vehicule.date_premiere_immatriculation', { type: 'date', date }, `Mise en circulation le ${date.split('-').reverse().join('/')}`);
  }

  /**
   * « C'est fait » : vidange, changement ou mesure des plaquettes et des pneus, contrôle technique favorable.
   * Deux champs suffisent (date, kilométrage) ; le kilométrage est refusé s'il contredit les relevés connus.
   */
  /** Le contrôle périodique (pas une contre-visite) passé dans les deux mois avant `date` : celui dont une contre-visite ce jour-là serait la suite. */
  controleAvant(vehiculeId: string, date: string): string | null {
    const etat = this.cockpit.etat();
    const cv = new Set([...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && estActive(etat, a) && a.predicat === 'ct.nature' && a.valeur.type === 'texte' && a.valeur.texte === 'contre_visite').map((a) => a.lotId));
    return [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && estActive(etat, a) && a.predicat === 'ct.date' && !cv.has(a.lotId) && a.valeur.type === 'date'
      && a.valeur.date < date && Date.parse(date) - Date.parse(a.valeur.date) <= 62 * 86_400_000).map((a) => (a.valeur as { date: string }).date).sort().at(-1) ?? null;
  }

  declarerEntretien(vehiculeId: string, corps: Record<string, unknown>): string {
    // Une vraie réponse remplace un « Je ne sais pas » du même sujet : il quitte l'historique (« Annuler » le rend).
    const type = String(corps.type ?? '');
    const sujet = /-inconnu$|^ct-jamais$/.test(type) ? null : (/^(vidange|plaquettes|pneus|ct)\b/.exec(type)?.[1] ?? null);
    const etat = this.cockpit.etat();
    const inconnus = sujet ? [...new Set(assertionsDe(etat, vehiculeId, 'entretien.historique_inconnu')
      .filter((a) => { const t = texteValeur(a); const ou = corps.ou === 'avant' || corps.ou === 'arriere' ? corps.ou : null; return (t === sujet && !ou) || (t.startsWith(`${sujet}-`) && t !== 'ct-jamais' && (!ou || t === `${sujet}-${ou}`)); })
      .filter((a) => [...etat.assertions.values()].every((x) => x.lotId !== a.lotId || x.predicat === 'entretien.historique_inconnu'))
      .map((a) => a.lotId))] : [];
    for (const l of inconnus) this.cockpit.annulerLot(l, MOTIF_CORRIGE);
    let lot: string;
    try { lot = this.declarerEntretienSeul(vehiculeId, corps); } catch (err) {
      for (const l of inconnus) this.cockpit.retablirLot(l);
      // Deux voitures : un compteur refusé ici qui va bien à l'autre est sans doute le sien. On le dit, comme sur la fiche du compteur.
      const kmDit = lireKmSaisi(String(corps.km ?? ''));
      if (err instanceof ErreurUtilisateur && /^Kilométrage à vérifier/.test(err.message) && typeof kmDit === 'number') {
        const aujourdhui = this.cockpit.aujourdhui();
        const autre = this.vehicules().find((v) => {
          if (v.id === vehiculeId) return false;
          const dernier = vueKilometrage(this.cockpit.etat(), v.id, aujourdhui).dernier;
          return !!dernier && Math.abs(kmDit - dernier.km) <= 3000 + 100 * dernier.ageJours;
        });
        if (autre) throw new ErreurUtilisateur(`${err.message} Ce compteur ressemble à celui de la ${[autre.marque, autre.modele].filter(Boolean).join(' ') || 'votre autre voiture'} : changez de voiture en haut de l’écran si c’est elle.`);
      }
      throw err;
    }
    this.fermerRendezVous(vehiculeId, String(corps.type ?? ''));
    return lot;
  }

  /**
   * « rdv centre auto samedi 9h pour la vidange », puis « vidange faite ce matin » : le rendez-vous est passé et l'entretien fait,
   * le pense-bête se ferme seul (jour du rendez-vous ou après, dans les quinze jours). Rien d'autre n'est touché.
   */
  private fermerRendezVous(vehiculeId: string, type: string): void {
    const sujet = ({ vidange: /vidange|revision/, plaquettes: /plaquette|frein/, pneus: /pneu/, ct: /\bct\b|controle tech|contre[- ]visite/, 'ct-contre-visite': /contre[- ]visite|\bct\b|controle tech/ } as Record<string, RegExp>)[type];
    if (!sujet) return;
    const aujourdhui = this.cockpit.aujourdhui();
    const il15 = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - 15 * 86_400_000).toISOString().slice(0, 10);
    for (const p of vuePenseBetes(this.cockpit.etat(), vehiculeId, aujourdhui)) {
      if (p.origine !== 'note' || p.fait || !p.date || p.date > aujourdhui || p.date < il15) continue;
      const t = p.texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');
      if (!sujet.test(t) || !MOTS_RENDEZ_VOUS.test(t)) continue;
      try { this.cockpit.marquerPenseBeteFait(vehiculeId, p.id); } catch { /* déjà fermé */ }
    }
  }

  private declarerEntretienSeul(vehiculeId: string, corps: Record<string, unknown>): string {
    this.verifierVehicule(vehiculeId);
    const aujourdhui = this.cockpit.aujourdhui();
    if (['mise-en-circulation', 'utilitaire', 'deux-roues', 'marque', 'energie'].includes(String(corps.type))) return this.preciserVoiture(vehiculeId, corps);
    // « Fait le » moins de deux mois après un contrôle défavorable : c'est sa contre-visite, qui ne repousse pas la validité.
    // (Sauf « Non, un nouveau contrôle », dit sur la fiche.) Sans cela, le contrôle d'origine serait remplacé et la validité fausse.
    if (String(corps.type) === 'ct' && corps.nouveau !== true && corps.cvPassee !== true && /^\d{4}-\d{2}-\d{2}$/.test(String(corps.date ?? ''))) {
      const etat = this.cockpit.etat();
      const initial = this.controleAvant(vehiculeId, String(corps.date));
      const lotsInitial = initial ? [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && estActive(etat, a) && a.predicat === 'ct.date' && a.dateEffet === initial).map((a) => a.lotId) : [];
      if ([...etat.assertions.values()].some((a) => lotsInitial.includes(a.lotId) && a.predicat === 'ct.resultat' && a.valeur.type === 'texte' && a.valeur.texte.startsWith('defavorable'))) {
        return this.declarerEntretien(vehiculeId, { ...corps, type: 'ct-contre-visite' });
      }
    }
    if (String(corps.type) === 'ct-contre-visite' || String(corps.type) === 'ct-defavorable') {
      // Contre-visite favorable : elle lève les défaillances, mais la validité part toujours du contrôle initial (deux ans moins un jour).
      // Contrôle « avec contre-visite » : défavorable, la contre-visite est à passer dans les deux mois.
      const date = String(corps.date ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > aujourdhui) throw new ErreurUtilisateur('Date invalide : elle ne peut pas être dans le futur.');
      const jourFr = (d: string) => d.split('-').reverse().join('/');
      if (String(corps.type) === 'ct-defavorable') {
        // Le même contrôle déjà déclaré « fait le » ce jour-là : c'est lui qui demandait une contre-visite. Il est remplacé, pas doublé.
        const etat = this.cockpit.etat();
        const memeJour = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.predicat === 'ct.date' && a.dateEffet === date && estActive(etat, a) && a.nature === 'declaration_utilisateur' && etat.lots.get(a.lotId)?.explication.startsWith('Déclaré par vous')).map((a) => a.lotId);
        for (const lot of new Set(memeJour)) if (![...etat.assertions.values()].some((a) => a.lotId === lot && a.predicat === 'ct.nature')) this.cockpit.annulerLot(lot, MOTIF_CORRIGE);
        // Donné au mois (« octobre 2026 ») : dit « vers octobre 2026 », pour que ni l'écran ni le calendrier ne l'affirment au 1er.
        const auMoisCv = corps.approx === true && date.endsWith('-01') ? `vers ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}` : null;
        // « La contre-visite a-t-elle été passée ? — Je ne sais pas » : le doute est gardé avec le contrôle, rien n'est affirmé.
        const cvInconnue = corps.cvInconnue === true;
        return this.cockpit.declarerEntretien(vehiculeId, `Contrôle technique ${auMoisCv ?? `du ${jourFr(date)}`}, ${cvInconnue ? 'contre-visite demandée, passée ou non : à vérifier' : 'contre-visite à passer'}`, date, null, [
          { predicat: 'ct.date', valeur: { type: 'date', date } },
          { predicat: 'ct.resultat', valeur: { type: 'texte', texte: 'defavorable_majeure' } },
          ...(cvInconnue ? [{ predicat: 'entretien.historique_inconnu', valeur: { type: 'texte' as const, texte: 'ct-contre-visite' } }] : []),
        ]);
      }
      const initial = this.controleAvant(vehiculeId, date);
      if (initial) {
        // Un contrôle déclaré par erreur le jour de la contre-visite (case cochée sur la mauvaise date) : il est remplacé, pas gardé à côté.
        const etat = this.cockpit.etat();
        const memeJour = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.predicat === 'ct.date' && a.dateEffet === date && estActive(etat, a) && a.nature === 'declaration_utilisateur' && etat.lots.get(a.lotId)?.explication.startsWith('Déclaré par vous')).map((a) => a.lotId);
        for (const lot of new Set(memeJour)) if (![...etat.assertions.values()].some((a) => a.lotId === lot && a.predicat === 'ct.nature')) this.cockpit.annulerLot(lot, MOTIF_CORRIGE);
      }
      if (!initial) throw new ErreurUtilisateur('Aucun contrôle connu dans les deux mois avant cette contre-visite : indiquez d’abord la date du contrôle (« Fait le »).');
      // Donnée au mois (« janv. 2027 ») : redite au mois, le 1er retenu ne devient pas un jour dit.
      const MOIS_CV = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
      const quandCv = corps.approx === true && date.endsWith('-01') && date < aujourdhui ? `vers ${MOIS_CV[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}` : `le ${jourFr(date)}`;
      // Passée d'après vous : le résultat n'a été lu sur aucun procès-verbal, il ne se dit pas « Favorable ».
      return this.cockpit.declarerEntretien(vehiculeId, `Contre-visite passée ${quandCv} (contrôle du ${jourFr(initial)})`, date, null, [
        { predicat: 'ct.date', valeur: { type: 'date', date } },
        { predicat: 'ct.nature', valeur: { type: 'texte', texte: 'contre_visite' } },
        { predicat: 'ct.resultat', valeur: { type: 'texte', texte: 'favorable_declare_cv' } },
      ]);
    }
    if (String(corps.type) === 'ct-validite') {
      // La date limite de validité, lue sur le timbre de la carte grise : future le plus souvent, jamais calculée par nous.
      const limite = String(corps.date ?? '').trim();
      const regime = regimeCt(profilCt(identite(this.cockpit.etat(), vehiculeId, true)), this.pack.regles.ct_periodique);
      if (regime.dispense) throw new ErreurUtilisateur('Ce véhicule est dispensé de contrôle technique.');
      const max = ajouterMois(aujourdhui, regime.periodiciteMois);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(limite) || Number.isNaN(Date.parse(limite)) || limite < '1990-01-01') throw new ErreurUtilisateur('Indiquez la date limite écrite sur la vignette du pare-brise ou sur la carte grise.');
      const mise = /\d{4}-\d{2}-\d{2}/.exec(String(identite(this.cockpit.etat(), vehiculeId, true)['vehicule.date_premiere_immatriculation']?.valeur ?? ''))?.[0];
      if (mise && limite < mise) throw new ErreurUtilisateur(`Date à vérifier : la voiture a été mise en circulation le ${mise.split('-').reverse().join('/')}.`);
      if (limite > max) throw new ErreurUtilisateur(`Date trop lointaine : pour ce véhicule, un contrôle est valable ${regime.periodiciteMois / 12} ans au plus. Vérifiez l’année.`);
      // Vignette lue au mois (« 04/2027 ») : redite au mois, le 1er n'est qu'une prudence pour le rappel.
      const MOIS_V = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
      const auMois = corps.approx === true && limite.endsWith('-01');
      return this.cockpit.declarerEntretien(vehiculeId, auMois ? `Contrôle technique à refaire en ${MOIS_V[Number(limite.slice(5, 7)) - 1]} ${limite.slice(0, 4)} au plus tard (vignette au mois, rappel dès le 1er)` : `Contrôle technique valable jusqu’au ${limite.split('-').reverse().join('/')}`, aujourdhui, null, [{ predicat: 'ct.date_validite', valeur: { type: 'date', date: limite } }]);
    }
    // En mode serveur, le téléphone peut avoir un jour d'avance sur l'horloge de l'application (fuseau) : demain est toléré.
    const demain = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const premiereConnue = /\d{4}-\d{2}-\d{2}/.exec(String(identite(this.cockpit.etat(), vehiculeId, true)['vehicule.date_premiere_immatriculation']?.valeur ?? ''))?.[0];
    // « D'origine » : jamais changés depuis la mise en circulation, qui sert alors de point de départ (compteur à zéro).
    // Vidange « jamais faite » : seulement pour une voiture de moins de deux ans, dont l'huile est encore celle de l'usine.
    const neuve = !!premiereConnue && Date.parse(aujourdhui) - Date.parse(premiereConnue) < 731 * 86_400_000;
    const origine = corps.origine === true && !!premiereConnue && (['plaquettes', 'pneus'].includes(String(corps.type)) || (corps.type === 'vidange' && neuve));
    // « Vidange à 135 000 km », lu sur le carnet, sans date : la date se déduit des relevés connus (et de la mise en circulation, à 0 km),
    // au mois près. Sans point d'appui, rien n'est inventé : la date est demandée.
    let parKm: string | null = null;
    if (corps.dateParKm === true && !String(corps.date ?? '').trim() && ['vidange', 'plaquettes', 'pneus'].includes(String(corps.type))) {
      const cible = lireKmSaisi(String(corps.km ?? ''));
      if (cible === null || cible === false) throw new ErreurUtilisateur('Indiquez le kilométrage, ou la date.');
      const points = [...(premiereConnue ? [{ date: premiereConnue, km: 0 }] : []), ...vueKilometrage(this.cockpit.etat(), vehiculeId, aujourdhui).releves.map((r) => ({ date: r.date, km: r.km }))].sort((x, y) => x.date.localeCompare(y.date));
      const apres = points.find((x) => x.km >= cible);
      const avant = [...points].reverse().find((x) => x.km <= cible && (!apres || x.date <= apres.date));
      if (!points.some((x) => x.km > 0)) throw new ErreurUtilisateur('Pour estimer la date, indiquez d’abord le kilométrage actuel de la voiture (« Relever le compteur »). Ou touchez une date, même à peu près (« Il y a 1 an »).');
      // « 9000 » pour 90 000, sans date : la date estimée remonterait des années en arrière sans que rien ne le signale.
      const actuel = points.at(-1)?.km ?? 0;
      if (cible > 0 && cible * 5 < actuel) throw new ErreurUtilisateur(`${cible.toLocaleString('fr-FR')} km, c’est bien moins que les ${actuel.toLocaleString('fr-FR')} km de votre compteur. Un zéro oublié ? Sinon, indiquez la date.`);
      if (!apres) throw new ErreurUtilisateur(`C’est plus que votre compteur connu (${(points.at(-1)?.km ?? 0).toLocaleString('fr-FR')} km) : mettez d’abord le compteur à jour, ou indiquez la date.`);
      // Sans point plus ancien, le rythme observé (s'il est connu) permet de remonter le temps depuis le relevé suivant ;
      // à défaut, la moyenne française (environ 12 000 km par an). La date reste dite « vers », et ne sert jamais d'appui au rythme.
      const rythme = vueKilometrage(this.cockpit.etat(), vehiculeId, aujourdhui).rythmeJournalier ?? KM_PAR_AN_MOYEN / 365;
      const t = !avant ? 0 : apres.km === avant.km ? 1 : (cible - avant.km) / (apres.km - avant.km);
      parKm = avant ? new Date(Date.parse(`${avant.date}T00:00:00Z`) + Math.round(t * (Date.parse(apres.date) - Date.parse(avant.date)))).toISOString().slice(0, 10)
        : new Date(Date.parse(`${apres.date}T00:00:00Z`) - Math.round((apres.km - cible) / rythme) * 86_400_000).toISOString().slice(0, 10);
      if (parKm >= aujourdhui) parKm = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    }
    const date = origine ? premiereConnue! : String(corps.date ?? '').trim() || parKm || aujourdhui;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > demain || date < '1950-01-01') throw new ErreurUtilisateur('Date invalide : elle ne peut pas être dans le futur.');
    // Rien ne peut avoir été fait avant la première mise en circulation : une année mal tapée est refusée sur place.
    const premiere = /\d{4}-\d{2}-\d{2}/.exec(String(identite(this.cockpit.etat(), vehiculeId, true)['vehicule.date_premiere_immatriculation']?.valeur ?? ''))?.[0];
    if (premiere && date < premiere && !/-inconnu$/.test(String(corps.type))) throw new ErreurUtilisateur(`Date à vérifier : la voiture a été mise en circulation le ${premiere.split('-').reverse().join('/')}.`);
    // Un contrôle technique ne se passe pas le mois de la mise en circulation : c'est la mauvaise date dans la mauvaise case.
    if (String(corps.type) === 'ct' && premiere && Date.parse(date) - Date.parse(premiere) < 31 * 86_400_000) throw new ErreurUtilisateur(`Date à vérifier : c’est la date de mise en circulation (${premiere.split('-').reverse().join('/')}), pas celle d’un contrôle technique.`);
    const km = origine ? 0 : lireKmSaisi(String(corps.km ?? ''));
    if (km === false && Number(String(corps.km).replace(/\D/g, '')) > 2_000_000) throw new ErreurUtilisateur('Kilométrage invalide : un chiffre en trop ?');
    if (km === false) throw new ErreurUtilisateur('Kilométrage invalide : par exemple 85 000.');
    if (km !== null) {
      // Deux relevés le même jour : le plus élevé est le bon (le premier a été corrigé depuis).
      // Une réponse « à peu près » que celle-ci vient corriger (« il y a 1 an » à 84 000 km, puis le 15/09/2025 à 84 000) : son relevé ne compte pas.
      const etatKm = this.cockpit.etat();
      const tous = vueKilometrage(etatKm, vehiculeId, aujourdhui).releves.filter((r) => !(corps.remplace === true && estApprox(etatKm, r.assertion.lotId) && r.km === km));
      // Le relevé le plus proche de la date dite d'abord : c'est lui que le message cite.
      for (const r of tous.filter((x) => !tous.some((y) => y.date === x.date && y.km > x.km)).sort((x, y) => Math.abs(Date.parse(x.date) - Date.parse(date)) - Math.abs(Date.parse(y.date) - Date.parse(date)))) {
        // Le même compteur deux mois plus tard (ou plus) : la voiture n'aurait pas roulé, c'est souvent l'année qui est fausse (15/10/2025 pour 15/10/2026).
        const memeKmPlusTard = r.date > date && r.km === km && Date.parse(r.date) - Date.parse(date) > 60 * 86_400_000;
        if (memeKmPlusTard) throw new ErreurUtilisateur(`Date à vérifier : ${km.toLocaleString('fr-FR')} km sont déjà notés le ${r.date.split('-').reverse().join('/')}. Le même compteur à cette date-ci voudrait dire que la voiture n’a pas roulé entre les deux. Vérifiez l’année.`);
        if ((r.date < date && r.km > km) || (r.date > date && r.km < km)) {
          throw new ErreurUtilisateur(`Kilométrage à vérifier : vous indiquez ${km.toLocaleString('fr-FR')} km le ${date.split('-').reverse().join('/')}, mais ${r.km.toLocaleString('fr-FR')} km sont connus le ${r.date.split('-').reverse().join('/')}. Si c’est ce relevé qui est faux, corrigez-le d’abord dans « Compteur ».`);
        }
        // « 50 000 » hier alors que le compteur dit 71 000 aujourd'hui : plus de 1 000 km par jour, c'est une faute de frappe.
        const jours = Math.abs(Date.parse(r.date) - Date.parse(date)) / 86_400_000;
        // « 6 500 » pour 65 000 : un zéro oublié. Au moins cinq fois moins que le compteur connu ensuite, avec un rythme qui n'existe presque pas.
        if (!origine && r.date >= date && km > 0 && km * 5 < r.km && (r.km - km) / Math.max(jours, 1) > 120) {
          throw new ErreurUtilisateur(`Kilométrage à vérifier : ${km.toLocaleString('fr-FR')} km le ${date.split('-').reverse().join('/')}, c’est bien moins que les ${r.km.toLocaleString('fr-FR')} km connus le ${r.date.split('-').reverse().join('/')}. Un zéro oublié ?`);
        }
        if (!origine && Math.abs(r.km - km) > 3000 + 1000 * jours) {
          throw new ErreurUtilisateur(`Kilométrage à vérifier : vous indiquez ${km.toLocaleString('fr-FR')} km le ${date.split('-').reverse().join('/')}, mais ${r.km.toLocaleString('fr-FR')} km sont connus le ${r.date.split('-').reverse().join('/')}. Si c’est ce relevé qui est faux, corrigez-le d’abord dans « Compteur ».`);
        }
      }
    }
    // « Arrière d'origine » après « avant changés en janvier » : l'essieu choisi est gardé, l'avant n'est pas touché.
    const ou = corps.ou === 'avant' || corps.ou === 'arriere' ? corps.ou : 'tous';
    const sansEssieu = corps.ou === 'inconnu';
    const essieux = ou === 'tous' ? (['avant', 'arriere'] as const) : ([ou] as const);
    const nom = (e: string) => (e === 'arriere' ? 'arrière' : e);
    const mm = (max: number) => {
      // « 4mm partout », « environ 4 », « 4 mm a peu pres » : le nombre seul compte, les mots autour ne changent rien à la mesure.
      // Dicté : « trois millimètres », « deux virgule cinq » : en chiffres d'abord.
      // « la moitié », « 50 % » : l'usure dite par le garage, pas une épaisseur. On dit quoi toucher.
      if (/moiti|\d+ ?%|\bpourcent/i.test(String(corps.mm ?? ''))) throw new ErreurUtilisateur('« La moitié » n’est pas une épaisseur : touchez plutôt « Vues, bonnes », ou demandez au garage l’épaisseur en millimètres.');
      const brut = chiffresDits(String(corps.mm ?? '').trim()).replace(/\b(\d+) virgule (\d+)\b/i, '$1,$2');
      const seul = /^\D{0,20}?(\d+(?:[.,]\d+)?)\s*(?:mm|millim\w*)?\b[^\d]{0,30}$/i.exec(brut);
      const n = Number((seul ? seul[1]! : brut).replace(',', '.').replace(/\s|mm/gi, ''));
      // « 26 » aux plaquettes : c'est l'épaisseur d'un disque (20 à 30 mm), pas d'une plaquette. On le dit.
      if (Number.isFinite(n) && n >= 22 && n <= 40 && String(corps.type).startsWith('plaquettes')) throw new ErreurUtilisateur(`${n.toLocaleString('fr-FR')} mm, c’est l’épaisseur d’un disque de frein, pas des plaquettes (au plus ${max} mm neuves). Indiquez l’épaisseur des plaquettes.`);
      if (!Number.isFinite(n) || n < 0 || n > max) throw new ErreurUtilisateur(`Indiquez une mesure en millimètres (0 à ${max}).`);
      // Arrondi vers le bas : 1,59 mm ne devient jamais 1,6 mm (le minimum légal), une usure n'est jamais embellie.
      return Math.floor(n * 10 + 1e-9) / 10;
    };
    // « 0,6 » pour 6 mm : une usure de plusieurs millimètres en moins d'un mois n'existe pas, c'est une virgule mal placée. Rien n'est enregistré.
    const vraisemblable = (predicat: 'pneu.mesure' | 'frein.mesure', v: number, quoi: string) => {
      for (const a of assertionsDe(this.cockpit.etat(), vehiculeId, predicat)) {
        const x = a.valeur as { valeur?: number; position?: string; essieu?: string; element?: string; mesure?: string };
        if ((predicat === 'frein.mesure' && x.element !== 'plaquettes') || (predicat === 'pneu.mesure' && x.mesure !== 'profondeur')) continue;
        const cote = String(x.position ?? x.essieu ?? 'tous').split('_')[0]!;
        if (typeof x.valeur !== 'number' || !a.dateEffet || Math.abs(Date.parse(a.dateEffet) - Date.parse(date)) > 31 * 86_400_000) continue;
        if (ou !== 'tous' && cote !== 'tous' && cote !== ou) continue;
        if (a.dateEffet <= date && x.valeur >= v * 5 && x.valeur - v >= 2) throw new ErreurUtilisateur(`${v.toLocaleString('fr-FR')} mm, alors que ${quoi} mesuraient ${x.valeur.toLocaleString('fr-FR')} mm le ${a.dateEffet.split('-').reverse().join('/')} : une virgule mal placée ? Vérifiez la mesure.`);
      }
      // Une usure ne repousse pas : 3,2 mm puis 9,3 mm (chiffres inversés) sans changement noté entre les deux, on demande au lieu d'enregistrer.
      const precedente = assertionsDe(this.cockpit.etat(), vehiculeId, predicat)
        .map((a) => ({ a, x: a.valeur as { valeur?: number; position?: string; essieu?: string; element?: string; mesure?: string } }))
        .filter(({ a, x }) => typeof x.valeur === 'number' && !!a.dateEffet && a.dateEffet <= date && (predicat === 'frein.mesure' ? x.element === 'plaquettes' : x.mesure === 'profondeur')
          && (ou === 'tous' ? String(x.position ?? x.essieu ?? 'tous') === 'tous' : ['tous', ou].includes(String(x.position ?? x.essieu ?? 'tous').split('_')[0]!)))
        .sort((p, q) => q.a.dateEffet!.localeCompare(p.a.dateEffet!))[0];
      // Le même jour, ou corrigée dans la semaine, c'est une correction de la mesure : elle remplace, sans question.
      if (precedente && !(corps.remplace === true && Date.parse(date) - Date.parse(precedente.a.dateEffet!) <= 7 * 86_400_000) && precedente.a.dateEffet! < date && v - precedente.x.valeur! >= 1.5) {
        const rx = predicat === 'pneu.mesure' ? /pneu/i : /plaquette/i;
        const change = assertionsDe(this.cockpit.etat(), vehiculeId, 'operation.realisee').some((a) => (a.dateEffet ?? '') >= precedente.a.dateEffet! && rx.test(texteValeur(a)) && !/contr[ôo]le|mesur/i.test(texteValeur(a)));
        if (!change) throw new ErreurUtilisateur(`${v.toLocaleString('fr-FR')} mm, alors que ${quoi} mesuraient ${precedente.x.valeur!.toLocaleString('fr-FR')} mm le ${precedente.a.dateEffet!.split('-').reverse().join('/')} : une usure ne remonte pas. ${predicat === 'pneu.mesure' ? 'Changés depuis ? Indiquez-le d’abord avec « Changés ».' : 'Changées depuis ? Indiquez-le d’abord avec « Changées ».'} Sinon, vérifiez la mesure.`);
      }
      // Pneus : 2 mm de moins en un mois sur un essieu, et justement la mesure de l'autre essieu : c'est sans doute lui (« arrière 2,5 » pour « avant 2,5 »).
      if (predicat === 'pneu.mesure' && (ou === 'avant' || ou === 'arriere')) {
        const autre = ou === 'avant' ? 'arriere' : 'avant';
        const profondeurs = assertionsDe(this.cockpit.etat(), vehiculeId, predicat)
          .map((a) => ({ a, x: a.valeur as { valeur?: number; position?: string; mesure?: string } }))
          .filter(({ a, x }) => x.mesure === 'profondeur' && typeof x.valeur === 'number' && !!a.dateEffet && a.dateEffet <= date && Date.parse(date) - Date.parse(a.dateEffet) <= 62 * 86_400_000)
          .sort((p, q) => q.a.dateEffet!.localeCompare(p.a.dateEffet!));
        const meme = profondeurs.find(({ x }) => String(x.position ?? '').startsWith(ou));
        const oppose = profondeurs.find(({ x }) => String(x.position ?? '').startsWith(autre));
        if (meme && oppose && meme.x.valeur! - v >= 2 && Date.parse(date) - Date.parse(meme.a.dateEffet!) <= 31 * 86_400_000 && Math.abs(oppose.x.valeur! - v) <= 0.5) {
          throw new ErreurUtilisateur(`${v.toLocaleString('fr-FR')} mm à l’${nom(ou)}, alors que l’${nom(ou)} mesurait ${meme.x.valeur!.toLocaleString('fr-FR')} mm le ${meme.a.dateEffet!.split('-').reverse().join('/')} et l’${nom(autre)} ${oppose.x.valeur!.toLocaleString('fr-FR')} mm : est-ce plutôt l’${nom(autre)} ? Vérifiez l’essieu.`);
        }
      }
    };
    const op = (libelle: string) => ({ predicat: 'operation.realisee', valeur: { type: 'operation' as const, libelle } });
    // « Il y a 6 mois » touché d'un doigt : la réponse est gardée comme elle a été donnée, au mois près, jamais comme un jour précis.
    const approx = (corps.approx === true || parKm !== null) && date < aujourdhui && ['vidange', 'plaquettes', 'pneus', 'ct', 'ct-defavorable'].includes(String(corps.type));
    const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    // (Après les comparaisons aux relevés, qui disent mieux où est l'erreur.) « 1 048 000 » pour 104 800 sur une voiture de 2017 : plus de 100 000 km par an depuis la mise en circulation, c'est un zéro de trop.
    if (km !== null) verifierKmVraisemblable(km, date, premiere ?? null);
    const quand = `${approx ? `vers ${MOIS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}` : `le ${date.split('-').reverse().join('/')}`}${km !== null ? ` à ${km.toLocaleString('fr-FR')} km` : ''}`;
    const lieu = ou === 'tous' ? '' : ` ${nom(ou)}`;
    let texte: string;
    let faits: { predicat: string; valeur: Valeur }[];
    switch (String(corps.type)) {
      case 'vidange':
        if (this.entretien(vehiculeId).electrique) throw new ErreurUtilisateur('Pas de vidange sur un véhicule électrique.');
        texte = origine ? `Vidange : huile d’origine, jamais changée depuis le ${date.split('-').reverse().join('/')}` : `Vidange faite ${quand}`;
        faits = [op('Vidange')];
        break;
      case 'plaquettes':
        texte = origine ? `Plaquettes de frein${lieu} d’origine, jamais changées depuis le ${date.split('-').reverse().join('/')}` : `Plaquettes de frein${lieu} changées ${quand}`;
        faits = sansEssieu ? [op('Remplacement des plaquettes de frein')] : essieux.map((e) => op(`Remplacement des plaquettes de frein ${nom(e)}`));
        break;
      case 'plaquettes-mesure': {
        const v = mm(20);
        // Une plaquette neuve fait une dizaine de millimètres (garniture) : au-delà de 14, c'est sans doute l'épaisseur du disque, lue sur la même facture.
        if (v > 14) throw new ErreurUtilisateur(`${v.toLocaleString('fr-FR')} mm, c’est plus qu’une plaquette neuve (environ 10 à 12 mm) : c’est peut-être l’épaisseur du disque. Indiquez celle de la plaquette.`);
        vraisemblable('frein.mesure', v, 'les plaquettes');
        texte = `Plaquettes de frein${lieu} : ${v.toLocaleString('fr-FR')} mm mesurés ${quand}`;
        faits = [{ predicat: 'frein.mesure', valeur: { type: 'frein', element: 'plaquettes', essieu: ou, valeur: v, unite: 'mm' } }];
        break;
      }
      case 'pneus-ok':
        // « Vus, bons » sans mesure (contrôlés à la révision) : le rappel de contrôle repart de là, comme pour les plaquettes.
        texte = `Pneus contrôlés ${quand}, bons`;
        faits = [op('Contrôle des pneus')];
        break;
      case 'plaquettes-ok':
        // « Contrôlées, bonnes » sans mesure : un contrôle, comme « plaquettes ok » dans une note. Le rappel de contrôle repart de là.
        // « Vues, bonnes » à l'arrière : le côté est gardé, l'autre n'est pas déclaré bon.
        texte = `Plaquettes de frein${lieu} contrôlées ${quand}, bonnes`;
        faits = [op(`Contrôle des plaquettes de frein${lieu}`)];
        break;
      case 'pneus':
        texte = origine ? `Pneus${lieu} d’origine, jamais changés depuis le ${date.split('-').reverse().join('/')}` : `Pneus${lieu} changés ${quand}`;
        faits = sansEssieu ? [op('Remplacement des pneus')] : essieux.map((e) => op(`Remplacement des pneus ${nom(e)}`));
        break;
      case 'pneus-mesure': {
        const v = mm(10);
        vraisemblable('pneu.mesure', v, 'les pneus');
        texte = `Pneus${lieu} : ${v.toLocaleString('fr-FR')} mm de profondeur mesurés ${quand}`;
        faits = [{ predicat: 'pneu.mesure', valeur: { type: 'pneu', mesure: 'profondeur', position: ou, valeur: v, unite: 'mm' } }];
        break;
      }
      case 'ct':
        if (corps.cvPassee === true) {
          // Contrôle avec contre-visite, la contre-visite passée depuis sans date retenue : la validité part de ce contrôle, rien n'est en attente.
          texte = `Contrôle technique passé ${quand}, contre-visite passée ensuite`;
          faits = [
            { predicat: 'ct.date', valeur: { type: 'date', date } },
            { predicat: 'ct.resultat', valeur: { type: 'texte', texte: 'contre_visite_passee' } },
          ];
          break;
        }
        texte = `Contrôle technique passé ${quand}`;
        // « Fait le » : passé sans contre-visite, d'après vous. Le résultat n'a pas été lu sur un procès-verbal : il ne se dit pas « Favorable ».
        faits = [
          { predicat: 'ct.date', valeur: { type: 'date', date } },
          { predicat: 'ct.resultat', valeur: { type: 'texte', texte: 'favorable_declare' } },
        ];
        break;
      case 'ct-jamais':
        // Premier contrôle dont la date est passée, et pas encore fait : c'est un retard, dit comme tel.
        return this.cockpit.declarerEntretien(vehiculeId, 'Premier contrôle technique pas encore passé', aujourdhui, null, [{ predicat: 'entretien.historique_inconnu', valeur: { type: 'texte', texte: 'ct-jamais' } }]);
      case 'vidange-inconnu':
      case 'plaquettes-inconnu':
      case 'ct-inconnu':
      case 'pneus-inconnu': {
        // « Je ne sais pas » : aucune date ni kilométrage, seulement la réponse elle-même.
        const cle = String(corps.type).split('-')[0]!;
        // « Arrière » choisi, puis « je ne sais pas » : seul l'arrière est inconnu, l'avant déjà dit reste.
        const essieu = (cle === 'pneus' || cle === 'plaquettes') && (corps.ou === 'avant' || corps.ou === 'arriere') ? corps.ou : null;
        const autreEssieu = essieu === 'avant' ? 'arriere' : essieu === 'arriere' ? 'avant' : null;
        const AXE = { avant: /\bavant\b/i, arriere: /\barri[èe]re\b/i };
        // « Finalement je ne sais pas » : une réponse donnée à peu près sur ce sujet est retirée, elle n'était qu'une estimation.
        if (corps.remplace === true && cle !== 'ct') {
          const etat = this.cockpit.etat();
          const motif = cle === 'vidange' ? /vidange/i : cle === 'pneus' ? /pneu/i : /plaquette/i;
          for (const l of etat.lots.values()) {
            // Seulement une réponse donnée tout à l'heure : une estimation ancienne reste, elle dit au moins que l'entretien a plus de tant de mois
            // (« je ne sais pas » ne fait pas disparaître un retard connu).
            const donneeAujourdhui = [...etat.assertions.values()].some((a) => a.lotId === l.id && jourLocal(a.enregistreeLe) === aujourdhui);
            if (!(l.vehiculeId === vehiculeId && l.etat === 'applique' && estProvisoire(etat, l.id) && motif.test(l.explication) && donneeAujourdhui)) continue;
            // La réponse de l'autre essieu n'est pas touchée.
            if (autreEssieu && AXE[autreEssieu].test(l.explication) && !AXE[essieu!].test(l.explication)) continue;
            const op = [...etat.assertions.values()].find((a) => a.lotId === l.id && a.predicat === 'operation.realisee' && a.dateEffet);
            const lesDeux = autreEssieu && !AXE.avant.test(l.explication) && !AXE.arriere.test(l.explication);
            this.cockpit.annulerLot(l.id, MOTIF_CORRIGE);
            // « Les 4 » donnés tout à l'heure : l'autre essieu garde la réponse.
            if (lesDeux && op?.dateEffet && !estOrigine(etat, l.id)) this.declarerEntretien(vehiculeId, { type: cle, date: op.dateEffet, ou: autreEssieu, km: '', ...(estApprox(etat, l.id) ? { approx: true } : {}) });
          }
        }
        const nomCle = { vidange: 'dernière vidange', plaquettes: 'dernier changement des plaquettes', pneus: 'dernier changement des pneus', ct: 'date limite du contrôle technique' }[cle]!;
        return this.cockpit.declarerEntretien(vehiculeId, `Historique inconnu : ${nomCle}${essieu ? (essieu === 'avant' ? ' avant' : ' arrière') : ''}`, aujourdhui, null, [{ predicat: 'entretien.historique_inconnu', valeur: { type: 'texte', texte: essieu ? `${cle}-${essieu}` : cle } }]);
      }
      default:
        throw new ErreurUtilisateur('Entretien inconnu.');
    }
    // Facture retrouvée (« vidange le 3/10/2025 à 86 950 km ») après une réponse à peu près (« il y a 1 an ») : la date exacte la remplace,
    // d'où qu'elle vienne (fiche ou note). Seule la réponse à peu près est concernée : une date exacte plus récente reste.
    if (corps.remplace !== true && corps.approx !== true && ['vidange', 'plaquettes', 'pneus'].includes(String(corps.type)) && date < aujourdhui) {
      const etat = this.cockpit.etat();
      const approxes = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.nature === 'declaration_utilisateur' && estActive(etat, a) && a.predicat === 'operation.realisee' && !!a.dateEffet
        && estApprox(etat, a.lotId) && date <= jourLocal(a.enregistreeLe) && Math.abs(Date.parse(a.dateEffet) - Date.parse(date)) <= 200 * 86_400_000
        && faits.some((f) => f.valeur.type === 'operation' && a.valeur.type === 'operation' && f.valeur.libelle === a.valeur.libelle)
        && etat.lots.get(a.lotId)?.explication.startsWith('Déclaré par vous'));
      for (const lot of new Set(approxes.map((a) => a.lotId))) this.cockpit.annulerLot(lot, MOTIF_CORRIGE);
    }
    if (corps.remplace === true) {
      // Sur la fiche « L'essentiel », on répond à « c'était quand, la dernière fois ? » : une date plus ancienne que la réponse
      // précédente est une correction (« pas aujourd'hui : en avril »). La réponse qu'elle remplace est retirée, sinon l'erreur resterait affichée.
      const etat = this.cockpit.etat();
      // « Plaquettes changées » sans essieu, puis corrigé « à l'avant, il y a 2 ans » : c'est la même réponse, précisée (jamais l'avant à la place de l'arrière).
      const memeOperation = (x: string, y: string) => x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
      const meme = (a: { predicat: string; valeur: Valeur }) => faits.some((f) => f.predicat === a.predicat && (a.predicat !== 'operation.realisee' || (f.valeur.type === 'operation' && a.valeur.type === 'operation' && memeOperation(f.valeur.libelle, a.valeur.libelle))));
      // Est aussi une correction : la réponse précise qui suit une réponse « à peu près », et la même intervention redonnée
      // à quelques semaines d'écart (« fait le 1er octobre », puis « le 6 » une fois la facture retrouvée).
      // Deux contrôles techniques favorables dans la même année n'existent pas : le second corrige le premier.
      const fenetre = String(corps.type) === 'ct' ? 365 : 60;
      const proche = (d: string) => d <= date && Date.parse(date) - Date.parse(d) <= fenetre * 86_400_000;
      // Une réponse « à peu près » (« il y a 6 mois ») n'est corrigée que par une date d'avant le jour où elle a été donnée :
      // une vidange faite depuis est une nouvelle vidange, et l'ancienne reste dans l'historique.
      const corrigeProvisoire = (a: { lotId: string; enregistreeLe: string }) => estOrigine(etat, a.lotId) || (estApprox(etat, a.lotId) && date <= jourLocal(a.enregistreeLe));
      // Deux compteurs connus et bien différents (171 000 puis 188 600 km) : deux interventions, pas une correction. La plus récente reste.
      const kmDistincts = (lotId: string) => { const k = kmDuLotApp(etat, vehiculeId, lotId); return typeof km === 'number' && k !== null && Math.abs(k - km) > 2000; };
      const remplacees = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.nature === 'declaration_utilisateur' && estActive(etat, a) && !!a.dateEffet
        // « Arrière d'origine » ne corrige pas le changement daté de l'avant : il dit seulement depuis quand cet essieu n'a pas bougé.
        && (origine && ou !== 'tous' ? estOrigine(etat, a.lotId) : (a.dateEffet > date || corrigeProvisoire(a) || proche(a.dateEffet))) && !kmDistincts(a.lotId) && (a.predicat === 'operation.realisee' || a.predicat === 'ct.date') && meme(a));
      // « Il y a 1 an » touché alors qu'une réponse précise plus récente existe (le 15/03/2027 à 39 500 km) : c'est la question mal lue
      // (« quand était la dernière ? »), pas une correction. Une réponse à peu près n'efface pas une date exacte plus récente.
      if (corps.approx === true) {
        const exacte = remplacees.filter((a) => a.dateEffet! > date && Date.parse(a.dateEffet!) - Date.parse(date) > 31 * 86_400_000 && !estApprox(etat, a.lotId) && !estOrigine(etat, a.lotId) && km === null && kmDuLotApp(etat, vehiculeId, a.lotId) !== null).sort((x, y) => y.dateEffet!.localeCompare(x.dateEffet!))[0];
        if (exacte) {
          const k = kmDuLotApp(etat, vehiculeId, exacte.lotId);
          throw new ErreurUtilisateur(`Une réponse plus récente est déjà notée : le ${exacte.dateEffet!.split('-').reverse().join('/')}${k !== null ? ` à ${k.toLocaleString('fr-FR')} km` : ''}. Elle est gardée. Si elle est fausse, indiquez la date exacte de la dernière fois.`);
        }
      }
      for (const lot of new Set(remplacees.map((a) => a.lotId))) {
        // Seulement une réponse donnée ici, et entièrement couverte par la nouvelle (jamais un document, jamais « avant » qui effacerait « arrière »).
        const siennes = [...etat.assertions.values()].filter((a) => a.lotId === lot && (a.predicat === 'operation.realisee' || a.predicat === 'ct.date'));
        if (etat.lots.get(lot)?.explication.startsWith('Déclaré par vous') && siennes.every(meme)) {
          // « Pneus changés en juin 2026 » sans essieu, puis « avant : mai 2024 » : deux dates éloignées, ce sont deux changements.
          // L'autre essieu garde la première réponse, au lieu de disparaître.
          const ancien = siennes.find((a) => a.predicat === 'operation.realisee');
          const libelleAncien = ancien?.valeur.type === 'operation' ? ancien.valeur.libelle : '';
          const nouvelEssieu = (String(corps.type) === 'pneus' || String(corps.type) === 'plaquettes') && (ou === 'avant' || ou === 'arriere') ? ou : null;
          const autre = nouvelEssieu === 'avant' ? 'arriere' : nouvelEssieu === 'arriere' ? 'avant' : null;
          const garder = autre && corps.approx !== true && ancien?.dateEffet && !/avant|arri[èe]re/i.test(libelleAncien) && !proche(ancien.dateEffet) && Math.abs(Date.parse(ancien.dateEffet) - Date.parse(date)) > 60 * 86_400_000 && !estOrigine(etat, lot);
          const kmAncien = garder ? kmDuLotApp(etat, vehiculeId, lot) : null;
          this.cockpit.annulerLot(lot, MOTIF_CORRIGE);
          if (garder) this.declarerEntretienSeul(vehiculeId, { type: String(corps.type), date: ancien!.dateEffet, ou: autre, km: kmAncien !== null ? String(kmAncien) : '', ...(estApprox(etat, lot) ? { approx: true } : {}) });
        }
      }
      // Contrôle « fait le 12/03/2026 » : la date limite donnée de mémoire au départ (« jusqu'en mars 2028 ») dit la même chose, moins bien.
      // Elle est remplacée, sinon l'historique garderait deux validités différentes.
      if (String(corps.type) === 'ct') {
        const vers = Date.parse(date) + 2 * 365 * 86_400_000;
        for (const a of [...etat.assertions.values()]) {
          if (a.vehiculeId !== vehiculeId || a.predicat !== 'ct.date_validite' || a.nature !== 'declaration_utilisateur' || !estActive(etat, a) || a.valeur.type !== 'date') continue;
          const seules = [...etat.assertions.values()].filter((x) => x.lotId === a.lotId && x.statut !== 'retiree').every((x) => x.predicat === 'ct.date_validite');
          if (seules && etat.lots.get(a.lotId)?.explication.startsWith('Déclaré par vous') && Math.abs(Date.parse(a.valeur.date) - vers) <= 365 * 86_400_000) this.cockpit.annulerLot(a.lotId, MOTIF_CORRIGE);
        }
      }
    }
    // Le compteur repris du dernier relevé (proposé par la fiche, moins d'une semaine avant) : c'est ce relevé-là, à sa date.
    // Le redater au jour de l'entretien ferait croire à un relevé neuf et à des jours sans rouler.
    const dernierReleve = km !== null ? vueKilometrage(this.cockpit.etat(), vehiculeId, aujourdhui).dernier : null;
    const dateKm = dernierReleve && dernierReleve.km === km && dernierReleve.date < date && Date.parse(date) - Date.parse(dernierReleve.date) <= 7 * 86_400_000 ? dernierReleve.date : undefined;
    return this.cockpit.declarerEntretien(vehiculeId, texte, date, km, faits, dateKm);
  }

  /** Consommation habituelle, mesures inhabituelles, prix payé et dépenses mensuelles d'énergie. */
  analyseEnergie(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const r = this.pack.regles.energie ?? { seuilSurconsommation: 0.2, mesuresMin: 4, explication: '' };
    return analyserEnergie(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), r);
  }

  bilan(vehiculeId: string, annee?: number) {
    this.verifierVehicule(vehiculeId);
    const aujourdhui = this.cockpit.aujourdhui();
    const courante = Number(aujourdhui.slice(0, 4));
    const a = annee && Number.isInteger(annee) && annee >= 1950 && annee <= courante ? annee : courante;
    return { ...vueBilan(this.cockpit.etat(), vehiculeId, a, aujourdhui), libelles: LIBELLES_CATEGORIES };
  }

  /** Bilan annuel imprimable : page HTML autonome, générée localement. */
  bilanImprimable(vehiculeId: string, annee?: number): string {
    const b = this.bilan(vehiculeId, annee);
    const v = this.vehicules().find((x) => x.id === vehiculeId)!;
    return bilanHtml(b, b.libelles, { titre: [v.marque, v.modele].filter(Boolean).join(' ') || 'Véhicule', plaque: v.plaque }, this.cockpit.aujourdhui());
  }

  controle(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    return controlerDossier(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), this.pack.regles.dossier?.trouMaxMois);
  }

  achat(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    return vueAchat(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui());
  }

  /** Ateliers et centres de contrôle cités par les documents de tous les véhicules confirmés. */
  ateliers() {
    const vehicules = this.vehicules().filter((v) => v.confirme)
      .map((v) => ({ id: v.id, titre: [v.marque, v.modele].filter(Boolean).join(' ') || 'Véhicule', plaque: v.plaque, etude: v.usage === 'etude' }));
    return vueAteliers(this.cockpit.etat(), vehicules, this.cockpit.aujourdhui());
  }

  /** Comparaison des véhicules à l'étude. */
  achats() {
    return this.vehicules().filter((v) => v.usage === 'etude').map((v) => {
      const a = this.achat(v.id);
      const km = this.tableauDeBord(v.id).kilometrage.dernier;
      return {
        ...v, annonce: a.annonce, alertes: a.alertes.length, questions: a.questions.length,
        pointsAttention: a.points.filter((p) => p.niveau === 'attention').length,
        travauxCentimes: a.travaux.reduce((s, t) => s + t.centimes, 0), coutTotal: a.coutTotal, kmDocumente: km?.km ?? null,
        couverture: this.controle(v.id).couverture,
      };
    });
  }

  /** Premier document : le véhicule proposé est créé (plaque éventuellement corrigée), sans autre question. */
  identifierVehicule(vehiculeId: string, plaqueSaisie: string, usage?: Usage) {
    this.verifierVehicule(vehiculeId);
    const plaque = normaliserSaisiePlaque(plaqueSaisie);
    if (plaqueSaisie.trim() && !plaque) throw new ErreurUtilisateur('Plaque illisible : par exemple AB-123-CD.');
    const appliques = this.cockpit.identifierVehicule(vehiculeId, plaque);
    if (usage === 'etude') this.definirUsage(vehiculeId, 'etude');
    return { appliques, vehicule: this.cockpit.resumeVehicule(vehiculeId) };
  }

  /**
   * Crée une voiture sans aucun document : marque et modèle suffisent. Plaque, énergie, compteur et date de
   * 1re mise en circulation sont facultatifs ; rien de ce qui n'est pas donné n'est supposé.
   */
  creerVehicule(corps: Record<string, unknown>) {
    const propre = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
    const marque = propre(corps.marque).toUpperCase();
    const modele = propre(corps.modele).toUpperCase();
    if (!marque || marque.length > 40 || !/\p{L}/u.test(marque)) throw new ErreurUtilisateur('Indiquez la marque de la voiture.');
    if (!modele || modele.length > 40) throw new ErreurUtilisateur('Indiquez le modèle de la voiture.');
    const plaqueSaisie = propre(corps.plaque);
    const plaque = normaliserSaisiePlaque(plaqueSaisie);
    if (plaqueSaisie && !plaque) throw new ErreurUtilisateur('Plaque illisible : par exemple AB-123-CD. Vous pouvez aussi la laisser vide.');
    const etat = this.cockpit.etat();
    if (plaque) {
      for (const v of etat.vehicules.values()) {
        if (identite(etat, v.id, true)['vehicule.plaque']?.valeur === plaque) throw new ErreurUtilisateur(`La plaque ${plaque} est déjà celle d’une voiture de votre garage.`);
      }
    }
    // « 208 électrique », « Megane E-Tech electric » écrits dans le modèle : l'énergie est dite, pas de question sur la vidange.
    const energie = propre(corps.energie).toUpperCase() || (/\b(electrique|electric|elec|100 ?% ?elec\w*|ev|zoe|tesla|model [3sxy]|e-?2008?|leaf|id\.? ?[34]|ioniq 5|enyaq|spring)\b/.test(`${propre(corps.marque)} ${propre(corps.modele)}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? 'EL' : /\b(phev|hybride?|hybrid|hev|e-?tense|plug-?in|rechargeable|full hybrid)\b/.test(`${propre(corps.marque)} ${propre(corps.modele)}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? 'EH' : '');
    if (energie && !['ES', 'GO', 'EH', 'EE', 'EL', 'GP'].includes(energie)) throw new ErreurUtilisateur('Énergie inconnue.');
    const aujourdhui = this.cockpit.aujourdhui();
    const demain = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const date = lireDateSaisie(propre(corps.miseEnCirculation));
    if (date === false || (date && (date > demain || date < '1900-01-01'))) throw new ErreurUtilisateur('Date de 1re mise en circulation invalide : par exemple 15/03/2019.');
    const km = lireKmSaisi(propre(corps.km));
    if (km === false) throw new ErreurUtilisateur('Kilométrage invalide : par exemple 85 000.');
    // 1 870 000 pour 187 000 : un zéro de trop. Plus d'un million de km, ou bien plus que 200 000 km par an depuis la mise en circulation, n'est pas un compteur.
    const ans = date ? Math.max(1, (Date.parse(aujourdhui) - Date.parse(date)) / (365.25 * 86_400_000)) : null;
    if (km !== null && (km > 1_000_000 || (ans !== null && km > 200_000 * ans + 100_000))) throw new ErreurUtilisateur(`Kilométrage à vérifier : ${km.toLocaleString('fr-FR')} km${ans !== null ? ` pour une voiture de ${Math.round(ans)} an${Math.round(ans) > 1 ? 's' : ''}` : ''}, un chiffre en trop ?`);
    const texteSeul = (texte: string) => ({ type: 'texte' as const, texte });
    const faits: { predicat: string; valeur: Valeur }[] = [
      { predicat: 'vehicule.marque', valeur: texteSeul(marque) },
      { predicat: 'vehicule.modele', valeur: texteSeul(modele) },
      ...(plaque ? [{ predicat: 'vehicule.plaque', valeur: texteSeul(plaque) }] : []),
      ...(energie ? [{ predicat: 'vehicule.energie', valeur: texteSeul(energie) }] : []),
      // Dit par l'utilisateur (case J.1 : CTTE) : le régime des utilitaires s'applique, contrôle pollution annuel compris.
      ...(corps.utilitaire === true ? [{ predicat: 'vehicule.genre', valeur: texteSeul('CTTE') }] : []),
      // Moto ou scooter (case J.1 : MTL, MTT…) : contrôle technique des deux-roues (premier à 5 ans, puis tous les 3 ans), témoin d'usure des pneus.
      ...(corps.deuxRoues === true && corps.utilitaire !== true ? [{ predicat: 'vehicule.genre', valeur: texteSeul('MOTO') }] : []),
      ...(date ? [{ predicat: 'vehicule.date_premiere_immatriculation', valeur: { type: 'date' as const, date } }] : []),
      ...(km !== null ? [{ predicat: 'odometre.releve', valeur: { type: 'nombre' as const, nombre: km, unite: 'km' } }] : []),
    ];
    const resume = [`${marque} ${modele}`, plaque, km !== null ? `${km.toLocaleString('fr-FR')} km` : null].filter(Boolean).join(' · ');
    const r = this.cockpit.creerVehiculeDeclare(`Ma voiture : ${resume}`, faits);
    return { ...r, vehicule: this.cockpit.resumeVehicule(r.vehiculeId, true) };
  }

  /**
   * Export d'une autre appli (Drivvo, Fuelio, Simply Auto) : ce qui sera enregistré, sans rien enregistrer.
   * Ce qui est déjà dans l'appli (même plein, même entretien le même jour) est compté à part et ne sera pas ajouté deux fois.
   */
  apercuReprise(texte: string, vehiculeId?: string) {
    const lu = lireExportAppli(texte);
    if (!lu) throw new ErreurUtilisateur('Ce fichier n’est pas un export reconnu de Drivvo, Fuelio ou Simply Auto. Exportez l’historique en CSV depuis l’appli, puis choisissez ce fichier.');
    const cible = vehiculeId && this.cockpit.etat().vehicules.has(vehiculeId) ? vehiculeId : null;
    const nouveaux = this.repriseNouvelle(lu, cible);
    const dates = [...nouveaux.pleins, ...nouveaux.entretiens, ...nouveaux.depenses, ...nouveaux.releves].map((x) => x.date).sort();
    const kms = [...nouveaux.pleins, ...nouveaux.entretiens, ...nouveaux.releves].flatMap((x) => (x.km ? [{ date: x.date, km: x.km }] : [])).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
    const v = lu.vehicule;
    return {
      appli: lu.appli,
      voitureDuFichier: v && (v.marque || v.modele) ? [`${v.marque ?? ''} ${v.modele ?? ''}`.trim(), v.plaque].filter(Boolean).join(' · ') : null,
      cible: cible ? this.cockpit.resumeVehicule(cible, true) : null,
      pleins: nouveaux.pleins.length,
      entretiens: nouveaux.entretiens.slice(-5).reverse().map((e) => ({ date: e.date, libelle: e.libelle, km: e.km })),
      nbEntretiens: nouveaux.entretiens.length,
      depenses: nouveaux.depenses.length,
      periode: dates.length ? { debut: dates[0]!, fin: dates.at(-1)! } : null,
      dernierKm: kms.at(-1) ?? null,
      dejaLa: nouveaux.dejaLa,
      ignorees: lu.ignorees,
      autresVoitures: lu.autresVoitures,
    };
  }

  /** Ce qui manque encore dans l'appli : un plein, un entretien, une dépense déjà là (même jour, même quantité ou libellé) n'est pas repris. */
  private repriseNouvelle(lu: ExportAppli, cible: string | null) {
    if (!cible) return { ...lu, dejaLa: 0 };
    const etat = this.cockpit.etat();
    const cles = (predicat: string, cle: (a: Assertion) => string) => new Set(assertionsDe(etat, cible, predicat).map((a) => `${a.dateEffet}|${cle(a)}`));
    const pleins = cles('energie.plein', (a) => (a.valeur.type === 'plein' ? String(a.valeur.quantite) : ''));
    const ops = cles('operation.realisee', (a) => texteValeur(a).toLowerCase());
    const couts = cles('cout.depense', (a) => (a.valeur.type === 'montant' ? String(a.valeur.centimes) : ''));
    const releves = cles('odometre.releve', (a) => (a.valeur.type === 'nombre' ? String(a.valeur.nombre) : ''));
    const r = {
      ...lu,
      pleins: lu.pleins.filter((p) => !pleins.has(`${p.date}|${p.litres}`)),
      entretiens: lu.entretiens.filter((e) => !ops.has(`${e.date}|${e.libelle.toLowerCase()}`)),
      depenses: lu.depenses.filter((d) => !couts.has(`${d.date}|${d.centimes}`)),
      releves: lu.releves.filter((x) => !releves.has(`${x.date}|${x.km}`)),
    };
    return { ...r, dejaLa: lu.pleins.length + lu.entretiens.length + lu.depenses.length + lu.releves.length - r.pleins.length - r.entretiens.length - r.depenses.length - r.releves.length };
  }

  /**
   * Reprise confirmée : les pleins, relevés et dépenses dans un lot ; chaque entretien dans le sien (son kilométrage lui reste attaché).
   * Sans voiture désignée, celle du fichier est créée. Tous les lots sont rendus, pour tout annuler d'un geste.
   */
  reprendreHistorique(texte: string, vehiculeId?: string): ResultatImport {
    const lu = lireExportAppli(texte);
    if (!lu) throw new ErreurUtilisateur('Ce fichier n’est pas un export reconnu de Drivvo, Fuelio ou Simply Auto.');
    const lots: string[] = [];
    let cible = vehiculeId && this.cockpit.etat().vehicules.has(vehiculeId) ? vehiculeId : null;
    if (!cible) {
      const v = lu.vehicule;
      const c = this.creerVehicule({ marque: v?.marque || 'Ma voiture', modele: v?.modele || lu.appli, plaque: v?.plaque && normaliserSaisiePlaque(v.plaque) ? v.plaque : '' });
      cible = c.vehiculeId;
      lots.push(c.lotId);
    }
    const n = this.repriseNouvelle(lu, cible);
    const releve = (date: string, km: number | null) => (km ? [{ predicat: 'odometre.releve', valeur: { type: 'nombre' as const, nombre: km, unite: 'km' }, dateEffet: date }] : []);
    const VECTEURS: Record<string, string> = { gazole: 'gazole', essence: 'essence', e85: 'e85', gpl: 'gpl', gnv: 'gnv', adblue: 'adblue' };
    const faits = [
      ...n.pleins.flatMap((p) => [
        { predicat: 'energie.plein', valeur: { type: 'plein' as const, vecteur: VECTEURS[p.carburant] ?? 'carburant', quantite: p.litres, unite: 'L' as const, centimes: p.centimes, complet: p.complet, lieu: 'station' as const }, dateEffet: p.date },
        ...releve(p.date, p.km),
      ]),
      ...n.depenses.flatMap((d) => (d.centimes ? [{ predicat: 'cout.depense', valeur: { type: 'montant' as const, centimes: d.centimes, devise: 'EUR', categorie: d.categorie }, dateEffet: d.date }] : [])),
      ...n.releves.flatMap((x) => releve(x.date, x.km)),
    ];
    const nom = lu.appli;
    if (faits.length) lots.push(this.cockpit.declarerReprise(cible, `Historique repris de ${nom} : ${n.pleins.length} plein${n.pleins.length > 1 ? 's' : ''}, ${n.depenses.length} dépense${n.depenses.length > 1 ? 's' : ''}.`, `Repris de ${nom} (export CSV).`, faits));
    for (const e of n.entretiens) {
      lots.push(this.cockpit.declarerReprise(cible, `${e.libelle} (repris de ${nom})`, `Repris de ${nom} (export CSV).`, [
        { predicat: 'operation.realisee', valeur: { type: 'operation', libelle: e.libelle }, dateEffet: e.date },
        ...releve(e.date, e.km),
        ...(e.centimes ? [{ predicat: 'cout.depense', valeur: { type: 'montant' as const, centimes: e.centimes, devise: 'EUR', categorie: 'entretien' as const }, dateEffet: e.date }] : []),
      ]));
    }
    const dits = [n.pleins.length ? `${n.pleins.length} plein${n.pleins.length > 1 ? 's' : ''}` : '', n.entretiens.length ? `${n.entretiens.length} entretien${n.entretiens.length > 1 ? 's' : ''}` : '', n.depenses.length ? `${n.depenses.length} dépense${n.depenses.length > 1 ? 's' : ''}` : ''].filter(Boolean);
    return {
      documentId: '', lotId: lots[0] ?? null, lots, doublon: !dits.length, type: 'releve_csv', etat: 'applique', vehiculeId: cible, contradictions: [], nbAppliques: lots.length, nbProposes: 0,
      explication: dits.length ? `Historique de ${nom} repris : ${dits.join(', ')}.${n.dejaLa ? ` ${n.dejaLa} déjà dans l’appli, non ajouté${n.dejaLa > 1 ? 's' : ''} deux fois.` : ''}` : `Tout l’historique de ce fichier est déjà dans l’appli.`,
      vehicule: this.cockpit.resumeVehicule(cible, true),
    };
  }

  /** « C'est ma voiture » : le véhicule proposé par un document rejoint une voiture décrite à la main (sans plaque ni VIN). */
  reconnaitreVehicule(proposeId: string, cibleId: string) {
    this.verifierVehicule(proposeId);
    this.verifierVehicule(cibleId);
    try {
      this.cockpit.reconnaitreVehicule(proposeId, cibleId);
    } catch (e) {
      throw new ErreurUtilisateur((e as Error).message);
    }
    return { vehicule: this.cockpit.resumeVehicule(cibleId) };
  }

  /** Kilométrage absent d'une facture, ajouté par l'utilisateur à la date de la facture. */
  completerKilometrage(documentId: string, saisie: string) {
    const km = lireKmSaisi(saisie);
    if (km === null || km === false || km <= 0) throw new ErreurUtilisateur('Kilométrage invalide : par exemple 85 000.');
    const etat = this.cockpit.etat();
    const lot = [...etat.lots.values()].find((l) => l.documentId === documentId && l.etat !== 'annule' && l.vehiculeId);
    const date = lot && [...etat.assertions.values()].find((a) => a.lotId === lot.id && a.predicat === 'document.date' && a.statut !== 'retiree' && a.statut !== 'corrigee')?.dateEffet;
    if (!lot?.vehiculeId || !date) throw new ErreurUtilisateur('Ce document n’a pas de date lue : ajoutez le kilométrage depuis « Corriger ».');
    const aujourdhui = this.cockpit.aujourdhui();
    if (date > aujourdhui) throw new ErreurUtilisateur('La date lue sur ce document est dans le futur : corrigez-la d’abord.');
    for (const r of vueKilometrage(etat, lot.vehiculeId, aujourdhui).releves) {
      if ((r.date < date && r.km > km) || (r.date > date && r.km < km)) {
        throw new ErreurUtilisateur(`Kilométrage à vérifier : vous indiquez ${km.toLocaleString('fr-FR')} km le ${date.split('-').reverse().join('/')}, mais ${r.km.toLocaleString('fr-FR')} km sont connus le ${r.date.split('-').reverse().join('/')}. Si c’est ce relevé qui est faux, corrigez-le d’abord dans « Compteur ».`);
      }
    }
    return { assertionId: this.cockpit.completerKilometrage(documentId, km) };
  }

  defaireReconnaissance(cibleId: string) {
    this.verifierVehicule(cibleId);
    return this.cockpit.defaireReconnaissance(cibleId);
  }

  definirUsage(vehiculeId: string, usage: Usage) {
    this.verifierVehicule(vehiculeId);
    const avant = usageDe(this.cockpit.etat(), vehiculeId);
    return this.cockpit.declarerDemarche(vehiculeId, 'vehicule.usage', usage, usage === 'etude' ? "Véhicule mis à l’étude avant achat." : usage === 'vendue' ? 'Voiture vendue : son historique reste, ses rappels s’arrêtent.' : avant === 'vendue' ? 'Voiture remise dans votre garage : ses rappels reprennent.' : 'Véhicule acheté : il rejoint votre garage.');
  }

  annonce(vehiculeId: string, prix: string, km: string, source: string) {
    this.verifierVehicule(vehiculeId);
    const centimes = prix.trim() ? Math.round(Number(prix.replace(/\s/g, '').replace(',', '.')) * 100) : null;
    const kilometres = km.trim() ? Number(km.replace(/\D/g, '')) : null;
    if ((centimes !== null && !(centimes > 0)) || (kilometres !== null && !(kilometres >= 0 && kilometres < 2_000_000)) || (centimes === null && kilometres === null)) {
      throw new ErreurUtilisateur('Indiquez un prix et/ou un kilométrage valides.');
    }
    return this.cockpit.declarerAnnonce(vehiculeId, centimes, kilometres, source.slice(0, 200));
  }

  /**
   * Comparaison côte à côte (2 à 4 véhicules). Chaque valeur vient des mêmes vues que le reste de l'application :
   * null quand les documents ne permettent pas de la calculer, jamais une valeur inventée pour remplir la case.
   */
  comparer(ids: string[]) {
    const uniques = [...new Set(ids)].slice(0, 4);
    if (uniques.length < 2) throw new ErreurUtilisateur('Choisissez au moins deux véhicules.');
    uniques.forEach((id) => this.verifierVehicule(id));
    const etat = this.cockpit.etat();
    const aujourdhui = this.cockpit.aujourdhui();
    const garage = new Map(this.garage().map((g) => [g.id, g]));
    return uniques.map((id) => {
      const g = garage.get(id)!;
      const km = vueKilometrage(etat, id, aujourdhui);
      const dep = vueDepenses(etat, id);
      const ener = vueEnergie(etat, id);
      const pos = vuePossession(etat, id, aujourdhui);
      const ent = this.entretien(id);
      const ct = vueDernierCt(etat, id);
      const ctl = this.controle(id);
      const premiere = g.premiereImmatriculation;
      return {
        id, marque: g.marque, modele: g.modele, plaque: g.plaque, energie: g.energie, usage: g.usage, critair: g.critair,
        ageAnnees: premiere ? Math.floor((Date.parse(aujourdhui) - Date.parse(premiere)) / (365.25 * 86_400_000)) : null,
        kilometrage: km.dernier ? { km: km.dernier.km, date: km.dernier.date } : null,
        kmParAn: km.rythmeJournalier !== null ? Math.round(km.rythmeJournalier * 365) : null,
        depenses12Mois: g.depenses12Mois,
        depensesTotal: dep.totalCentimes,
        coutParKm: dep.coutParKm,
        consommation: ener.consommation[0] ?? null,
        energieParCentKm: ener.coutParCentKm,
        budget12Mois: g.budget12Mois ?? null,
        coutNetPossession: pos.coutNetCentimes,
        coutPossessionParKm: pos.coutParKm,
        entretienAVerifier: ent.composants.filter((c) => c.statut === 'a_verifier').length,
        entretienProuve: ent.composants.filter((c) => c.statut === 'a_jour').length,
        entretienTotal: ent.composants.length,
        dernierCt: ct && { date: ct.date, resultat: ct.resultat },
        prochaine: g.prochaine,
        couverture: ctl.couverture && { couvertes: ctl.couverture.couvertes, annees: ctl.couverture.annees },
        nbActions: g.nbActions,
      };
    });
  }

  /** Vue d'ensemble de tous les véhicules : de quoi choisir où agir en premier. */
  garage() {
    const etat = this.cockpit.etat();
    const aujourdhui = this.cockpit.aujourdhui();
    const ilYAUnAn = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - 365 * 86_400_000).toISOString().slice(0, 10);
    return this.vehicules().map((v) => {
      const d = this.tableauDeBord(v.id);
      const dep = vueDepenses(etat, v.id);
      // Le plus urgent d'abord, comme le dit l'écran : une échéance dépassée passe avant la prochaine à venir.
      const prochaine = [...d.echeances].filter((e) => e.joursRestants < 0).sort((a, b) => a.joursRestants - b.joursRestants)[0] ?? d.echeances.find((e) => e.joursRestants >= 0) ?? null;
      return {
        ...v,
        resume: d.resume,
        kilometrage: d.kilometrage.dernier,
        prioritaire: d.prioritaire && { titre: d.prioritaire.titre, gravite: d.prioritaire.gravite, joursRestants: d.prioritaire.joursRestants ?? null, ...(d.prioritaire.retardKm ? { retardKm: d.prioritaire.retardKm, ...(d.prioritaire.retardKmEnviron ? { retardKmEnviron: true } : {}) } : {}) },
        nbActions: (d.prioritaire ? 1 : 0) + d.suivantes.length + d.autres.length,
        prochaine,
        // « L'essentiel » en retard (vidange au kilométrage estimé, CT…) : la carte du garage le dit comme l'accueil.
        // Même ordre que la tuile « En retard » du cockpit : d'abord ce que dit « À faire en premier », puis pneus, plaquettes, CT, vidange.
        enRetard: (() => {
          const premier = ([[/^ct-/, 'ct'], [/^pneus-/, 'pneus'], [/^freins-plaquettes/, 'plaquettes'], [/^entretien-vidange/, 'vidange']] as const).find(([r]) => r.test(d.prioritaire?.id ?? ''))?.[1];
          const rang = (cle: string) => (cle === premier ? -1 : ['pneus', 'plaquettes', 'ct', 'vidange'].indexOf(cle));
          return (d.essentiel?.lignes ?? []).filter((l) => l.statut === 'depasse').sort((x, y) => rang(x.cle) - rang(y.cle)).map((l) => ({ libelle: l.libelle, restant: l.restant }));
        })(),
        depenses12Mois: dep.lignes.filter((l) => l.statut !== 'devis' && (l.date ?? '') >= ilYAUnAn).reduce((s, l) => s + l.centimes, 0),
        consommation: d.energie.consommation[0] ?? null,
        enAttente: d.enAttente,
        alertes: d.alertes.length,
        critair: d.critair && { classe: d.critair.classe, nonClasse: d.critair.nonClasse },
        budget12Mois: v.usage === 'possede' ? this.budget(v.id).totalCentimes : null,
        // Un rang d'urgence pour trier le garage comme l'écran de chaque voiture le dirait (les retards sont dans enRetard, plus haut).
        urgence: urgenceDe(d),
      };
    });
  }

  freins(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const r = this.pack.regles.freins;
    if (!r) throw new ErreurUtilisateur('Règles freins absentes du pack.');
    return vueFreins(this.cockpit.etat(), vehiculeId, r);
  }

  pneus(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const r = this.pack.regles.pneus;
    if (!r) throw new ErreurUtilisateur('Règles pneus absentes du pack.');
    return vuePneus(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), r);
  }

  demarches(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    return vueDemarches(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui(), this.definitionsDemarches);
  }

  /** Ouvre une démarche, ou déclare / prouve une de ses étapes. Chaque appel forme un lot annulable. */
  agirDemarche(vehiculeId: string, demarcheId: string, action: 'ouvrir' | 'declarer' | 'prouver', etapeId?: string, documentId?: string) {
    this.verifierVehicule(vehiculeId);
    const d = this.definitionsDemarches.find((x) => x.id === demarcheId);
    if (!d) throw new ErreurUtilisateur('Démarche inconnue.');
    if (action === 'ouvrir') return this.cockpit.declarerDemarche(vehiculeId, 'demarche.ouverte', d.id, `Démarche commencée : ${d.titre}.`);
    const e = d.etapes.find((x) => x.id === etapeId);
    if (!e) throw new ErreurUtilisateur('Étape inconnue.');
    if (action === 'declarer') return this.cockpit.declarerDemarche(vehiculeId, 'demarche.etape_declaree', `${d.id}:${e.id}`, `Étape déclarée faite, sans document : ${e.titre}.`);
    const etat = this.cockpit.etat();
    const lot = [...etat.lots.values()].find((l) => l.documentId === documentId && l.etat !== 'annule');
    if (!documentId || !etat.documents.has(documentId) || (lot && lot.vehiculeId && lot.vehiculeId !== vehiculeId)) throw new ErreurUtilisateur('Document de preuve introuvable pour ce véhicule.');
    return this.cockpit.declarerDemarche(vehiculeId, 'demarche.etape_prouvee', `${d.id}:${e.id}`, `Étape prouvée par un document : ${e.titre}.`, documentId);
  }

  /**
   * Rappels de tous les véhicules possédés, échéances dépassées ou à moins de `horizonJours`.
   * Calculés à la demande, sans envoi : l'interface peut les afficher en notification locale.
   */
  /**
   * Ce qui a reçu « Je ne sais pas » (vidange, plaquettes, pneus, date du contrôle technique) : à faire vérifier deux semaines après la réponse.
   * Passé ce jour, la date tombe : le rappel reste « dès que possible » tant que la réponse manque, au lieu de disparaître du calendrier et de l'agenda.
   */
  private inconnusAVerifier(id: string, vue: { essentiel?: { lignes: LigneEssentiel[] } | null; echeances?: { libelle: string; date: string }[] }, aujourdhui: string): { libelle: string; date: string; joursRestants: number }[] {
    const lignes = (vue.essentiel?.lignes ?? []).filter((l) => l.sansReponse);
    const inconnus = lignes.filter((l) => l.cle === 'vidange' || l.cle === 'plaquettes' || l.cle === 'pneus');
    const ctInconnu = lignes.some((l) => l.cle === 'ct' && l.quand === 'Date à vérifier');
    if (!inconnus.length && !ctInconnu) return [];
    const repondu = assertionsDe(this.cockpit.etat(), id, 'entretien.historique_inconnu').map((a) => a.dateEffet ?? aujourdhui).sort().at(-1) ?? aujourdhui;
    const date = new Date(Date.parse(`${repondu}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10);
    const jours = (d: string) => Math.max(0, Math.round((Date.parse(d) - Date.parse(aujourdhui)) / 86_400_000));
    const joursRestants = jours(date);
    // Un seul essieu inconnu (l'avant changé, l'arrière jamais dit) : le rappel le nomme, au lieu de tout dire « historique inconnu ».
    const noms = inconnus.map((l) => `${l.libelle.toLowerCase()}${/^l’arrière|vérifier l’arrière/.test(`${l.restant ?? ''}|${l.affiche ?? ''}`) ? ' arrière' : /^l’avant|vérifier l’avant/.test(`${l.restant ?? ''}|${l.affiche ?? ''}`) ? ' avant' : ''}`);
    // Vidange connue : « au prochain passage au garage », c'est la vidange prévue. Le rappel tombe ce jour-là, pas deux semaines après la réponse,
    // où il sonnerait sans rendez-vous derrière (plaquettes et pneus d'historique inconnu ne pressent pas).
    const vidange = inconnus.some((l) => l.cle === 'vidange') ? undefined
      : (vue.echeances ?? []).filter((e) => /vidange|r[ée]vision/i.test(e.libelle) && e.date > date).map((e) => e.date).sort()[0];
    // La date affichée sur la ligne (date de vérification par défaut) est celle du rappel : l'écran et la notification disent le même jour.
    const dateInconnus = inconnus.map((l) => l.dateVerification).filter((x): x is string => !!x).sort()[0] ?? vidange ?? date;
    const dateCt = lignes.find((l) => l.cle === 'ct')?.dateVerification ?? date;
    return [
      ...(inconnus.length ? [{ libelle: `Faire vérifier au garage : ${noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0]} (historique inconnu)`, date: dateInconnus, joursRestants: jours(dateInconnus) }] : []),
      ...(ctInconnu ? [{ libelle: 'Vérifier la date du dernier contrôle technique (vignette du pare-brise)', date: dateCt, joursRestants: jours(dateCt) }] : []),
    ];
  }

  rappels(horizonJours = 183) {
    return this.vehicules()
      .filter((v) => v.usage === 'possede')
      .flatMap((v) => {
        const d = this.tableauDeBord(v.id);
        // Les contrôles « dès que possible » (repère passé, sans date) : aujourd'hui dans l'agenda, comme demain matin au calendrier.
        const aujourdhui = this.cockpit.aujourdhui();
        return [
          ...d.echeances
            .filter((e) => e.joursRestants <= horizonJours)
            .map((e) => ({ vehiculeId: v.id, vehicule: d.resume, libelle: e.libelle, date: e.date, joursRestants: e.joursRestants, ...(e.estimee ? { estimee: true } : {}), ...(e.auMois ? { auMois: true } : {}), ...(e.retardKm ? { retardKm: e.retardKm, ...(e.retardKmEnviron ? { retardKmEnviron: true } : {}) } : {}) })),
          ...aControlerSansDate(d).map((libelle) => ({ vehiculeId: v.id, vehicule: d.resume, libelle, date: aujourdhui, joursRestants: 0, desQuePossible: true as const })),
          // « Je ne sais pas » : le rappel de faire vérifier, daté deux semaines après la réponse, puis « dès que possible » tant que rien n'est dit.
          ...this.inconnusAVerifier(v.id, d, aujourdhui).map((r) => r.date > aujourdhui
            ? { vehiculeId: v.id, vehicule: d.resume, libelle: r.libelle, date: r.date, joursRestants: r.joursRestants }
            : { vehiculeId: v.id, vehicule: d.resume, libelle: r.libelle, date: aujourdhui, joursRestants: 0, desQuePossible: true as const }),
        ];
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Alertes à venir (un mois puis une semaine avant chaque échéance datée, et le jour même si demandé), pour une voiture ou tout le garage.
   * Rien n'est envoyé : c'est la liste qu'une application installée programme en notifications locales du téléphone.
   */
  alertes(vehiculeId?: string, options: { jourMeme?: boolean } = {}): Alerte[] {
    const ids = vehiculeId ? [vehiculeId] : this.vehicules().filter((v) => v.usage === 'possede').map((v) => v.id);
    const aujourdhui = this.cockpit.aujourdhui();
    // Réglage « Me prévenir le jour même » : une alerte de plus, à la date de l'échéance, en plus du mois et de la semaine avant.
    return ids.flatMap((id) => {
      const vue = this.tableauDeBord(id);
      // « Je ne sais pas » (vidange, plaquettes, pneus, date du contrôle) : le rappel de faire vérifier sonne le jour dit, puis relance s'il reste sans réponse.
      // Sans lui, une voiture d'occasion décrite à la main n'aurait aucune notification.
      // « À faire contrôler » sans date (pneus au repère passé, contrôle technique en retard) : une semaine après la dernière réponse donnée
      // pour cette voiture, date stable d'un jour à l'autre, puis les relances du retard tant que rien n'est dit.
      const derniere = [...this.cockpit.etat().assertions.values()].filter((a) => a.vehiculeId === id).map((a) => jourLocal(a.enregistreeLe)).sort().at(-1) ?? aujourdhui;
      const ancre = new Date(Date.parse(`${derniere}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
      const sansDate = aControlerSansDate(vue).map((libelle) => ({ libelle, date: ancre, joursRestants: Math.round((Date.parse(ancre) - Date.parse(aujourdhui)) / 86_400_000) }));
      const aVerifier = alertesEcheances(id, vue.resume, [...this.inconnusAVerifier(id, vue, aujourdhui), ...sansDate], aujourdhui, [0]).map((a) => ({ ...a, rappelDuJour: true as const, texte: a.joursAvant < 0 ? `${a.texte.replace(/ : [^:]*$/, '')} : toujours à faire` : a.texte.replace(/ : aujourd’hui$/, '') }));
      return alertesEcheances(id, vue.resume, vue.echeances, aujourdhui, )
        .concat(options.jourMeme ? alertesEcheances(id, vue.resume, vue.echeances, aujourdhui, [0]).filter((a) => a.joursAvant === 0 && a.date === a.echeance) : [])
        .concat(aVerifier);
    }).filter((a, i, toutes) => toutes.findIndex((b) => b.id === a.id) === i).sort((a, b) => a.date.localeCompare(b.date));
  }

  /** Échéances au format iCalendar, à importer dans un agenda : rien n'est envoyé nulle part. Sans véhicule, tout le garage. */
  agenda(vehiculeId?: string): string {
    const ids = vehiculeId ? [vehiculeId] : this.vehicules().filter((v) => v.usage === 'possede').map((v) => v.id);
    const echapper = (t: string) => t.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n|\r/g, '\\n');
    // RFC 5545 : une ligne tient en 75 octets ; au-delà elle se replie (retour à la ligne puis une espace), sans couper un caractère.
    const plier = (ligne: string) => {
      const morceaux: string[] = [];
      const encodeur = new TextEncoder();
      let courant = '';
      let octets = 0;
      for (const c of ligne) {
        const poids = encodeur.encode(c).length;
        if (octets + poids > (morceaux.length ? 74 : 75)) { morceaux.push(courant); courant = ''; octets = 0; }
        courant += c; octets += poids;
      }
      return [...morceaux, courant].join('\r\n ');
    };
    const aujourdhui = this.cockpit.aujourdhui();
    const compact = (iso: string) => iso.replaceAll('-', '');
    const horodatage = `${compact(this.cockpit.aujourdhui())}T000000Z`;
    // Le numéro de version monte chaque jour, et aussi à chaque saisie du même jour (une date corrigée le jour même remplace l'ancien rappel).
    const sequence = Math.round(Date.parse(`${aujourdhui}T00:00:00Z`) / 86_400_000) - 20_000 + this.cockpit.etat().lots.size;
    const emis = new Set<string>();
    const evts = ids.flatMap((id) => {
      const vue = this.tableauDeBord(id);
      // Un calendrier de rappels ne reçoit que ce qui est à venir : une échéance passée se lit dans l'appli.
      // Une échéance dite au mois et tombant ce mois-ci (« vidange : ce mois-ci ») est due maintenant, pas passée : elle part demain matin.
      const demain = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      const vus = new Map<string, number>();
      // Un entretien en retard (vidange au kilométrage estimé, contrôle technique) ne doit pas disparaître du calendrier : il part demain matin, « en retard ».
      const entretien = (e: (typeof vue.echeances)[number]) => !/^Note : /.test(e.libelle) && (e.km !== undefined || /vidange|contr[ôo]le technique|plaquettes|pneus|courroie|distribution|freins/i.test(e.libelle));
      // Plaquettes ou pneus « à faire contrôler » (repère passé, mesure proche du minimum) n'ont plus de date : sans rien au calendrier,
      // le rappel promis disparaîtrait. Il part demain matin, une fois, « dès que possible ». « Je ne sais pas » n'en crée pas.
      // « à la prochaine révision » : le jour de la révision prévue (la vidange), pas demain matin.
      const revision = vue.echeances.filter((e) => /vidange|r[ée]vision/i.test(e.libelle) && e.date > demain).map((e) => e.date).sort()[0];
      const aControler = aControlerSansDate(vue).map((libelle) => (revision && / à la prochaine révision$/.test(libelle) ? { libelle, date: revision, joursRestants: Math.round((Date.parse(revision) - Date.parse(aujourdhui)) / 86_400_000), aControler: true as const } : { libelle, date: demain, joursRestants: 1, aControler: true as const }));
      // « Je ne sais pas » (voiture sans carnet) : aucune date n'est inventée, mais un rappel dit de faire vérifier ce qui est inconnu.
      // Daté deux semaines après la réponse : c'est « au prochain passage au garage », une fois, pas « dès que possible » trois mois de suite.
      const aVerifier = this.inconnusAVerifier(id, vue, aujourdhui).map((r) => ({ ...r, date: r.date < demain ? demain : r.date, aControler: true as const, ...(r.date > demain ? { plusTard: true as const } : {}) }));
      return [...vue.echeances, ...aControler, ...aVerifier].map((e) => ('auMois' in e && e.auMois && e.date < aujourdhui && e.date.slice(0, 7) === aujourdhui.slice(0, 7) ? { ...e, date: demain, ceMois: e.date }
        : e.date < aujourdhui && entretien(e) ? { ...e, date: demain, enRetard: e.date }
        // Dû aujourd'hui : l'alarme de 9 h serait peut-être déjà passée au moment de l'import. Il part demain matin, comme « dès que possible ».
        : e.date === aujourdhui && entretien(e) ? { ...e, date: demain } : e)).filter((e) => e.date >= aujourdhui).map((e) => {
        const fin = new Date(Date.parse(`${e.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        // Identifiant stable d'un téléchargement à l'autre (sans la date) : réimporté, le rappel de vidange remplace l'ancien au lieu de s'y ajouter.
        // Les rappels « Je ne sais pas » gardent le même identifiant quand leur texte change (« vidange, plaquettes et pneus », puis « pneus ») :
        // réimporté, le rappel est mis à jour au lieu d'en ajouter un second.
        const sujet = /^Faire vérifier au garage : /.test(e.libelle) && 'aControler' in e ? 'verifier-garage' : /^Vérifier la date du dernier contrôle technique/.test(e.libelle) ? 'verifier-ct'
          // Le premier contrôle, une fois passé, devient « Prochain contrôle technique » : même rappel, même identifiant (l'ancien est remplacé, pas doublé).
          : e.libelle === 'Premier contrôle technique' ? 'Prochain contrôle technique'
          // « Changer les pneus (arrière, 2,5 mm) » puis « (arrière, 2 mm) » : le même rappel, mis à jour, pas un second laissé au calendrier.
          : /^Changer les (?:pneus|plaquettes de frein) \(/.test(e.libelle) ? e.libelle.replace(/ \(.*\)$/, '')
          : e.libelle.replace(/ \((?:conseil habituel|votre rappel)\)$/, '');
        const uid = sha256Hex(`${id}|${sujet}|${vus.get(sujet) ?? 0}`).slice(0, 24);
        emis.add(`${id}|${sujet}`);
        vus.set(sujet, (vus.get(sujet) ?? 0) + 1);
        // Un rendez-vous noté avec son heure (« rdv garage jeudi 8h30 ») : à cette heure-là, heure locale du téléphone, pour une heure.
        const heure = /^Note : /.test(e.libelle) ? heureDite(e.libelle.slice(7)) : null;
        const quand = heure
          ? [`DTSTART:${compact(e.date)}T${heure.replace(':', '')}00`, `DTEND:${compact(e.date)}T${String(Number(heure.slice(0, 2)) + 1).padStart(2, '0')}${heure.slice(3)}00`]
          : [`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(fin)}`];
        // Deux alertes : quatre semaines avant (le temps de prendre rendez-vous), puis deux semaines avant.
        // Seulement celles qui peuvent encore sonner ; à 9 h du matin (l'événement dure la journée, qui commence à minuit).
        // Avec une heure : la veille à la même heure, puis une heure avant.
        // Une note sans heure (« rdv pneus demain matin ») : la veille à 18 h, puis le jour même à 7 h. Quatre semaines avant n'a pas de sens pour un rendez-vous.
        // L'alarme est ce qui s'affiche sur le téléphone : elle nomme la voiture, sinon deux voitures sonnent pareil.
        const alarme = (d: string, t: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${d}`, `DESCRIPTION:${echapper(`${vue.resume} · ${t}`)}`, 'END:VALARM'];
        const note = /^Note : /.test(e.libelle) ? e.libelle.slice(7) : null;
        const alarmes = heure
          ? [['-P1D', 'Demain'], ['-PT1H', 'Dans une heure']].filter(([d]) => d === '-PT1H' || e.date > aujourdhui).map(([d, t]) => alarme(d!, `${t} : ${note}`))
          : note !== null ? [...(e.date > aujourdhui ? [alarme('-PT6H', `Demain : ${note}`)] : []), alarme('PT7H', `Aujourd’hui : ${note}`)]
          : 'ceMois' in e ? [alarme('PT9H', `${e.libelle.replace(/ \((conseil habituel|votre rappel)\)/, '')} : à faire ce mois-ci`)]
          // Le contrôle technique se passe dans un centre de contrôle, pas au garage ; « à la prochaine révision » n'est pas « dès que possible ».
          : 'aControler' in e ? [alarme('PT9H', /contr[ôo]le technique|pollution/i.test(e.libelle) ? `${e.libelle} : dès que possible, dans un centre de contrôle` : / à la prochaine révision$/.test(e.libelle) ? `${e.libelle}` : 'plusTard' in e ? `${e.libelle} : au prochain passage au garage` : `${e.libelle} : dès que possible, au prochain passage au garage`)]
          : 'enRetard' in e ? [alarme('PT9H', `${e.libelle.replace(/ \((conseil habituel|votre rappel)\)/, '')} : en retard, à faire dès que possible`)]
          : alertesEcheances(id, vue.resume, [e], aujourdhui).map((a) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${a.joursAvant > 0 ? `-P${a.joursAvant - 1}DT15H` : 'PT9H'}`, `DESCRIPTION:${echapper(`${vue.resume} · ${a.texte}`)}`, 'END:VALARM']);
        return [
          'BEGIN:VEVENT', `UID:${uid}@cockpit-auto.local`, `DTSTAMP:${horodatage}`, `SEQUENCE:${sequence}`, ...quand,
          `SUMMARY:${echapper(`${'enRetard' in e ? 'En retard : ' : ''}${'aControler' in e ? `${e.libelle} · ${vue.resume}${/ à la prochaine révision$/.test(e.libelle) || 'plusTard' in e ? '' : ' · dès que possible'}` : titreEcheance('ceMois' in e ? { ...e, date: e.ceMois } : 'enRetard' in e ? { ...e, date: e.enRetard as string } : e, vue.resume)}`)}${heure ? echapper(` · ${heureFr(heure)}`) : ''}`, `DESCRIPTION:${echapper('Rappel préparé par Cockpit automobile, d’après ce que vous lui avez indiqué.')}`,
          // À faire dès que possible ou en retard : l'agenda du téléphone ne sait pas quand c'est fait, le rappel revient chaque mois (trois fois), au lieu de sonner une fois puis se taire.
          ...(('aControler' in e && !/ à la prochaine révision$/.test(e.libelle) && !('plusTard' in e)) || 'enRetard' in e ? ['RRULE:FREQ=MONTHLY;COUNT=3'] : []),
          ...alarmes.flat(),
          'END:VEVENT',
        ].map(plier).join('\r\n');
      });
    });
    // Un « Je ne sais pas » remplacé depuis par une vraie réponse : le rappel « à vérifier » qu'il avait mis au calendrier est annulé
    // (même identifiant, STATUS:CANCELLED), sinon il sonnerait encore pour une information désormais connue.
    const annules = ids.flatMap((id) => {
      const etat = this.cockpit.etat();
      const inconnues = [...etat.assertions.values()].filter((a) => a.vehiculeId === id && a.predicat === 'entretien.historique_inconnu');
      const deja = inconnues.map((a) => texteValeur(a));
      if (!deja.length) return [];
      // Un rappel « à vérifier » n'a pu être importé que si la réponse est d'un autre jour que ce qui l'a rendu inutile ; annoncé deux mois au plus.
      const jourDe = (a: { enregistreeLe: string }) => jourLocal(a.enregistreeLe);
      const dernierJour = [...etat.assertions.values()].filter((a) => a.vehiculeId === id).map(jourDe).sort().at(-1) ?? aujourdhui;
      if (!inconnues.some((a) => jourDe(a) < dernierJour) || dernierJour < ajouterMois(aujourdhui, -2)) return [];
      const vue = this.tableauDeBord(id);
      const encore: string[] = this.inconnusAVerifier(id, vue, aujourdhui).map((r) => (/^Vérifier la date du dernier contrôle/.test(r.libelle) ? 'verifier-ct' : 'verifier-garage'));
      const possibles = [...(deja.some((t) => /^(vidange|plaquettes|pneus)/.test(t)) ? ['verifier-garage'] : []), ...(deja.some((t) => t === 'ct') ? ['verifier-ct'] : [])];
      return possibles.filter((k) => !encore.includes(k)).map((k) => [
        'BEGIN:VEVENT', `UID:${sha256Hex(`${id}|${k}|0`).slice(0, 24)}@cockpit-auto.local`, `DTSTAMP:${horodatage}`, `SEQUENCE:${sequence}`,
        `DTSTART;VALUE=DATE:${compact(aujourdhui)}`, 'STATUS:CANCELLED', `SUMMARY:${echapper(`Rappel retiré : ${k === 'verifier-ct' ? 'date du contrôle technique désormais connue' : 'Faire vérifier au garage (plus nécessaire)'} · ${vue.resume}`)}`, 'END:VEVENT',
      ].map(plier).join('\r\n'));
    });
    // Contre-visite passée (ou contrôle complet refait) : le rappel « Contre-visite » mis au calendrier avant est annulé sous le même identifiant,
    // sinon il sonnerait encore pour une obligation remplie. Seulement si un contrôle défavorable a été noté un jour (sinon ce rappel n'a jamais existé).
    const SUJETS_CV = ['Contre-visite', 'Vérifier si la contre-visite a été passée', 'Validité du contrôle technique (contrôle complet à refaire)'];
    const cvAnnules = ids.flatMap((id) => {
      const etat = this.cockpit.etat();
      // Un contrôle défavorable de moins de six mois : au-delà, un rappel exporté alors est passé depuis longtemps.
      const recent = ajouterMois(aujourdhui, -6);
      const defavorable = [...etat.assertions.values()].some((a) => a.vehiculeId === id && a.predicat === 'ct.resultat' && a.valeur.type === 'texte' && a.valeur.texte.startsWith('defavorable') && (a.dateEffet ?? '') >= recent);
      if (!defavorable || SUJETS_CV.some((k) => emis.has(`${id}|${k}`))) return [];
      const resume = this.tableauDeBord(id).resume;
      const cvInconnue = [...etat.assertions.values()].some((a) => a.vehiculeId === id && a.predicat === 'entretien.historique_inconnu' && texteValeur(a) === 'ct-contre-visite');
      return SUJETS_CV.slice(0, cvInconnue ? 2 : 1).map((k) => [
        'BEGIN:VEVENT', `UID:${sha256Hex(`${id}|${k}|0`).slice(0, 24)}@cockpit-auto.local`, `DTSTAMP:${horodatage}`, `SEQUENCE:${sequence}`,
        `DTSTART;VALUE=DATE:${compact(aujourdhui)}`, 'STATUS:CANCELLED', `SUMMARY:${echapper(`Rappel retiré : ${k.replace(/ \(.*\)$/, '')} · ${resume}`)}`, 'END:VEVENT',
      ].map(plier).join('\r\n'));
    });
    // Un rendez-vous noté puis supprimé, marqué fait ou retapé pour un autre jour : l'ancien événement est annulé sous son identifiant,
    // sinon l'agenda du téléphone garde le rendez-vous de jeudi en plus de celui de lundi. Seuls les rendez-vous encore à venir.
    const notesAnnulees = ids.flatMap((id) => {
      const textes = new Set([...this.cockpit.etat().assertions.values()]
        .filter((a) => a.vehiculeId === id && a.predicat === 'pense_bete.note' && a.valeur.type === 'pense_bete' && !!a.valeur.date && a.valeur.date >= aujourdhui)
        .map((a) => `Note : ${(a.valeur as { texte: string }).texte}`)
        .filter((k) => !emis.has(`${id}|${k}`)));
      if (!textes.size) return [];
      const resume = this.tableauDeBord(id).resume;
      return [...textes].map((k) => [
        'BEGIN:VEVENT', `UID:${sha256Hex(`${id}|${k}|0`).slice(0, 24)}@cockpit-auto.local`, `DTSTAMP:${horodatage}`, `SEQUENCE:${sequence}`,
        `DTSTART;VALUE=DATE:${compact(aujourdhui)}`, 'STATUS:CANCELLED', `SUMMARY:${echapper(`Rappel retiré : ${k.slice(7)} · ${resume}`)}`, 'END:VEVENT',
      ].map(plier).join('\r\n'));
    });
    // Pneus ou plaquettes passés de « à contrôler » à « à changer » (ou l'inverse) : l'ancien rappel, sous un autre identifiant, est annulé,
    // sinon les deux restent dans l'agenda du téléphone après réimport.
    const usureAnnulees = ids.flatMap((id) => {
      const resume = this.tableauDeBord(id).resume;
      // Un ancien rappel n'a pu être importé que si l'organe a changé un autre jour que la création de la voiture,
      // et l'annulation ne se renvoie que deux mois : au-delà, elle reviendrait dans chaque fichier, datée du jour.
      const toutes = [...this.cockpit.etat().assertions.values()].filter((a) => a.vehiculeId === id);
      const premierJour = toutes.map((a) => jourLocal(a.enregistreeLe)).sort()[0] ?? aujourdhui;
      const changementPlausible = (organe: string) => {
        const rx = organe === 'pneus' ? /pneu/i : /plaquette|frein/i;
        const dernier = toutes.filter((a) => rx.test(a.predicat) || rx.test(texteValeur(a))).map((a) => jourLocal(a.enregistreeLe)).sort().at(-1);
        return !!dernier && dernier > premierJour && dernier >= ajouterMois(aujourdhui, -2);
      };
      return [['pneus', 'Faire contrôler les pneus', 'Faire contrôler les pneus à la prochaine révision', 'Changer les pneus'], ['plaquettes', 'Faire contrôler les plaquettes de frein', 'Faire contrôler les plaquettes de frein à la prochaine révision', 'Changer les plaquettes de frein']]
        // Seulement les transitions vraisemblables (sinon le premier calendrier annoncerait des rappels jamais importés) :
        // « à changer » émis annule « à contrôler » ; « à changer » disparu après un changement de moins de six mois s'annule.
        .flatMap(([organe, ...sujets]) => {
          if (!changementPlausible(organe!)) return [];
          const changer = sujets.find((k) => k.startsWith('Changer'))!;
          if (emis.has(`${id}|${changer}`)) return sujets.filter((k) => k !== changer && !emis.has(`${id}|${k}`));
          const recent = ajouterMois(aujourdhui, -6);
          const change = assertionsDe(this.cockpit.etat(), id, 'operation.realisee').some((x) => (x.dateEffet ?? '') >= recent && new RegExp(`remplacement des ${organe === 'pneus' ? 'pneus' : 'plaquettes'}`, 'i').test(texteValeur(x)));
          return change && sujets.some((k) => emis.has(`${id}|${k}`)) ? [changer] : [];
        })
        .map((k) => [
          'BEGIN:VEVENT', `UID:${sha256Hex(`${id}|${k}|0`).slice(0, 24)}@cockpit-auto.local`, `DTSTAMP:${horodatage}`, `SEQUENCE:${sequence}`,
          `DTSTART;VALUE=DATE:${compact(aujourdhui)}`, 'STATUS:CANCELLED', `SUMMARY:${echapper(`Rappel remplacé : ${k} · ${resume}`)}`, 'END:VEVENT',
        ].map(plier).join('\r\n'));
    });
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cockpit automobile//FR', 'CALSCALE:GREGORIAN', ...evts, ...annules, ...cvAnnules, ...notesAnnulees, ...usureAnnulees, 'END:VCALENDAR', ''].join('\r\n');
  }

  private verifierVehicule(vehiculeId: string) {
    if (!this.cockpit.etat().vehicules.has(vehiculeId)) throw new ErreurUtilisateur('Véhicule inconnu.');
  }

  depenses(vehiculeId: string) {
    const etat = this.cockpit.etat();
    const d = vueDepenses(etat, vehiculeId);
    return { ...d, libelles: LIBELLES_CATEGORIES, energie: vueEnergie(etat, vehiculeId) };
  }

  kilometrage(vehiculeId: string) {
    const k = vueKilometrage(this.cockpit.etat(), vehiculeId, this.cockpit.aujourdhui());
    return { ...k, releves: k.releves.map((r) => ({ date: r.date, km: r.km, nature: r.assertion.nature, assertionId: r.assertion.id })) };
  }

  dossier(vehiculeId: string) {
    const etat = this.cockpit.etat();
    const lots = [...etat.lots.values()].filter((l) => l.vehiculeId === vehiculeId);
    const docs = new Map<string, { lotId: string; etat: string }>();
    for (const l of lots) docs.set(l.documentId, { lotId: l.id, etat: l.etat });
    return [...etat.documents.values()]
      .filter((d) => docs.has(d.id) && !d.efface && !(d.type === 'texte_libre' && (d.nomOriginal === 'saisie' || d.nomOriginal === 'démarche')))
      .map((d) => ({
        id: d.id, nom: d.nomOriginal, type: d.type, recuLe: d.recuLe, typeMime: d.typeMime, ocr: d.confianceOcr ?? null,
        nbPages: d.pages.length, lotId: docs.get(d.id)!.lotId, etat: docs.get(d.id)!.etat,
        nbInformations: assertionsDe(etat, vehiculeId).filter((a) => a.preuve?.documentId === d.id).length,
        sensible: d.type === 'carte_grise' || d.type === 'attestation_assurance' || d.type === 'avis_contravention',
      }))
      .sort((a, b) => b.recuLe.localeCompare(a.recuLe));
  }

  /** Aperçu de ce qu'un acheteur recevrait dans le dossier vendeur. */
  async documentCaviarde(documentId: string): Promise<ApercuCaviarde | null> {
    const etat = this.cockpit.etat();
    const d = etat.documents.get(documentId);
    if (!d) return null;
    // Même document, même journal : même aperçu (l'image est coûteuse à produire).
    const cle = `${documentId}|${this.journal.toutes().length}`;
    const connu = this.cacheCaviarde.get(cle);
    if (connu) return connu;
    const r = await this.calculerCaviarde(etat, d);
    this.cacheCaviarde.clear();
    this.cacheCaviarde.set(cle, r);
    return r;
  }

  private async calculerCaviarde(etat: ReturnType<Cockpit['etat']>, d: DocumentRecu): Promise<ApercuCaviarde> {
    if (d.type === 'carte_grise' || d.type === 'attestation_assurance' || d.type === 'avis_contravention' || d.type === 'texte_libre') {
      const raison = d.type === 'carte_grise' ? "La carte grise n’est jamais incluse dans le dossier vendeur." : d.type === 'attestation_assurance' ? "L’attestation d’assurance est personnelle : elle n’est pas incluse dans le dossier vendeur." : d.type === 'avis_contravention' ? "Un avis de contravention est personnel : il n’est pas inclus dans le dossier vendeur." : 'Vos notes personnelles ne sont pas incluses dans le dossier vendeur.';
      return { exclu: true, raison, pages: [] };
    }
    return {
      exclu: false, raison: null,
      pages: (await this.pagesApercu(etat, d)).map((p) => ({ page: p.page, texte: p.texte, nbMasques: p.nbMasques, image: p.image ? `data:image/png;base64,${base64(p.image)}` : null })),
    };
  }

  /**
   * Pages de l'aperçu caviardé : image réduite (1 400 px au plus), décodée par la plateforme quand elle le peut,
   * bien plus rapide à produire qu'en pleine résolution. L'export du dossier vendeur garde la pleine résolution.
   */
  private async pagesApercu(etat: ReturnType<Cockpit['etat']>, d: DocumentRecu) {
    const COTE = 1400;
    if (!this.decoderImage) return caviarderDocument(etat, this.coffre, d, { coteMax: COTE });
    const connues = valeursIdentite(etat, d.id);
    const images = imagesDuDocument(this.coffre, d);
    const pages = [];
    for (const [i, texte] of d.pages.entries()) {
      const plages = plagesSensibles(texte, connues);
      const fichier = images[i];
      const mots = d.mots?.[i];
      const octets = fichier && mots ? this.coffre.lire(fichier) : null;
      let image: Uint8Array | null = null;
      if (octets && mots) {
        const decode = await this.decoderImage(octets, COTE).catch(() => null);
        if (decode) {
          masquer(decode.image, mots, plages, decode.echelle);
          image = ecrirePng(decode.image, 1);
        } else image = imageCaviardee(octets, mots, plages, { coteMax: COTE });
      }
      pages.push({ page: i + 1, image, texte: texteCaviarde(texte, plages), nbMasques: plages.length });
    }
    return pages;
  }

  document(documentId: string) {
    const etat = this.cockpit.etat();
    const d = etat.documents.get(documentId);
    if (!d || d.efface || !d.empreinte) return null;
    const fichiers = this.coffre.noms().filter((f) => f.startsWith(d.empreinte));
    // Un document reclassé ou attribué à une autre voiture a plusieurs lots : on montre le dernier encore valable, pas le premier annulé.
    const lots = [...etat.lots.values()].filter((l) => l.documentId === documentId);
    const lot = lots.filter((l) => l.etat !== 'annule').at(-1) ?? lots.at(-1);
    const lotsAnnules = new Set(lots.filter((l) => l.etat === 'annule' && l.id !== lot?.id).map((l) => l.id));
    return {
      id: d.id, nom: d.nomOriginal, type: d.type, typeMime: d.typeMime, recuLe: d.recuLe, confianceType: d.confianceType,
      confianceOcr: d.confianceOcr ?? null, pages: d.pages, mots: d.mots ?? null,
      images: d.mots ? d.pages.map((_, i) => fichiers.find((f) => f.endsWith(`.page${i + 1}.png`)) ?? (i === 0 ? fichiers.find((f) => /\.(jpe?g|png|webp)$/i.test(f)) : undefined) ?? null) : null,
      original: fichiers.find((f) => !f.includes('.page')) ?? null,
      lot: lot && { id: lot.id, etat: lot.etat, explication: lot.explication, contradictions: lot.contradictions, vehiculeId: lot.vehiculeId },
      assertions: [...etat.assertions.values()].filter((a) => a.preuve?.documentId === documentId && a.statut !== 'retiree' && !lotsAnnules.has(a.lotId)).map((a) => ({ ...this.assertionVue(a), preuve: a.preuve })),
      // Travaux proposés (devis, ou conseils sur une facture) : ce que disent les autres documents, sans avis.
      avantDevis: lot?.vehiculeId && lot.etat !== 'annule' ? avantDevis(etat, lot.vehiculeId, lot.id, this.pack.regles.entretien_reperes?.composants) : null,
    };
  }

  /** Efface définitivement un document : contenu réécrit dans le journal, originaux supprimés, puis vérification. */
  effacerDocument(documentId: string) {
    const d = this.cockpit.etat().documents.get(documentId);
    if (!d || d.efface) throw new ErreurUtilisateur('Document introuvable ou déjà effacé.');
    const r = this.cockpit.effacerDocuments([documentId], "Effacé définitivement par l’utilisateur.");
    return this.verifierEffacement(r, 1);
  }

  /** L'utilisateur dit ce qu'est un document que la lecture n'a pas reconnu (ou a mal classé). */
  reclasserDocument(documentId: string, type: string): ResultatImport {
    const d = this.cockpit.etat().documents.get(documentId);
    if (!d || d.efface) throw new ErreurUtilisateur('Document introuvable ou déjà effacé.');
    if (!(TYPES_RECLASSABLES as readonly string[]).includes(type)) throw new ErreurUtilisateur('Type de document inconnu.');
    return this.cockpit.reclasserDocument(documentId, type as TypeDocument);
  }

  /** Abandonne un document tout juste importé : effacé, avec le véhicule qu'il avait seul fait proposer. */
  abandonnerImport(documentId: string) {
    const d = this.cockpit.etat().documents.get(documentId);
    if (!d || d.efface) throw new ErreurUtilisateur('Document introuvable ou déjà retiré.');
    const r = this.cockpit.abandonnerDocument(documentId);
    return { ...this.verifierEffacement(r, 1), vehiculesRetires: r.vehiculesRetires };
  }

  /** Supprime un véhicule et efface définitivement tous ses documents. */
  supprimerVehicule(vehiculeId: string) {
    this.verifierVehicule(vehiculeId);
    const r = this.cockpit.supprimerVehicule(vehiculeId);
    this.partages.effacerVehicule(vehiculeId);
    return this.verifierEffacement(r, r.nbDocuments);
  }

  /**
   * Supprime les originaux du coffre, puis vérifie : aucun fichier restant, et aucun fragment
   * du texte effacé retrouvé dans les octets du fichier du journal (pages libres comprises).
   */
  private verifierEffacement(r: { empreintes: { empreinte: string }[]; nbEntrees: number; temoins: string[] }, nbDocuments: number) {
    const valides = r.empreintes.filter((e) => /^[a-f0-9]{64}$/.test(e.empreinte));
    let fichiersSupprimes = 0;
    for (const { empreinte } of valides) {
      for (const f of this.coffre.noms().filter((x) => x.startsWith(empreinte))) {
        this.coffre.supprimer(f);
        fichiersSupprimes++;
      }
    }
    const fichiersRestants = valides.reduce((s, { empreinte }) => s + this.coffre.noms().filter((x) => x.startsWith(empreinte)).length, 0);
    const base = this.octetsStockage();
    const temoinsTrouves = r.temoins.filter((t) => base.some((b) => contient(b, new TextEncoder().encode(t)))).length;
    // Les instantanés automatiques contiennent les originaux : tous supprimés, puis un nouveau est pris sans le document.
    const instantanes = this.instantanes.toutEffacer();
    this.instantanes.prendre(true);
    return {
      instantanesEffaces: instantanes.effaces,
      portee: this.porteeVerification,
      nbDocuments,
      entreesReecrites: r.nbEntrees,
      fichiersSupprimes,
      fichiersRestants,
      temoinsCherches: r.temoins.length,
      temoinsTrouves,
      verifie: fichiersRestants === 0 && temoinsTrouves === 0 && instantanes.restants === 0,
    };
  }

  /** Original ou page rendue, seulement sous un nom admis (empreinte et extension non exécutable). */
  fichierCoffre(nom: string): Uint8Array | null {
    return NOM_COFFRE.test(nom) ? this.coffre.lire(nom) : null;
  }

  attente(vehiculeId?: string) {
    const etat = this.cockpit.etat();
    const lots = [...etat.lots.values()]
      .filter((l) => l.etat === 'en_attente' && (!vehiculeId || l.vehiculeId === vehiculeId || l.vehiculeId === null))
      .map((l) => {
        const doc = etat.documents.get(l.documentId);
        return {
          id: l.id, explication: l.explication, contradictions: l.contradictions, vehiculeId: l.vehiculeId, documentId: l.documentId,
          nomDocument: doc?.nomOriginal ?? null, type: doc?.type ?? 'inconnu',
          vehiculeAConfirmer: l.vehiculeId ? !etat.vehicules.get(l.vehiculeId)?.confirme : false,
          assertions: [...etat.assertions.values()].filter((a) => a.lotId === l.id && a.statut !== 'retiree').map((a) => this.assertionVue(a)),
        };
      });
    const assertions = [...etat.assertions.values()]
      .filter((a) => a.statut === 'proposee' && etat.lots.get(a.lotId)?.etat === 'applique' && (!vehiculeId || a.vehiculeId === vehiculeId))
      .map((a) => ({ ...this.assertionVue(a), extrait: a.preuve?.extrait ?? null }));
    return { lots, assertions, total: lots.length + assertions.length };
  }

  journalVue(limite = 200) {
    return this.journal.toutes().slice(-limite).reverse().map((e) => {
      let resume = '';
      switch (e.type) {
        case 'document': resume = `Document reçu : ${e.document.nomOriginal} (${e.document.type})`; break;
        case 'vehicule_cree': resume = `Véhicule proposé (${e.vehiculeId})`; break;
        case 'vehicule_confirme': resume = `Identité confirmée (${e.vehiculeId})`; break;
        case 'lot': resume = `${e.lot.etat === 'applique' ? 'Appliqué' : 'Mis en attente'} : ${e.lot.explication}`; break;
        case 'lot_etat': resume = `${e.etat === 'annule' ? 'Annulation' : e.etat === 'applique' ? 'Application' : 'Mise en attente'} : ${e.motif}`; break;
        case 'assertion': resume = `${definition(e.assertion.predicat).libelle} = ${e.assertion.predicat === 'vehicule.vin' && e.assertion.valeur.type === 'texte' ? masquerVin(e.assertion.valeur.texte) : texteValeur(e.assertion)} (${e.assertion.statut === 'auto_appliquee' ? 'automatique' : e.assertion.statut}, confiance ${e.assertion.confiance.toFixed(2)})`; break;
        case 'assertion_statut': resume = `Statut → ${e.statut} : ${e.motif}`; break;
        case 'effacement': resume = `Effacement définitif : ${e.documentIds.length} document${e.documentIds.length > 1 ? 's' : ''}, ${e.nbEntrees} entrées réécrites. ${e.motif}`; break;
        case 'vehicule_supprime': resume = `Véhicule supprimé (${e.vehiculeId})`; break;
      }
      return { seq: e.seq, le: e.le, type: e.type, resume };
    });
  }

  corriger(assertionId: string, brut: string) {
    const a = this.cockpit.etat().assertions.get(assertionId);
    if (!a) throw new ErreurUtilisateur('Information inconnue.');
    let valeur: Valeur;
    switch (a.valeur.type) {
      case 'nombre': {
        const n = Number(brut.replace(/[\s ]/g, '').replace(',', '.'));
        if (!Number.isFinite(n)) throw new ErreurUtilisateur('Nombre attendu.');
        valeur = { ...a.valeur, nombre: n };
        break;
      }
      case 'montant': {
        const n = Math.round(Number(brut.replace(/[\s €]/g, '').replace(',', '.')) * 100);
        if (!Number.isFinite(n)) throw new ErreurUtilisateur('Montant attendu, par exemple 310,60.');
        valeur = { ...a.valeur, centimes: n };
        break;
      }
      case 'date': {
        const m = brut.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ?? brut.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) throw new ErreurUtilisateur('Date attendue (JJ/MM/AAAA).');
        valeur = { type: 'date', date: brut.includes('/') ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : brut };
        break;
      }
      default:
        valeur = { type: 'texte', texte: brut.trim() };
    }
    // Un relevé de compteur corrigé doit rester possible entre ses voisins : une faute de frappe ne remplace pas un chiffre juste.
    if (a.predicat === 'odometre.releve' && valeur.type === 'nombre' && a.vehiculeId && a.dateEffet) {
      const n = valeur.nombre;
      if (!(n > 0) || n > 2_000_000) throw new ErreurUtilisateur('Kilométrage invalide : par exemple 85 000.');
      for (const r of vueKilometrage(this.cockpit.etat(), a.vehiculeId, this.cockpit.aujourdhui()).releves) {
        if (r.assertion.id === a.id || (r.date === a.dateEffet && a.valeur.type === 'nombre' && r.km === a.valeur.nombre)) continue;
        const avant = r.date < a.dateEffet || (r.date === a.dateEffet && r.assertion.enregistreeLe <= a.enregistreeLe);
        if ((avant && r.km > n) || (r.date > a.dateEffet && r.km < n)) {
          throw new ErreurUtilisateur(`Impossible : ${r.km.toLocaleString('fr-FR')} km sont connus le ${r.date.split('-').reverse().join('/')}. Vérifiez le chiffre que vous venez de taper.`);
        }
      }
    }
    // Le même relevé noté deux fois le même jour (à la création, puis avec une mesure « à 48 000 km ») : les deux sont corrigés,
    // sinon le plus élevé des deux reste le compteur du jour et la correction annoncée ne se voit pas.
    if (a.predicat === 'odometre.releve' && valeur.type === 'nombre' && a.valeur.type === 'nombre' && a.vehiculeId && a.dateEffet) {
      const etat = this.cockpit.etat();
      const ancien = a.valeur.nombre;
      const jumeaux = [...etat.assertions.values()].filter((x) => x.id !== a.id && x.vehiculeId === a.vehiculeId && x.predicat === 'odometre.releve' && x.dateEffet === a.dateEffet && estActive(etat, x) && x.valeur.type === 'nombre' && x.valeur.nombre === ancien);
      const r = this.cockpit.corriger(assertionId, valeur);
      for (const x of jumeaux) this.cockpit.corriger(x.id, valeur);
      return r;
    }
    return this.cockpit.corriger(assertionId, valeur);
  }

  exportZip(vehiculeId: string, mode: ModeExport) {
    return exporterZip(this.cockpit.etat(), vehiculeId, this.coffre, mode, this.cockpit.aujourdhui());
  }

  /** Sauvegarde complète de l'espace (journal + coffre), vérifiable par empreintes. */
  sauvegarde(): Uint8Array {
    return creerSauvegarde(this.journal, this.coffre, this.cockpit.aujourdhui());
  }

  /**
   * Restaure une sauvegarde complète, seulement dans un espace vide. Rien n'est écrit tant que la sauvegarde
   * n'est pas vérifiée (empreintes, noms, forme du journal) et qu'elle ne s'affiche pas sans erreur dans un espace d'essai.
   */
  async restaurer(zip: Uint8Array) {
    try {
      if (!this.estVide()) throw new SauvegardeInvalide("La restauration ne se fait que dans un espace vide, pour ne rien écraser.");
      const lue = await lireSauvegardeAsync(zip);
      this.essayer(lue);
      if (!this.estVide()) throw new SauvegardeInvalide("La restauration ne se fait que dans un espace vide, pour ne rien écraser.");
      return ecrireSauvegarde(this.journal, this.coffre, lue);
    } catch (e) {
      if (e instanceof SauvegardeInvalide) throw new ErreurUtilisateur(e.message);
      throw e;
    }
  }

  /**
   * Vérifie une sauvegarde sans rien écrire : empreintes, forme du journal, puis affichage dans un espace d'essai.
   * Sert avant de remplacer des données existantes : on n'efface que si la sauvegarde est sûre de se restaurer.
   */
  async verifierSauvegarde(zip: Uint8Array) {
    try {
      const lue = await lireSauvegardeAsync(zip);
      this.essayer(lue);
      return { nbEntrees: lue.entrees.length, creeLe: String(lue.manifest.creeLe ?? '') };
    } catch (e) {
      if (e instanceof SauvegardeInvalide) throw new ErreurUtilisateur(e.message);
      throw e;
    }
  }

  /** Rejoue une sauvegarde lue dans un espace en mémoire et calcule les écrans principaux : une erreur la fait refuser. */
  private essayer(lue: SauvegardeLue) {
    const essai = new ApplicationCommune({
      journal: new JournalMemoire(), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
      lecteur: this.lecteur, horloge: () => new Date(`${this.cockpit.aujourdhui()}T12:00:00Z`), differer: () => {},
    });
    try {
      essai.journal.restaurer(lue.entrees);
      essai.controlerLisible();
    } catch (e) {
      // Une information inconnue de cette version : la sauvegarde a été faite par une appli plus récente. On le dit, sans rien écrire.
      if (/Prédicat absent du catalogue/.test((e as Error).message)) throw new SauvegardeInvalide('Cette sauvegarde vient d’une version plus récente de l’application. Mettez l’application à jour sur cet appareil, puis recommencez : rien n’a été modifié.');
      throw new SauvegardeInvalide(`Journal incohérent : la sauvegarde est refusée (${(e as Error).message.slice(0, 200)}).`);
    }
  }

  /**
   * Vérifie que l'espace se relit : forme du journal, projection, et les écrans que l'on ouvre en premier.
   * Lève une erreur sinon (mode secours du téléphone, essai avant une restauration).
   */
  controlerLisible() {
    this.journal.toutes().forEach((e, i) => { if (e.seq !== i + 1 || !entreeValide(e)) throw new Error(`Entrée ${i + 1} malformée.`); });
    this.cockpit.etat();
    this.vehicules();
    this.garage();
    this.attente();
    this.journalVue();
  }

  estVide() {
    return this.journal.toutes().length === 0;
  }

  /**
   * La démo se charge tant qu'aucun véhicule n'existe : le journal garde la trace d'un document retiré
   * ou d'un véhicule supprimé, mais l'utilisateur, lui, est revenu à l'accueil vide.
   */
  peutChargerDemo() {
    return this.cockpit.etat().vehicules.size === 0;
  }
}

export class ErreurUtilisateur extends Error {}

/**
 * Date tapée ou choisie : « 2019-03-15 » (sélecteur du téléphone), « 15/03/2019 », « 15.3.19 », « 15 03 2019 ».
 * Vide → null ; illisible ou impossible (31/02) → false.
 */
export function lireDateSaisie(saisie: string): string | null | false {
  const t = saisie.trim();
  if (!t) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  let a: number, mo: number, j: number;
  if (m) [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else {
    m = /^(\d{1,2})[\s/.-](\d{1,2})[\s/.-](\d{2}|\d{4})$/.exec(t);
    if (!m) return false;
    [j, mo, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
    // Année sur deux chiffres : le siècle qui ne la place pas dans le futur.
    if (m[3]!.length === 2) a += a + 2000 > new Date().getUTCFullYear() ? 1900 : 2000;
  }
  const d = new Date(Date.UTC(a, mo - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== j) return false;
  return d.toISOString().slice(0, 10);
}

/** Kilométrage tapé : « 85000 », « 85 000 », « 85.000 km », « 85k ». Vide → null ; illisible → false. */
/**
 * Rang d'urgence d'une voiture (plus petit = plus urgent) : un essentiel en retard ou une obligation dépassée d'abord,
 * puis ce qui arrive bientôt (sécurité, obligation), puis le reste ; un simple papier à ajouter en dernier.
 * À rang égal, le plus en retard (ou le plus proche) passe devant.
 */
function urgenceDe(d: { essentiel?: { lignes: LigneEssentiel[] } | null; prioritaire?: { gravite: string; joursRestants?: number | null } | null; suivantes?: { gravite: string; joursRestants?: number | null }[] }): number {
  const actions = [d.prioritaire, ...(d.suivantes ?? [])].filter((a): a is { gravite: string; joursRestants?: number | null } => !!a);
  const graves = actions.filter((a) => a.gravite === 'securite' || a.gravite === 'legal');
  const jours = Math.min(...graves.map((a) => a.joursRestants ?? 9999), 9999);
  const lignes = d.essentiel?.lignes ?? [];
  const rang = lignes.some((l) => l.statut === 'depasse') || jours < 0 ? 0
    : jours <= 30 || lignes.some((l) => l.statut === 'bientot' && !l.sansReponse) ? 1
    : actions.some((a) => a.gravite !== 'donnees' && a.gravite !== 'confort') ? 2 : 3;
  return rang * 100_000 + Math.max(-99_999, Math.min(99_999, jours));
}

/**
 * Plaquettes ou pneus « à faire contrôler » (repère passé, mesure proche du minimum) sans date : sans rien au calendrier ni dans l'agenda,
 * le rappel promis disparaîtrait. « Je ne sais pas » n'en crée pas.
 */
function aControlerSansDate(vue: { essentiel?: { lignes: LigneEssentiel[] } | null; echeances: { libelle: string }[]; prioritaire?: { id: string } | null; suivantes?: { id: string }[]; autres?: { id: string }[] }): string[] {
  // Utilitaire : le contrôle pollution dont la date est passée sans rien qui dise qu'il a été fait. Obligation légale, elle ne disparaît pas du calendrier.
  const pollution = [vue.prioritaire, ...(vue.suivantes ?? []), ...(vue.autres ?? [])].some((a) => a?.id === 'ct-pollution-passe');
  // Contrôle technique « pas encore passé », en retard sans échéance datée (premier contrôle jamais fait) : l'obligation la plus urgente
  // ne doit pas manquer au calendrier.
  const ctSansEcheance = (vue.essentiel?.lignes ?? []).some((l) => l.cle === 'ct' && l.statut === 'depasse') && !vue.echeances.some((e) => /contr[ôo]le technique|contre-visite/i.test(e.libelle));
  // Premier contrôle dont la date limite est passée, sans réponse (« déjà passé ? ») : peut-être en retard, il ne manque pas au calendrier non plus.
  const ctPeutEtre = !ctSansEcheance && (vue.essentiel?.lignes ?? []).some((l) => l.cle === 'ct' && l.restant === 'déjà passé ?') && !vue.echeances.some((e) => /contr[ôo]le technique|contre-visite/i.test(e.libelle));
  return [...(ctSansEcheance ? ['Passer le contrôle technique (en retard)'] : []), ...(ctPeutEtre ? ['Premier contrôle technique : fait ? sinon, à passer'] : []), ...(pollution ? ['Contrôle pollution complémentaire : fait ? sinon, à passer'] : []), ...(vue.essentiel?.lignes ?? []).filter((l) => (l.cle === 'plaquettes' || l.cle === 'pneus') && l.quand === 'À faire contrôler' && !l.sansReponse && !l.dateControle && !l.dateChangement)
    .map((l) => `${l.cle === 'pneus' ? 'Faire contrôler les pneus' : 'Faire contrôler les plaquettes de frein'}${/prochaine révision/.test(l.restant ?? '') ? ' à la prochaine révision' : ''}`)]
    .filter((libelle) => !vue.echeances.some((e) => e.libelle === libelle));
}

/** Kilométrage déclaré dans un lot (le relevé qui l'accompagne), ou null. */
function kmDuLotApp(etat: ReturnType<Cockpit['etat']>, vehiculeId: string, lotId: string): number | null {
  const a = [...etat.assertions.values()].find((x) => x.lotId === lotId && x.vehiculeId === vehiculeId && x.predicat === 'odometre.releve' && x.valeur.type === 'nombre');
  return a && a.valeur.type === 'nombre' ? a.valeur.nombre : null;
}

/** Kilométrage annuel moyen d'une voiture en France (ordre de grandeur), pour dater « à peu près » un kilométrage de carnet sans autre appui. */
const KM_PAR_AN_MOYEN = 12_000;

/** Longueur d'une note : de quoi dicter un compte rendu de garage, sans couper la phrase. */
export const LONGUEUR_NOTE = 600;

export function lireKmSaisi(saisie: string): number | null | false {
  // « 58 000 environ », « ~58000 », « à peu près 58 000 » : le nombre est gardé, un compteur se donne toujours à peu près.
  const t = saisie.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(?:~|environ|env\.?|a peu pres|vers|a|au moins)\s*|\s*(?:environ|env\.?|a peu pres|~|\?)$/g, '').trim();
  if (!t) return null;
  // Dicté : « trente huit mille », « trente neuf mille cinq cents ».
  if (/[a-z]{4,}/.test(t.replace(/\b(?:kms?|kilometres?)\b/g, ''))) { const dit = chiffresDits(t).replace(/\s*\bkilometres?$/, '').trim(); if (dit !== t && /^[\d\s]+(?:kms?)?$/.test(dit)) return lireKmSaisi(dit); }
  // « 219 2oo » : la lettre o tapée pour un zéro.
  if (t.includes('o') && /^[\d\s.o\u202f\u00a0]+(?:kms?)?$/.test(t) && /\d/.test(t)) return lireKmSaisi(t.replace(/o/g, '0'));
  const milliers = /^(\d{1,4})(?:[.,](\d{1,3}))?\s?k(m)?$/.exec(t);
  // « 61k », « 84,2k » : des milliers.
  if (milliers && !milliers[3]) return Number(milliers[1]) <= 2000 ? Number(milliers[1]) * 1000 + Number((milliers[2] ?? '').padEnd(3, '0') || 0) : false;
  const brut = t.replace(/[\s.\u202f\u00a0]/g, '').replace(/kms?$/, '');
  // Au-delà de 2 millions de kilomètres, c'est une faute de frappe : rien n'est enregistré.
  return /^\d{1,7}$/.test(brut) && Number(brut) <= 2_000_000 ? Number(brut) : false;
}

/** Aperçu de ce qu'un acheteur recevrait : document exclu, ou pages caviardées (texte et image PNG en data: URL). */
export interface ApercuCaviarde { exclu: boolean; raison: string | null; pages: { page: number; texte: string; nbMasques: number; image: string | null }[] }

function concatener(parts: Uint8Array[]): Uint8Array {
  const r = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { r.set(p, o); o += p.length; }
  return r;
}

/** Recherche d'une suite d'octets (témoin d'effacement) dans un bloc. */
function contient(bloc: Uint8Array, motif: Uint8Array): boolean {
  if (!motif.length) return false;
  const premier = motif[0]!;
  for (let i = bloc.indexOf(premier); i >= 0 && i <= bloc.length - motif.length; i = bloc.indexOf(premier, i + 1)) {
    let j = 1;
    while (j < motif.length && bloc[i + j] === motif[j]) j++;
    if (j === motif.length) return true;
  }
  return false;
}
export { FormatNonPrisEnCharge };

/** Kilométrage impossible pour l'âge de la voiture (plus de 100 000 km par an, ou plus d'un million) : refusé sur place, avant d'être compté partout. */
export function verifierKmVraisemblable(km: number, date: string, miseEnCirculation: string | null): void {
  const fr = (n: number) => n.toLocaleString('fr-FR');
  if (km >= 1_000_000) throw new ErreurUtilisateur(`Kilométrage à vérifier : ${fr(km)} km, c’est plus d’un million. Un zéro de trop ?`);
  if (!miseEnCirculation || date < miseEnCirculation) return;
  const ans = Math.max(1, (Date.parse(date) - Date.parse(miseEnCirculation)) / (365.25 * 86_400_000));
  if (km > 150_000 && km / ans > 100_000) throw new ErreurUtilisateur(`Kilométrage à vérifier : ${fr(km)} km pour une voiture mise en circulation en ${miseEnCirculation.slice(0, 4)}, c’est plus de 100 000 km par an. Un zéro de trop ?`);
}
