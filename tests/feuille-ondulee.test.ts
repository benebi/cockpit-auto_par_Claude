import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { arreterOcr, ocr } from '../src/extraction/ocr.js';
import { aplanir, lirePagePaddle, type MoteurPaddle } from '../src/extraction/paddle.js';
import { filetsHorizontaux, type Gris } from '../src/extraction/pretraitement.js';

afterAll(() => arreterOcr());

/** Page blanche rayée de filets noirs tous les 60 points ; `onde(x)` déplace chaque colonne vers le bas (papier gondolé). */
function pageRayee(onde: (x: number) => number): Gris {
  const largeur = 900, hauteur = 700;
  const px = new Uint8Array(largeur * hauteur).fill(235);
  for (let y0 = 80; y0 < hauteur - 80; y0 += 60) for (let x = 60; x < largeur - 60; x++) {
    const y = Math.round(y0 + onde(x));
    px[y * largeur + x] = 30; px[(y + 1) * largeur + x] = 30;
  }
  return { largeur, hauteur, px };
}
/** Hauteur du filet le plus proche de `y` dans la colonne `x`. */
function filetPres(g: Gris, x: number, y: number): number {
  for (let d = 0; d < 40; d++) for (const yy of [y - d, y + d]) if (g.px[yy * g.largeur + x]! < 120) return yy;
  return NaN;
}

describe('feuille ondulée : la page est remise à plat avant d’être lue', () => {
  const onde = (x: number) => 22 * Math.sin((x / 900) * Math.PI * 2);

  it('suit les filets d’une page gondolée et mesure leur pente', () => {
    const filets = filetsHorizontaux(pageRayee(onde));
    expect(filets.length).toBeGreaterThan(50);
    // La pente vraie est la dérivée de l'onde : au plus 0,154, positive au début de la page, négative au milieu.
    for (const f of filets) expect(Math.abs(f.pente - 22 * ((Math.PI * 2) / 900) * Math.cos((((f.x0 + f.x1) / 2) / 900) * Math.PI * 2))).toBeLessThan(0.04);
  });

  it('aplanit : un filet qui montait et descendait de 44 points tient ensuite dans 4 points', () => {
    const page = pageRayee(onde);
    const plat = aplanir(page, filetsHorizontaux(page))!;
    expect(plat).not.toBeNull();
    const hauteurs = [100, 250, 400, 550, 700, 820].map((x) => filetPres(plat.image, x, 320));
    expect(Math.max(...hauteurs) - Math.min(...hauteurs)).toBeLessThanOrEqual(4);
    // Et un point de la page aplanie se replace sur la page d'origine (preuves surlignées au bon endroit).
    expect(Math.abs(plat.versOrigine(225, hauteurs[1]!) - filetPres(page, 225, 320 + 22))).toBeLessThan(4);
  });

  it('ne touche pas à une page plate, ni à une page sans repère', () => {
    const page = pageRayee(() => 0);
    expect(aplanir(page, filetsHorizontaux(page))).toBeNull();
    expect(aplanir(page, [])).toBeNull();
  });

  it('page floue : jamais remise à plat, même si ses traits ondulent (sa lecture doit rester jugée illisible)', async () => {
    let recherches = 0;
    const moteur: MoteurPaddle = {
      async detecter(_e, l, h) { recherches++; return new Float32Array(l * h); },
      async reconnaitre() { return { donnees: new Float32Array(0), pas: 0, classes: 0 }; },
    };
    // Page nette et gondolée : les lignes sont cherchées deux fois (avant et après la remise à plat).
    await lirePagePaddle(pageRayee(onde), moteur, []);
    expect(recherches).toBe(2);
    // La même, floue (chaque trait étalé sur une vingtaine de points) : une seule recherche, la page est lue telle quelle.
    const nette = pageRayee(onde), floue = { ...nette, px: new Uint8Array(nette.px.length) };
    for (let y = 0; y < nette.hauteur; y++) for (let x = 0; x < nette.largeur; x++) {
      let somme = 0, n = 0;
      for (let d = -12; d <= 12; d++) { const yy = y + d; if (yy >= 0 && yy < nette.hauteur) { somme += nette.px[yy * nette.largeur + x]!; n++; } }
      floue.px[y * nette.largeur + x] = somme / n;
    }
    recherches = 0;
    await lirePagePaddle(floue, moteur, []);
    expect(recherches).toBe(1);
  });

  it('avis de contravention très froissé : chaque montant reste sur la ligne de son libellé', async () => {
    // Avant : rangé par hauteur, le tableau se décalait d'une ligne (« Amende forfaitaire  75,00 € ») et l'amende forfaitaire
    // de 35 € était affirmée à 75 €, avec une confiance de 0,97.
    const lu = await ocr(new Uint8Array(readFileSync(path.join(import.meta.dirname, 'fixtures', 'photos', 'contravention--feuille-ondulee.jpg'))), path.join(tmpdir(), 'cockpit-ocr-tests'));
    expect(lu.texte).toMatch(/Amende forfaitaire minorée\s+22,00/);
    expect(lu.texte).toMatch(/Amende forfaitaire\s+35,00/);
    expect(lu.texte).toMatch(/Amende forfaitaire majorée\s+75,00/);
    expect(lu.texte).not.toMatch(/Amende forfaitaire\s+75,00/);
    // Contraventions non suivies (Ben, 17/11/2026) : l'avis reste « non reconnu », mais sa lecture reste juste.
    expect(classer([lu.texte]).type).toBe('inconnu');
    const montant = extraire('avis_contravention', [lu.texte]).find((f) => f.predicat === 'contravention.montant_forfaitaire')?.valeur;
    expect(montant).toMatchObject({ type: 'montant', centimes: 3500 });
    // Les mots sont replacés sur la photo, dans la page.
    for (const m of lu.mots) { expect(m.y0).toBeGreaterThanOrEqual(0); expect(m.y1).toBeLessThanOrEqual(lu.hauteur); }
  }, 120_000);
});
