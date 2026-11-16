import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { tailleJpeg, tailleReduite } from '../web/src/decodage.js';

/** JPEG réduit à son en-tête : EXIF (orientation) facultatif, puis le segment qui porte les dimensions. */
function entete(largeur: number, hauteur: number, orientation?: number, grosBout = false): Uint8Array {
  const o: number[] = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46];
  if (orientation) {
    const u16 = (v: number) => (grosBout ? [v >> 8, v & 255] : [v & 255, v >> 8]);
    const u32 = (v: number) => (grosBout ? [0, 0, v >> 8, v & 255] : [v & 255, v >> 8, 0, 0]);
    const tiff = [...(grosBout ? [0x4d, 0x4d] : [0x49, 0x49]), ...u16(42), ...u32(8), ...u16(2),
      ...u16(0x010f), ...u16(2), ...u32(1), ...u32(0),
      ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0, ...u32(0)];
    const corps = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
    o.push(0xff, 0xe1, (corps.length + 2) >> 8, (corps.length + 2) & 255, ...corps);
  }
  o.push(0xff, 0xc4, 0x00, 0x04, 0x00, 0x00);
  o.push(0xff, 0xc2, 0x00, 0x11, 0x08, hauteur >> 8, hauteur & 255, largeur >> 8, largeur & 255, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  return new Uint8Array(o);
}

describe('décodage économe des grandes photos', () => {
  it('lit les dimensions et l’orientation dans l’en-tête du JPEG', () => {
    expect(tailleJpeg(entete(8000, 6000))).toEqual({ largeur: 8000, hauteur: 6000, couchee: false });
    expect(tailleJpeg(entete(8000, 6000, 6))).toEqual({ largeur: 8000, hauteur: 6000, couchee: true });
    expect(tailleJpeg(entete(8000, 6000, 8, true))).toEqual({ largeur: 8000, hauteur: 6000, couchee: true });
    expect(tailleJpeg(entete(8000, 6000, 3, true))).toEqual({ largeur: 8000, hauteur: 6000, couchee: false });
  });

  it('retrouve les dimensions des vraies photos d’essai', () => {
    const dossier = path.join(import.meta.dirname, 'fixtures', 'photos');
    for (const f of ['facture--sombre.jpg', 'contravention--paysage.jpg', 'carte-grise--flou.jpg']) {
      const octets = new Uint8Array(readFileSync(path.join(dossier, f)));
      const vrai = jpeg.decode(octets, { useTArray: true });
      expect(tailleJpeg(octets.subarray(0, 262144)), f).toMatchObject({ largeur: vrai.width, hauteur: vrai.height });
    }
  });

  it('ne se prononce pas sur ce qui n’est pas un JPEG ou sur un en-tête tronqué', () => {
    expect(tailleJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(tailleJpeg(entete(8000, 6000, 6).subarray(0, 40))).toBeNull();
    expect(tailleJpeg(new Uint8Array(0))).toBeNull();
  });

  it('demande la taille utile, à l’endroit : 48 Mpx couchée → 2250 × 3000', () => {
    expect(tailleReduite({ largeur: 8000, hauteur: 6000, couchee: true }, 3000)).toEqual({ largeur: 2250, hauteur: 3000 });
    expect(tailleReduite({ largeur: 8000, hauteur: 6000, couchee: false }, 3000)).toEqual({ largeur: 3000, hauteur: 2250 });
    // Photo déjà petite : rien à réduire, décodage ordinaire.
    expect(tailleReduite({ largeur: 2000, hauteur: 1500, couchee: false }, 3000)).toBeNull();
  });
});
