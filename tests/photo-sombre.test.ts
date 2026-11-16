import { describe, expect, it } from 'vitest';
import { claretePapier, CLARTE_PAPIER_MIN } from '../src/extraction/lectureOptique.js';

const photo = (fond: number, encre: number) => {
  const largeur = 200, hauteur = 100, pixels = new Uint8Array(largeur * hauteur * 4);
  for (let i = 0; i < largeur * hauteur; i++) { const v = i % 7 === 0 ? encre : fond; pixels.set([v, v, v, 255], i * 4); }
  return { largeur, hauteur, pixels };
};

describe('photo prise dans le noir', () => {
  it('le papier d’une photo dans le noir reste sous le seuil ; une photo de nuit ou dans la pénombre le dépasse', () => {
    expect(claretePapier(photo(33, 10))).toBeLessThan(CLARTE_PAPIER_MIN);
    expect(claretePapier(photo(67, 20))).toBeGreaterThanOrEqual(CLARTE_PAPIER_MIN);
    expect(claretePapier(photo(230, 30))).toBe(230);
  });
});
