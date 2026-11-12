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

export const nouvelId = (prefixe: string): string => `${prefixe}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
