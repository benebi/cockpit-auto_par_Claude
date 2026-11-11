import type { TypeDocument } from '../core/types.js';
import { normaliser } from './outils.js';

interface Indice {
  motif: RegExp;
  poids: number;
}

const INDICES: Record<Exclude<TypeDocument, 'inconnu' | 'texte_libre'>, Indice[]> = {
  carte_grise: [
    { motif: /certificat d.immatriculation/, poids: 0.6 },
    { motif: /(^|\n)\s*d\.1\b/, poids: 0.15 },
    { motif: /(^|\n)\s*e[.:]?\s+[a-z0-9]{17}\b/, poids: 0.15 },
    { motif: /(^|\n)\s*c\.1\b/, poids: 0.1 },
  ],
  pv_ct: [
    { motif: /controle technique/, poids: 0.4 },
    { motif: /proces[- ]verbal/, poids: 0.3 },
    { motif: /defaillances?/, poids: 0.2 },
    { motif: /contre[- ]visite/, poids: 0.1 },
  ],
  facture: [
    { motif: /(^|\n)\s*facture\b/, poids: 0.5 },
    { motif: /total\s+(ttc|net a payer|a payer)/, poids: 0.3 },
    { motif: /\btva\b/, poids: 0.1 },
    { motif: /main[- ]d.(oe|œ)uvre/, poids: 0.1 },
  ],
  devis: [
    { motif: /(^|\n)\s*devis\b/, poids: 0.6 },
    { motif: /validite|valable jusqu/, poids: 0.2 },
    { motif: /total\s+(ttc|net)/, poids: 0.2 },
  ],
};

/** Seuil sous lequel le document reste « à classer » et ne produit aucun fait. */
export const SEUIL_CLASSEMENT = 0.5;

export function classer(pages: string[]): { type: TypeDocument; confiance: number } {
  const texte = normaliser(pages.join('\n'));
  let meilleur: { type: TypeDocument; confiance: number } = { type: 'inconnu', confiance: 0 };
  for (const [type, indices] of Object.entries(INDICES)) {
    const score = Math.min(1, indices.reduce((s, i) => (i.motif.test(texte) ? s + i.poids : s), 0));
    if (score > meilleur.confiance) meilleur = { type: type as TypeDocument, confiance: score };
  }
  return meilleur.confiance >= SEUIL_CLASSEMENT ? meilleur : { type: 'inconnu', confiance: meilleur.confiance };
}
