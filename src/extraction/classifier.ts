import type { TypeDocument } from '../core/types.js';
import { normaliser } from './outils.js';

interface Indice {
  motif: RegExp;
  poids: number;
}

const INDICES: Record<Exclude<TypeDocument, 'inconnu' | 'texte_libre' | 'releve_csv'>, Indice[]> = {
  carte_grise: [
    { motif: /certificat d.immatriculation|certif\w* d.imma\w*|\w*ficat d.immatricul\w*/, poids: 0.6 },
    { motif: /(^|\s)d\.1\b/, poids: 0.15 },
    { motif: /(^|\s)e[.:,]?\s+[a-z0-9]{17}\b/, poids: 0.15 },
    { motif: /(^|\s)c\.1\b/, poids: 0.1 },
    // Codes de champs caractéristiques, même mal lus autour (photo floue) : au moins trois d'entre eux.
    { motif: /(?:(?:^|\s)(?:d\.[123]|c\.[13]|j\.[1-3]|p\.[1-6]|v\.[79]|f\.[12]|s\.1)\b[\s\S]*){3}/, poids: 0.35 },
  ],
  pv_ct: [
    { motif: /controle technique|contr\w{0,3}le techn\w*/, poids: 0.4 },
    { motif: /date du controle|kilometrage releve|visite technique|centre de controle|agrement/, poids: 0.2 },
    { motif: /proces[- ]verbal/, poids: 0.3 },
    { motif: /defaillances?/, poids: 0.2 },
    { motif: /contre[- ]visite/, poids: 0.1 },
    { motif: /proces[- ]verbal de contre[- ]visite/, poids: 0.3 },
  ],
  facture: [
    { motif: /(^|\n)\s*facture\b|\bfacture n/, poids: 0.5 },
    { motif: /total\s+(ttc|net a payer|a payer)|net a payer|total ht/, poids: 0.3 },
    { motif: /\btva\b/, poids: 0.1 },
    { motif: /main[- ]d.(oe|œ)uvre/, poids: 0.1 },
  ],
  ticket_energie: [
    { motif: /\b(sp95|sp98|e10|e85|gazole|gpl|b7)\b/, poids: 0.35 },
    { motif: /\d+(?:[.,]\d+)?\s*(?:l|litres)\b/, poids: 0.2 },
    { motif: /prix\s*(?:\/|au|par)\s*(?:l|litre)|eur\/l|€\/l/, poids: 0.25 },
    { motif: /\bkwh\b/, poids: 0.3 },
    { motif: /recharge|borne|session/, poids: 0.25 },
    { motif: /station|carburant|pompe/, poids: 0.15 },
    { motif: /\bvolume\b|prix\s*\/\s*l|\bsp\s?9[58]\b/, poids: 0.2 },
  ],
  attestation_assurance: [
    { motif: /attestation d.assurance|certificat international d.assurance|carte verte|memo vehicule assure/, poids: 0.55 },
    { motif: /assureur|societe d.assurance/, poids: 0.15 },
    { motif: /(n°|numero|no)\s*(de\s+)?(contrat|police|societaire)/, poids: 0.15 },
    { motif: /periode de validite|valable du|du\s+\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\s+au\s+\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/, poids: 0.2 },
  ],
  avis_contravention: [
    { motif: /avis de contravention|avis d.amende forfaitaire|avis de contravention.{0,20}amende forfaitaire/, poids: 0.55 },
    { motif: /amende forfaitaire/, poids: 0.3 },
    { motif: /\bantai\b|agence nationale de traitement automatise des infractions/, poids: 0.2 },
    { motif: /minoree/, poids: 0.15 },
    { motif: /(n°|numero|no)\s*(de\s+l.)?avis/, poids: 0.1 },
    { motif: /retrait de \d{1,2} points?|points? (retire|en jeu)/, poids: 0.1 },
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
  const premiere = texte.split('\n')[0] ?? '';
  if (/^"?date"?[;,]/.test(premiere) && /(litre|kwh|km|montant)/.test(premiere)) return { type: 'releve_csv', confiance: 0.95 };
  let meilleur: { type: TypeDocument; confiance: number } = { type: 'inconnu', confiance: 0 };
  for (const [type, indices] of Object.entries(INDICES)) {
    const score = Math.min(1, indices.reduce((s, i) => (i.motif.test(texte) ? s + i.poids : s), 0));
    if (score > meilleur.confiance) meilleur = { type: type as TypeDocument, confiance: score };
  }
  return meilleur.confiance >= SEUIL_CLASSEMENT ? meilleur : { type: 'inconnu', confiance: meilleur.confiance };
}
