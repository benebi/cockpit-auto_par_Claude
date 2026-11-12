import type { MotOcr } from '../core/types.js';

export interface PageOcr {
  texte: string;
  mots: MotOcr[];
  confiance: number;
  largeur: number;
  hauteur: number;
}

export interface ResultatTesseract {
  text: string;
  confidence?: number;
  blocks?: { paragraphs: { lines: { words: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[] }[] }[] }[] | null;
}

/** Texte et cadres des mots d'un résultat tesseract.js, identique sous Node et dans le navigateur. */
export function pageDepuisResultat(data: ResultatTesseract): PageOcr {
  const texte = data.text;
  const mots: MotOcr[] = [];
  let curseur = 0;
  // Positions des mots dans le texte : on suit le texte dans l'ordre pour relier chaque mot à son cadre.
  for (const bloc of data.blocks ?? []) {
    for (const para of bloc.paragraphs) {
      for (const ligne of para.lines) {
        for (const mot of ligne.words) {
          const i = texte.indexOf(mot.text, curseur);
          if (i < 0) continue;
          curseur = i + mot.text.length;
          mots.push({ debut: i, fin: curseur, x0: mot.bbox.x0, y0: mot.bbox.y0, x1: mot.bbox.x1, y1: mot.bbox.y1 });
        }
      }
    }
  }
  const largeur = Math.max(1, ...mots.map((m) => m.x1));
  const hauteur = Math.max(1, ...mots.map((m) => m.y1));
  return { texte, mots, confiance: (data.confidence ?? 0) / 100, largeur, hauteur };
}
