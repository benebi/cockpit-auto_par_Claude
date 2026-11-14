import { describe, expect, it } from 'vitest';
import { boitesDepuisCarte, decoder, dictionnairePaddle, lirePagePaddle, resserrer, type MoteurPaddle } from '../src/extraction/paddle.js';
import type { Gris } from '../src/extraction/pretraitement.js';

describe('moteur PP-OCR : calculs autour des réseaux', () => {
  it('lit le dictionnaire : classe 0 pour le blanc du décodage, espace en dernier', () => {
    const d = dictionnairePaddle('\n0\n1\nA\n');
    expect(d).toEqual(['', '0', '1', 'A', ' ']);
  });

  it('décode en retirant blancs et répétitions, mais garde une lettre doublée séparée par un blanc', () => {
    const dico = ['', 'A', 'L', ' '];
    // Pas : A A blanc L blanc L espace A
    const classes = [1, 1, 0, 2, 0, 2, 3, 1];
    const donnees = new Float32Array(classes.length * 4);
    classes.forEach((c, i) => { donnees[i * 4 + c] = 0.9; });
    expect(decoder(donnees, classes.length, 4, dico)).toEqual({ texte: 'ALL A', score: expect.closeTo(0.9, 5) });
  });

  it('trouve une boîte par ligne de texte dans la carte de détection, élargie de sa marge', () => {
    const L = 64, H = 32;
    const carte = new Float32Array(L * H);
    for (let y = 5; y < 9; y++) for (let x = 4; x < 40; x++) carte[y * L + x] = 0.9;
    for (let y = 20; y < 24; y++) for (let x = 10; x < 60; x++) carte[y * L + x] = 0.8;
    carte[30 * L + 2] = 0.9; // bruit : trop petit
    const b = boitesDepuisCarte(carte, L, H, 2, 2);
    expect(b).toHaveLength(2);
    expect(b[0]!.x0).toBeLessThan(8); expect(b[0]!.x1).toBeGreaterThan(80);
    expect(b[0]!.y0).toBeLessThan(10); expect(b[0]!.y1).toBeGreaterThan(18);
  });

  it("resserre une découpe trop haute sur l'encre, sans compter un souligné", () => {
    const c: Gris = { largeur: 100, hauteur: 60, px: new Uint8Array(6000).fill(230) };
    for (let y = 25; y < 37; y++) for (let x = 10; x < 90; x += 3) c.px[y * 100 + x] = 20; // texte
    for (let x = 0; x < 100; x++) c.px[2 * 100 + x] = 20; // filet du haut
    const r = resserrer(c);
    expect(r.y0).toBeGreaterThan(15);
    expect(r.image.hauteur).toBeLessThan(25);
    expect(r.image.hauteur).toBeGreaterThanOrEqual(12);
  });

  it('assemble les lignes dans le sens de lecture : libellé à gauche et valeur à droite sur la même ligne', async () => {
    const g: Gris = { largeur: 640, hauteur: 320, px: new Uint8Array(640 * 320).fill(255) };
    // Trois zones de texte : deux à la même hauteur, une dessous.
    const zones = [[40, 60, 200, 84], [420, 62, 600, 86], [40, 160, 300, 184]] as const;
    for (const [x0, y0, x1, y1] of zones) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x += 2) g.px[y * 640 + x] = 0;
    const dico = ['', 'T', 'O', 'A', 'L', '9', 'K', 'M', ' '];
    const textes = [[1, 2, 1, 3, 4], [5, 5], [6, 7]];
    let appel = 0;
    const moteur: MoteurPaddle = {
      async detecter(_e, l, h) {
        const carte = new Float32Array(l * h);
        for (const [x0, y0, x1, y1] of zones) for (let y = y0 + 6; y < y1 - 6; y++) for (let x = x0 + 4; x < x1 - 4; x++) carte[y * l + x] = 0.9;
        return carte;
      },
      async reconnaitre(_e, l, h) {
        expect(h).toBe(48);
        expect(l).toBeGreaterThanOrEqual(320);
        const t = textes[appel++]!;
        const donnees = new Float32Array(t.length * 2 * dico.length);
        t.forEach((c, i) => { donnees[i * 2 * dico.length + c] = 0.95; donnees[(i * 2 + 1) * dico.length] = 0.95; });
        return { donnees, pas: t.length * 2, classes: dico.length };
      },
    };
    const page = await lirePagePaddle(g, moteur, dico);
    expect(page.texte).toBe('TOTAL  99\nKM\n');
    expect(page.mots).toHaveLength(3);
    expect(page.texte.slice(page.mots[1]!.debut, page.mots[1]!.fin)).toBe('99');
    expect(page.mots[1]!.x0).toBeGreaterThan(380);
    expect(page.confiance).toBeGreaterThan(0.9);
  });
});
