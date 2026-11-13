import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avecExtension, echellePdf, formatDe } from '../web/src/formats.js';
import { estTelechargement, nomDuFichier } from '../web/src/formats.js';

const lire = (f: string) => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');

describe('import : format lu au nom ou au type', () => {
  it('reconnaît les fichiers sans extension (Android) et les photos HEIC (iPhone)', () => {
    expect(formatDe({ name: 'image:1000012345', type: 'image/jpeg' })).toBe('image');
    expect(formatDe({ name: 'scan', type: 'application/pdf' })).toBe('pdf');
    expect(formatDe({ name: 'IMG_0042.HEIC', type: '' })).toBe('heic');
    expect(formatDe({ name: 'photo', type: 'image/heif' })).toBe('heic');
    expect(formatDe({ name: 'releve', type: 'text/comma-separated-values' })).toBe('texte');
    expect(formatDe({ name: 'facture.PDF', type: 'application/octet-stream' })).toBe('pdf');
    expect(formatDe({ name: 'video.mp4', type: 'video/mp4' })).toBeNull();
    expect(formatDe({ name: 'archive', type: '' })).toBeNull();
  });

  it('donne une extension conforme au type, sans caractère interdit', () => {
    expect(avecExtension(new File(['x'], 'image:1000012345', { type: 'image/jpeg' })).name).toBe('image-1000012345.jpg');
    expect(avecExtension(new File(['x'], '', { type: 'application/pdf' })).name).toBe('document.pdf');
    const f = new File(['x'], 'carte.png', { type: 'image/png' });
    expect(avecExtension(f)).toBe(f);
  });

  it('borne le rendu des pages PDF à 16 millions de pixels (limite des canvas de Safari)', () => {
    expect(echellePdf(595, 842)).toBe(2);
    const e = echellePdf(2000, 3000);
    expect(2000 * e * 3000 * e).toBeLessThanOrEqual(16_000_001);
  });

  it('utilise pdf.js « legacy », compatible iOS 16 et 17.0 à 17.3', () => {
    const pdf = readFileSync(new URL('../web/src/pdf.ts', import.meta.url), 'utf8');
    expect(pdf).toContain('pdfjs-dist/legacy/build/pdf.mjs');
    expect(pdf).toContain('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    for (const f of ['importation.ts', 'local/lecteur.ts']) expect(lire(`src/${f}`)).not.toMatch(/import\('pdfjs-dist'\)|pdfjs-dist\/build\//);
  });
});

describe('téléchargements préparés dans la page', () => {
  it('reconnaît les liens de fichiers et leur nom', () => {
    expect(estTelechargement('/api/sauvegarde')).toBe(true);
    expect(estTelechargement('/api/instantanes/2026-11-12.zip')).toBe(true);
    expect(estTelechargement('/api/vehicules/v1/export')).toBe(true);
    expect(estTelechargement('/api/agenda.ics')).toBe(true);
    expect(estTelechargement('/api/vehicules/v1/agenda.ics')).toBe(true);
    expect(estTelechargement('/api/coffre/abc.jpg')).toBe(false); // image affichée, pas un téléchargement
    expect(estTelechargement('/api/vehicules/v1/carnet.html')).toBe(false);
    expect(estTelechargement('/api/vehicules/v1/export', true)).toBe(true);
    expect(nomDuFichier('attachment; filename="cockpit-sauvegarde-2026-11-12.zip"', '/api/sauvegarde')).toBe('cockpit-sauvegarde-2026-11-12.zip');
    expect(nomDuFichier(null, '/api/agenda.ics')).toBe('agenda.ics');
  });
});

describe('page et service worker', () => {
  it('viewport : zones de sécurité et clavier pris en compte, zoom laissé libre', () => {
    const v = /<meta name="viewport" content="([^"]+)"/.exec(lire('index.html'))![1]!;
    expect(v).toContain('viewport-fit=cover');
    expect(v).toContain('interactive-widget=resizes-content');
    expect(v).not.toMatch(/maximum-scale|user-scalable/);
  });

  it('précache versionné, jamais de HTML gardé à la place d’un script, nouvelle version activée à la demande', () => {
    const sw = lire('public/sw.js');
    expect(sw).toContain("const VERSION = 'dev';");
    expect(sw).toContain('const PRECACHE_LOCAL = [];');
    expect(sw).toMatch(/const CACHE = LOCAL \? `cockpit-local-\$\{VERSION\}`/);
    expect(sw).toMatch(/!type\.includes\('text\/html'\)/);
    expect(sw).toContain("e.data.type === 'cockpit-activer'");
    // Le relais de l'API ne passe jamais par le cache.
    const relais = sw.slice(sw.indexOf('async function relayer'), sw.indexOf('// Clic sur une notification'));
    expect(relais).not.toMatch(/caches\./);
  });

  it('une page 404 désactive le repli monopage de l’hébergeur (pas d’index.html pour /assets/ ni /api/)', () => {
    const page = lire('public/404.html');
    expect(page).not.toMatch(/<script/i);
    expect(page).not.toMatch(/https?:\/\//);
  });
});
