import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { EntreeJournal, NouvelleEntree } from './types.js';

/**
 * Stockage append-only du journal. Aucune entrée n'est jamais modifiée ni effacée,
 * sauf par `purger`, seule exception, réservée à l'effacement définitif demandé par l'utilisateur :
 * le contenu est réécrit, l'entrée reste (même numéro), et une trace est ajoutée dans la même transaction.
 */
export interface Journal {
  ajouter(entree: NouvelleEntree): EntreeJournal;
  toutes(): readonly EntreeJournal[];
  purger(remplacements: ReadonlyMap<number, EntreeJournal>, trace: NouvelleEntree): EntreeJournal;
  /** Recharge un journal sauvegardé, à l'identique (numéros et dates). Seulement dans un journal vide. */
  restaurer(entrees: readonly EntreeJournal[]): void;
}

/** Contrôle qu'une suite d'entrées forme un journal valide : numéros 1..n continus, types connus. */
export function verifierSuite(entrees: readonly EntreeJournal[]): void {
  const types = new Set(['document', 'vehicule_cree', 'vehicule_confirme', 'lot', 'lot_etat', 'assertion', 'assertion_statut', 'effacement', 'vehicule_supprime']);
  entrees.forEach((e, i) => {
    if (!e || typeof e !== 'object' || e.seq !== i + 1 || typeof e.le !== 'string' || !types.has(e.type)) throw new Error(`Entrée ${i + 1} invalide.`);
  });
}

export class JournalMemoire implements Journal {
  private entrees: EntreeJournal[] = [];
  constructor(private horloge: () => Date = () => new Date()) {}

  ajouter(entree: NouvelleEntree): EntreeJournal {
    const complete = { ...entree, seq: this.entrees.length + 1, le: this.horloge().toISOString() } as EntreeJournal;
    this.entrees.push(Object.freeze(complete));
    return complete;
  }

  toutes(): readonly EntreeJournal[] {
    return this.entrees;
  }

  purger(remplacements: ReadonlyMap<number, EntreeJournal>, trace: NouvelleEntree): EntreeJournal {
    for (const [seq, e] of remplacements) this.entrees[seq - 1] = Object.freeze({ ...e, seq, le: this.entrees[seq - 1]!.le });
    return this.ajouter(trace);
  }

  restaurer(entrees: readonly EntreeJournal[]): void {
    if (this.entrees.length) throw new Error('Le journal doit être vide pour une restauration.');
    verifierSuite(entrees);
    this.entrees = entrees.map((e) => Object.freeze({ ...e }));
  }
}

/** Journal persistant dans SQLite (module natif de Node, aucune dépendance). */
export class JournalSqlite implements Journal {
  private db: DatabaseSync;
  private cache: EntreeJournal[];

  constructor(chemin: string, private horloge: () => Date = () => new Date()) {
    this.db = new DatabaseSync(chemin);
    this.db.exec(`CREATE TABLE IF NOT EXISTS journal (
      seq INTEGER PRIMARY KEY,
      le TEXT NOT NULL,
      type TEXT NOT NULL,
      contenu TEXT NOT NULL
    )`);
    // Empêche toute réécriture de l'historique, même par erreur de code.
    this.db.exec(`CREATE TRIGGER IF NOT EXISTS journal_immuable_maj BEFORE UPDATE ON journal
      BEGIN SELECT RAISE(ABORT, 'journal append-only'); END`);
    this.db.exec(`CREATE TRIGGER IF NOT EXISTS journal_immuable_suppr BEFORE DELETE ON journal
      BEGIN SELECT RAISE(ABORT, 'journal append-only'); END`);
    // Les pages libérées sont mises à zéro : un contenu effacé ne reste pas lisible dans le fichier.
    this.db.exec('PRAGMA secure_delete = ON');
    const lignes = this.db.prepare('SELECT contenu FROM journal ORDER BY seq').all() as { contenu: string }[];
    this.cache = lignes.map((l) => JSON.parse(l.contenu) as EntreeJournal);
  }

  ajouter(entree: NouvelleEntree): EntreeJournal {
    const complete = { ...entree, seq: this.cache.length + 1, le: this.horloge().toISOString() } as EntreeJournal;
    this.db
      .prepare('INSERT INTO journal (seq, le, type, contenu) VALUES (?, ?, ?, ?)')
      .run(complete.seq, complete.le, complete.type, JSON.stringify(complete));
    this.cache.push(complete);
    return complete;
  }

  toutes(): readonly EntreeJournal[] {
    return this.cache;
  }

  purger(remplacements: ReadonlyMap<number, EntreeJournal>, trace: NouvelleEntree): EntreeJournal {
    const complete = { ...trace, seq: this.cache.length + 1, le: this.horloge().toISOString() } as EntreeJournal;
    const reecrites = [...remplacements].map(([seq, e]) => ({ ...e, seq, le: this.cache[seq - 1]!.le }) as EntreeJournal);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec('DROP TRIGGER journal_immuable_maj');
      const maj = this.db.prepare('UPDATE journal SET contenu = ? WHERE seq = ?');
      for (const e of reecrites) maj.run(JSON.stringify(e), e.seq);
      this.db.exec(`CREATE TRIGGER journal_immuable_maj BEFORE UPDATE ON journal
        BEGIN SELECT RAISE(ABORT, 'journal append-only'); END`);
      this.db.prepare('INSERT INTO journal (seq, le, type, contenu) VALUES (?, ?, ?, ?)').run(complete.seq, complete.le, complete.type, JSON.stringify(complete));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    // Reconstruit le fichier pour qu'aucune ancienne version ne subsiste dans les pages libres.
    this.db.exec('VACUUM');
    for (const e of reecrites) this.cache[e.seq - 1] = e;
    this.cache.push(complete);
    return complete;
  }

  restaurer(entrees: readonly EntreeJournal[]): void {
    if (this.cache.length) throw new Error('Le journal doit être vide pour une restauration.');
    verifierSuite(entrees);
    const ins = this.db.prepare('INSERT INTO journal (seq, le, type, contenu) VALUES (?, ?, ?, ?)');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const e of entrees) ins.run(e.seq, e.le, e.type, JSON.stringify(e));
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.cache = [...entrees];
  }

  fermer(): void {
    this.db.close();
  }
}

export const nouvelId = (prefixe: string): string => `${prefixe}_${randomUUID().slice(0, 8)}`;
