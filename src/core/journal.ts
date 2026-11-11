import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { EntreeJournal, NouvelleEntree } from './types.js';

/** Stockage append-only du journal. Aucune entrée n'est jamais modifiée ni effacée. */
export interface Journal {
  ajouter(entree: NouvelleEntree): EntreeJournal;
  toutes(): readonly EntreeJournal[];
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

  fermer(): void {
    this.db.close();
  }
}

export const nouvelId = (prefixe: string): string => `${prefixe}_${randomUUID().slice(0, 8)}`;
