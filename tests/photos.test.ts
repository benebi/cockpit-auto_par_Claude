import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { arreterOcr, decoderImage, ocr } from '../src/extraction/ocr.js';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { detecterFeuille, redresserPhoto, versBlancheur } from '../src/extraction/pretraitement.js';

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
];

const lire = (f: string) => new Uint8Array(readFileSync(path.join(import.meta.dirname, 'fixtures', 'photos', f)));
const cache = path.join(tmpdir(), 'cockpit-ocr-tests');

afterAll(() => arreterOcr());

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
