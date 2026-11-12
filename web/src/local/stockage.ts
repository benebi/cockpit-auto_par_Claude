import type { Journal } from '../../../src/core/journal.js';
import { verifierSuite } from '../../../src/core/journal.js';
import type { EntreeJournal, NouvelleEntree } from '../../../src/core/types.js';
import { DepotMemoire } from '../../../src/plateforme/depot.js';

/**
 * Stockage de la version téléphone : tout est gardé dans IndexedDB, sur l'appareil.
 * Au démarrage, le journal et les fichiers sont relus en mémoire ; chaque écriture est ensuite recopiée
 * dans IndexedDB, dans l'ordre, sans jamais rien envoyer sur le réseau.
 */
const BASE = 'cockpit-automobile';
const JOURNAL = 'journal';
const FICHIERS = 'fichiers';

const promesse = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(JOURNAL, { keyPath: 'seq' });
      r.result.createObjectStore(FICHIERS);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

export class StockageLocal {
  private file: Promise<void> = Promise.resolve();
  private erreur: unknown = null;

  private constructor(private readonly db: IDBDatabase, readonly entrees: EntreeJournal[], readonly fichiers: Map<string, Uint8Array>) {}

  static async ouvrir(): Promise<StockageLocal> {
    const db = await ouvrir();
    const tx = db.transaction([JOURNAL, FICHIERS], 'readonly');
    const entrees = (await promesse(tx.objectStore(JOURNAL).getAll())) as EntreeJournal[];
    const fs = tx.objectStore(FICHIERS);
    const [cles, valeurs] = await Promise.all([promesse(fs.getAllKeys()), promesse(fs.getAll())]);
    const fichiers = new Map<string, Uint8Array>(cles.map((k, i) => [String(k), new Uint8Array(valeurs[i] as ArrayBuffer)]));
    entrees.sort((a, b) => a.seq - b.seq);
    return new StockageLocal(db, entrees, fichiers);
  }

  /** Met une écriture en file : les transactions s'enchaînent dans l'ordre des appels. */
  private ecrire(magasins: string[], action: (tx: IDBTransaction) => void) {
    this.file = this.file.then(() => new Promise<void>((ok) => {
      const tx = this.db.transaction(magasins, 'readwrite');
      action(tx);
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => { this.erreur = tx.error; console.error('Écriture locale échouée', tx.error); ok(); };
    }));
  }

  /** Attend que tout soit écrit ; lève l'erreur d'une écriture échouée (stockage plein…). */
  async attendre(): Promise<void> {
    await this.file;
    if (this.erreur) {
      const e = this.erreur;
      this.erreur = null;
      throw new Error(`Enregistrement sur l'appareil impossible : ${(e as Error)?.message ?? 'stockage indisponible'}.`);
    }
  }

  journal(horloge: () => Date): Journal {
    const s = this;
    let cache = [...this.entrees];
    return {
      ajouter(entree: NouvelleEntree): EntreeJournal {
        const complete = { ...entree, seq: cache.length + 1, le: horloge().toISOString() } as EntreeJournal;
        cache.push(complete);
        s.ecrire([JOURNAL], (tx) => tx.objectStore(JOURNAL).add(complete));
        return complete;
      },
      toutes: () => cache,
      purger(remplacements, trace) {
        const complete = { ...trace, seq: cache.length + 1, le: horloge().toISOString() } as EntreeJournal;
        const reecrites = [...remplacements].map(([seq, e]) => ({ ...e, seq, le: cache[seq - 1]!.le }) as EntreeJournal);
        for (const e of reecrites) cache[e.seq - 1] = e;
        cache.push(complete);
        s.ecrire([JOURNAL], (tx) => {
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
        s.ecrire([JOURNAL], (tx) => { const m = tx.objectStore(JOURNAL); for (const e of entrees) m.add(e); });
      },
    };
  }

  /** Dépôt nommé (« coffre », « donnees », « instantanes ») recopié dans IndexedDB. */
  depot(prefixe: string): DepotMemoire {
    const initial = [...this.fichiers].filter(([k]) => k.startsWith(`${prefixe}/`)).map(([k, v]) => [k.slice(prefixe.length + 1), v] as [string, Uint8Array]);
    return new DepotMemoire(initial, (nom, octets) => {
      const cle = `${prefixe}/${nom}`;
      this.ecrire([FICHIERS], (tx) => {
        if (octets) tx.objectStore(FICHIERS).put(octets.slice().buffer, cle);
        else tx.objectStore(FICHIERS).delete(cle);
      });
    });
  }

  /** Efface tout l'espace de l'appareil (réinitialisation demandée par l'utilisateur). */
  static effacerSansOuvrir(): Promise<void> {
    return new Promise<void>((ok, ko) => { const r = indexedDB.deleteDatabase(BASE); r.onsuccess = () => ok(); r.onerror = () => ko(r.error); r.onblocked = () => ok(); });
  }

  async toutEffacer(): Promise<void> {
    await this.file;
    this.db.close();
    await new Promise<void>((ok, ko) => { const r = indexedDB.deleteDatabase(BASE); r.onsuccess = () => ok(); r.onerror = () => ko(r.error); r.onblocked = () => ok(); });
  }
}
