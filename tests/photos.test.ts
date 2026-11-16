import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { arreterOcr, decoderImage, ocr } from '../src/extraction/ocr.js';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { conseilsPhoto, detecterFeuille, nettete, qualitePhoto, redresserPhoto, versBlancheur } from '../src/extraction/pretraitement.js';

/**
 * Vraies photos de documents fictifs, prises « au téléphone » (scripts/photos-test) : de biais, floues,
 * à l'ombre, en paysage, avec un tampon rouge sur la plaque. Lecture optique locale complète.
 */
const PHOTOS = [
  { fichier: 'contravention--biais.jpg', type: 'avis_contravention', plaque: 'FG-417-RM' },
  { fichier: 'contravention--paysage.jpg', type: 'avis_contravention', plaque: 'FG-417-RM' },
  { fichier: 'facture--sombre.jpg', type: 'facture', plaque: 'EK-209-PD', vin: 'VF7SXHMZ6KT512344' },
  { fichier: 'carte-grise--flou.jpg', type: 'carte_grise', plaque: 'GH-482-KT', vin: 'VF1RJA00268123457' },
  { fichier: 'controle-technique--net.jpg', type: 'pv_ct', plaque: 'DX-731-LB', vin: 'VF3LCYHZPHS024681' },
  { fichier: 'ancienne-plaque--sombre.jpg', type: 'facture', plaque: '3456 RS 29' },
  { fichier: 'assurance--flou.jpg', type: 'attestation_assurance', plaque: 'BN-064-ZC' },
  { fichier: 'facture--coin-a-l-ombre.jpg', type: 'facture', plaque: 'PR-318-MH', vin: 'UU17SR776JH369774' },
];

const lire = (f: string) => new Uint8Array(readFileSync(path.join(import.meta.dirname, 'fixtures', 'photos', f)));
const cache = path.join(tmpdir(), 'cockpit-ocr-tests');

afterAll(() => arreterOcr());

describe('conseils de prise de vue', () => {
  /** Feuille claire (avec des lignes de texte) sur une table sombre ; `clarte` multiplie toute la scène. */
  function scene(l: number, h: number, feuille: { x: number; y: number; l: number; h: number }, clarte = 1) {
    const pixels = new Uint8Array(l * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
      const dx = x - feuille.x, dy = y - feuille.y;
      const dedans = dx >= 0 && dy >= 0 && dx < feuille.l && dy < feuille.h;
      const encre = dedans && dy % 24 < 6 && dx > feuille.l * 0.1 && dx < feuille.l * 0.9 && dy > feuille.h * 0.1 && dy < feuille.h * 0.9;
      const v = Math.round((dedans ? (encre ? 40 : 232) : 55) * clarte);
      const k = (y * l + x) * 4;
      pixels[k] = pixels[k + 1] = pixels[k + 2] = v; pixels[k + 3] = 255;
    }
    return { largeur: l, hauteur: h, pixels };
  }
  const conseils = (photo: ReturnType<typeof scene>) => redresserPhoto(photo).conseils;

  it('ne dit rien d’une feuille bien cadrée et bien éclairée', () => {
    expect(conseils(scene(1800, 2400, { x: 200, y: 250, l: 1400, h: 1900 }))).toEqual([]);
    for (const f of PHOTOS) expect(redresserPhoto(decoderImage(lire(f.fichier))!).conseils, f.fichier).toEqual([]);
  });

  it('conseille de se rapprocher quand la feuille est petite sur la photo', () => {
    expect(conseils(scene(2250, 3000, { x: 900, y: 1200, l: 460, h: 640 }))).toEqual(['loin']);
    // Feuille encore assez grande pour être lue en entier : pas de conseil.
    expect(conseils(scene(2250, 3000, { x: 700, y: 900, l: 760, h: 1060 }))).toEqual([]);
  });

  it('une petite feuille bien éclairée sur une table noire n’est pas « sombre »', () => {
    const photo = scene(2250, 3000, { x: 900, y: 1200, l: 460, h: 640 });
    for (let i = 0; i < photo.pixels.length; i += 4) if (photo.pixels[i] === 55) photo.pixels[i] = photo.pixels[i + 1] = photo.pixels[i + 2] = 8;
    expect(conseils(photo)).toEqual(['loin']);
  });

  it('conseille plus de lumière dans le noir, pas dans la pénombre', () => {
    const feuille = { x: 200, y: 250, l: 1400, h: 1900 };
    expect(conseils(scene(1800, 2400, feuille, 0.14))).toEqual(['sombre']);
    expect(conseils(scene(1800, 2400, feuille, 0.3))).toEqual([]);
    // Sans feuille repérée (document plein cadre), la clarté est celle de toute la photo.
    const plein = scene(1800, 2400, { x: 0, y: 0, l: 1800, h: 2400 }, 0.14);
    expect(conseilsPhoto(plein, null)).toEqual(['sombre']);
    expect(conseilsPhoto(scene(1800, 2400, { x: 0, y: 0, l: 1800, h: 2400 }), null)).toEqual([]);
  });
});

describe('prétraitement des photos', () => {
  it('trouve la feuille sur la table et remet une photo paysage à la verticale', () => {
    for (const f of ['contravention--biais.jpg', 'contravention--paysage.jpg', 'facture--sombre.jpg']) {
      const photo = decoderImage(lire(f))!;
      expect(detecterFeuille(versBlancheur(photo)), f).not.toBeNull();
      const r = redresserPhoto(photo);
      expect(r.image.hauteur, f).toBeGreaterThan(r.image.largeur);
    }
    expect(Math.abs(redresserPhoto(decoderImage(lire('contravention--paysage.jpg'))!).angle)).toBeGreaterThan(80);
  });

  it('feuille au ras du cadre, un coin dans une ombre douce : le vrai coin est retrouvé, le bord droit de la page n’est pas coupé', () => {
    // Avant : coin bas droit trouvé sur la limite de l'ombre (x = 1019), plaque et prix de la facture hors de la page.
    const feuille = detecterFeuille(versBlancheur(decoderImage(lire('facture--coin-a-l-ombre.jpg'))!))!;
    expect(feuille[2].x).toBeGreaterThan(1420);
    expect(feuille[2].y).toBeGreaterThan(1640);
    // Les trois autres coins ne bougent pas.
    expect(feuille[0].x).toBeLessThan(180);
    expect(feuille[1].x).toBeGreaterThan(1280);
    expect(feuille[3].y).toBeGreaterThan(1860);
  });
});

describe('feuille dont un coin est dans l\'ombre', () => {
  const coins = [{ x: 80, y: 90 }, { x: 500, y: 70 }, { x: 540, y: 720 }, { x: 100, y: 740 }];
  /** Feuille claire sur table sombre ; `ombre` assombrit le papier vers le coin bas droit. */
  function photo(ombre: boolean) {
    const l = 600, h = 800, px = new Uint8Array(l * h).fill(40);
    const dedans = (x: number, y: number) => coins.every((a, i) => { const b = coins[(i + 1) % 4]!; return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0; });
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
      if (!dedans(x, y)) continue;
      const t = ombre ? Math.min(1, Math.max(0, (x + y - 800) / 250)) : 0;
      px[y * l + x] = Math.round(225 - 150 * t);
    }
    return { largeur: l, hauteur: h, px };
  }

  it('retrouve le vrai coin par les bords droits de la feuille', () => {
    const q = detecterFeuille(photo(true))!;
    expect(q).not.toBeNull();
    q.forEach((c, i) => expect(Math.hypot(c.x - coins[i]!.x, c.y - coins[i]!.y), `coin ${i}`).toBeLessThan(14));
  });

  it('ne change rien à une feuille bien éclairée', () => {
    const q = detecterFeuille(photo(false))!;
    q.forEach((c, i) => expect(Math.hypot(c.x - coins[i]!.x, c.y - coins[i]!.y), `coin ${i}`).toBeLessThan(8));
  });
});

describe('ombre nette du téléphone en travers de la feuille', () => {
  const coins = [{ x: 80, y: 90 }, { x: 500, y: 70 }, { x: 540, y: 720 }, { x: 100, y: 740 }];
  /** Feuille claire sur table sombre ; une ombre au bord net monte du bas jusqu'au milieu de la feuille. */
  function photo(table: number) {
    const l = 600, h = 800, px = new Uint8Array(l * h).fill(table);
    const dedans = (x: number, y: number) => coins.every((a, i) => { const b = coins[(i + 1) % 4]!; return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0; });
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
      const ombre = x > 200 && x < 420 && y > 380;
      if (dedans(x, y)) px[y * l + x] = ombre ? 105 : 225;
      else if (ombre) px[y * l + x] = Math.round(table / 2);
    }
    return { largeur: l, hauteur: h, px };
  }

  for (const table of [40, 90]) {
    it(`retrouve les quatre coins de la feuille malgré l'ombre (table à ${table})`, () => {
      const q = detecterFeuille(photo(table))!;
      expect(q).not.toBeNull();
      q.forEach((c, i) => expect(Math.hypot(c.x - coins[i]!.x, c.y - coins[i]!.y), `coin ${i}`).toBeLessThan(10));
    });
  }

  it('ne prend pas pour une feuille une forme claire quelconque', () => {
    const l = 600, h = 800, px = new Uint8Array(l * h).fill(40);
    // Un « L » clair : son enveloppe est bien plus grande que lui et ses bords ne la suivent pas.
    for (let y = 100; y < 700; y++) for (let x = 100; x < 500; x++) if (x < 220 || y > 560) px[y * l + x] = 225;
    expect(detecterFeuille({ largeur: l, hauteur: h, px })).toBeNull();
  });
});

describe('netteté mesurée dès la prise de vue', () => {
  /** Page blanche couverte de « lignes de texte » (petits traits noirs), puis adoucie `passes` fois. */
  function page(passes: number) {
    const l = 800, h = 1000;
    let px = new Uint8Array(l * h).fill(235);
    for (let y = 60; y < h - 60; y += 22) for (let x = 60; x < l - 60; x += 12) for (let dy = 0; dy < 9; dy++) for (let dx = 0; dx < 4; dx++) px[(y + dy) * l + x + dx] = 25;
    for (let p = 0; p < passes; p++) {
      const s = px.slice();
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < l - 1; x++) {
        let t = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += px[(y + dy) * l + x + dx]!;
        s[y * l + x] = t / 9;
      }
      px = s;
    }
    return { largeur: l, hauteur: h, px };
  }

  it('distingue une page nette d’une page floue', () => {
    expect(qualitePhoto(nettete(page(0)))).toBe('nette');
    expect(qualitePhoto(nettete(page(8)))).toBe('floue');
    expect(nettete(page(0))).toBeGreaterThan(nettete(page(8)) * 2);
  });

  it('mesure la netteté des vraies photos au moment du redressement', () => {
    expect(qualitePhoto(redresserPhoto(decoderImage(lire('controle-technique--net.jpg'))!).nettete!)).toBe('nette');
    expect(redresserPhoto(decoderImage(lire('facture--sombre.jpg'))!).nettete!).toBeGreaterThan(0.38);
  });
});

describe('lecture de vraies photos de documents', () => {
  for (const p of PHOTOS) {
    it(`${p.fichier} : type, plaque${p.vin ? ' et VIN' : ''}`, async () => {
      const page = await ocr(lire(p.fichier), cache);
      const { type } = classer([page.texte]);
      expect(type).toBe(p.type);
      const faits = extraire(type, [page.texte]);
      const valeur = (pr: string) => { const v = faits.find((f) => f.predicat === pr)?.valeur; return v?.type === 'texte' ? v.texte : null; };
      expect(valeur('vehicule.plaque')).toBe(p.plaque);
      if (p.vin) expect(valeur('vehicule.vin')).toBe(p.vin);
      // Les cadres des mots restent dans la photo d'origine (preuves surlignées au bon endroit).
      const photo = decoderImage(lire(p.fichier))!;
      expect(page.mots.every((m) => m.x1 <= photo.largeur && m.y1 <= photo.hauteur)).toBe(true);
    }, 60_000);
  }
});
