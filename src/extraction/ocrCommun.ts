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

/**
 * Découpage de la page par tesseract. « auto » trouve les gros titres et le texte encadré (une plaque dans sa case),
 * « bloc » (une seule colonne de texte) lit mieux une photo floue, où le découpage automatique perd des paragraphes.
 * Les deux lectures sont faites et fusionnées.
 */
export type ModeLecture = 'auto' | 'bloc' | 'plaque' | 'vin';
export const PSM: Record<ModeLecture, string> = { auto: '3', bloc: '6', plaque: '7', vin: '7' };
/**
 * Relecture d'une seule ligne (plaque, VIN) avec l'alphabet qu'elle peut contenir : plus de « 1 » pour un « J »,
 * ni de « S » pour un « 5 » dans un VIN, que la lecture d'une page entière confond.
 */
export const ALPHABET: Record<ModeLecture, string> = {
  auto: '', bloc: '',
  plaque: 'ABCDEFGHJKLMNPQRSTVWXYZ0123456789- ',
  vin: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789 ',
};
/** Réglages tesseract d'un mode de lecture. */
export const reglagesLecture = (mode: ModeLecture) => ({ tessedit_pageseg_mode: PSM[mode], tessedit_char_whitelist: ALPHABET[mode] });

const jetons = (t: string) => (normaliserLigne(t).match(/[\p{L}\p{N}]{2,}/gu) ?? []);
const normaliserLigne = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Fusion de deux lectures de la même page : la principale est gardée telle quelle, et les lignes de l'autre
 * qu'elle n'a pas lues (titre perdu, case sautée, paragraphe flou) y sont ajoutées à la fin, avec leurs cadres.
 */
export function fusionnerLectures(principale: PageOcr, autre: PageOcr): PageOcr {
  const connus = new Set(jetons(principale.texte));
  let texte = principale.texte.replace(/\s+$/, '');
  const mots = [...principale.mots];
  let debutLigne = 0;
  for (const ligne of autre.texte.split('\n')) {
    const finLigne = debutLigne + ligne.length;
    const j = jetons(ligne);
    const nouveaux = j.filter((x) => !connus.has(x));
    // Une ligne vaut d'être ajoutée si elle apporte surtout du neuf, et au moins un vrai mot ou nombre.
    if (j.length && nouveaux.length / j.length > 0.5 && nouveaux.some((x) => x.length >= 3)) {
      const decalage = texte.length + 1 - debutLigne;
      texte += '\n' + ligne;
      for (const m of autre.mots) if (m.debut >= debutLigne && m.fin <= finLigne) mots.push({ ...m, debut: m.debut + decalage, fin: m.fin + decalage });
      for (const x of j) connus.add(x);
    }
    debutLigne = finLigne + 1;
  }
  return { ...principale, texte: texte + '\n', mots };
}
