import { describe, expect, it } from 'vitest';
import { textePdf, type ChargeurPdf } from '../src/extraction/pdfTexte.js';

/** Faux pdf.js : une page dont les fragments sont donnés avec leur position (x, y), leur largeur et leur hauteur. */
function pdf(items: object[]): ChargeurPdf {
  return () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => ({ getTextContent: async () => ({ items }) }), destroy: async () => {} }) });
}
const f = (str: string, x: number, y: number, width: number, hasEOL = false) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10, hasEOL });

describe('texte des PDF', () => {
  it('recolle les fragments qui se touchent : un mot coupé lettre par lettre reste un mot', async () => {
    const [page] = await textePdf(pdf([
      f('FAC', 30, 700, 18), f('TUR', 48, 700, 18), f('E', 66, 700, 6), f(' ', 72, 700, 3), f('N°', 75, 700, 10), f(' ', 85, 700, 3), f('12', 88, 700, 10, true),
      f('Contro', 30, 680, 30), f('̂', 55, 680, 0), f('le', 60, 680, 8), f(' ', 68, 680, 3), f('technique', 71, 680, 40, true),
    ]), new Uint8Array());
    expect(page).toBe('FACTURE N° 12\nContrôle technique\n');
  });

  it('lit par lignes : deux colonnes d’une même ligne sont séparées de deux espaces, chaque ligne a son retour', async () => {
    const [page] = await textePdf(pdf([f('Date', 30, 700, 20), f('12/03/2025', 300, 700, 50), f('Total', 30, 680, 22), f('89,00', 300, 680, 25)]), new Uint8Array());
    expect(page).toBe('Date  12/03/2025\nTotal  89,00\n');
  });

  it('un blanc seul très large entre deux cases (Chromium) ne colle pas les colonnes', async () => {
    const [page] = await textePdf(pdf([f('Immatriculation', 44, 742, 54), f(' ', 98, 742, 146), f('EB-662-JR', 171, 742, 39), f(' ', 210, 742, 277), f('Date', 349, 742, 17), f(' ', 366, 742, 239), f('27/01/2026', 485, 742, 40, true)]), new Uint8Array());
    expect(page).toBe('Immatriculation  EB-662-JR  Date  27/01/2026\n');
  });

  it('écarte les caractères à usage privé d’une police sans correspondance', async () => {
    const [page] = await textePdf(pdf([f('KN', 30, 700, 12), f('', 42, 700, 4), f('637', 46, 700, 16), f('', 62, 700, 4), f('PX', 66, 700, 12)]), new Uint8Array());
    expect(page).toBe('KN 637 PX\n');
  });

  it('libellés dans une colonne, valeurs dans l’autre : chaque valeur rejoint son libellé', async () => {
    // Ordre du fichier : toute la colonne de gauche, puis toute la colonne de droite.
    const [page] = await textePdf(pdf([f('Date du contrôle', 30, 700, 80), f('Limite de validité', 30, 680, 85), f('12/03/2025', 300, 700, 50), f('11/03/2027', 300, 680, 50)]), new Uint8Array());
    expect(page).toBe('Date du contrôle  12/03/2025\nLimite de validité  11/03/2027\n');
  });
});
