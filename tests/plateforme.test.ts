import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { ecrirePng, lirePng } from '../src/plateforme/png.js';
import { DepotMemoire, extension, nomSur } from '../src/plateforme/depot.js';
import { DepotDisque } from '../src/plateforme/depotDisque.js';
import { base64url, egalConstant, sha256Hex } from '../src/plateforme/empreinte.js';

describe('plateforme portable', () => {
  it('SHA-256 identique à celui du système, pour toutes les tailles de bloc', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100_000]) {
      const b = new Uint8Array(randomBytes(n));
      expect(sha256Hex(b)).toBe(createHash('sha256').update(b).digest('hex'));
    }
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('base64url et comparaison constante', () => {
    const o = new Uint8Array(randomBytes(33));
    expect(base64url(o)).toBe(Buffer.from(o).toString('base64url'));
    expect(egalConstant('abc', 'abc')).toBe(true);
    expect(egalConstant('abc', 'abd')).toBe(false);
    expect(egalConstant('abc', 'ab')).toBe(false);
  });

  it('noms de fichiers sûrs et extensions', () => {
    expect(nomSur('a1b2.page1.png')).toBe(true);
    for (const n of ['../x', 'a/b', '.cache', '', 'a\\b', 'x..y']) expect(nomSur(n)).toBe(false);
    expect(extension('Facture.PDF')).toBe('.pdf');
    expect(extension('sans')).toBe('');
  });

  it('dépôts mémoire et disque se comportent pareil', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-depot-'));
    const vus: string[] = [];
    for (const d of [new DepotMemoire([], (n, o) => vus.push(`${n}:${o ? 'w' : 'd'}`)), new DepotDisque(dossier)]) {
      d.ecrire('b.txt', new Uint8Array([2]));
      d.ecrire('a.txt', new Uint8Array([1]));
      expect(d.noms()).toEqual(['a.txt', 'b.txt']);
      expect([...d.lire('a.txt')!]).toEqual([1]);
      d.supprimer('a.txt');
      expect(d.lire('a.txt')).toBeNull();
      expect(d.lire('../etc/passwd')).toBeNull();
      expect(() => d.ecrire('../x', new Uint8Array())).toThrow();
    }
    expect(vus).toEqual(['b.txt:w', 'a.txt:w', 'a.txt:d']);
    expect(readdirSync(dossier)).toEqual(['b.txt']);
    rmSync(dossier, { recursive: true, force: true });
  });

  it('PNG : lecture identique à pngjs (RVBA, RVB, gris, 16 bits, filtres), écriture relue par pngjs', () => {
    const l = 37, h = 23;
    const source = new PNG({ width: l, height: h });
    for (let i = 0; i < l * h * 4; i++) source.data[i] = (i * 7 + (i >> 5) * 13) & 0xff;
    for (const options of [{ colorType: 6 }, { colorType: 2 }, { colorType: 0 }, { colorType: 6, bitDepth: 16 }, { colorType: 2, filterType: 4 }]) {
      const octets = new Uint8Array(PNG.sync.write(source, options as never));
      const attendu = PNG.sync.read(Buffer.from(octets));
      const lu = lirePng(octets)!;
      expect(lu).not.toBeNull();
      expect([lu.largeur, lu.hauteur]).toEqual([l, h]);
      // En 16 bits, on garde l'octet de poids fort quand pngjs arrondit : au plus 1 d'écart.
      const ecart = Math.max(...Array.from(lu.pixels, (x, i) => Math.abs(x - attendu.data[i]!)));
      expect(ecart).toBeLessThanOrEqual((options as { bitDepth?: number }).bitDepth === 16 ? 1 : 0);
    }
    const ecrit = ecrirePng({ largeur: l, hauteur: h, pixels: new Uint8Array(source.data) });
    expect(Buffer.from(PNG.sync.read(Buffer.from(ecrit)).data).equals(source.data)).toBe(true);
    expect(lirePng(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe('noyau portable', () => {
  it("l'application commune se construit pour le navigateur, sans aucun module propre à Node", async () => {
    const { build } = await import('esbuild');
    const r = await build({ entryPoints: ['src/app/application.ts', 'src/app/demo.ts', 'src/app/routeur.ts'], bundle: true, platform: 'browser', format: 'esm', write: false, outdir: 'x', logLevel: 'silent' });
    expect(r.errors).toEqual([]);
    expect(r.outputFiles.length).toBe(3);
  }, 30_000);
});
