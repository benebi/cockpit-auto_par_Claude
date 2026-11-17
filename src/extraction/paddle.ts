import type { MotOcr } from '../core/types.js';
import type { PageOcr } from './ocrCommun.js';
import { filetsHorizontaux, nettete, qualitePhoto, type Gris } from './pretraitement.js';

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

/**
 * Plus grand côté de l'image donnée au réseau de détection (multiple de 32). À 1 600 plutôt que 1 280, les petits libellés
 * des cases d'un procès-verbal (12 px sur une page A4) sont trouvés : mesuré sur 8 séries (800 photos), aucune ne recule,
 * contrôles techniques 80 → 85 %, pour environ 20 % de temps de plus.
 */
const COTE_DETECTION = 1600;
const HAUTEUR_LIGNE = 48;
/** Le réseau de lecture a appris sur des lignes d'au moins cette largeur : une ligne plus courte est complétée à droite. */
const LARGEUR_MIN = 320;
const LARGEUR_MAX = 3200;
const SEUIL_TEXTE = 0.3;
const SCORE_BOITE_MIN = 0.5;
const SCORE_LECTURE_MIN = 0.5;
/** En dessous, une ligne est relue autrement découpée. */
const SCORE_SUR = 0.95;
/** À partir de ce score, une ligne compte comme lue pour de bon dans la mesure de lisibilité de la page. */
const SCORE_LISIBLE = 0.8;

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

/** Ce qui dit comment le papier penche à un endroit : un tronçon de ligne de texte ou de filet. */
export interface RepereDePente { x0: number; x1: number; y: number; pente: number }

export interface Boite {
  x0: number; y0: number; x1: number; y1: number;
  /** Pente du texte, tronçon par tronçon, pour les lignes assez longues pour en avoir une. */
  pentes?: RepereDePente[];
}

/** Boîtes des lignes de texte, à partir de la carte de probabilité : composantes connexes, élargies de leur marge. */
export function boitesDepuisCarte(carte: ArrayLike<number>, L: number, H: number, versX: number, versY: number): Boite[] {
  const vu = new Uint8Array(L * H);
  const boites: Boite[] = [];
  const pile: number[] = [];
  for (let i = 0; i < L * H; i++) {
    if (vu[i] || carte[i]! < SEUIL_TEXTE) continue;
    let x0 = L, y0 = H, x1 = 0, y1 = 0, somme = 0, n = 0;
    const membres: number[] = [];
    pile.push(i); vu[i] = 1;
    while (pile.length) {
      const k = pile.pop()!;
      const x = k % L, y = (k - x) / L;
      somme += carte[k]!; n++;
      membres.push(k);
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
    const boite: Boite = { x0: (x0 - d) * versX, y0: (y0 - d) * versY, x1: (x1 + 1 + d) * versX, y1: (y1 + 1 + d) * versY };
    // Ligne longue : le milieu de la tache, colonne par colonne, dit comment le texte monte ou descend, tronçon par tronçon.
    if (w >= 6 * h) {
      const sommeY = new Float64Array(w), nb = new Uint32Array(w);
      for (const k of membres) { const x = k % L; sommeY[x - x0]! += (k - x) / L + 0.5; nb[x - x0]!++; }
      const pas = Math.max(12, 3 * h);
      boite.pentes = [];
      for (let a = 0; a < w; a += pas) {
        const fin = w - (a + pas) < pas * 0.5 ? w : Math.min(w, a + pas);
        let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
        for (let x = a; x < fin; x++) if (nb[x]) { const y = sommeY[x]! / nb[x]!; sx += x; sy += y; sxx += x * x; sxy += x * y; m++; }
        const v = sxx - (sx * sx) / Math.max(1, m);
        if (m >= 8 && v > 0) boite.pentes.push({ x0: (x0 + a) * versX, x1: (x0 + fin) * versX, y: (sy / m) * versY, pente: ((sxy - (sx * sy) / m) / v) * (versY / versX) });
        if (fin === w) break;
      }
    }
    boites.push(boite);
  }
  return boites;
}

/**
 * Redresse une ligne ondulée (feuille froissée ou pliée, photo de biais) : la hauteur du texte est suivie de bande en bande
 * le long de la ligne, et chaque colonne est remontée ou descendue pour que le texte tienne sur une droite.
 * Une ligne déjà droite est rendue telle quelle.
 */
export function redresserLigne(c: Gris): Gris {
  const { largeur: L, hauteur: H } = c;
  if (L < 4 * H) return c;
  let min = 255, max = 0;
  for (let i = 0; i < c.px.length; i++) { const v = c.px[i]!; if (v < min) min = v; if (v > max) max = v; }
  if (max - min < 40) return c;
  const seuil = (min + max) / 2;
  // Texte clair sur bandeau sombre : l'« encre » serait le fond, on ne touche à rien.
  let sombres = 0;
  for (let i = 0; i < c.px.length; i++) if (c.px[i]! < seuil) sombres++;
  if (sombres > c.px.length * 0.4) return c;
  const pas = Math.max(8, Math.round(H * 0.75));
  const n = Math.ceil(L / pas);
  const centres: (number | null)[] = [];
  for (let b = 0; b < n; b++) {
    const x0 = b * pas, x1 = Math.min(L, x0 + pas);
    let somme = 0, poids = 0;
    for (let y = 0; y < H; y++) {
      let encre = 0;
      for (let x = x0; x < x1; x++) if (c.px[y * L + x]! < seuil) encre++;
      // Une rangée presque pleine est un filet, pas du texte.
      if (encre > (x1 - x0) * 0.85) continue;
      somme += encre * y; poids += encre;
    }
    centres.push(poids >= (x1 - x0) * 0.6 ? somme / poids : null);
  }
  const connus = centres.filter((v): v is number => v !== null);
  if (connus.length < 3) return c;
  // Bandes vides (blanc entre deux mots) : hauteur de la voisine la plus proche ; puis médiane sur trois bandes,
  // pour qu'un mot tout en majuscules ou en jambages ne fasse pas onduler la ligne.
  const pleins = centres.map((v, i) => {
    if (v !== null) return v;
    for (let d = 1; d < n; d++) { const a = centres[i - d], b = centres[i + d]; if (a != null) return a; if (b != null) return b; }
    return connus[0]!;
  });
  const lisses = pleins.map((_, i) => [pleins[Math.max(0, i - 1)]!, pleins[i]!, pleins[Math.min(n - 1, i + 1)]!].sort((a, b) => a - b)[1]!);
  const tries = [...lisses].sort((a, b) => a - b);
  const reference = tries[Math.floor(tries.length / 2)]!;
  if (tries.at(-1)! - tries[0]! < Math.max(3, H * 0.12)) return c;
  const px = new Uint8Array(L * H).fill(max);
  for (let x = 0; x < L; x++) {
    const f = Math.min(n - 1, Math.max(0, (x + 0.5) / pas - 0.5));
    const i = Math.floor(f), t = f - i;
    const decalage = Math.max(-H * 0.4, Math.min(H * 0.4, Math.round(lisses[i]! * (1 - t) + lisses[Math.min(n - 1, i + 1)]! * t - reference)));
    for (let y = 0; y < H; y++) {
      const ys = y + decalage;
      if (ys >= 0 && ys < H) px[y * L + x] = c.px[ys * L + x]!;
    }
  }
  return { largeur: L, hauteur: H, px };
}

/**
 * Resserre la découpe d'une ligne sur son encre : le réseau lit mal (il saute des lettres) un texte qui n'occupe
 * qu'une petite part de la hauteur. Deux façons : « encre » garde les rangées qui portent l'essentiel de l'encre ;
 * « coeur » part du corps des lettres et écarte ce que la découpe a pris des lignes voisines (feuille froissée).
 */
export function resserrer(c: Gris, mode: 'encre' | 'coeur' = 'encre'): { image: Gris; y0: number } {
  let min = 255, max = 0;
  for (let i = 0; i < c.px.length; i++) { const v = c.px[i]!; if (v < min) min = v; if (v > max) max = v; }
  if (max - min < 40) return { image: c, y0: 0 };
  const seuil = (min + max) / 2;
  const rangees = new Uint32Array(c.hauteur);
  for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) if (c.px[y * c.largeur + x]! < seuil) rangees[y]!++;
  // Texte clair sur bandeau sombre : la découpe est gardée entière.
  if (rangees.reduce((a, b) => a + b, 0) > c.px.length * 0.4) return { image: c, y0: 0 };
  // Un filet (souligné, bord de case) noircit toute une rangée : ce n'est pas du texte.
  for (let y = 0; y < c.hauteur; y++) if (rangees[y]! > c.largeur * 0.6) rangees[y] = 0;
  const total = rangees.reduce((a, b) => a + b, 0);
  if (!total) return { image: c, y0: 0 };
  let y0 = 0, y1 = c.hauteur - 1;
  if (mode === 'encre') {
    // Rangées qui portent 96 % de l'encre : une hampe isolée ne compte pas.
    let cumul = 0;
    for (; y0 < c.hauteur; y0++) { cumul += rangees[y0]!; if (cumul > total * 0.02) break; }
    cumul = 0;
    for (; y1 > y0; y1--) { cumul += rangees[y1]!; if (cumul > total * 0.02) break; }
  } else {
    // Le cœur de la ligne : les rangées les plus encrées (le corps des lettres), autour de la plus encrée de toutes.
    // La découpe peut aussi contenir le bas de la ligne du dessus, le haut de celle du dessous ou un filet ondulé : ils sont
    // moins encrés et séparés du cœur. Autour du cœur, on ne garde que la place des hampes, accents et jambages.
    const lisse = (y: number) => (rangees[Math.max(0, y - 1)]! + rangees[y]! + rangees[Math.min(c.hauteur - 1, y + 1)]!) / 3;
    let sommet = 0, plein = 0;
    for (let essai = 0; essai < 3; essai++) {
      sommet = 0;
      for (let y = 1; y < c.hauteur; y++) if (lisse(y) > lisse(sommet)) sommet = y;
      plein = lisse(sommet);
      y0 = sommet; y1 = sommet;
      while (y0 > 0 && lisse(y0 - 1) >= plein * 0.3) y0--;
      while (y1 < c.hauteur - 1 && lisse(y1 + 1) >= plein * 0.3) y1++;
      // Une bande mince collée au bord de la découpe est le bas de la ligne du dessus ou le haut de celle du dessous
      // (petit libellé serré contre sa valeur dans une case) : elle est plus encrée que la valeur, mais ce n'est pas elle.
      // On l'efface et on cherche de nouveau, tant qu'il reste de l'encre ailleurs.
      const auBord = y0 === 0 || y1 === c.hauteur - 1;
      let dedans = 0;
      for (let y = y0; y <= y1; y++) dedans += rangees[y]!;
      if (!auBord || y1 - y0 + 1 > c.hauteur * 0.3 || total - dedans < total * 0.25) break;
      for (let y = Math.max(0, y0 - 1); y <= Math.min(c.hauteur - 1, y1 + 1); y++) rangees[y] = 0;
    }
    const autour = Math.ceil((y1 - y0 + 1) * 0.7);
    const haut = Math.max(0, y0 - autour), bas = Math.min(c.hauteur - 1, y1 + autour);
    // Hampes et jambages : rangées encrées qui touchent le cœur, sans blanc entre elles et lui.
    while (y0 > haut && rangees[y0 - 1]! > plein * 0.02) y0--;
    while (y1 < bas && rangees[y1 + 1]! > plein * 0.02) y1++;
  }
  const marge = Math.max(2, (y1 - y0 + 1) * 0.25);
  const d = decouper(c, 0, y0 - marge, c.largeur, y1 + 1 + marge);
  return { image: d.image, y0: d.y0 };
}

/**
 * Assurance sous laquelle un caractère est douteux. Mesuré le 17/11 sur 8 séries de photos difficiles (1 489 valeurs justes
 * affirmées) : les chiffres mal lus avec assurance (« 3 410 » pour « 8 410 », « 2028 », « 2025 ») sont à 0,88-0,96,
 * les chiffres justes presque tous à 1. Sous 0,97 : 3 fausses affirmées sur 3 évitées, 69 justes seulement proposées.
 */
export const SCORE_CARACTERE_SUR = 0.97;
export function doutesDe(probas: number[]): { doutes?: number[] } {
  const doutes = probas.flatMap((p, i) => (p < SCORE_CARACTERE_SUR ? [i] : []));
  return doutes.length ? { doutes } : {};
}

/** Décodage : à chaque pas le caractère le plus probable ; les répétitions et les « blancs » sont retirés. */
export function decoder(donnees: ArrayLike<number>, pas: number, classes: number, dictionnaire: string[]): { texte: string; score: number; probas: number[] } {
  let texte = '', precedent = 0, somme = 0, n = 0;
  const probas: number[] = [];
  for (let i = 0; i < pas; i++) {
    let m = 0, mv = -Infinity;
    for (let k = 0; k < classes; k++) { const v = donnees[i * classes + k]!; if (v > mv) { mv = v; m = k; } }
    if (m !== 0 && m !== precedent) { const c = dictionnaire[m] ?? ''; texte += c; for (let j = 0; j < c.length; j++) probas.push(mv); somme += mv; n++; }
    precedent = m;
  }
  return { texte, score: n ? somme / n : 0, probas };
}

/** En dessous de cette pente (un dixième des repères les plus penchés), la page est plate et se lit telle quelle. */
const PENTE_ONDULEE = 0.012;
/**
 * La page n'est remise à plat que si une ligne y dérive d'au moins cette part de la hauteur de page (une demi-ligne de
 * texte) : mesuré sur 230 photos, une feuille très froissée dérive de 0,009 à 0,047, une photo ordinaire de 0,004 le plus
 * souvent. En dessous, la remise à plat ne change rien à la lecture et coûterait une seconde recherche des lignes.
 */
const DERIVE_ONDULEE = 0.007;

/**
 * Feuille ondulée (froissée, gondolée, roulée) : les lignes de texte ne sont plus droites, et un libellé à gauche n'est plus
 * à la hauteur de sa valeur à droite ; lues telles quelles, les lettres se perdent et le libellé se marie avec la valeur de
 * la ligne voisine. Les longues lignes de texte et les filets disent comment le papier penche autour d'eux ; la page est
 * remise à plat en faisant glisser chaque colonne le long de ces pentes. Rend `null` pour une page déjà plate.
 * `versOrigine` rend la hauteur, sur la page reçue, d'un point de la page aplanie.
 */
export function aplanir(g: Gris, reperes: RepereDePente[]): { image: Gris; versOrigine: (x: number, y: number) => number } | null {
  const pentes = reperes.map((r) => Math.abs(r.pente)).sort((a, b) => a - b);
  if (reperes.length < 6 || pentes[Math.floor(pentes.length * 0.9)]! < PENTE_ONDULEE) return null;
  const { largeur: L, hauteur: H } = g;
  const sy = H * 0.04, sx = L * 0.06;
  const penteEn = (x: number, y: number) => {
    let somme = 0, poids = 0;
    for (const r of reperes) {
      const dy = (y - r.y) / sy;
      if (dy > 3 || dy < -3) continue;
      const dx = Math.max(0, r.x0 - x, x - r.x1) / sx;
      const p = Math.exp(-dy * dy - dx * dx) * (r.x1 - r.x0);
      somme += p * r.pente; poids += p;
    }
    return poids > 1e-9 ? somme / poids : 0;
  };
  // Depuis le bord gauche, une courbe tous les PAS_Y points suit la pente du papier : c'est une ligne droite de la page aplanie.
  const NX = 64, PAS_Y = 12, pasX = L / NX, NY = Math.ceil(H / PAS_Y) + 1;
  const courbes = new Float32Array(NY * (NX + 1));
  for (let j = 0; j < NY; j++) {
    let y = j * PAS_Y;
    courbes[j * (NX + 1)] = y;
    for (let i = 1; i <= NX; i++) { y += penteEn((i - 0.5) * pasX, y) * pasX; courbes[j * (NX + 1) + i] = y; }
  }
  let derive = 0;
  for (let j = 0; j < NY; j++) for (let i = 1; i <= NX; i++) derive = Math.max(derive, Math.abs(courbes[j * (NX + 1) + i]! - j * PAS_Y));
  if (derive < H * DERIVE_ONDULEE) return null;
  const versOrigine = (x: number, y: number) => {
    const fi = Math.max(0, Math.min(NX - 1e-6, x / pasX)), fj = Math.max(0, Math.min(NY - 1 - 1e-6, y / PAS_Y));
    const i = Math.floor(fi), j = Math.floor(fj), dx = fi - i, dy = fj - j, k = j * (NX + 1) + i;
    return (courbes[k]! * (1 - dx) + courbes[k + 1]! * dx) * (1 - dy) + (courbes[k + NX + 1]! * (1 - dx) + courbes[k + NX + 2]! * dx) * dy;
  };
  const px = new Uint8Array(L * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    const f = versOrigine(x, y);
    if (f < 0 || f > H - 1) { px[y * L + x] = 255; continue; }
    const y0 = Math.min(H - 2, Math.floor(f)), d = f - y0;
    px[y * L + x] = g.px[y0 * L + x]! * (1 - d) + g.px[(y0 + 1) * L + x]! * d;
  }
  return { image: { largeur: L, hauteur: H, px }, versOrigine };
}

async function lireLigne(c: Gris, moteur: MoteurPaddle, dictionnaire: string[]): Promise<{ texte: string; score: number; probas: number[] }> {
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
 *
 * `apercu` : ne lit que les N lignes les plus larges, une seule fois chacune. Dix fois moins de travail, assez pour savoir
 * si la page est à l'endroit (une page à l'envers ne rend presque rien).
 */
export async function lirePagePaddle(g: Gris, moteur: MoteurPaddle, dictionnaire: string[], options: { apercu?: number; sansAplanir?: boolean; cote?: number } = {}): Promise<PageOcr> {
  const e = Math.min(1, (options.cote ?? COTE_DETECTION) / Math.max(g.largeur, g.hauteur));
  const L = Math.max(32, Math.round((g.largeur * e) / 32) * 32), H = Math.max(32, Math.round((g.hauteur * e) / 32) * 32);
  const v = redimensionner(g, L, H);
  const t = new Float32Array(3 * L * H);
  const moyenne = [0.485, 0.456, 0.406], ecart = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++) for (let i = 0; i < L * H; i++) t[c * L * H + i] = (v[i]! / 255 - moyenne[c]!) / ecart[c]!;
  const carte = await moteur.detecter(t, L, H);
  const lues: (Boite & { texte: string; score: number; probas: number[] })[] = [];
  let boites = boitesDepuisCarte(carte, L, H, g.largeur / L, g.hauteur / H);
  // Feuille ondulée : la page est remise à plat, puis ses lignes sont cherchées de nouveau, droites cette fois.
  // Pas sur une page floue : la pente de ses taches ne dit rien du papier, et sa lecture doit rester jugée « illisible »
  // pour proposer de reprendre la photo.
  // Pas de remise à plat non plus pour ce qui n'est pas une feuille (tableau de bord : les cadrans courbes la tromperaient).
  const plat = options.apercu || options.sansAplanir || qualitePhoto(nettete(g)) === 'floue' ? null : aplanir(g, [...filetsHorizontaux(g), ...boites.flatMap((b) => b.pentes ?? [])]);
  const origine = g;
  if (plat) {
    g = plat.image;
    const v2 = redimensionner(g, L, H);
    // Un nouveau tableau : le premier a été transféré au fil de calcul (onnxruntime-web, proxy) et n'est plus lisible ici.
    const t2 = new Float32Array(3 * L * H);
    for (let c = 0; c < 3; c++) for (let i = 0; i < L * H; i++) t2[c * L * H + i] = (v2[i]! / 255 - moyenne[c]!) / ecart[c]!;
    boites = boitesDepuisCarte(await moteur.detecter(t2, L, H), L, H, g.largeur / L, g.hauteur / H);
  }
  if (options.apercu) boites = [...boites].sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0)).slice(0, options.apercu);
  for (const b of boites) {
    const d = decouper(g, b.x0, b.y0, b.x1, b.y1);
    let s = resserrer(d.image);
    let r = await lireLigne(s.image, moteur, dictionnaire);
    // Lecture douteuse ou trop courte pour la longueur de la ligne (lettres sautées) : seconde lecture, ligne redressée
    // et resserrée sur le corps des lettres. La lecture qui rend le plus de texte sûr est gardée.
    const attendus = s.image.largeur / (s.image.hauteur * 0.55);
    if (!options.apercu && (r.score < SCORE_SUR || r.texte.trim().length < attendus * 0.5)) {
      const s2 = resserrer(redresserLigne(d.image), 'coeur');
      const r2 = await lireLigne(s2.image, moteur, dictionnaire);
      if (r2.score * r2.texte.trim().length > r.score * r.texte.trim().length) { s = s2; r = r2; }
    }
    const texte = r.texte.trim();
    const avant = r.texte.length - r.texte.trimStart().length;
    if (texte && r.score > SCORE_LECTURE_MIN) lues.push({ x0: d.x0, y0: d.y0 + s.y0, x1: d.x0 + d.image.largeur, y1: d.y0 + s.y0 + s.image.hauteur, texte, score: r.score, probas: r.probas.slice(avant, avant + texte.length) });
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
      // Les mots sont placés sur la page reçue (preuves surlignées), pas sur la page aplanie.
      const haut = plat ? Math.min(plat.versOrigine(b.x0, b.y0), plat.versOrigine(b.x1, b.y0)) : b.y0;
      const bas = plat ? Math.max(plat.versOrigine(b.x0, b.y1), plat.versOrigine(b.x1, b.y1)) : b.y1;
      mots.push({ debut: texte.length, fin: texte.length + b.texte.length, x0: Math.round(b.x0), y0: Math.round(haut), x1: Math.round(b.x1), y1: Math.round(bas), score: Math.round(b.score * 1000) / 1000, ...doutesDe(b.probas) });
      texte += b.texte;
    });
    texte += '\n';
  }
  const confiance = lues.length ? lues.reduce((s, x) => s + x.score, 0) / lues.length : 0;
  // Part des lignes vues sur la page qui ont été lues avec assurance : très basse, la photo est trop floue pour être lue.
  const lisibilite = boites.length ? lues.filter((x) => x.score >= SCORE_LISIBLE).length / boites.length : 0;
  return { texte, mots, confiance, lisibilite, lignesVues: boites.length, largeur: origine.largeur, hauteur: origine.hauteur };
}
