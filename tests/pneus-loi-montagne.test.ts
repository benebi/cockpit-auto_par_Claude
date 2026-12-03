import { describe, expect, it } from 'vitest';
import pack from '../packs/fr/pack.json' with { type: 'json' };

// Relu le 23/11/2026 sur le décret n° 2020-1264 (art. D314-8 du Code de la route).
describe('loi Montagne : le texte affiché suit le décret', () => {
  const lm = JSON.stringify((pack as unknown as { regles: { pneus: { loiMontagne: object } } }).regles.pneus.loiMontagne);
  it('roues, chaînes et symbole alpin, sans aucune amende annoncée', () => {
    expect(lm).toContain('au moins 2 roues de chaque essieu, soit les 4 roues');
    expect(lm).toContain('au moins 2 roues motrices');
    expect(lm).toContain('M+S seul ne suffit plus depuis le 1er novembre 2024');
    // Le décret de sanction n'est pas publié : aucune amende n'est annoncée.
    expect(lm).not.toMatch(/€|amende|contravention/i);
  });
});
