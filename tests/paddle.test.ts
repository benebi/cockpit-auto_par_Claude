import { describe, expect, it } from 'vitest';
import { boitesDepuisCarte, decoder, doutesDe, dictionnairePaddle, lirePagePaddle, redresserLigne, resserrer, type MoteurPaddle } from '../src/extraction/paddle.js';
import type { Gris } from '../src/extraction/pretraitement.js';
import { photoIllisible } from '../src/extraction/ocrCommun.js';
import { confianceSelonLisibilite } from '../src/extraction/lectureOptique.js';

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
    expect(decoder(donnees, classes.length, 4, dico)).toEqual({ texte: 'ALL A', score: expect.closeTo(0.9, 5), probas: [0.9, 0.9, 0.9, 0.9, 0.9].map((x) => expect.closeTo(x, 5)) });
  });

  it('garde l’assurance de chaque caractère ; seuls les caractères peu sûrs sont notés comme douteux', () => {
    const dico = ['', '3', '4', ' '];
    const classes = [1, 3, 2], assurance = [0.96, 1, 0.999];
    const donnees = new Float32Array(classes.length * 4);
    classes.forEach((c, i) => { donnees[i * 4 + c] = assurance[i]!; });
    const r = decoder(donnees, classes.length, 4, dico);
    expect(r.texte).toBe('3 4');
    expect(doutesDe(r.probas)).toEqual({ doutes: [0] });
    expect(doutesDe([1, 0.99, 0.98])).toEqual({});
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
    // Lectures sûres et assez longues pour leur ligne : aucune seconde lecture n'est demandée.
    const textes = [[1, 2, 1, 3, 4, 8, 1, 2, 1, 3, 4], [5, 5, 5, 5, 5, 5, 5, 5], [6, 7, 8, 1, 2, 1, 3, 4, 8, 6, 7]];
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
        t.forEach((c, i) => { donnees[i * 2 * dico.length + c] = 0.99; donnees[(i * 2 + 1) * dico.length] = 0.99; });
        return { donnees, pas: t.length * 2, classes: dico.length };
      },
    };
    const page = await lirePagePaddle(g, moteur, dico);
    expect(appel).toBe(3);
    expect(page.texte).toBe('TOTAL TOTAL  99999999\nKM TOTAL KM\n');
    expect(page.mots).toHaveLength(3);
    expect(page.texte.slice(page.mots[1]!.debut, page.mots[1]!.fin)).toBe('99999999');
    expect(page.mots[1]!.x0).toBeGreaterThan(380);
    expect(page.confiance).toBeGreaterThan(0.9);
  });

  /** Ligne de « lettres » (barres verticales de 14 px de haut) dont la hauteur suit `centre(x)`. */
  function ligne(L: number, H: number, centre: (x: number) => number): Gris {
    const c: Gris = { largeur: L, hauteur: H, px: new Uint8Array(L * H).fill(230) };
    for (let x = 6; x < L - 6; x += 5) {
      if (Math.floor(x / 60) % 4 === 3) continue; // blanc entre deux mots
      const m = Math.round(centre(x));
      for (let y = m - 7; y < m + 7; y++) { c.px[y * L + x] = 20; c.px[y * L + x + 1] = 20; }
    }
    return c;
  }
  const etendue = (c: Gris) => {
    let haut = c.hauteur, bas = 0;
    for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) if (c.px[y * c.largeur + x]! < 100) { haut = Math.min(haut, y); bas = Math.max(bas, y); }
    return bas - haut + 1;
  };

  it('redresse une ligne ondulée (feuille froissée) et laisse une ligne droite telle quelle', () => {
    const droite = ligne(600, 60, () => 30);
    expect(redresserLigne(droite)).toBe(droite);
    const ondulee = ligne(600, 60, (x) => 30 + 12 * Math.sin(x / 95));
    expect(etendue(ondulee)).toBeGreaterThan(34);
    const r = redresserLigne(ondulee);
    expect(r.largeur).toBe(600); expect(r.hauteur).toBe(60);
    expect(etendue(r)).toBeLessThan(22);
  });

  it('ne touche pas à un texte clair sur bandeau sombre', () => {
    const c = ligne(600, 60, (x) => 30 + 12 * Math.sin(x / 95));
    for (let i = 0; i < c.px.length; i++) c.px[i] = 250 - c.px[i]!;
    expect(redresserLigne(c)).toBe(c);
  });

  it("resserre sur le corps des lettres en écartant le bas de la ligne du dessus", () => {
    const c: Gris = { largeur: 300, hauteur: 60, px: new Uint8Array(300 * 60).fill(230) };
    for (let y = 26; y < 40; y++) for (let x = 10; x < 290; x += 3) c.px[y * 300 + x] = 20; // la ligne
    for (let y = 0; y < 6; y++) for (let x = 10; x < 290; x += 4) c.px[y * 300 + x] = 20; // jambages de la ligne du dessus
    expect(resserrer(c).y0).toBeLessThan(5);
    const r = resserrer(c, 'coeur');
    expect(r.y0).toBeGreaterThan(15);
    expect(r.image.hauteur).toBeLessThan(26);
  });

  it("petit libellé serré au-dessus de sa valeur : la bande mince au bord, plus encrée, n'est pas prise pour la ligne", () => {
    // Case de procès-verbal : le bas de « Kilométrage relevé » occupe les premières rangées sur toute la largeur, « 142 018 » dessous est plus court.
    const c: Gris = { largeur: 100, hauteur: 37, px: new Uint8Array(100 * 37).fill(235) };
    for (let y = 0; y < 5; y++) for (let x = 2; x < 98; x += 2) c.px[y * 100 + x] = 20;
    for (let y = 14; y < 30; y++) for (let x = 4; x < 70; x += 4) c.px[y * 100 + x] = 20;
    const r = resserrer(c, 'coeur');
    expect(r.y0).toBeGreaterThan(6);
    expect(r.image.hauteur).toBeGreaterThan(15);
    // Une ligne qui touche le bord mais remplit la découpe reste entière.
    const pleine: Gris = { largeur: 100, hauteur: 30, px: new Uint8Array(100 * 30).fill(235) };
    for (let y = 0; y < 20; y++) for (let x = 2; x < 98; x += 3) pleine.px[y * 100 + x] = 20;
    expect(resserrer(pleine, 'coeur').y0).toBe(0);
  });

  it('relit autrement une ligne douteuse et garde la lecture qui rend le plus de texte sûr', async () => {
    const g: Gris = { largeur: 640, hauteur: 200, px: new Uint8Array(640 * 200).fill(255) };
    for (let y = 60; y < 84; y++) for (let x = 40; x < 600; x += 2) g.px[y * 640 + x] = 0;
    const dico = ['', 'V', 'I', 'D', 'A', 'N', 'G', 'E', ' '];
    const lectures = [{ t: [1, 2, 3], p: 0.7 }, { t: [1, 2, 3, 4, 5, 6, 7], p: 0.97 }];
    let appel = 0;
    const moteur: MoteurPaddle = {
      async detecter(_e, l, h) {
        const carte = new Float32Array(l * h);
        for (let y = 66; y < 78; y++) for (let x = 44; x < 596; x++) carte[y * l + x] = 0.9;
        return carte;
      },
      async reconnaitre() {
        const { t, p } = lectures[appel++]!;
        const donnees = new Float32Array(t.length * 2 * dico.length);
        t.forEach((c, i) => { donnees[i * 2 * dico.length + c] = p; donnees[(i * 2 + 1) * dico.length] = p; });
        return { donnees, pas: t.length * 2, classes: dico.length };
      },
    };
    const page = await lirePagePaddle(g, moteur, dico);
    expect(appel).toBe(2);
    expect(page.texte).toBe('VIDANGE\n');
    expect(page.lisibilite).toBe(1);
  });

  it('mesure la lisibilité : une page dont presque aucune ligne repérée n’est lue avec assurance est illisible', async () => {
    const g: Gris = { largeur: 640, hauteur: 400, px: new Uint8Array(640 * 400).fill(255) };
    const ys = [40, 100, 160, 220, 280];
    for (const y0 of ys) for (let y = y0; y < y0 + 24; y++) for (let x = 40; x < 600; x += 2) g.px[y * 640 + x] = 0;
    const dico = ['', 'A', 'B', ' '];
    let appel = 0;
    const moteur: MoteurPaddle = {
      async detecter(_e, l, h) {
        const carte = new Float32Array(l * h);
        for (const y0 of ys) for (let y = y0 + 6; y < y0 + 18; y++) for (let x = 44; x < 596; x++) carte[y * l + x] = 0.9;
        return carte;
      },
      async reconnaitre() {
        // Une seule ligne lue nettement (ses deux lectures), les autres à peine devinées.
        const p = appel++ < 2 ? 0.9 : 0.55;
        const t = [1, 2, 1, 2];
        const donnees = new Float32Array(t.length * 2 * dico.length);
        t.forEach((c, i) => { donnees[i * 2 * dico.length + c] = p; donnees[(i * 2 + 1) * dico.length] = p; });
        return { donnees, pas: t.length * 2, classes: dico.length };
      },
    };
    const page = await lirePagePaddle(g, moteur, dico);
    expect(page.lisibilite).toBeCloseTo(0.2, 5);
    expect(photoIllisible(page)).toBe(true);
    expect(photoIllisible({ lisibilite: 0.35 })).toBe(false);
    expect(photoIllisible({})).toBe(false);
  });

  it('baisse la confiance d’une page à moitié lisible, pas celle d’une page nette', () => {
    expect(confianceSelonLisibilite({ confiance: 0.96, lisibilite: 1 })).toBe(0.96);
    expect(confianceSelonLisibilite({ confiance: 0.96, lisibilite: 0.93 })).toBe(0.96);
    expect(confianceSelonLisibilite({ confiance: 0.9, lisibilite: 0.45 })).toBeCloseTo(0.45, 5);
    expect(confianceSelonLisibilite({ confiance: 0.8 })).toBe(0.8);
  });
});
