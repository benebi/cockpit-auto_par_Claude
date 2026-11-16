import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PUBLIC = new URL('../web/public/', import.meta.url);
const lire = (f: string) => readFileSync(new URL(f, PUBLIC), 'utf8');

describe('application installable', () => {
  it('le manifeste est valide et ses icônes existent', () => {
    const m = JSON.parse(lire('manifest.webmanifest')) as { start_url: string; display: string; icons: { src: string; sizes: string; purpose?: string }[]; shortcuts: { url: string }[] };
    expect(m.display).toBe('standalone');
    expect(m.icons.some((i) => i.sizes === '192x192')).toBe(true);
    expect(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
    for (const i of m.icons) expect(existsSync(new URL(i.src.slice(1), PUBLIC))).toBe(true);
    for (const s of m.shortcuts) expect(s.url).toMatch(/^\/#\//);
  });

  it("le service worker ne met jamais l'API ni les pages partagées en cache", () => {
    const sw = lire('sw.js');
    // La règle d'exclusion de l'API et des pages partagées précède toute mise en cache.
    const exclusion = sw.indexOf("if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/partage/')) return;");
    expect(exclusion).toBeGreaterThan(0);
    expect(exclusion).toBeLessThan(sw.indexOf('caches.open(CACHE).then((c) => c.put'));
    expect(sw).not.toMatch(/\/api\/.*put/);
  });

  it("version téléphone : l'API est relayée au moteur de la page, sa réponse n'est jamais mise en cache", () => {
    const sw = lire('sw.js');
    const relais = sw.indexOf("if (LOCAL && url.pathname.startsWith('/api/')) {");
    expect(relais).toBeGreaterThan(0);
    expect(relais).toBeLessThan(sw.indexOf('caches.open(CACHE).then((c) => c.put'));
    const fonction = sw.slice(sw.indexOf('async function relayer'), sw.indexOf('// Clic sur une notification'));
    expect(fonction).not.toMatch(/caches/);
    expect(fonction).toContain("h.set('Cache-Control', 'no-store')");
  });

  it('version téléphone : le moteur OCR et le modèle sont servis avec l’application, sans CDN', () => {
    const lecteur = readFileSync(new URL('../web/src/local/lecteur.ts', import.meta.url), 'utf8');
    expect(lecteur).toMatch(/workerPath: '\/ocr\//);
    expect(lecteur).toMatch(/corePath: [^\n]*'\/ocr\//);
    expect(lecteur).toMatch(/langPath: '\/ocr\//);
    expect(lecteur).not.toMatch(/https?:\/\//);
  });

  it('la page hors ligne ne charge aucun script ni ressource externe', () => {
    const html = lire('hors-ligne.html');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/https?:\/\//);
  });
});

describe('lecture sur plusieurs cœurs', () => {
  it('la page est isolée (COOP/COEP) pour que le moteur OCR puisse calculer sur plusieurs fils', () => {
    const h = readFileSync('web/public/_headers', 'utf8');
    expect(h).toMatch(/Cross-Origin-Opener-Policy: same-origin/);
    expect(h).toMatch(/Cross-Origin-Embedder-Policy: require-corp/);
  });

  it('plusieurs fils seulement sur une page isolée, et pas encore sur Safari', async () => {
    const { filsDeCalcul } = await import('../web/src/local/fils.js');
    const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    expect(filsDeCalcul({ isole: true, coeurs: 8, agent: android })).toBe(4);
    expect(filsDeCalcul({ isole: true, coeurs: 4, agent: android })).toBe(2);
    expect(filsDeCalcul({ isole: true, coeurs: 1, agent: android })).toBe(1);
    expect(filsDeCalcul({ isole: false, coeurs: 8, agent: android })).toBe(1);
    expect(filsDeCalcul({ isole: true, coeurs: 6, agent: iphone })).toBe(1);
  });
});

describe('détection OCR selon la mémoire', () => {
  it('1 600 px sur un Android bien doté, 1 280 sur Safari ou avec moins de 4 Go', async () => {
    const { coteDetection } = await import('../web/src/local/fils.js');
    const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    expect(coteDetection({ memoire: 8, agent: android })).toBe(1600);
    expect(coteDetection({ memoire: undefined, agent: android })).toBe(1600);
    expect(coteDetection({ memoire: 4, agent: android })).toBe(1600);
    expect(coteDetection({ memoire: 2, agent: android })).toBe(1280);
    expect(coteDetection({ memoire: 8, agent: iphone })).toBe(1280);
  });
});
