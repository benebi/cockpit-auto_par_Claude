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

/** Contrôle qu'une suite d'entrées forme un journal valide : numéros 1..n continus, types connus, forme de chaque entrée. */
export function verifierSuite(entrees: readonly EntreeJournal[]): void {
  entrees.forEach((e, i) => {
    if (!e || typeof e !== 'object' || e.seq !== i + 1 || typeof e.le !== 'string' || !entreeValide(e)) throw new Error(`Entrée ${i + 1} invalide.`);
  });
}

const chaine = (x: unknown, max = 100_000): x is string => typeof x === 'string' && x.length <= max;
const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const nombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const ETATS_LOT = ['applique', 'en_attente', 'annule'];
const STATUTS = ['proposee', 'auto_appliquee', 'confirmee', 'corrigee', 'contestee', 'retiree'];

/**
 * Forme d'une entrée du journal : tout ce que la projection et les vues lisent sans garde.
 * Une sauvegarde piégée ou une base abîmée est ainsi refusée d'emblée, au lieu de faire échouer chaque écran.
 */
export function entreeValide(e: unknown): boolean {
  if (!objet(e)) return false;
  switch (e.type) {
    case 'document': {
      const d = e.document;
      return objet(d) && chaine(d.id, 200) && chaine(d.empreinte, 200) && chaine(d.nomOriginal, 1000) && chaine(d.typeMime, 200) && chaine(d.type, 100) && chaine(d.recuLe, 100)
        && nombre(d.confianceType) && Array.isArray(d.pages) && d.pages.every((p) => chaine(p, 10_000_000))
        && (d.mots === undefined || (Array.isArray(d.mots) && d.mots.every((m) => Array.isArray(m))));
    }
    case 'vehicule_cree': return chaine(e.vehiculeId, 200) && chaine(e.lotId, 200) && typeof e.confirme === 'boolean';
    case 'vehicule_confirme': case 'vehicule_supprime': return chaine(e.vehiculeId, 200);
    case 'lot': {
      const l = e.lot;
      return objet(l) && chaine(l.id, 200) && chaine(l.documentId, 200) && (l.vehiculeId === null || chaine(l.vehiculeId, 200)) && ETATS_LOT.includes(l.etat as string)
        && chaine(l.explication) && Array.isArray(l.contradictions) && l.contradictions.every((c) => chaine(c));
    }
    case 'lot_etat': return chaine(e.lotId, 200) && ETATS_LOT.includes(e.etat as string) && chaine(e.motif) && (e.vehiculeId === undefined || chaine(e.vehiculeId, 200)) && (e.deplacer === undefined || typeof e.deplacer === 'boolean');
    case 'assertion': {
      const a = e.assertion;
      if (!objet(a) || !chaine(a.id, 200) || !chaine(a.lotId, 200) || !(a.vehiculeId === null || a.vehiculeId === undefined || chaine(a.vehiculeId, 200))) return false;
      if (!chaine(a.predicat, 200) || !objet(a.valeur) || !chaine(a.valeur.type, 50) || !STATUTS.includes(a.statut as string) || !nombre(a.confiance)) return false;
      if (!chaine(a.nature, 50) || !chaine(a.methode, 50) || !chaine(a.sensibilite, 50) || !(a.dateEffet === null || a.dateEffet === undefined || chaine(a.dateEffet, 50))) return false;
      const p = a.preuve;
      return p === null || p === undefined || (objet(p) && chaine(p.documentId, 200) && nombre(p.page) && chaine(p.extrait) && nombre(p.debut) && nombre(p.fin));
    }
    case 'assertion_statut': return chaine(e.assertionId, 200) && STATUTS.includes(e.statut as string) && chaine(e.motif);
    case 'effacement': return Array.isArray(e.documentIds) && e.documentIds.every((d) => chaine(d, 200)) && nombre(e.nbEntrees) && chaine(e.motif);
    default: return false;
  }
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
