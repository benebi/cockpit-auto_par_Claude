import { beforeEach, describe, expect, it } from 'vitest';

// Stockage en mémoire : le verrou ne vit que dans le localStorage du téléphone.
const memoire = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => memoire.get(k) ?? null,
  setItem: (k: string, v: string) => void memoire.set(k, v),
  removeItem: (k: string) => void memoire.delete(k),
};
const v = await import('../web/src/verrou.js');

describe('Verrou facultatif (veille du 23/11)', () => {
  beforeEach(() => memoire.clear());
  it('sans verrou, rien n’est demandé', async () => {
    expect(v.lireVerrou()).toBeNull();
    expect(await v.verifierCode('')).toBe('ok');
  });
  it('le code n’est jamais gardé en clair, et seul le bon code ouvre', async () => {
    await v.activerVerrou('4821');
    expect([...memoire.values()].join()).not.toContain('4821');
    expect(await v.verifierCode('1234')).toBe('faux');
    expect(await v.verifierCode('4821')).toBe('ok');
    expect(v.lireEssais().nombre).toBe(0);
  });
  it('refuse un code qui n’a pas 4 chiffres', async () => {
    await expect(v.activerVerrou('12a4')).rejects.toThrow();
    await expect(v.activerVerrou('123')).rejects.toThrow();
  });
  it('après 5 mauvais codes, attente de 30 s, même avec le bon code', async () => {
    await v.activerVerrou('0000');
    const t = 1_000_000;
    for (let i = 0; i < 4; i++) expect(await v.verifierCode('1111', t)).toBe('faux');
    expect(await v.verifierCode('1111', t)).toBe('attendre');
    expect(await v.verifierCode('0000', t + 29_000)).toBe('attendre');
    expect(await v.verifierCode('0000', t + 31_000)).toBe('ok');
  });
  it('retirer le verrou efface tout', async () => {
    await v.activerVerrou('2468');
    v.desactiverVerrou();
    expect(memoire.size).toBe(0);
  });
});
