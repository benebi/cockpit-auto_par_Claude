import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { imageCaviardee, plagesSensibles, texteCaviarde } from '../src/caviardage.js';

describe('caviardage', () => {
  it('masque IBAN et e-mail sans toucher au kilométrage ni aux montants', () => {
    const t = 'IBAN FR76 3000 6000 0112 3456 7890 189\ncontact : camille@example.org\nKilométrage 86120 Km\nTotal 289,00 €';
    const c = texteCaviarde(t, plagesSensibles(t));
    expect(c).not.toContain('3000 6000');
    expect(c).not.toContain('example.org');
    expect(c).toContain('86120 Km');
    expect(c).toContain('289,00 €');
  });

  it('remplace réellement les pixels des mots sensibles', () => {
    const png = new PNG({ width: 40, height: 20 });
    png.data.fill(255);
    const octets = new Uint8Array(PNG.sync.write(png));
    const sortie = imageCaviardee(octets, [{ debut: 0, fin: 6, x0: 2, y0: 2, x1: 20, y1: 12 }, { debut: 7, fin: 10, x0: 30, y0: 2, x1: 38, y1: 12 }], [[0, 6]])!;
    const lu = PNG.sync.read(Buffer.from(sortie));
    const pixel = (x: number, y: number) => lu.data[(y * 40 + x) * 4];
    expect(pixel(10, 6)).toBe(0); // mot masqué
    expect(pixel(34, 6)).toBe(255); // mot voisin intact
  });

  it('refuse un format d’image non décodable plutôt que de le partager tel quel', () => {
    expect(imageCaviardee(new Uint8Array([0x52, 0x49, 0x46, 0x46]), [], [])).toBeNull();
  });
});
