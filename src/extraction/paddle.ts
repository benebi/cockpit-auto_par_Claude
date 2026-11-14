import type { MotOcr } from '../core/types.js';
import type { PageOcr } from './ocrCommun.js';
import type { Gris } from './pretraitement.js';

/**
 * Lecture optique par PP-OCRv5 (PaddleOCR) : un premier réseau trouve les lignes de texte, un second lit chaque ligne.
 * Bien plus sûr que tesseract sur une photo floue, sombre ou un tableau. Ce fichier ne contient que les calculs
 * autour des réseaux (préparation des images, boîtes, décodage) : le moteur qui les exécute est fourni par la plateforme.
 */
export interface MoteurPaddle {
  /** Carte de probabilité « ce pixel est du texte » pour une image 3 × hauteur × largeur. */
  detecter(entree: Float32Array, largeur: number, hauteur: number): Promise<Float32Array>;
  /** Probabilités par pas de lecture et par caractère, pour une ligne 3 × 48 × largeur. */
  reconnaitre(entree: Float32Array, largeur: number, hauteur: number): Promise<{ donnees: Float32Array; pas: number; classes: number }>;
}

/** Plus grand côté de l'image donnée au réseau de détection (multiple de 32). */
const COTE_DETECTION = 1280;
const HAUTEUR_LIGNE = 48;
/** Le réseau de lecture a appris sur des lignes d'au moins cette largeur : une ligne plus courte est complétée à droite. */
const LARGEUR_MIN = 320;
const LARGEUR_MAX = 3200;
const SEUIL_TEXTE = 0.3;
const SCORE_BOITE_MIN = 0.5;
const SCORE_LECTURE_MIN = 0.5;

/** Caractères du modèle : la classe 0 est le « blanc » du décodage, la dernière est l'espace. */
export function dictionnairePaddle(fichier: string): string[] {
  return [...fichier.replace(/\n$/, '').split('\n').map((l) => l.replace(/\r$/, '')), ' '];
}

function redimensionner(g: Gris, L: number, H: number): Float32Array {
  const o = new Float32Array(L * H);
  const ex = g.largeur / L, ey = g.hauteur / H;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(g.hauteur - 1.001, Math.max(0, (y + 0.5) * ey - 0.5));
    const y0 = Math.floor(fy), dy = fy - y0;
    for (let x = 0; x < L; x++) {
      const fx = Math.min(g.largeur - 1.001, Math.max(0, (x + 0.5) * ex - 0.5));
      const x0 = Math.floor(fx), dx = fx - x0;
      const k = y0 * g.largeur + x0;
      o[y * L + x] = (g.px[k]! * (1 - dx) + g.px[k + 1]! * dx) * (1 - dy) + (g.px[k + g.largeur]! * (1 - dx) + g.px[k + g.largeur + 1]! * dx) * dy;
    }
  }
  return o;
}

function decouper(g: Gris, x0: number, y0: number, x1: number, y1: number): { image: Gris; x0: number; y0: number } {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(g.largeur, Math.ceil(x1)); y1 = Math.min(g.hauteur, Math.ceil(y1));
  const L = Math.max(2, Math.min(g.largeur - x0, x1 - x0)), H = Math.max(2, Math.min(g.hauteur - y0, y1 - y0));
  const px = new Uint8Array(L * H);
  for (let y = 0; y < H; y++) px.set(g.px.subarray((y0 + y) * g.largeur + x0, (y0 + y) * g.largeur + x0 + L), y * L);
  return { image: { largeur: L, hauteur: H, px }, x0, y0 };
}

export interface Boite { x0: number; y0: number; x1: number; y1: number }

/** Boîtes des lignes de texte, à partir de la carte de probabilité : composantes connexes, élargies de leur marge. */
export function boitesDepuisCarte(carte: ArrayLike<number>, L: number, H: number, versX: number, versY: number): Boite[] {
  const vu = new Uint8Array(L * H);
  const boites: Boite[] = [];
  const pile: number[] = [];
  for (let i = 0; i < L * H; i++) {
    if (vu[i] || carte[i]! < SEUIL_TEXTE) continue;
    let x0 = L, y0 = H, x1 = 0, y1 = 0, somme = 0, n = 0;
    pile.push(i); vu[i] = 1;
    while (pile.length) {
      const k = pile.pop()!;
      const x = k % L, y = (k - x) / L;
      somme += carte[k]!; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !vu[k - 1] && carte[k - 1]! >= SEUIL_TEXTE) { vu[k - 1] = 1; pile.push(k - 1); }
      if (x < L - 1 && !vu[k + 1] && carte[k + 1]! >= SEUIL_TEXTE) { vu[k + 1] = 1; pile.push(k + 1); }
      if (y > 0 && !vu[k - L] && carte[k - L]! >= SEUIL_TEXTE) { vu[k - L] = 1; pile.push(k - L); }
      if (y < H - 1 && !vu[k + L] && carte[k + L]! >= SEUIL_TEXTE) { vu[k + L] = 1; pile.push(k + L); }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (n < 10 || h < 3 || somme / n < SCORE_BOITE_MIN) continue;
    // Le réseau marque le cœur de la ligne, rétréci : on lui rend sa marge (aire × 1,6 / périmètre).
    const d = (w * h * 1.6) / (2 * (w + h));
    boites.push({ x0: (x0 - d) * versX, y0: (y0 - d) * versY, x1: (x1 + 1 + d) * versX, y1: (y1 + 1 + d) * versY });
  }
  return boites;
}

/**
 * Resserre la découpe d'une ligne sur son encre : le réseau lit mal (il saute des lettres) un texte qui n'occupe
 * qu'une petite part de la hauteur. Les rangées qui portent l'essentiel de l'encre sont gardées, avec un quart de marge.
 */
export function resserrer(c: Gris): { image: Gris; y0: number } {
  let min = 255, max = 0;
  for (let i = 0; i < c.px.length; i++) { const v = c.px[i]!; if (v < min) min = v; if (v > max) max = v; }
  if (max - min < 40) return { image: c, y0: 0 };
  const seuil = (min + max) / 2;
  const rangees = new Uint32Array(c.hauteur);
  for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) if (c.px[y * c.largeur + x]! < seuil) rangees[y]!++;
  // Un filet (souligné, bord de case) noircit toute une rangée : ce n'est pas du texte.
  for (let y = 0; y < c.hauteur; y++) if (rangees[y]! > c.largeur * 0.6) rangees[y] = 0;
  const total = rangees.reduce((a, b) => a + b, 0);
  if (!total) return { image: c, y0: 0 };
  let y0 = 0, y1 = c.hauteur - 1, cumul = 0;
  for (; y0 < c.hauteur; y0++) { cumul += rangees[y0]!; if (cumul > total * 0.02) break; }
  cumul = 0;
  for (; y1 > y0; y1--) { cumul += rangees[y1]!; if (cumul > total * 0.02) break; }
  const marge = Math.max(2, (y1 - y0 + 1) * 0.25);
  const d = decouper(c, 0, y0 - marge, c.largeur, y1 + 1 + marge);
  return { image: d.image, y0: d.y0 };
}

/** Décodage : à chaque pas le caractère le plus probable ; les répétitions et les « blancs » sont retirés. */
export function decoder(donnees: ArrayLike<number>, pas: number, classes: number, dictionnaire: string[]): { texte: string; score: number } {
  let texte = '', precedent = 0, somme = 0, n = 0;
  for (let i = 0; i < pas; i++) {
    let m = 0, mv = -Infinity;
    for (let k = 0; k < classes; k++) { const v = donnees[i * classes + k]!; if (v > mv) { mv = v; m = k; } }
    if (m !== 0 && m !== precedent) { texte += dictionnaire[m] ?? ''; somme += mv; n++; }
    precedent = m;
  }
  return { texte, score: n ? somme / n : 0 };
}

async function lireLigne(c: Gris, moteur: MoteurPaddle, dictionnaire: string[]): Promise<{ texte: string; score: number }> {
  const H = HAUTEUR_LIGNE;
  const L = Math.max(16, Math.min(LARGEUR_MAX, Math.round((c.largeur * H) / c.hauteur)));
  const v = redimensionner(c, L, H);
  const LT = Math.max(L, LARGEUR_MIN);
  const t = new Float32Array(3 * LT * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) t[y * LT + x] = (v[y * L + x]! / 255 - 0.5) / 0.5;
  t.copyWithin(LT * H, 0, LT * H);
  t.copyWithin(2 * LT * H, 0, LT * H);
  const r = await moteur.reconnaitre(t, LT, H);
  return decoder(r.donnees, r.pas, r.classes, dictionnaire);
}

/**
 * Lit une page (niveaux de gris, déjà redressée) : lignes détectées, lues une à une, puis remises dans l'ordre de lecture.
 * Deux boîtes à la même hauteur font une seule ligne de texte (libellé à gauche, valeur à droite).
 */
export async function lirePagePaddle(g: Gris, moteur: MoteurPaddle, dictionnaire: string[]): Promise<PageOcr> {
  const e = Math.min(1, COTE_DETECTION / Math.max(g.largeur, g.hauteur));
  const L = Math.max(32, Math.round((g.largeur * e) / 32) * 32), H = Math.max(32, Math.round((g.hauteur * e) / 32) * 32);
  const v = redimensionner(g, L, H);
  const t = new Float32Array(3 * L * H);
  const moyenne = [0.485, 0.456, 0.406], ecart = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++) for (let i = 0; i < L * H; i++) t[c * L * H + i] = (v[i]! / 255 - moyenne[c]!) / ecart[c]!;
  const carte = await moteur.detecter(t, L, H);
  const lues: (Boite & { texte: string; score: number })[] = [];
  for (const b of boitesDepuisCarte(carte, L, H, g.largeur / L, g.hauteur / H)) {
    const d = decouper(g, b.x0, b.y0, b.x1, b.y1);
    const s = resserrer(d.image);
    const r = await lireLigne(s.image, moteur, dictionnaire);
    const texte = r.texte.trim();
    if (texte && r.score > SCORE_LECTURE_MIN) lues.push({ x0: d.x0, y0: d.y0 + s.y0, x1: d.x0 + d.image.largeur, y1: d.y0 + s.y0 + s.image.hauteur, texte, score: r.score });
  }
  lues.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const lignes: (typeof lues)[] = [];
  for (const b of lues) {
    const derniere = lignes.at(-1);
    const milieu = derniere ? derniere.reduce((s, x) => s + (x.y0 + x.y1) / 2, 0) / derniere.length : 0;
    const hauteur = derniere ? derniere.reduce((s, x) => s + (x.y1 - x.y0), 0) / derniere.length : 0;
    if (derniere && Math.abs((b.y0 + b.y1) / 2 - milieu) < 0.5 * Math.min(hauteur, b.y1 - b.y0)) derniere.push(b);
    else lignes.push([b]);
  }
  let texte = '';
  const mots: MotOcr[] = [];
  for (const ligne of lignes) {
    ligne.sort((a, b) => a.x0 - b.x0);
    ligne.forEach((b, i) => {
      if (i) texte += '  ';
      mots.push({ debut: texte.length, fin: texte.length + b.texte.length, x0: Math.round(b.x0), y0: Math.round(b.y0), x1: Math.round(b.x1), y1: Math.round(b.y1) });
      texte += b.texte;
    });
    texte += '\n';
  }
  const confiance = lues.length ? lues.reduce((s, x) => s + x.score, 0) / lues.length : 0;
  return { texte, mots, confiance, largeur: g.largeur, hauteur: g.hauteur };
}
