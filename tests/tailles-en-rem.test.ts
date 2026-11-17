import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/** Les tailles de texte suivent le réglage du téléphone : aucune taille de police en pixels dans les styles de l'appli. */
describe('tailles de texte', () => {
  const dossier = path.resolve(import.meta.dirname, '../web/src');
  const fichiers = [...fs.readdirSync(dossier).filter((f) => f.endsWith('.css')).map((f) => path.join(dossier, f))];
  it('aucune font-size en px dans les feuilles de style', () => {
    for (const f of fichiers) expect(fs.readFileSync(f, 'utf8').match(/font-size:[^;}]*[0-9.]px/g) ?? [], f).toEqual([]);
  });
  it('aucun fontSize numérique (pixels) dans les composants', () => {
    const tsx: string[] = [];
    const parcourir = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) parcourir(p); else if (p.endsWith('.tsx')) tsx.push(p); } };
    parcourir(dossier);
    for (const f of tsx) expect(fs.readFileSync(f, 'utf8').match(/fontSize: [0-9]/g) ?? [], f).toEqual([]);
  });
});
