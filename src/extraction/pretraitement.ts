import type { ImageRgba } from '../plateforme/png.js';

/**
 * Prétraitement des photos de documents avant la lecture optique, identique sur le téléphone et sur l'ordinateur
 * (fonctions pures sur des pixels, sans canvas ni dépendance).
 *
 * 1. Repérer la feuille sur la table (zone claire la plus grande) et ses quatre coins.
 * 2. Redresser la perspective : la feuille devient un rectangle droit, recadré.
 * 3. Corriger l'inclinaison restante et la photo prise en paysage (texte vertical).
 * 4. Pour l'OCR seulement : niveaux de gris, ombres et éclairage inégal effacés, contraste étiré.
 */

export interface Gris { largeur: number; hauteur: number; px: Uint8Array }
export interface Point { x: number; y: number }
/** Coins de la feuille : haut gauche, haut droit, bas droit, bas gauche. */
export type Quadrilatere = [Point, Point, Point, Point];
/** Associe à un point de l'image produite le point correspondant de l'image d'origine. */
export type VersOrigine = (x: number, y: number) => Point;

export function versGris({ largeur, hauteur, pixels }: ImageRgba): Gris {
  const px = new Uint8Array(largeur * hauteur);
  for (let i = 0, j = 0; i < px.length; i++, j += 4) px[i] = (pixels[j]! * 77 + pixels[j + 1]! * 150 + pixels[j + 2]! * 29) >> 8;
  return { largeur, hauteur, px };
}

/**
 * « Blancheur » : clair et peu coloré. Le papier ressort même à l'ombre, alors qu'une table claire
 * (bois, nappe beige) reste colorée.
 */
export function versBlancheur({ largeur, hauteur, pixels }: ImageRgba): Gris {
  const px = new Uint8Array(largeur * hauteur);
  for (let i = 0, j = 0; i < px.length; i++, j += 4) {
    const r = pixels[j]!, v = pixels[j + 1]!, b = pixels[j + 2]!;
    const lum = (r * 77 + v * 150 + b * 29) >> 8;
    px[i] = Math.max(0, lum - 1.5 * (Math.max(r, v, b) - Math.min(r, v, b)));
  }
  return { largeur, hauteur, px };
}

/** Réduction par moyenne de zone (pas d'aliasing sur le texte fin). */
export function reduire(g: Gris, coteMax: number): { image: Gris; echelle: number } {
  const echelle = Math.min(1, coteMax / Math.max(g.largeur, g.hauteur));
  if (echelle === 1) return { image: g, echelle };
  const l = Math.max(1, Math.round(g.largeur * echelle));
  const h = Math.max(1, Math.round(g.hauteur * echelle));
  const somme = new Float64Array(l * h);
  const nb = new Uint32Array(l * h);
  for (let y = 0; y < g.hauteur; y++) {
    const yy = Math.min(h - 1, Math.floor(y * echelle)) * l;
    for (let x = 0; x < g.largeur; x++) {
      const k = yy + Math.min(l - 1, Math.floor(x * echelle));
      somme[k]! += g.px[y * g.largeur + x]!;
      nb[k]!++;
    }
  }
  const px = new Uint8Array(l * h);
  for (let k = 0; k < px.length; k++) px[k] = nb[k] ? Math.round(somme[k]! / nb[k]!) : 0;
  return { image: { largeur: l, hauteur: h, px }, echelle };
}

/** Flou de boîte de rayon r (image intégrale), en flottants. */
export function flou(px: ArrayLike<number>, l: number, h: number, r: number): Float32Array {
  const integ = new Float64Array((l + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let ligne = 0;
    for (let x = 0; x < l; x++) {
      ligne += px[y * l + x]!;
      integ[(y + 1) * (l + 1) + x + 1] = integ[y * (l + 1) + x + 1]! + ligne;
    }
  }
  const out = new Float32Array(l * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < l; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(l, x + r + 1);
      const s = integ[y1 * (l + 1) + x1]! - integ[y0 * (l + 1) + x1]! - integ[y1 * (l + 1) + x0]! + integ[y0 * (l + 1) + x0]!;
      out[y * l + x] = s / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Seuil d'Otsu sur un histogramme de niveaux de gris. */
export function seuilOtsu(px: ArrayLike<number>): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < px.length; i++) hist[Math.max(0, Math.min(255, Math.round(px[i]!)))]!++;
  const total = px.length;
  let sommeTotale = 0;
  for (let i = 0; i < 256; i++) sommeTotale += i * hist[i]!;
  let sB = 0, wB = 0, meilleur = 0, seuil = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sB += t * hist[t]!;
    const mB = sB / wB, mF = (sommeTotale - sB) / wF;
    const v = wB * wF * (mB - mF) ** 2;
    if (v > meilleur) { meilleur = v; seuil = t; }
  }
  return seuil;
}

/**
 * Feuille de papier posée sur un fond plus sombre : plus grande zone claire, dont on prend les quatre coins.
 * Renvoie null quand la photo ne montre pas de fond (document qui remplit le cadre) ou que la forme n'est pas un quadrilatère.
 */
export function detecterFeuille(g: Gris): Quadrilatere | null {
  const { image: p, echelle } = reduire(g, 480);
  const { largeur: l, hauteur: h } = p;
  const lisse = flou(p.px, l, h, 2);
  const seuil = seuilOtsu(lisse);
  const feuille = feuilleAuSeuil(lisse, l, h, echelle, seuil);
  if (feuille) return feuille;
  // Ombre au bord net (le téléphone, le bras) en travers de la feuille : le papier à l'ombre passe du côté sombre et la zone
  // claire n'a plus la forme d'une feuille. Un second seuil, parmi les sombres, sépare le papier à l'ombre de la table.
  const sombres = lisse.filter((v) => v <= seuil);
  if (sombres.length < lisse.length * 0.1) return null;
  const seuilOmbre = seuilOtsu(sombres);
  return seuilOmbre < seuil - 8 ? feuilleAuSeuil(lisse, l, h, echelle, seuilOmbre) : null;
}

/** Part de chaque côté du quadrilatère (le pire, et le tour entier) qui longe le contour de la zone claire, à 2 px près. */
function suiviDuContour(q: Point[], contour: Point[], l: number, h: number): { pire: number; tour: number } {
  const bord = new Uint8Array(l * h);
  for (const c of contour) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = c.x + dx, y = c.y + dy;
    if (x >= 0 && y >= 0 && x < l && y < h) bord[y * l + x] = 1;
  }
  let suivis = 0, total = 0, pire = 1;
  for (let i = 0; i < 4; i++) {
    const a = q[i]!, b = q[(i + 1) % 4]!, n = Math.max(1, Math.round(dist(a, b)));
    let suivi = 0;
    for (let k = 0; k <= n; k++) suivi += bord[Math.round(a.y + ((b.y - a.y) * k) / n) * l + Math.round(a.x + ((b.x - a.x) * k) / n)]!;
    pire = Math.min(pire, suivi / (n + 1));
    suivis += suivi; total += n + 1;
  }
  return { pire, tour: suivis / total };
}

function feuilleAuSeuil(lisse: Float32Array, l: number, h: number, echelle: number, seuil: number): Quadrilatere | null {
  // Le papier doit nettement se détacher du fond.
  let clair = 0, sombre = 0, nClair = 0;
  for (let i = 0; i < lisse.length; i++) if (lisse[i]! > seuil) { clair += lisse[i]!; nClair++; } else sombre += lisse[i]!;
  if (!nClair || nClair === lisse.length) return null;
  if (clair / nClair - sombre / (lisse.length - nClair) < 40) return null;
  const masque = new Uint8Array(l * h);
  for (let i = 0; i < masque.length; i++) masque[i] = lisse[i]! > seuil ? 1 : 0;
  // Plus grande composante claire (4-connexité).
  const etiquette = new Int32Array(l * h).fill(-1);
  const pile = new Int32Array(l * h);
  let meilleure = -1, tailleMax = 0;
  for (let depart = 0, n = 0; depart < masque.length; depart++) {
    if (!masque[depart] || etiquette[depart] !== -1) continue;
    let haut = 0, taille = 0;
    pile[haut++] = depart;
    etiquette[depart] = n;
    while (haut) {
      const k = pile[--haut]!;
      taille++;
      const x = k % l;
      for (const v of [k - l, k + l, x > 0 ? k - 1 : -1, x < l - 1 ? k + 1 : -1]) {
        if (v >= 0 && v < masque.length && masque[v] && etiquette[v] === -1) { etiquette[v] = n; pile[haut++] = v; }
      }
    }
    if (taille > tailleMax) { tailleMax = taille; meilleure = n; }
    n++;
  }
  const part = tailleMax / (l * h);
  if (part < 0.03 || part > 0.96) return null;
  // Bords touchés et contour de la zone.
  let gauche = false, droite = false, dessus = false, dessous = false;
  const contour: Point[] = [];
  const dans = (k: number) => etiquette[k] === meilleure;
  for (let k = 0; k < etiquette.length; k++) {
    if (!dans(k)) continue;
    const x = k % l, y = (k - x) / l;
    if (x === 0) gauche = true;
    if (x === l - 1) droite = true;
    if (y === 0) dessus = true;
    if (y === h - 1) dessous = true;
    if (x === 0 || y === 0 || x === l - 1 || y === h - 1 || !dans(k - 1) || !dans(k + 1) || !dans(k - l) || !dans(k + l)) contour.push({ x, y });
  }
  if ([gauche, droite, dessus, dessous].filter(Boolean).length >= 2) return null;
  // Quatre coins : points extrêmes selon quatre directions à angle droit ; on garde l'orientation
  // qui donne le plus grand quadrilatère (robuste à une feuille tournée).
  let coins: Point[] = [];
  let aireMax = 0;
  for (let phi = 0; phi < 90; phi += 3) {
    const c: Point[] = [];
    for (const base of [225, 315, 45, 135]) {
      const a = ((base + phi) * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
      let m = -Infinity, best = contour[0]!;
      for (const p of contour) { const v = p.x * ux + p.y * uy; if (v > m) { m = v; best = p; } }
      c.push(best);
    }
    const aire = aireQuad(c as Quadrilatere);
    if (aire > aireMax) { aireMax = aire; coins = c; }
  }
  // Remise dans l'ordre haut gauche, haut droit, bas droit, bas gauche.
  const cx = coins.reduce((s, p) => s + p.x, 0) / 4, cy = coins.reduce((s, p) => s + p.y, 0) / 4;
  coins.sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
  let depart = 0;
  for (let i = 1; i < 4; i++) if (coins[i]!.x + coins[i]!.y < coins[depart]!.x + coins[depart]!.y) depart = i;
  const [tl, tr, br, bl] = [0, 1, 2, 3].map((i) => coins[(depart + i) % 4]!);
  const quad = [tl!, tr!, br!, bl!].map((c) => ({ x: (c.x + 0.5) / echelle, y: (c.y + 0.5) / echelle })) as Quadrilatere;
  // La zone doit être bien remplie par le quadrilatère (sinon ce n'est pas une feuille).
  const rapport = (aireQuad(quad) * echelle * echelle) / tailleMax;
  if (rapport < 0.85 || rapport > 2.2) return null;
  if (rapport > 1.25) {
    // Zone claire entamée par une ombre nette (le téléphone, le bras) : les quatre coins sont encore au soleil.
    // C'est bien une feuille si le contour de la zone suit presque tout le tour du quadrilatère.
    const s = suiviDuContour([tl!, tr!, br!, bl!], contour, l, h);
    return s.pire >= 0.25 && s.tour >= 0.7 ? quad : null;
  }
  // Un coin de la feuille dans l'ombre (photo de nuit, lampe d'un seul côté) sort de la zone claire : le coin trouvé est alors
  // celui de l'ombre, et le bord droit ou bas du texte serait coupé. Les bords droits encore visibles donnent le vrai coin.
  const parBords = coinsParLesBords(contour, lisse, l, h, [tl!, tr!, br!, bl!], Math.sqrt(tailleMax));
  return parBords ? (parBords.map((c) => ({ x: (c.x + 0.5) / echelle, y: (c.y + 0.5) / echelle })) as Quadrilatere) : quad;
}

/**
 * Quadrilatère formé par les quatre bords droits du contour (transformée de Hough), quand il est nettement plus grand
 * que celui des points extrêmes et que chacun de ses côtés suit bien un bord papier / fond, même peu contrasté.
 * Renvoie null si les bords ne se laissent pas trouver ou n'apportent rien.
 */
function coinsParLesBords(contour: Point[], lisse: Float32Array, l: number, h: number, coins: Point[], cote: number): Point[] | null {
  const PAS_RHO = 2, diag = Math.ceil(Math.hypot(l, h)), nRho = Math.ceil((2 * diag) / PAS_RHO) + 1;
  const votes = new Uint16Array(180 * nRho);
  const cos = new Float64Array(180), sin = new Float64Array(180);
  for (let a = 0; a < 180; a++) { cos[a] = Math.cos((a * Math.PI) / 180); sin[a] = Math.sin((a * Math.PI) / 180); }
  for (const p of contour) for (let a = 0; a < 180; a++) votes[a * nRho + Math.round((p.x * cos[a]! + p.y * sin[a]! + diag) / PAS_RHO)]!++;
  // Droites les plus votées, sans doublon voisin.
  interface Droite { a: number; rho: number; v: number }
  const droites: Droite[] = [];
  const ordre = Array.from(votes.keys()).filter((i) => votes[i]! >= cote * 0.15).sort((i, j) => votes[j]! - votes[i]!);
  const ecartAngle = (a: number, b: number) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };
  for (const i of ordre) {
    const a = Math.floor(i / nRho), rho = (i % nRho) * PAS_RHO - diag;
    // Même droite vue à deux angles voisins (rho change de signe au passage 179° / 0°).
    if (droites.some((d) => ecartAngle(d.a, a) < 8 && Math.abs((Math.abs(d.a - a) > 90 ? -d.rho : d.rho) - rho) < 12)) continue;
    droites.push({ a, rho, v: votes[i]! });
    if (droites.length >= 8) break;
  }
  if (droites.length < 4) return null;
  // Chaque côté de la feuille : la droite bien votée qui passe par l'un au moins de ses deux coins connus et qui est
  // à peu près parallèle au côté d'en face (dont les deux coins sont justes quand un seul coin est dans l'ombre).
  const distance = (d: Droite, p: Point) => Math.abs(p.x * cos[d.a]! + p.y * sin[d.a]! - d.rho);
  const tol = Math.max(4, cote * 0.03);
  const choix: Droite[][] = [];
  for (let i = 0; i < 4; i++) {
    const A = coins[i]!, B = coins[(i + 1) % 4]!, C = coins[(i + 2) % 4]!, D = coins[(i + 3) % 4]!;
    // Angle de la normale du côté d'en face (C-D), entre 0 et 180.
    const enFace = (((Math.atan2(D.y - C.y, D.x - C.x) * 180) / Math.PI + 90) % 180 + 180) % 180;
    // La droite qui passe par les deux coins (côté bien trouvé, ou limite de l'ombre), et celle qui part d'un seul coin, parallèle au côté d'en face.
    const parLesDeux = droites.find((d) => distance(d, A) <= tol && distance(d, B) <= tol);
    const parUn = droites.find((d) => d !== parLesDeux && ecartAngle(d.a, enFace) <= 12 && Math.min(distance(d, A), distance(d, B)) <= tol);
    const possibles = [parLesDeux, parUn].filter((d): d is Droite => !!d);
    if (!possibles.length) return null;
    choix.push(possibles);
  }
  const croiser = (d: Droite, e: Droite): Point | null => {
    const det = cos[d.a]! * sin[e.a]! - sin[d.a]! * cos[e.a]!;
    if (Math.abs(det) < 1e-6) return null;
    return { x: (d.rho * sin[e.a]! - e.rho * sin[d.a]!) / det, y: (e.rho * cos[d.a]! - d.rho * cos[e.a]!) / det };
  };
  const lire = (x: number, y: number) => lisse[Math.min(h - 1, Math.max(0, Math.round(y))) * l + Math.min(l - 1, Math.max(0, Math.round(x)))]!;
  /** Chaque côté doit longer un bord : plus clair dedans que dehors, sur presque toute sa longueur. Renvoie le contraste moyen, 0 sinon. */
  const contrasteDesBords = (q: Point[]): number => {
    let total = 0;
    const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4;
    for (let i = 0; i < 4; i++) {
      const a = q[i]!, b = q[(i + 1) % 4]!;
      const long = dist(a, b);
      if (long < cote * 0.3) return 0;
      let nx = -(b.y - a.y) / long, ny = (b.x - a.x) / long;
      if ((cx - a.x) * nx + (cy - a.y) * ny < 0) { nx = -nx; ny = -ny; }
      let bons = 0, n = 0, ecart = 0;
      for (let t = 0.08; t <= 0.92; t += 0.02) {
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        const dehors = { x: x - nx * 5, y: y - ny * 5 };
        // Feuille au ras du cadre : là où le fond n'est plus sur la photo, il n'y a rien à comparer ; le reste du côté décide.
        if (dehors.x < 0 || dehors.y < 0 || dehors.x > l - 1 || dehors.y > h - 1) continue;
        const d = lire(x + nx * 5, y + ny * 5) - lire(dehors.x, dehors.y);
        n++; ecart += d;
        if (d > 3) bons++;
      }
      if (n < 20 || bons < n * 0.8 || ecart / n < 6) return 0;
      total += ecart / n;
    }
    return total;
  };
  // Toutes les combinaisons (seize au plus) : parmi les quadrilatères plus grands que celui de départ, on garde celui
  // dont les côtés suivent le mieux un bord (le plus grand contraste papier / fond).
  let meilleur: Point[] | null = null, contrasteMax = 0;
  const aireMin = aireQuad(coins as Quadrilatere) * 1.03;
  for (let combinaison = 0; combinaison < 16; combinaison++) {
    const cotes = choix.map((c, i) => c[(combinaison >> i) & 1]);
    if (cotes.some((c) => !c)) continue;
    // Le coin i est à la rencontre du côté précédent et du côté i.
    const pts = [0, 1, 2, 3].map((i) => croiser(cotes[(i + 3) % 4]!, cotes[i]!));
    if (pts.some((p) => !p || p.x < -2 || p.y < -2 || p.x > l + 1 || p.y > h + 1)) continue;
    const q = (pts as Point[]).map((p) => ({ x: Math.min(l - 1, Math.max(0, p.x)), y: Math.min(h - 1, Math.max(0, p.y)) }));
    if (aireQuad(q as Quadrilatere) <= aireMin) continue;
    const contraste = contrasteDesBords(q);
    if (contraste > contrasteMax) { meilleur = q; contrasteMax = contraste; }
  }
  // Rien à corriger si aucun coin ne bouge vraiment.
  if (!meilleur || Math.max(...meilleur.map((p, i) => dist(p, coins[i]!))) < cote * 0.06) return null;
  return meilleur;
}

function aireQuad(q: Quadrilatere): number {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i]!, s = q[(i + 1) % 4]!;
    a += p.x * s.y - s.x * p.y;
  }
  return Math.abs(a) / 2;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Homographie qui envoie le rectangle (0,0)-(l,h) sur le quadrilatère. */
function homographie(q: Quadrilatere, l: number, h: number): VersOrigine {
  const src = [[0, 0], [l, 0], [l, h], [0, h]];
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]!;
    const { x: u, y: v } = q[i]!;
    a.push([x!, y!, 1, 0, 0, 0, -u * x!, -u * y!]); b.push(u);
    a.push([0, 0, 0, x!, y!, 1, -v * x!, -v * y!]); b.push(v);
  }
  const c = resoudre(a, b);
  return (x, y) => {
    const d = c[6]! * x + c[7]! * y + 1;
    return { x: (c[0]! * x + c[1]! * y + c[2]!) / d, y: (c[3]! * x + c[4]! * y + c[5]!) / d };
  };
}

function resoudre(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((ligne, i) => [...ligne, b[i]!]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[pivot]![c]!)) pivot = r;
    [m[c], m[pivot]] = [m[pivot]!, m[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return m.map((ligne, i) => ligne[n]! / ligne[i]!);
}

/** Rééchantillonne une image RVBA selon une correspondance (bilinéaire). */
export function reechantillonner(src: ImageRgba, largeur: number, hauteur: number, vers: VersOrigine): ImageRgba {
  const pixels = new Uint8Array(largeur * hauteur * 4);
  const { largeur: L, hauteur: H, pixels: s } = src;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const p = vers(x + 0.5, y + 0.5);
      const fx = Math.min(L - 1.001, Math.max(0, p.x - 0.5)), fy = Math.min(H - 1.001, Math.max(0, p.y - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0;
      const i00 = (y0 * L + x0) * 4, i10 = i00 + 4, i01 = i00 + L * 4, i11 = i01 + 4;
      const o = (y * largeur + x) * 4;
      for (let c = 0; c < 3; c++) {
        pixels[o + c] = (s[i00 + c]! * (1 - dx) + s[i10 + c]! * dx) * (1 - dy) + (s[i01 + c]! * (1 - dx) + s[i11 + c]! * dx) * dy;
      }
      pixels[o + 3] = 255;
    }
  }
  return { largeur, hauteur, pixels };
}

/**
 * Inclinaison du texte, en degrés : l'angle qui rend les lignes de texte les plus nettes (profil de projection).
 * Cherche aussi autour de 90° : une photo prise en paysage a son texte vertical.
 */
export function estimerAngle(g: Gris, ecartMax = 20, paysage = true): number {
  const { image: p } = reduire(g, 900);
  const { largeur: l, hauteur: h } = p;
  const fond = flou(p.px, l, h, 12);
  const xs: number[] = [], ys: number[] = [];
  // Un trait d'écriture est mince : il a du papier clair de part et d'autre. La lisière d'une ombre nette ou d'un aplat sombre
  // n'en a que d'un côté ; elle ne compte pas, sinon son long bord droit déciderait de l'angle à la place du texte.
  const D = 5;
  for (let y = D; y < h - D; y++) for (let x = D; x < l - D; x++) {
    const k = y * l + x;
    if (p.px[k]! >= fond[k]! * 0.75) continue;
    const clair = p.px[k]! * 1.25 + 8;
    if ((p.px[k - D]! > clair && p.px[k + D]! > clair) || (p.px[k - D * l]! > clair && p.px[k + D * l]! > clair)) { xs.push(x - l / 2); ys.push(y - h / 2); }
  }
  if (xs.length < 200) return 0;
  // Échantillon pour garder un calcul rapide sur téléphone.
  const pas = Math.max(1, Math.floor(xs.length / 40000));
  const diag = Math.ceil(Math.hypot(l, h));
  const hist = new Float64Array(diag * 2 + 2);
  const score = (deg: number) => {
    const a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
    hist.fill(0);
    for (let i = 0; i < xs.length; i += pas) hist[Math.round(-xs[i]! * s + ys[i]! * c) + diag]!++;
    // Un long trait droit (bord d'une ombre nette, pli de la feuille, filet de tableau) remplit une seule case à ras bord et
    // ferait passer une page droite pour une page en paysage : chaque case est plafonnée, le texte, lui, en remplit beaucoup.
    let somme = 0, pleines = 0;
    for (let i = 0; i < hist.length; i++) if (hist[i]!) { somme += hist[i]!; pleines++; }
    const plafond = (4 * somme) / Math.max(1, pleines);
    let t = 0;
    for (let i = 0; i < hist.length; i++) { const v = Math.min(hist[i]!, plafond); t += v * v; }
    return t;
  };
  let meilleur = 0, sMax = -1;
  for (const centre of paysage ? [0, 90] : [0]) {
    for (let d = -ecartMax; d <= ecartMax; d += ecartMax > 5 ? 1 : 0.5) {
      const v = score(centre + d);
      if (v > sMax) { sMax = v; meilleur = centre + d; }
    }
  }
  const grossier = meilleur;
  for (let d = -1; d <= 1.001; d += 0.1) {
    const v = score(grossier + d);
    if (v > sMax) { sMax = v; meilleur = grossier + d; }
  }
  return Math.round(meilleur * 10) / 10;
}

/** Image tournée de `deg` degrés (sens horaire), cadre agrandi pour ne rien couper ; fond blanc. */
export function tourner(src: ImageRgba, deg: number): { image: ImageRgba; vers: VersOrigine } {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const { largeur: L, hauteur: H } = src;
  const l = Math.round(Math.abs(L * c) + Math.abs(H * s));
  const h = Math.round(Math.abs(L * s) + Math.abs(H * c));
  // Point de l'image tournée → point source (rotation inverse autour des centres).
  const vers: VersOrigine = (x, y) => {
    const dx = x - l / 2, dy = y - h / 2;
    return { x: dx * c + dy * s + L / 2, y: -dx * s + dy * c + H / 2 };
  };
  const pixels = new Uint8Array(l * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const p = vers(x + 0.5, y + 0.5);
    const o = (y * l + x) * 4;
    const fx = p.x - 0.5, fy = p.y - 0.5;
    if (fx < 0 || fy < 0 || fx > L - 1 || fy > H - 1) { pixels[o] = pixels[o + 1] = pixels[o + 2] = 255; pixels[o + 3] = 255; continue; }
    const x0 = Math.min(L - 2, Math.floor(fx)), y0 = Math.min(H - 2, Math.floor(fy)), dx = fx - x0, dy = fy - y0;
    const i00 = (y0 * L + x0) * 4, i10 = i00 + 4, i01 = i00 + L * 4, i11 = i01 + 4;
    for (let k = 0; k < 3; k++) pixels[o + k] = (src.pixels[i00 + k]! * (1 - dx) + src.pixels[i10 + k]! * dx) * (1 - dy) + (src.pixels[i01 + k]! * (1 - dx) + src.pixels[i11 + k]! * dx) * dy;
    pixels[o + 3] = 255;
  }
  return { image: { largeur: l, hauteur: h, pixels }, vers };
}

/**
 * Netteté d'une photo, mesurable dès la prise de vue : pente des contours les plus francs (le millième des points où
 * la clarté change le plus vite) rapportée au contraste de l'image, à taille fixe. Un texte net passe du noir au blanc
 * en un point (0,6 et plus) ; un texte flou s'étale (moins de 0,4).
 */
export function nettete(g: Gris): number {
  const { image: p } = reduire(g, 1000);
  const { largeur: l, hauteur: h, px } = p;
  if (l < 3 || h < 3) return 0;
  const clartes = new Uint32Array(256);
  for (let i = 0; i < px.length; i++) clartes[px[i]!]!++;
  const centile = (q: number) => { let c = 0; for (let i = 0; i < 256; i++) { c += clartes[i]!; if (c >= q * px.length) return i; } return 255; };
  const contraste = Math.max(20, centile(0.95) - centile(0.02));
  const pentes = new Uint32Array(256);
  let n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < l - 1; x++) {
    const k = y * l + x;
    pentes[Math.max(Math.abs(px[k + 1]! - px[k]!), Math.abs(px[k + l]! - px[k]!))]!++;
    n++;
  }
  let c = 0, pente = 0;
  for (let i = 255; i >= 0; i--) { c += pentes[i]!; if (c >= n * 0.001) { pente = i; break; } }
  return Math.round((pente / contraste) * 100) / 100;
}

/**
 * Seuils mesurés sur 416 photos d'essai : aucune photo nette, sombre, de nuit, froissée, de biais ou simplement floue
 * n'est sous 0,32 ; 41 des 45 photos très floues sont sous 0,31. Entre les deux seuils se trouvent les photos un peu
 * floues, encore lisibles en grande partie (les photos de nuit commencent à 0,40).
 */
export const NETTETE_FLOUE = 0.31;
export const NETTETE_LIMITE = 0.38;
export type QualitePhoto = 'nette' | 'limite' | 'floue';
/** « floue » : à reprendre ; « limite » : lisible mais à vérifier ; « nette » : rien à dire. */
export const qualitePhoto = (n: number): QualitePhoto => (n < NETTETE_FLOUE ? 'floue' : n < NETTETE_LIMITE ? 'limite' : 'nette');

/**
 * Conseils de prise de vue, donnés avant toute lecture et seulement quand ils changent le résultat. Mesures sur 440 photos
 * d'essai (scripts/photos-test/degrader.py, scénarios loin, tres-loin, minuscule, penombre, noir) :
 * - « sombre » : les points les plus clairs de la feuille, ou de la photo sans feuille repérée (95e centile), sont sous 50 sur 255. Une pénombre à 64 se lit encore
 *   à 99 %, le noir (35 et moins) à 34 % ; aucune photo de nuit ou à l'ombre des jeux de référence ne descend sous 188.
 * - « loin » : le grand côté de la feuille fait moins de 750 px. À 1 060 px tout est lu (99 %), vers 640 px un champ sur
 *   dix est perdu (numéros de série et plaques d'abord).
 * Pas de conseil « reflet » : la part de points saturés d'un reflet gênant recouvre celle d'un reflet bien lu.
 */
export type ConseilPhoto = 'sombre' | 'loin';
export const CLARTE_SOMBRE = 50;
export const COTE_FEUILLE_LOIN = 750;

export function conseilsPhoto(photo: ImageRgba, feuille: Quadrilatere | null): ConseilPhoto[] {
  const conseils: ConseilPhoto[] = [];
  // Clarté mesurée sur la feuille quand elle est repérée : une petite feuille bien éclairée sur une table noire n'est pas sombre.
  const { image: p, echelle } = reduire(versGris(photo), 400);
  const xs = feuille?.map((q) => q.x * echelle) ?? [0, p.largeur], ys = feuille?.map((q) => q.y * echelle) ?? [0, p.hauteur];
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(p.largeur, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(p.hauteur, Math.ceil(Math.max(...ys)));
  const clartes = new Uint32Array(256);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { clartes[p.px[y * p.largeur + x]!]!++; n++; }
  let c = 0, p95 = 255;
  for (let i = 0; i < 256 && n; i++) { c += clartes[i]!; if (c >= 0.95 * n) { p95 = i; break; } }
  if (p95 < CLARTE_SOMBRE) conseils.push('sombre');
  if (feuille) {
    const cote = Math.max(dist(feuille[0], feuille[1]), dist(feuille[1], feuille[2]), dist(feuille[2], feuille[3]), dist(feuille[3], feuille[0]));
    if (cote < COTE_FEUILLE_LOIN) conseils.push('loin');
  }
  return conseils;
}

/** Côté long visé pour la page redressée : assez pour le petit texte, sans ralentir l'OCR. */
const COTE_CIBLE = 2200;

export interface PhotoRedressee {
  image: ImageRgba;
  /** Point de la page redressée → point de la photo d'origine (pour replacer les preuves). */
  versOrigine: VersOrigine;
  feuille: Quadrilatere | null;
  angle: number;
  /** Netteté de la photo d'origine (voir `nettete`), pour prévenir tout de suite d'une photo floue. Absente si la photo est arrivée déjà redressée. */
  nettete?: number;
  /** Conseils de prise de vue (voir `conseilsPhoto`), vide quand il n'y a rien à dire. Absents si la photo est arrivée déjà redressée. */
  conseils?: ConseilPhoto[];
}


/**
 * Photo trop sombre : même lue avec assurance, un chiffre s'y confond avec un autre (« 11/03/2015 » lu « 11/08/2015 » à 0,92).
 * Comme une photo pas nette, rien n'en est appliqué d'office.
 */
export const CLARTE_PAPIER_MIN = 50;

/**
 * Photo prise dans le noir (papier sous 50 de clarté) : les niveaux du texte et du papier tiennent dans une vingtaine de
 * valeurs, sous le bruit du capteur. Un léger lissage puis un étirement de ces niveaux sur toute l'échelle rendent au
 * moteur une page qu'il sait lire. Une photo plus claire est rendue telle quelle.
 */
export function eclaircir(g: Gris): Gris {
  const compte = new Uint32Array(256);
  for (let i = 0; i < g.px.length; i += 7) compte[g.px[i]!]!++;
  // Les coins ajoutés en blanc pur par le redressement (photo tournée de quelques degrés) ne sont pas du papier : comptés,
  // ils faisaient passer une page prise dans le noir pour une page claire, qui n'était alors pas éclaircie. Ils restent une
  // petite part de l'image : quand le blanc pur en couvre la moitié, c'est le fond d'une capture d'écran ou d'un scan net,
  // et il compte.
  const total = compte.reduce((a, b) => a + b, 0);
  if (compte[255]! * 2 < total) compte[255] = 0;
  const n = compte.reduce((a, b) => a + b, 0);
  const centile = (q: number) => { let vus = 0; for (let v = 0; v < 256; v++) { vus += compte[v]!; if (vus >= n * q) return v; } return 255; };
  const haut = centile(0.9);
  if (haut >= CLARTE_PAPIER_MIN) return g;
  const bas = centile(0.01), clair = centile(0.995);
  if (clair - bas < 4) return g;
  // Moyenne 3 × 3 calculée sur place : une image intégrale de la photo entière pèserait des dizaines de mégaoctets.
  const { largeur: l, hauteur: h } = g;
  const px = new Uint8Array(g.px.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1);
    for (let x = 0; x < l; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(l - 1, x + 1);
      let somme = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) somme += g.px[yy * l + xx]!;
      const moyenne = somme / ((x1 - x0 + 1) * (y1 - y0 + 1));
      px[y * l + x] = Math.max(0, Math.min(255, Math.round(((moyenne - bas) * 255) / (clair - bas))));
    }
  }
  return { largeur: l, hauteur: h, px };
}

/**
 * Géométrie : recadre la feuille, redresse sa perspective, corrige l'inclinaison et le mode paysage.
 * Le sens haut/bas (photo à l'envers) est tranché ensuite par la lecture elle-même.
 */
export function redresserPhoto(photo: ImageRgba): PhotoRedressee {
  const feuille = detecterFeuille(versBlancheur(photo));
  let image = photo;
  let vers: VersOrigine = (x, y) => ({ x, y });
  if (feuille) {
    // Léger retrait vers l'intérieur : le bord flou de la feuille et la table ne sont pas gardés.
    const centre = { x: feuille.reduce((s, p) => s + p.x, 0) / 4, y: feuille.reduce((s, p) => s + p.y, 0) / 4 };
    const q = feuille.map((p) => ({ x: p.x + (centre.x - p.x) * 0.012, y: p.y + (centre.y - p.y) * 0.012 })) as Quadrilatere;
    let l = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
    let h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    const e = Math.min(COTE_CIBLE / Math.max(l, h), 2);
    l = Math.round(l * e); h = Math.round(h * e);
    vers = homographie(q, l, h);
    image = reechantillonner(photo, l, h, vers);
  } else {
    const e = Math.min(COTE_CIBLE / Math.max(photo.largeur, photo.hauteur), 2);
    if (Math.abs(e - 1) > 0.05) {
      const l = Math.round(photo.largeur * e), h = Math.round(photo.hauteur * e);
      vers = (x, y) => ({ x: x / e, y: y / e });
      image = reechantillonner(photo, l, h, vers);
    }
  }
  // Feuille déjà redressée : seule une petite inclinaison résiduelle (ou le mode paysage) reste possible.
  // Photo prise dans le noir : le bruit du capteur noie les lignes et l'inclinaison mesurée partait de travers (jusqu'à 17°,
  // ou un quart de tour, pour une page droite à 2° près). Elle est mesurée sur la page éclaircie et lissée, à 5° près au
  // plus : une page sombre couchée est rattrapée à la lecture (quart de tour essayé quand presque rien n'est lu).
  const gris = versGris(image), clair = eclaircir(gris);
  const angle = clair === gris ? estimerAngle(gris, feuille ? 3 : 20) : estimerAngle(clair, 5, false);
  if (Math.abs(angle) >= 0.4) {
    const r = tourner(image, -angle);
    const avant = vers;
    image = r.image;
    vers = (x, y) => { const p = r.vers(x, y); return avant(p.x, p.y); };
  }
  // Photo en paysage : on ne sait pas encore de quel côté était le haut. Les jambages des lettres tranchent
  // le plus souvent, ce qui évite une seconde lecture optique (la lecture tranchera sinon).
  if (Math.abs(Math.abs(angle) - 90) < 25 && sensDeLecture(versGris(image)) < 0) {
    const t = demiTour(image);
    const avant = vers;
    image = t.image;
    vers = (x, y) => { const p = t.vers(x, y); return avant(p.x, p.y); };
  }
  return { image, versOrigine: vers, feuille, angle, nettete: nettete(versGris(photo)), conseils: conseilsPhoto(photo, feuille) };
}

/**
 * Sens de lecture : 1 si le texte est à l'endroit, -1 s'il est à l'envers, 0 si on ne sait pas.
 * En français, les jambages montants (b, d, f, h, k, l, t, majuscules, accents) sont bien plus fréquents que
 * les descendants (g, j, p, q, y) : dans chaque ligne de texte, l'encre déborde davantage au-dessus du corps des lettres.
 */
export function sensDeLecture(g: Gris): number {
  const { image: p } = reduire(g, 1400);
  const { largeur: l, hauteur: h } = p;
  const fond = flou(p.px, l, h, 10);
  const lignes = new Float64Array(h);
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < l; x++) if (p.px[y * l + x]! < fond[y * l + x]! * 0.72) n++;
    lignes[y] = n;
  }
  let dessus = 0, dessous = 0;
  let y = 0;
  while (y < h) {
    if (lignes[y]! < l * 0.004) { y++; continue; }
    const debut = y;
    while (y < h && lignes[y]! >= l * 0.004) y++;
    const fin = y;
    const hauteur = fin - debut;
    if (hauteur < 6 || hauteur > 70) continue;
    let max = 0;
    for (let k = debut; k < fin; k++) max = Math.max(max, lignes[k]!);
    if (max > l * 0.5) continue; // trait de tableau
    let coeurHaut = debut, coeurBas = fin - 1;
    while (coeurHaut < fin && lignes[coeurHaut]! < max * 0.45) coeurHaut++;
    while (coeurBas > debut && lignes[coeurBas]! < max * 0.45) coeurBas--;
    let a = 0, b = 0;
    for (let k = debut; k < coeurHaut; k++) a += lignes[k]!;
    for (let k = coeurBas + 1; k < fin; k++) b += lignes[k]!;
    dessus += a;
    dessous += b;
  }
  const total = dessus + dessous;
  if (total < l * 0.5) return 0;
  const r = (dessus - dessous) / total;
  return r > 0.2 ? 1 : r < -0.2 ? -1 : 0;
}

/** Demi-tour (photo à l'envers), avec sa correspondance. */
export function demiTour(src: ImageRgba): { image: ImageRgba; vers: VersOrigine } {
  const { largeur: l, hauteur: h, pixels } = src;
  const out = new Uint8Array(pixels.length);
  for (let i = 0, n = l * h; i < n; i++) out.set(pixels.subarray(i * 4, i * 4 + 4), (n - 1 - i) * 4);
  return { image: { largeur: l, hauteur: h, pixels: out }, vers: (x, y) => ({ x: l - x, y: h - y }) };
}

/** Max glissant 1D (van Herk) sur des lignes. */
function maxLignes(src: Float32Array, l: number, h: number, r: number, horizontal: boolean): Float32Array {
  const out = new Float32Array(src.length);
  const n = horizontal ? l : h, m = horizontal ? h : l;
  const idx = (i: number, j: number) => (horizontal ? j * l + i : i * l + j);
  const tmp = new Float32Array(n);
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < n; i++) tmp[i] = src[idx(i, j)]!;
    // Version simple en O(n·r) avec r petit sur image réduite.
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) if (tmp[k]! > v) v = tmp[k]!;
      out[idx(i, j)] = v;
    }
  }
  return out;
}

/**
 * Image pour l'OCR : niveaux de gris, éclairage aplani (ombre de la main, lampe sur le côté), contraste étiré.
 * Le fond du papier est estimé en effaçant le texte (maximum local) sur une image réduite.
 */
export function imagePourOcr(image: ImageRgba): Gris {
  const g = versGris(image);
  // Tampon rouge (« ACQUITTÉE », « PAYÉ ») posé sur le texte : on garde le canal rouge, où il disparaît
  // alors que l'encre noire dessous reste noire.
  for (let i = 0, j = 0; i < g.px.length; i++, j += 4) {
    const r = image.pixels[j]!, v = image.pixels[j + 1]!, b = image.pixels[j + 2]!;
    if (r - Math.max(v, b) > Math.max(18, r * 0.12)) g.px[i] = Math.min(255, r * 1.1);
  }
  const { largeur: L, hauteur: H } = g;
  const { image: petit, echelle } = reduire(g, 300);
  const pl = petit.largeur, ph = petit.hauteur;
  const r = Math.max(2, Math.round(pl / 60));
  let fond = maxLignes(Float32Array.from(petit.px), pl, ph, r, true);
  fond = maxLignes(fond, pl, ph, r, false);
  fond = flou(fond, pl, ph, r * 2);
  const px = new Uint8Array(L * H);
  const hist = new Uint32Array(256);
  const valeurs = new Float32Array(L * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(ph - 1.001, Math.max(0, (y + 0.5) * echelle - 0.5));
    const y0 = Math.floor(fy), dy = fy - y0;
    for (let x = 0; x < L; x++) {
      const fx = Math.min(pl - 1.001, Math.max(0, (x + 0.5) * echelle - 0.5));
      const x0 = Math.floor(fx), dx = fx - x0;
      const k = y0 * pl + x0;
      const b = (fond[k]! * (1 - dx) + fond[k + 1]! * dx) * (1 - dy) + (fond[k + pl]! * (1 - dx) + fond[k + pl + 1]! * dx) * dy;
      const v = Math.min(255, (g.px[y * L + x]! / Math.max(24, b)) * 255);
      valeurs[y * L + x] = v;
      hist[Math.round(v)]!++;
    }
  }
  const centile = (p: number) => {
    let c = 0;
    for (let i = 0; i < 256; i++) { c += hist[i]!; if (c >= p * L * H) return i; }
    return 255;
  };
  // Le papier occupe presque toujours la majorité de la page : sa valeur médiane sert de blanc ; le noir est pris
  // parmi les pixels les plus sombres, mais jamais trop près du papier (page presque vide, comme un ticket).
  const papier = centile(0.5);
  const blanc = Math.max(60, Math.min(papier - 4, centile(0.92)));
  const noir = Math.max(0, Math.min(centile(0.01), blanc - 110));
  for (let i = 0; i < px.length; i++) px[i] = Math.max(0, Math.min(255, Math.round(((valeurs[i]! - noir) / (blanc - noir)) * 255)));
  return { largeur: L, hauteur: H, px };
}

/**
 * Efface les filets (soulignés, cadres, lignes de tableau) : l'OCR les prend pour des lettres
 * (« pt tt AS ») ou perd le texte encadré, comme une plaque dans sa case. Un filet est un trait sombre
 * long et fin ; un aplat épais (bandeau noir où le texte est en blanc) est laissé tel quel.
 */
export function effacerFilets(source: Gris): Gris {
  const g = { ...source, px: Uint8Array.from(source.px) };
  const { largeur: L, hauteur: H, px } = g;
  const sombre = (v: number) => v < 160;
  const epaisseurMax = Math.max(3, Math.round(Math.min(L, H) / 300));
  const efface = new Uint8Array(L * H);
  /**
   * Repère les traits sombres d'au moins `longueurMin` dans un sens (petites coupures tolérées), puis efface
   * ceux qui sont fins dans l'autre sens.
   */
  const effacer = (horizontal: boolean, longueurMin: number) => {
    const masque = new Uint8Array(L * H);
    const [n1, n2] = horizontal ? [H, L] : [L, H];
    const idx = horizontal ? (a: number, b: number) => a * L + b : (a: number, b: number) => b * L + a;
    // Une barre de lettres floues qui se touchent (E, H, tiret) a des jambages au-dessus ET au-dessous ; un filet, non.
    const k = epaisseurMax + 3;
    const traverseDuTexte = (a: number, b0: number, b1: number) => {
      if (a - k < 0 || a + k >= n1) return false;
      // Des jambages : beaucoup de sombre, en plusieurs morceaux (un aplat d'un seul tenant n'en est pas).
      const jambages = (ligne: number) => {
        let sombres = 0, morceaux = 0, avant = false;
        for (let b = b0; b <= b1; b++) {
          const d = sombre(px[idx(ligne, b)]!);
          if (d) sombres++;
          if (d && !avant) morceaux++;
          avant = d;
        }
        return sombres > (b1 - b0 + 1) * 0.2 && morceaux >= 3;
      };
      return jambages(a - k) && jambages(a + k);
    };
    for (let a = 0; a < n1; a++) {
      let debut = -1, dernier = -1, n = 0;
      for (let b = 0; b <= n2; b++) {
        const d = b < n2 && sombre(px[idx(a, b)]!);
        if (d) { if (debut < 0) { debut = b; n = 0; } dernier = b; n++; }
        else if (debut >= 0 && (b === n2 || b - dernier > 3)) {
          // Un filet est presque continu ; le bas d'une ligne de texte gras, lui, est haché par les espaces entre lettres.
          const long = dernier + 1 - debut;
          if (long >= longueurMin && n >= long * 0.93 && !traverseDuTexte(a, debut, dernier)) for (let c = debut; c <= dernier; c++) masque[idx(a, c)] = 1;
          debut = -1;
        }
      }
    }
    // Seules les bandes fines du masque sont des filets ; leur bord flou (gris) part avec elles.
    const aEffacer: [number, number, number][] = [];
    for (let b = 0; b < n2; b++) {
      let debut = -1;
      for (let a = 0; a <= n1; a++) {
        const m = a < n1 && masque[idx(a, b)] === 1;
        if (m && debut < 0) debut = a;
        else if (!m && debut >= 0) {
          if (a - debut <= epaisseurMax) {
            let c0 = debut, c1 = a;
            while (c0 > 0 && debut - c0 < 3 && px[idx(c0 - 1, b)]! < 200) c0--;
            while (c1 < n1 && c1 - a < 3 && px[idx(c1, b)]! < 200) c1++;
            aEffacer.push([c0, c1, b]);
          }
          debut = -1;
        }
      }
    }
    for (const [c0, c1, b] of aEffacer) for (let c = c0; c < c1; c++) { px[idx(c, b)] = 255; efface[idx(c, b)] = 1; }
  };
  effacer(true, Math.round(L * 0.06));
  const procheEfface = (x: number, y: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < H && xx >= 0 && xx < L && efface[yy * L + xx]) return true;
    }
    return false;
  };
  // Lignes verticales : longues (colonnes de tableau), ou plus courtes si elles ferment un cadre déjà effacé.
  effacer(false, Math.round(H * 0.12));
  effacerCotesDeCadres(g, epaisseurMax, procheEfface);
  return g;
}

/** Côtés verticaux d'une case (plaque encadrée) : un trait fin vertical dont les deux bouts touchent un filet effacé. */
function effacerCotesDeCadres(g: Gris, epaisseurMax: number, procheEfface: (x: number, y: number) => boolean): void {
  const { largeur: L, hauteur: H, px } = g;
  const longueurMin = Math.round(H * 0.008);
  for (let x = 0; x < L; x++) {
    let debut = -1;
    for (let y = 0; y <= H; y++) {
      const d = y < H && px[y * L + x]! < 140;
      if (d && debut < 0) debut = y;
      else if (!d && debut >= 0) {
        if (y - debut >= longueurMin && procheEfface(x, debut - 1) && procheEfface(x, y)) {
          // Fin dans l'autre sens : on vérifie l'épaisseur au milieu du trait.
          const ym = (debut + y) >> 1;
          let x0 = x, x1 = x;
          while (x0 > 0 && px[ym * L + x0 - 1]! < 140) x0--;
          while (x1 < L - 1 && px[ym * L + x1 + 1]! < 140) x1++;
          if (x1 - x0 + 1 <= epaisseurMax + 2) {
            for (let yy = debut; yy < y; yy++) for (let xx = Math.max(0, x0 - 2); xx <= Math.min(L - 1, x1 + 2); xx++) if (px[yy * L + xx]! < 200) px[yy * L + xx] = 255;
          }
        }
        debut = -1;
      }
    }
  }
}

/** Tronçon de filet horizontal (ligne de tableau, cadre, souligné) : où il passe et de combien il monte ou descend. */
export interface TronconDeFilet { x0: number; x1: number; y: number; pente: number }

/**
 * Suit les filets à peu près horizontaux d'une page, même ondulés (feuille froissée ou gondolée) : un trait fin, plus
 * sombre que le papier juste au-dessus et juste au-dessous, qui se prolonge de colonne en colonne en montant ou descendant
 * d'un point au plus. Rendus par tronçons, avec leur pente : ils disent comment le papier ondule là où il n'y a pas de texte
 * (entre un libellé à gauche et son montant à droite).
 */
export function filetsHorizontaux(g: Gris): TronconDeFilet[] {
  const { image: p, echelle } = reduire(g, 1200);
  const { largeur: L, hauteur: H, px } = p;
  const k = 3;
  if (L < 100 || H < 4 * k) return [];
  // Longueur du trait qui arrive en (x, y), et d'où il vient (-1, 0, +1 ; une coupure de deux colonnes est tolérée).
  const long = new Uint16Array(L * H);
  const origine = new Int8Array(L * H);
  const saut = new Uint8Array(L * H);
  const trait = (x: number, y: number) => { const v = px[y * L + x]!; return v + 18 < px[(y - k) * L + x]! && v + 18 < px[(y + k) * L + x]!; };
  for (let x = 0; x < L; x++) for (let y = k; y < H - k; y++) {
    if (!trait(x, y)) continue;
    let mieux = 0, dy = 0, pas = 1;
    for (let recul = 1; recul <= 3 && !mieux && x - recul >= 0; recul++) for (const d of [0, -1, 1]) {
      const yy = y + d;
      if (yy < k || yy >= H - k) continue;
      const v = long[yy * L + x - recul]!;
      if (v > mieux) { mieux = v; dy = d; pas = recul; }
    }
    long[y * L + x] = Math.min(65535, mieux + pas);
    origine[y * L + x] = dy;
    saut[y * L + x] = pas;
  }
  const longueurMin = Math.round(L * 0.12), pasTroncon = Math.max(24, Math.round(L / 20));
  const bouts: number[] = [];
  for (let i = 0; i < L * H; i++) if (long[i]! >= longueurMin) bouts.push(i);
  bouts.sort((a, b) => long[b]! - long[a]!);
  const pris = new Uint8Array(L * H);
  const troncons: TronconDeFilet[] = [];
  for (const bout of bouts) {
    if (pris[bout]) continue;
    const xs: number[] = [], ys: number[] = [];
    let x = bout % L, y = (bout - x) / L, libre = true;
    for (;;) {
      const i = y * L + x;
      if (pris[i]) { libre = false; break; }
      xs.push(x); ys.push(y);
      if (long[i]! <= 1) break;
      const d = origine[i]!, s = saut[i]!;
      x -= s; y += d;
    }
    // Les points voisins d'un filet déjà suivi (son épaisseur) ne font pas un second filet.
    for (let j = 0; j < xs.length; j++) for (let d = -2; d <= 2; d++) { const yy = ys[j]! + d; if (yy >= 0 && yy < H) pris[yy * L + xs[j]!] = 1; }
    if (!libre || xs.length < longueurMin) continue;
    xs.reverse(); ys.reverse();
    for (let a = 0; a < xs.length; ) {
      let b = a;
      while (b < xs.length - 1 && xs[b]! - xs[a]! < pasTroncon) b++;
      const n = b - a + 1;
      if (xs[b]! - xs[a]! >= pasTroncon * 0.6) {
        let sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let j = a; j <= b; j++) { sx += xs[j]!; sy += ys[j]!; sxx += xs[j]! * xs[j]!; sxy += xs[j]! * ys[j]!; }
        const v = sxx - (sx * sx) / n;
        if (v > 0) troncons.push({ x0: xs[a]! / echelle, x1: xs[b]! / echelle, y: sy / n / echelle, pente: (sxy - (sx * sy) / n) / v });
      }
      a = b + 1;
    }
  }
  return troncons;
}

export function grisVersRgba(g: Gris): ImageRgba {
  const pixels = new Uint8Array(g.largeur * g.hauteur * 4);
  for (let i = 0; i < g.px.length; i++) { const v = g.px[i]!; pixels[i * 4] = v; pixels[i * 4 + 1] = v; pixels[i * 4 + 2] = v; pixels[i * 4 + 3] = 255; }
  return { largeur: g.largeur, hauteur: g.hauteur, pixels };
}

/** Découpe d'une zone de l'image, agrandie (interpolation bilinéaire) pour relire une ligne de petits caractères. */
export function zoomer(g: Gris, x0: number, y0: number, x1: number, y1: number, facteur: number): Gris {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(g.largeur, Math.ceil(x1)); y1 = Math.min(g.hauteur, Math.ceil(y1));
  const L = Math.max(1, Math.round((x1 - x0) * facteur)), H = Math.max(1, Math.round((y1 - y0) * facteur));
  const px = new Uint8Array(L * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(y1 - y0 - 1.001, Math.max(0, (y + 0.5) / facteur - 0.5));
    const yy = Math.floor(fy), dy = fy - yy;
    for (let x = 0; x < L; x++) {
      const fx = Math.min(x1 - x0 - 1.001, Math.max(0, (x + 0.5) / facteur - 0.5));
      const xx = Math.floor(fx), dx = fx - xx;
      const k = (y0 + yy) * g.largeur + x0 + xx;
      const v = (g.px[k]! * (1 - dx) + g.px[k + 1]! * dx) * (1 - dy) + (g.px[k + g.largeur]! * (1 - dx) + g.px[k + g.largeur + 1]! * dx) * dy;
      px[y * L + x] = Math.round(v);
    }
  }
  return { largeur: L, hauteur: H, px };
}
