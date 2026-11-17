import type { MotOcr } from '../core/types.js';

export interface PageOcr {
  texte: string;
  mots: MotOcr[];
  confiance: number;
  /**
   * Part (0 à 1) des lignes repérées sur la page qui ont été lues avec assurance, quand le moteur sait la mesurer.
   * Sous `LISIBILITE_MIN`, la photo est trop floue : mieux vaut proposer de la reprendre que montrer une lecture pauvre.
   */
  lisibilite?: number;
  /** Lignes de texte repérées sur la page, lues ou non, quand le moteur les compte (PP-OCR). */
  lignesVues?: number;
  largeur: number;
  hauteur: number;
}

/**
 * Seuil mesuré sur le banc (256 photos) : toutes les photos nettes, de biais, sombres, de nuit, froissées ou simplement
 * floues sont au-dessus de 0,35 ; les deux tiers des photos très floues sont en dessous de 0,3.
 */
export const LISIBILITE_MIN = 0.3;

/** Vrai si la page a été mesurée et qu'elle est trop floue pour être lue : à reprendre en photo. */
export function photoIllisible(p: { lisibilite?: number | undefined }): boolean {
  return p.lisibilite !== undefined && p.lisibilite < LISIBILITE_MIN;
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
export type ModeLecture = 'auto' | 'bloc' | 'plaque' | 'vin' | 'ligne';
export const PSM: Record<ModeLecture, string> = { auto: '3', bloc: '6', plaque: '7', vin: '7', ligne: '7' };
/**
 * Relecture d'une seule ligne (plaque, VIN) avec l'alphabet qu'elle peut contenir : plus de « 1 » pour un « J »,
 * ni de « S » pour un « 5 » dans un VIN, que la lecture d'une page entière confond.
 */
export const ALPHABET: Record<ModeLecture, string> = {
  auto: '', bloc: '', ligne: '',
  plaque: 'ABCDEFGHJKLMNPQRSTVWXYZ0123456789- ',
  vin: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789 ',
};
/** Réglages tesseract d'un mode de lecture. */
export const reglagesLecture = (mode: ModeLecture) => ({ tessedit_pageseg_mode: PSM[mode], tessedit_char_whitelist: ALPHABET[mode] });

const jetons = (t: string) => (normaliserLigne(t).match(/[\p{L}\p{N}]{2,}/gu) ?? []);
const normaliserLigne = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Libellés dont la valeur compte : total, kilométrage, date, résultat et échéances. */
export const ETIQUETTE_CLE = /total|t\.?t\.?c\b|net a payer|\bh\.?t\b|t\.?v\.?a\b|\bkms?\b|kilom|compteur|\bdate\b|resultat|validit|contre.visite|prochain/;

/**
 * Une ligne « libellé + valeur » (« Total TTC 353,47 € ») que la lecture principale a séparée en colonnes : elle a lu
 * le libellé d'un côté, le nombre de l'autre, et le lien entre les deux est perdu. L'autre lecture le rend.
 */
function etiquetteSansValeur(ligne: string, lignesPrincipales: string[]): boolean {
  const n = normaliserLigne(ligne);
  const cle = ETIQUETTE_CLE.exec(n)?.[0];
  const nombres = n.slice(n.search(ETIQUETTE_CLE)).match(/\d+/g);
  if (!cle || !nombres || !nombres.some((x) => x.length >= 2)) return false;
  return !lignesPrincipales.some((l) => l.includes(cle) && nombres.every((x) => l.includes(x)));
}

/**
 * Fusion de deux lectures de la même page : la principale est gardée telle quelle, et les lignes de l'autre
 * qu'elle n'a pas lues (titre perdu, case sautée, paragraphe flou) y sont ajoutées à la fin, avec leurs cadres.
 */
export function fusionnerLectures(principale: PageOcr, autre: PageOcr): PageOcr {
  const connus = new Set(jetons(principale.texte));
  const lignesPrincipales = principale.texte.split('\n').map(normaliserLigne);
  let texte = principale.texte.replace(/\s+$/, '');
  const mots = [...principale.mots];
  let debutLigne = 0;
  for (const ligne of autre.texte.split('\n')) {
    const finLigne = debutLigne + ligne.length;
    const j = jetons(ligne);
    const nouveaux = j.filter((x) => !connus.has(x));
    // Une ligne vaut d'être ajoutée si elle apporte surtout du neuf, et au moins un vrai mot ou nombre.
    if ((j.length && nouveaux.length / j.length > 0.5 && nouveaux.some((x) => x.length >= 3)) || etiquetteSansValeur(ligne, lignesPrincipales)) {
      const decalage = texte.length + 1 - debutLigne;
      texte += '\n' + ligne;
      for (const m of autre.mots) if (m.debut >= debutLigne && m.fin <= finLigne) mots.push({ ...m, debut: m.debut + decalage, fin: m.fin + decalage });
      for (const x of j) connus.add(x);
    }
    debutLigne = finLigne + 1;
  }
  return { ...principale, texte: texte + '\n', mots };
}
