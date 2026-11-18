import type { Nature, Valeur } from '../core/types.js';

/** Fait extrait d'un document, avant rattachement à un véhicule. */
export interface FaitExtrait {
  predicat: string;
  valeur: Valeur;
  dateEffet: string | null;
  nature: Nature;
  confiance: number;
  preuve: { page: number; extrait: string; debut: number; fin: number } | null;
}

export interface Trouvaille {
  page: number;
  /** Texte complet de la correspondance. */
  extrait: string;
  debut: number;
  fin: number;
  groupes: (string | undefined)[];
}

/** Supprime accents et casse, pour classer et chercher des mots-clés. */
export function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Première correspondance d'une expression dans les pages, avec sa position. */
export function chercher(pages: string[], motif: RegExp): Trouvaille | null {
  const tout = chercherTout(pages, motif);
  return tout[0] ?? null;
}

export function chercherTout(pages: string[], motif: RegExp): Trouvaille[] {
  const global = new RegExp(motif.source, motif.flags.includes('g') ? motif.flags : motif.flags + 'g');
  const resultats: Trouvaille[] = [];
  pages.forEach((texte, i) => {
    for (const m of texte.matchAll(global)) {
      const debut = m.index ?? 0;
      resultats.push({ page: i + 1, extrait: m[0].trim(), debut, fin: debut + m[0].length, groupes: m.slice(1) });
    }
  });
  return resultats;
}

export function preuveDe(t: Trouvaille): FaitExtrait['preuve'] {
  return { page: t.page, extrait: t.extrait, debut: t.debut, fin: t.fin };
}

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

/**
 * Source d'expression d'une date telle qu'un garage l'imprime : « 12/03/2025 », « 12.03.25 », « 6 octobre 2026 ».
 * Plus large que les dates à quatre chiffres : à n'employer que là où une date est attendue.
 */
/** Séparateur d'une date en chiffres ; une barre peut être entourée d'espaces (« 10 / 09 / 2026 »). */
const SEP = String.raw`(?:[.-]| ?\/ ?)`;
// « 29juillet 2025 » : l'espace entre le jour et le mois perdu à la lecture.
const DATE_EN_LETTRES = String.raw`\d{1,2}(?:er)?\s*(?:janv(?:ier|\.)?|f[ée]v(?:rier|r?\.)?|mars|avr(?:il|\.)?|mai|juin|juil(?:let|\.)?|ao[ûu]t|sept(?:embre|\.)?|oct(?:obre|\.)?|nov(?:embre|\.)?|d[ée]c(?:embre|\.)?)\s+\d{4}`;
/** Date à l'année entière, en chiffres ou en lettres : pour les documents où l'année sur deux chiffres serait risquée. */
export const DATE_LONGUE = String.raw`\d{1,2}${SEP}\d{1,2}${SEP}\d{4}|${DATE_EN_LETTRES}`;
export const DATE_SOUPLE = String.raw`\d{1,2}${SEP}\d{1,2}${SEP}(?:\d{4}|\d{2})(?!\d)|${DATE_EN_LETTRES}`;

function dateIso(j: number, mo: number, a: number): string | null {
  const d = new Date(Date.UTC(a, mo - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== j) return null;
  if (a < 1900 || a > 2100) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * « 15/03/2017 », « 15-03-2017 » ou « 15.03.2017 » → « 2017-03-15 », ou null si la date n'existe pas.
 * Lit aussi « 15 mars 2017 » et l'année sur deux chiffres (« 15/03/17 », comprise entre 1970 et 2069).
 */
export function lireDate(brut: string | undefined): string | null {
  if (!brut) return null;
  const m = brut.match(new RegExp(String.raw`(\d{1,2})${SEP}(\d{1,2})${SEP}(\d{4})`));
  // « 2826 » : un 0 lu 8 sur une photo floue (aucun document n'est daté des années 2800).
  if (m) return dateIso(Number(m[1]), Number(m[2]), Number(m[3]) >= 2800 && Number(m[3]) <= 2899 ? Number(m[3]) - 800 : Number(m[3]));
  const lettres = normaliser(brut).match(/(\d{1,2})(?:er)?\s*([a-z]+)\.?\s+(\d{4})/);
  if (lettres) {
    // « sept. », « janv. » : l'abréviation ne vaut que si elle désigne un seul mois.
    const possibles = MOIS.flatMap((nom, i) => (nom === lettres[2] || (lettres[2]!.length >= 3 && nom.startsWith(lettres[2]!)) ? [i] : []));
    const mois = possibles.length === 1 ? possibles[0]! : -1;
    return mois < 0 ? null : dateIso(Number(lettres[1]), mois + 1, Number(lettres[3]));
  }
  const court = brut.match(new RegExp(String.raw`(\d{1,2})${SEP}(\d{1,2})${SEP}(\d{2})(?!\d)`));
  if (court) return dateIso(Number(court[1]), Number(court[2]), Number(court[3]) + (Number(court[3]) < 70 ? 2000 : 1900));
  return null;
}

/** La ligne qui porte une trouvaille, ce qui la précède sur cette ligne, et la ligne non vide du dessus. */
export function contexte(pages: string[], t: Trouvaille, decalage = 0): { ligne: string; avant: string; dessus: string } {
  const texte = pages[t.page - 1] ?? '';
  const position = t.debut + decalage;
  const debut = texte.lastIndexOf('\n', position - 1) + 1;
  const fin = texte.indexOf('\n', position);
  const dessus = texte.slice(0, Math.max(0, debut - 1)).split('\n').filter((l) => l.trim()).at(-1) ?? '';
  return { ligne: texte.slice(debut, fin < 0 ? undefined : fin), avant: texte.slice(debut, position), dessus };
}

/** « 1 234,56 » ou « 1234.56 » → centimes. */
export function lireMontant(brut: string | undefined): number | null {
  if (!brut) return null;
  const propre = brut.replace(/[\s  ]/g, '');
  const m = propre.match(/^(\d+(?:[.]\d{3})*|\d+)(?:[,.](\d{2}))?$/);
  if (!m) return null;
  const entier = Number((m[1] ?? '0').replace(/\./g, ''));
  const decimales = Number(m[2] ?? '0');
  return entier * 100 + decimales;
}

/** « 87 452 » ou « 87.452 » → 87452. */
export function lireEntier(brut: string | undefined): number | null {
  if (!brut) return null;
  const propre = brut.replace(/[\s  .]/g, '');
  return /^\d+$/.test(propre) ? Number(propre) : null;
}

/**
 * Plaque française (système SIV, AB-123-CD). Les lettres I, O et U ne sont pas attribuées.
 * Renvoie la forme normalisée avec tirets.
 */
export const MOTIF_PLAQUE = /\b([A-HJ-NP-TV-Z]{2})[- ]?(\d{3})[- ]?([A-HJ-NP-TV-Z]{2})\b/;

export function normaliserPlaque(brut: string): string | null {
  const m = brut.toUpperCase().match(MOTIF_PLAQUE);
  if (!m) return null;
  if (m[2] === '000') return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** VIN : 17 caractères, sans I, O ni Q. */
export const MOTIF_VIN = /\b([A-HJ-NPR-Z0-9]{17})\b/;

export function vinValide(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) && /[A-Z]/.test(vin) && /\d/.test(vin);
}

/** Affichage masqué d'un VIN : seuls les 4 derniers caractères restent lisibles. */
export function masquerVin(vin: string): string {
  return `${vin.slice(0, 3)}${'•'.repeat(Math.max(0, vin.length - 7))}${vin.slice(-4)}`;
}
