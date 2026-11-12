import { unzlibSync, zlibSync } from 'fflate';

/**
 * Lecture et écriture PNG minimales, sans dépendance au système (fflate pour la compression) :
 * utilisées pour caviarder les pages, sur l'ordinateur comme sur le téléphone.
 * Lecture : 8 ou 16 bits, gris, RVB, palette, gris+alpha, RVBA ; pas d'entrelacement (renvoie null).
 */
export interface ImageRgba { largeur: number; hauteur: number; pixels: Uint8Array }

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const estPng = (o: Uint8Array) => SIGNATURE.every((b, i) => o[i] === b);

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(o: Uint8Array, debut = 0, fin = o.length): number {
  let c = 0xffffffff;
  for (let i = debut; i < fin; i++) c = TABLE_CRC[(c ^ o[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function lirePng(o: Uint8Array): ImageRgba | null {
  if (!estPng(o)) return null;
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength);
  let p = 8;
  let largeur = 0, hauteur = 0, profondeur = 0, couleur = 0, entrelace = 0;
  let palette: Uint8Array | null = null;
  let transparence: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (p + 8 <= o.length) {
    const longueur = v.getUint32(p);
    const type = String.fromCharCode(o[p + 4]!, o[p + 5]!, o[p + 6]!, o[p + 7]!);
    const donnees = o.subarray(p + 8, p + 8 + longueur);
    if (type === 'IHDR') {
      largeur = v.getUint32(p + 8); hauteur = v.getUint32(p + 12);
      profondeur = o[p + 16]!; couleur = o[p + 17]!; entrelace = o[p + 20]!;
    } else if (type === 'PLTE') palette = donnees;
    else if (type === 'tRNS') transparence = donnees;
    else if (type === 'IDAT') idat.push(donnees);
    else if (type === 'IEND') break;
    p += 12 + longueur;
  }
  if (!largeur || !hauteur || entrelace || (profondeur !== 8 && profondeur !== 16) || (couleur === 3 && profondeur !== 8)) return null;
  const canaux = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[couleur];
  if (!canaux) return null;
  const total = idat.reduce((s, x) => s + x.length, 0);
  const z = new Uint8Array(total);
  let q = 0;
  for (const x of idat) { z.set(x, q); q += x.length; }
  let brut: Uint8Array;
  try { brut = unzlibSync(z); } catch { return null; }
  const bpp = canaux * (profondeur / 8);
  const ligne = largeur * bpp;
  if (brut.length < hauteur * (ligne + 1)) return null;
  const courant = new Uint8Array(ligne);
  let precedent = new Uint8Array(ligne);
  const pixels = new Uint8Array(largeur * hauteur * 4);
  for (let y = 0; y < hauteur; y++) {
    const debut = y * (ligne + 1);
    const filtre = brut[debut]!;
    for (let i = 0; i < ligne; i++) {
      const x = brut[debut + 1 + i]!;
      const a = i >= bpp ? courant[i - bpp]! : 0;
      const b = precedent[i]!;
      const c = i >= bpp ? precedent[i - bpp]! : 0;
      let r: number;
      switch (filtre) {
        case 0: r = x; break;
        case 1: r = x + a; break;
        case 2: r = x + b; break;
        case 3: r = x + ((a + b) >> 1); break;
        case 4: {
          const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
          r = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: return null;
      }
      courant[i] = r & 0xff;
    }
    for (let x = 0; x < largeur; x++) {
      const val = (k: number) => courant[(x * canaux + k) * (profondeur / 8)]!;
      const s = (y * largeur + x) * 4;
      if (couleur === 3) {
        const idx = val(0);
        pixels[s] = palette?.[idx * 3] ?? 0; pixels[s + 1] = palette?.[idx * 3 + 1] ?? 0; pixels[s + 2] = palette?.[idx * 3 + 2] ?? 0;
        pixels[s + 3] = transparence?.[idx] ?? 255;
      } else if (couleur === 0 || couleur === 4) {
        pixels[s] = pixels[s + 1] = pixels[s + 2] = val(0);
        pixels[s + 3] = couleur === 4 ? val(1) : 255;
      } else {
        pixels[s] = val(0); pixels[s + 1] = val(1); pixels[s + 2] = val(2);
        pixels[s + 3] = couleur === 6 ? val(3) : 255;
      }
    }
    precedent = courant.slice();
  }
  return { largeur, hauteur, pixels };
}

export function ecrirePng({ largeur, hauteur, pixels }: ImageRgba, niveau: 1 | 6 = 6): Uint8Array {
  const ligne = largeur * 4;
  const brut = new Uint8Array(hauteur * (ligne + 1));
  for (let y = 0; y < hauteur; y++) brut.set(pixels.subarray(y * ligne, (y + 1) * ligne), y * (ligne + 1) + 1);
  const ihdr = new Uint8Array(13);
  const vh = new DataView(ihdr.buffer);
  vh.setUint32(0, largeur); vh.setUint32(4, hauteur);
  ihdr[8] = 8; ihdr[9] = 6;
  const blocs: [string, Uint8Array][] = [['IHDR', ihdr], ['IDAT', zlibSync(brut, { level: niveau })], ['IEND', new Uint8Array()]];
  const sortie = new Uint8Array(8 + blocs.reduce((s, [, d]) => s + 12 + d.length, 0));
  sortie.set(SIGNATURE);
  const v = new DataView(sortie.buffer);
  let p = 8;
  for (const [type, d] of blocs) {
    v.setUint32(p, d.length);
    for (let i = 0; i < 4; i++) sortie[p + 4 + i] = type.charCodeAt(i);
    sortie.set(d, p + 8);
    v.setUint32(p + 8 + d.length, crc32(sortie, p + 4, p + 8 + d.length));
    p += 12 + d.length;
  }
  return sortie;
}
