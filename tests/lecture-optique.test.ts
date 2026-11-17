import { describe, expect, it } from 'vitest';
import { effacerFilets, type Gris } from '../src/extraction/pretraitement.js';
import { fusionnerLectures, type PageOcr } from '../src/extraction/ocrCommun.js';

/** Page blanche de 600 × 400 où l'on dessine des rectangles noirs. */
function page(rects: [number, number, number, number][]): Gris {
  const g: Gris = { largeur: 600, hauteur: 400, px: new Uint8Array(600 * 400).fill(255) };
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g.px[y * 600 + x] = 0;
  return g;
}
const noir = (g: Gris, x: number, y: number) => g.px[y * g.largeur + x]! < 128;

describe('effacement des filets', () => {
  it('efface un souligné et une ligne de tableau, garde le texte et un bandeau épais', () => {
    const lettres: [number, number, number, number][] = [[50, 100, 54, 130], [60, 100, 64, 130], [70, 100, 74, 130]];
    const g = page([[20, 140, 580, 142], [300, 0, 302, 400], [0, 300, 600, 360], ...lettres]);
    const e = effacerFilets(g);
    expect(noir(e, 200, 141)).toBe(false); // souligné
    expect(noir(e, 301, 200)).toBe(false); // colonne de tableau
    expect(noir(e, 52, 115)).toBe(true); // lettre
    expect(noir(e, 100, 330)).toBe(true); // bandeau noir
    expect(noir(g, 200, 141)).toBe(true); // l'image d'origine n'est pas touchée
  });

  it('efface le cadre d’une case, pas ce qui est écrit dedans', () => {
    const g = page([[100, 100, 220, 102], [100, 128, 220, 130], [100, 100, 102, 130], [218, 100, 220, 130], [120, 108, 124, 122], [140, 108, 144, 122]]);
    const e = effacerFilets(g);
    expect(noir(e, 101, 115)).toBe(false);
    expect(noir(e, 219, 115)).toBe(false);
    expect(noir(e, 160, 101)).toBe(false);
    expect(noir(e, 122, 115)).toBe(true);
  });

  it('ne coupe pas la barre d’une ligne de lettres floues qui se touchent', () => {
    // Barre horizontale continue avec des jambages au-dessus et au-dessous (« E-H » flous).
    const jambages: [number, number, number, number][] = [];
    for (let x = 50; x < 400; x += 12) jambages.push([x, 90, x + 5, 120]);
    const e = effacerFilets(page([[50, 104, 400, 107], ...jambages]));
    expect(noir(e, 58, 105)).toBe(true);
  });
});

describe('fusion de deux lectures', () => {
  const lecture = (texte: string): PageOcr => ({ texte, mots: [], confiance: 0.9, largeur: 1, hauteur: 1 });

  it('ajoute les lignes que la lecture principale a perdues, sans doublon', () => {
    const f = fusionnerLectures(lecture('Date du contrôle : 21/04/2025\nRésultat : Favorable\n'),
      lecture('PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du controle : 21/04/2025\nN° d\'immatriculation : EL-568-DR\n'));
    expect(f.texte).toContain('PROCÈS-VERBAL');
    expect(f.texte).toContain('EL-568-DR');
    expect(f.texte.match(/21\/04\/2025/g)).toHaveLength(1);
  });

  it('replace les cadres des mots ajoutés sur le nouveau texte', () => {
    const autre: PageOcr = { texte: 'connu\nPlaque AB-123-CD\n', mots: [{ debut: 6, fin: 12, x0: 1, y0: 2, x1: 3, y1: 4 }], confiance: 0.8, largeur: 1, hauteur: 1 };
    const f = fusionnerLectures(lecture('connu'), autre);
    const m = f.mots[0]!;
    expect(f.texte.slice(m.debut, m.fin)).toBe('Plaque');
  });
});

describe('photo prise dans le noir', () => {
  it('éclaircit une page sombre, laisse intacte une page claire', async () => {
    const { eclaircir } = await import('../src/extraction/lectureOptique.js');
    const l = 60, h = 40;
    // Papier à 30, texte à 10 : tout tient sous 50.
    const sombre = { largeur: l, hauteur: h, px: Uint8Array.from({ length: l * h }, (_, i) => ((i % l) % 12 < 2 ? 10 : 30)) };
    const e = eclaircir(sombre);
    expect(e).not.toBe(sombre);
    expect(Math.max(...e.px)).toBeGreaterThan(200);
    // Le texte reste plus sombre que le papier.
    expect(e.px[20 * l + 0]!).toBeLessThan(e.px[20 * l + 6]!);
    const claire = { largeur: l, hauteur: h, px: Uint8Array.from({ length: l * h }, (_, i) => ((i % l) % 12 < 2 ? 30 : 200)) };
    expect(eclaircir(claire)).toBe(claire);
  });

  it('les coins blancs ajoutés en redressant la photo ne la font pas passer pour claire', async () => {
    const { eclaircir } = await import('../src/extraction/lectureOptique.js');
    const l = 60, h = 40;
    // Un tiers de la photo en blanc pur (coins du redressement), le reste : papier à 30, texte à 10.
    const tournee = { largeur: l, hauteur: h, px: Uint8Array.from({ length: l * h }, (_, i) => (i % l < 20 ? 255 : (i % l) % 12 < 2 ? 10 : 30)) };
    const e = eclaircir(tournee);
    expect(e).not.toBe(tournee);
    expect(e.px[20 * l + 30]!).toBeGreaterThan(150);
  });

  it('une capture d’écran sur fond blanc pur, au texte net, reste telle quelle', async () => {
    const { eclaircir } = await import('../src/extraction/lectureOptique.js');
    const l = 60, h = 40;
    // Fond blanc pur, texte noir bordé d'un gris à 40 : sans le blanc, tout tiendrait sous 50.
    const capture = { largeur: l, hauteur: h, px: Uint8Array.from({ length: l * h }, (_, i) => ((i % l) % 12 < 2 ? 0 : (i % l) % 12 === 2 ? 40 : 255)) };
    expect(eclaircir(capture)).toBe(capture);
  });

  it('une page noire et bruitée, droite, n’est pas tournée de travers en la redressant', async () => {
    const { redresserPhoto } = await import('../src/extraction/pretraitement.js');
    const l = 600, h = 800;
    const pixels = new Uint8Array(l * h * 4);
    let graine = 7;
    const hasard = () => { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff; };
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
      // Lignes de texte horizontales (traits sombres d'une ligne sur deux), papier à 32, bruit du capteur de ± 14.
      const texte = y % 40 > 24 && y % 40 < 34 && x > 60 && x < 540 && (x % 9) < 4;
      const v = Math.max(0, Math.min(255, (texte ? 12 : 32) + (hasard() - 0.5) * 28));
      const i = (y * l + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = v; pixels[i + 3] = 255;
    }
    const r = redresserPhoto({ largeur: l, hauteur: h, pixels });
    expect(Math.abs(r.angle)).toBeLessThanOrEqual(5);
  });
});
