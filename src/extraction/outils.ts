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

/** « 15/03/2017 », « 15-03-2017 » ou « 15.03.2017 » → « 2017-03-15 », ou null si la date n'existe pas. */
export function lireDate(brut: string | undefined): string | null {
  if (!brut) return null;
  const m = brut.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return null;
  const [j, mo, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(a, mo - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== j) return null;
  if (a < 1900 || a > 2100) return null;
  return d.toISOString().slice(0, 10);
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
