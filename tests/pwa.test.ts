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
