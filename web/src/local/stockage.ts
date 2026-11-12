import type { Journal } from '../../../src/core/journal.js';
import { verifierSuite } from '../../../src/core/journal.js';
import type { EntreeJournal, NouvelleEntree } from '../../../src/core/types.js';
import { nomSur, type Depot } from '../../../src/plateforme/depot.js';

/**
 * Stockage de la version téléphone : tout est gardé dans IndexedDB, sur l'appareil.
 * Au démarrage, le journal, les originaux et les petites données sont relus en mémoire ; les instantanés
 * (une copie ZIP complète chacun) ne le sont pas : seuls leurs noms et leurs tailles sont connus, leur contenu
 * est lu à la demande (téléchargement). Chaque écriture est recopiée dans IndexedDB, dans l'ordre,
 * sans jamais rien envoyer sur le réseau.
 *
 * Robustesse :
 * - connexion perdue (iOS après un long passage en arrière-plan, base fermée par le système) : la base est
 *   rouverte et l'écriture rejouée une fois ;
 * - base supprimée ou mise à niveau depuis une autre fenêtre : la connexion est fermée et toute écriture
 *   suivante est refusée avec un message clair, plutôt que d'écrire dans une base recréée vide ;
 * - effacement bloqué par une autre fenêtre : c'est dit, ce n'est jamais présenté comme une réussite.
 */
export const BASE = 'cockpit-automobile';
const JOURNAL = 'journal';
const FICHIERS = 'fichiers';

/** Dépôts dont les gros fichiers ne sont lus qu'à la demande (les fiches .json, petites, restent en mémoire). */
const PARESSEUX = new Set(['instantanes']);
const estParesseux = (prefixe: string, nom: string) => PARESSEUX.has(prefixe) && !nom.endsWith('.json');

export const MESSAGE_EFFACEMENT_BLOQUE =
  'Effacement en attente : l’application est encore ouverte dans une autre fenêtre ou un autre onglet. Fermez-la, puis réessayez. Rien n’a encore été effacé.';

const promesse = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

/** Copie gardée par IndexedDB : le tableau sous-jacent tel quel quand la vue le couvre entièrement (pas de copie de plus). */
const tampon = (o: Uint8Array): ArrayBuffer =>
  (o.byteOffset === 0 && o.byteLength === o.buffer.byteLength ? o.buffer : o.slice().buffer) as ArrayBuffer;

/** Erreurs d'une connexion fermée ou perdue (et non d'une écriture refusée) : on peut rouvrir et rejouer. */
export const connexionPerdue = (e: unknown) => {
  const nom = (e as { name?: string } | null)?.name ?? '';
  const message = String((e as { message?: string } | null)?.message ?? '');
  return nom === 'InvalidStateError' || nom === 'UnknownError' || /connection.*(lost|closed)|database.*closed/i.test(message);
};

function ouvrirBase(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(JOURNAL, { keyPath: 'seq' });
      r.result.createObjectStore(FICHIERS);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error('Base de l’appareil bloquée par une autre fenêtre de l’application : fermez-la, puis rechargez.'));
  });
}

function supprimerBase(): Promise<void> {
  return new Promise<void>((ok, ko) => {
    const r = indexedDB.deleteDatabase(BASE);
    r.onsuccess = () => ok();
    r.onerror = () => ko(r.error);
    // Une autre connexion reste ouverte : la suppression attend. On ne l'annonce pas comme faite.
    r.onblocked = () => ko(new Error(MESSAGE_EFFACEMENT_BLOQUE));
  });
}

/** Dépôt nommé (« coffre », « donnees », « instantanes ») recopié dans IndexedDB, avec lecture paresseuse des gros fichiers. */
export class DepotLocal implements Depot {
  /** Contenus en mémoire : tous les fichiers ordinaires, et les gros fichiers en cours d'écriture ou préchargés. */
  private readonly memoire = new Map<string, Uint8Array>();
  /** Gros fichiers connus par leur nom seulement : taille (null si inconnue). */
  private readonly tailles = new Map<string, number | null>();

  constructor(
    private readonly prefixe: string,
    initial: Iterable<[string, Uint8Array]>,
    paresseux: Iterable<string>,
    private readonly stockage: StockageLocal,
  ) {
    for (const [n, o] of initial) this.memoire.set(n, o);
    for (const n of paresseux) this.tailles.set(n, null);
  }

  noms() { return [...new Set([...this.memoire.keys(), ...this.tailles.keys()])].sort(); }
  lire(nom: string) { return this.memoire.get(nom) ?? null; }
  taille(nom: string) { return this.memoire.get(nom)?.length ?? this.tailles.get(nom) ?? null; }
  /** Vrai si le fichier existe mais n'est pas en mémoire (il faut le précharger avant de le lire). */
  horsMemoire(nom: string) { return this.tailles.has(nom) && !this.memoire.has(nom); }

  ecrire(nom: string, octets: Uint8Array) {
    if (!nomSur(nom)) throw new Error(`Nom de fichier refusé : ${nom}`);
    this.memoire.set(nom, octets);
    const leger = !estParesseux(this.prefixe, nom);
    if (!leger) this.tailles.set(nom, octets.length);
    void this.stockage.ecrireFichier(`${this.prefixe}/${nom}`, octets).then((ok) => {
      // Une fois recopié sur l'appareil, un gros fichier quitte la mémoire : il sera relu à la demande.
      if (ok && !leger && this.memoire.get(nom) === octets) this.memoire.delete(nom);
    });
  }

  supprimer(nom: string) {
    const existait = this.memoire.delete(nom) || this.tailles.has(nom);
    this.tailles.delete(nom);
    if (existait) void this.stockage.ecrireFichier(`${this.prefixe}/${nom}`, null);
  }

  /** Lit un gros fichier depuis IndexedDB pour qu'il soit lisible (de façon synchrone) par l'application. */
  async precharger(nom: string): Promise<void> {
    if (!this.horsMemoire(nom)) return;
    const o = await this.stockage.lireFichier(`${this.prefixe}/${nom}`);
    if (o) { this.memoire.set(nom, o); this.tailles.set(nom, o.length); }
  }

  /** Libère la mémoire d'un gros fichier préchargé (il reste sur l'appareil). */
  oublier(nom: string) {
    if (this.tailles.has(nom)) this.memoire.delete(nom);
  }

  /** Renseigne la taille d'un gros fichier mesurée à part. */
  noterTaille(nom: string, octets: number) {
    if (this.tailles.has(nom)) this.tailles.set(nom, octets);
  }
}

export class StockageLocal {
  private file: Promise<unknown> = Promise.resolve();
  private erreur: unknown = null;
  /** Écritures refusées (base effacée ailleurs, fenêtre évincée) : le message dit pourquoi. */
  private interdit: string | null = null;
  private db: IDBDatabase | null = null;
  private readonly depots = new Map<string, DepotLocal>();

  private constructor(
    db: IDBDatabase,
    readonly entrees: EntreeJournal[],
    private readonly fichiers: Map<string, Uint8Array>,
    private readonly clesParesseuses: string[],
  ) {
    this.brancher(db);
  }

  static async ouvrir(): Promise<StockageLocal> {
    const db = await ouvrirBase();
    const tx = db.transaction([JOURNAL, FICHIERS], 'readonly');
    const fs = tx.objectStore(FICHIERS);
    const [entrees, cles] = await Promise.all([
      promesse(tx.objectStore(JOURNAL).getAll()) as Promise<EntreeJournal[]>,
      promesse(fs.getAllKeys()).then((c) => c.map(String)),
    ]);
    const paresseuse = (cle: string) => { const i = cle.indexOf('/'); return i > 0 && estParesseux(cle.slice(0, i), cle.slice(i + 1)); };
    const aLire = cles.filter((c) => !paresseuse(c));
    // Lecture clé par clé dans la même transaction : les instantanés ne sont jamais chargés.
    const valeurs = await Promise.all(aLire.map((c) => promesse(fs.get(c))));
    const fichiers = new Map<string, Uint8Array>(aLire.map((c, i) => [c, new Uint8Array(valeurs[i] as ArrayBuffer)]));
    entrees.sort((a, b) => a.seq - b.seq);
    return new StockageLocal(db, entrees, fichiers, cles.filter(paresseuse));
  }

  private brancher(db: IDBDatabase) {
    this.db = db;
    // Fermeture par le système (iOS, stockage purgé) : on rouvrira à la prochaine opération.
    db.onclose = () => { if (this.db === db) this.db = null; };
    // Une autre fenêtre supprime ou met à niveau la base : on la laisse faire, et on n'écrit plus rien ici.
    db.onversionchange = () => {
      db.close();
      if (this.db === db) this.db = null;
      this.interdit ??= 'Les données de l’appareil ont été effacées ou modifiées depuis une autre fenêtre de l’application. Rechargez la page.';
    };
  }

  private async base(): Promise<IDBDatabase> {
    if (this.interdit) throw new Error(this.interdit);
    if (!this.db) this.brancher(await ouvrirBase());
    return this.db!;
  }

  private oublierConnexion() {
    try { this.db?.close(); } catch { /* déjà fermée */ }
    this.db = null;
  }

  /** Exécute une transaction d'écriture ; rouvre la base et rejoue une fois si la connexion a été perdue. */
  private async executer(magasins: string[], action: (tx: IDBTransaction) => void, reessayer = true): Promise<boolean> {
    try {
      const db = await this.base();
      await new Promise<void>((ok, ko) => {
        const tx = db.transaction(magasins, 'readwrite');
        action(tx);
        tx.oncomplete = () => ok();
        tx.onabort = () => ko(tx.error ?? new DOMException('Écriture interrompue', 'AbortError'));
      });
      return true;
    } catch (e) {
      if (reessayer && !this.interdit && connexionPerdue(e)) {
        this.oublierConnexion();
        return this.executer(magasins, action, false);
      }
      this.erreur = e;
      console.error('Écriture locale échouée', e);
      return false;
    }
  }

  /** Met une écriture en file : les transactions s'enchaînent dans l'ordre des appels. Renvoie true si elle a abouti. */
  private ecrire(magasins: string[], action: (tx: IDBTransaction) => void): Promise<boolean> {
    const tache = this.file.then(() => this.executer(magasins, action));
    this.file = tache;
    return tache;
  }

  /** Lot en cours : toutes les écritures d'une requête de l'API, validées ensemble dans une seule transaction. */
  private lot: { ops: ((tx: IDBTransaction) => void)[]; fin: (ok: boolean) => void; resultat: Promise<boolean> } | null = null;

  /** Ouvre un lot : jusqu'à finLot(), les écritures sont regroupées (un import n'est jamais à moitié écrit). */
  debutLot() {
    if (this.lot) return;
    let fin: (ok: boolean) => void = () => {};
    const resultat = new Promise<boolean>((ok) => { fin = ok; });
    this.lot = { ops: [], fin, resultat };
  }

  /** Écrit le lot en une transaction et attend sa fin ; attendre() dit ensuite si elle a échoué. */
  async finLot(): Promise<void> {
    const lot = this.lot;
    this.lot = null;
    if (lot?.ops.length) {
      const ok = await this.ecrire([JOURNAL, FICHIERS], (tx) => { for (const op of lot.ops) op(tx); });
      lot.fin(ok);
    } else lot?.fin(true);
  }

  private planifier(magasins: string[], op: (tx: IDBTransaction) => void): Promise<boolean> {
    if (this.lot) { this.lot.ops.push(op); return this.lot.resultat; }
    return this.ecrire(magasins, op);
  }

  ecrireFichier(cle: string, octets: Uint8Array | null): Promise<boolean> {
    return this.planifier([FICHIERS], (tx) => {
      if (octets) tx.objectStore(FICHIERS).put(tampon(octets), cle);
      else tx.objectStore(FICHIERS).delete(cle);
    });
  }

  /** Lit un fichier directement dans IndexedDB, après les écritures en attente. */
  async lireFichier(cle: string, reessayer = true): Promise<Uint8Array | null> {
    await this.file;
    try {
      const db = await this.base();
      const v = await promesse(db.transaction(FICHIERS, 'readonly').objectStore(FICHIERS).get(cle));
      return v ? new Uint8Array(v as ArrayBuffer) : null;
    } catch (e) {
      if (reessayer && !this.interdit && connexionPerdue(e)) { this.oublierConnexion(); return this.lireFichier(cle, false); }
      throw e;
    }
  }

  /** Attend que tout soit écrit ; lève l'erreur d'une écriture échouée (stockage plein…). */
  async attendre(): Promise<void> {
    await this.file;
    if (this.erreur) {
      const e = this.erreur;
      this.erreur = null;
      if (this.interdit) throw new Error(this.interdit);
      const quota = (e as { name?: string })?.name === 'QuotaExceededError';
      throw new Error(quota
        ? 'Enregistrement sur l’appareil impossible : l’espace de stockage est plein. Libérez de la place, ou enregistrez une sauvegarde puis retirez des documents.'
        : `Enregistrement sur l'appareil impossible : ${(e as Error)?.message ?? 'stockage indisponible'}.`);
    }
  }

  journal(horloge: () => Date): Journal {
    const s = this;
    let cache = [...this.entrees];
    // Numéro suivant : le dernier + 1 (et non la longueur + 1), pour qu'un trou éventuel ne fasse jamais
    // réutiliser un numéro déjà pris (« Key already exists » à chaque écriture).
    const suivant = () => (cache.length ? cache[cache.length - 1]!.seq : 0) + 1;
    const position = (seq: number) => { const i = cache[seq - 1]?.seq === seq ? seq - 1 : cache.findIndex((e) => e.seq === seq); return i; };
    return {
      ajouter(entree: NouvelleEntree): EntreeJournal {
        const complete = { ...entree, seq: suivant(), le: horloge().toISOString() } as EntreeJournal;
        cache.push(complete);
        void s.planifier([JOURNAL], (tx) => tx.objectStore(JOURNAL).add(complete));
        return complete;
      },
      toutes: () => cache,
      purger(remplacements, trace) {
        const complete = { ...trace, seq: suivant(), le: horloge().toISOString() } as EntreeJournal;
        const reecrites = [...remplacements].map(([seq, e]) => ({ ...e, seq, le: cache[position(seq)]?.le ?? e.le }) as EntreeJournal);
        for (const e of reecrites) { const i = position(e.seq); if (i >= 0) cache[i] = e; }
        cache.push(complete);
        void s.planifier([JOURNAL], (tx) => {
          const m = tx.objectStore(JOURNAL);
          for (const e of reecrites) m.put(e);
          m.add(complete);
        });
        return complete;
      },
      restaurer(entrees) {
        if (cache.length) throw new Error('Le journal doit être vide pour une restauration.');
        verifierSuite(entrees);
        cache = [...entrees];
        void s.planifier([JOURNAL], (tx) => { const m = tx.objectStore(JOURNAL); for (const e of entrees) m.add(e); });
      },
    };
  }

  /** Dépôt nommé (« coffre », « donnees », « instantanes ») recopié dans IndexedDB. */
  depot(prefixe: string): DepotLocal {
    const existant = this.depots.get(prefixe);
    if (existant) return existant;
    const p = `${prefixe}/`;
    const initial = [...this.fichiers].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v] as [string, Uint8Array]);
    for (const [k] of initial) this.fichiers.delete(`${p}${k}`); // la mémoire appartient désormais au dépôt
    const paresseux = this.clesParesseuses.filter((k) => k.startsWith(p)).map((k) => k.slice(p.length));
    const d = new DepotLocal(prefixe, initial, paresseux, this);
    this.depots.set(prefixe, d);
    // Anciennes copies sans taille dans leur fiche : mesurées une à une, en arrière-plan, sans les garder en mémoire.
    if (paresseux.length) void this.mesurer(d, prefixe, paresseux);
    return d;
  }

  private async mesurer(d: DepotLocal, prefixe: string, noms: string[]) {
    for (const nom of noms) {
      const fiche = d.lire(nom.replace(/\.zip$/, '.json'));
      if (fiche && /"octets"/.test(new TextDecoder().decode(fiche))) continue;
      try {
        const o = await this.lireFichier(`${prefixe}/${nom}`);
        if (o) d.noterTaille(nom, o.length);
      } catch { return; }
    }
  }

  /** Cette fenêtre cesse d'utiliser la base (une autre fenêtre de l'application a pris la main). */
  fermer(raison: string) {
    this.interdit = raison;
    this.oublierConnexion();
  }

  /** Efface tout l'espace de l'appareil (réinitialisation demandée par l'utilisateur). */
  static effacerSansOuvrir(): Promise<void> {
    return supprimerBase();
  }

  async toutEffacer(): Promise<void> {
    await this.file;
    this.interdit = 'Les données de l’appareil sont en cours d’effacement.';
    this.oublierConnexion();
    await supprimerBase();
  }
}
