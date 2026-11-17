import { describe, expect, it } from 'vitest';
import { lirePhoto, type LecteurDePage } from '../src/extraction/lectureOptique.js';
import type { PageOcr } from '../src/extraction/ocrCommun.js';

/** Photo grise quelconque : seul l'enchaînement des lectures est observé, le moteur de page est simulé. */
const photo = { largeur: 40, hauteur: 60, pixels: new Uint8Array(40 * 60 * 4).fill(200) };
const page = (texte: string, confiance: number): PageOcr => ({ texte, confiance, mots: [], largeur: 40, hauteur: 60 });
const jamais = async () => { throw new Error('tesseract ne doit pas être appelé'); };

describe('sens de la page : aperçu avant toute seconde lecture complète', () => {
  it('photo floue à l’endroit : la page retournée n’est pas relue en entier', async () => {
    const appels: string[] = [];
    let n = 0;
    const lirePage: LecteurDePage = async (_g, options) => {
      appels.push(options?.apercu ? 'apercu' : 'page');
      if (options?.apercu) return page('xq zr', 0.55);
      return n++ ? page('ne doit pas être lue', 0.99) : page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\nTotal TTC 89,00 €\n', 0.7);
    };
    const lu = await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels).toEqual(['page', 'apercu']);
    expect(lu.corrections.retournee).toBe(false);
    expect(lu.texte).toContain('GH-482-KT');
  });

  it('photo prise à l’envers : l’aperçu retourné rend du texte, la page retournée est lue et gardée', async () => {
    const appels: string[] = [];
    let n = 0;
    const lirePage: LecteurDePage = async (_g, options) => {
      appels.push(options?.apercu ? 'apercu' : 'page');
      if (options?.apercu) return page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\n', 0.97);
      return n++ ? page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\nTotal TTC 89,00 €\n', 0.98) : page('3 00,68 311 1e1o1', 0.6);
    };
    const lu = await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels).toEqual(['page', 'apercu', 'page']);
    expect(lu.corrections.retournee).toBe(true);
    expect(lu.texte).toContain('GH-482-KT');
  });

  it('lecture sûre : ni aperçu ni seconde lecture', async () => {
    const appels: string[] = [];
    const lirePage: LecteurDePage = async (_g, options) => { appels.push(options?.apercu ? 'apercu' : 'page'); return page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\nTotal TTC 89,00 €\n', 0.98); };
    await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels).toEqual(['page']);
  });

  it('page couchée d’un quart de tour, que l’inclinaison n’a pas vue : rien de lu, puis l’aperçu couché rend du texte et il est gardé', async () => {
    const appels: string[] = [];
    const lirePage: LecteurDePage = async (g, options) => {
      const couchee = g.largeur > g.hauteur;
      appels.push(`${options?.apercu ? 'apercu' : 'page'}${couchee ? ' couchée' : ''}`);
      if (!couchee) return page('5', 0.05);
      return options?.apercu ? page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\n', 0.95) : page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\nTotal TTC 89,00 €\n', 0.93);
    };
    const lu = await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels).toEqual(['page', 'apercu', 'page', 'apercu couchée', 'page couchée']);
    expect(lu.texte).toContain('GH-482-KT');
    expect(lu.corrections.retournee).toBe(true);
  });

  it('page lue, même moyennement : aucun quart de tour essayé', async () => {
    const appels: string[] = [];
    const lirePage: LecteurDePage = async (g, options) => { appels.push(`${options?.apercu ? 'apercu' : 'page'}${g.largeur > g.hauteur ? ' couchée' : ''}`); return options?.apercu ? page('xq', 0.3) : page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\nTotal TTC 89,00 €\n', 0.62); };
    await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels.some((a) => a.includes('couchée'))).toBe(false);
  });
  it('photo sans texte (habitacle, siège) : aucune ligne repérée, aucun quart de tour essayé', async () => {
    const appels: string[] = [];
    const lirePage: LecteurDePage = async (g, options) => {
      appels.push(`${options?.apercu ? 'apercu' : 'page'}${g.largeur > g.hauteur ? ' couchée' : ''}`);
      return { ...page('', 0), lignesVues: 0 };
    };
    await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels.some((a) => a.includes('couchée'))).toBe(false);
  });

  it('page couchée : des lignes repérées mais illisibles à l’endroit, le quart de tour est essayé', async () => {
    const appels: string[] = [];
    const lirePage: LecteurDePage = async (g, options) => {
      const couchee = g.largeur > g.hauteur;
      appels.push(`${options?.apercu ? 'apercu' : 'page'}${couchee ? ' couchée' : ''}`);
      if (!couchee) return { ...page('5', 0.05), lignesVues: 34 };
      return page('FACTURE du 10/09/2026\nImmatriculation GH-482-KT\nTotal TTC 89,00 €\n', 0.93);
    };
    const lu = await lirePhoto(photo, jamais as never, { redressee: true, lirePage });
    expect(appels).toContain('page couchée');
    expect(lu.texte).toContain('GH-482-KT');
  });
});
