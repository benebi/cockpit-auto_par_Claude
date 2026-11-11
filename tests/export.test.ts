import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { exporter } from '../src/export.js';

const fixture = (nom: string) => readFileSync(new URL(`./fixtures/${nom}`, import.meta.url), 'utf8');

function preparer() {
  const c = new Cockpit(new JournalMemoire());
  const coffre = mkdtempSync(path.join(tmpdir(), 'coffre-'));
  const importer = (nom: string) => {
    const r = c.importerDocument({ nom, typeMime: 'text/plain', pages: [fixture(nom)], methode: 'texte_pdf' });
    const doc = c.etat().documents.get(r.documentId)!;
    writeFileSync(path.join(coffre, `${doc.empreinte}.txt`), fixture(nom));
    return r;
  };
  const r = importer('carte-grise.txt');
  c.confirmerVehicule(r.vehiculeId!);
  importer('facture-freins.txt');
  return { c, coffre, vehiculeId: r.vehiculeId! };
}

describe('export', () => {
  it('le dossier vendeur exclut identité, mention acquittée, VIN complet et originaux', () => {
    const { c, coffre, vehiculeId } = preparer();
    const cible = path.join(mkdtempSync(path.join(tmpdir(), 'export-')), 'vendeur');
    exporter(c.etat(), vehiculeId, coffre, cible, 'vendeur', '2026-04-01');
    const faits = readFileSync(path.join(cible, 'faits.json'), 'utf8');
    expect(faits).not.toContain('MARTIN');
    expect(faits).not.toContain('VF1RH000123456789');
    expect(faits).not.toContain('acquitt');
    expect(faits).toContain('310');
    expect(readdirSync(path.join(cible, 'originaux'))).toHaveLength(0);
  });

  it("l'export complet contient les originaux et un manifest d'empreintes vérifiable", async () => {
    const { c, coffre, vehiculeId } = preparer();
    const cible = path.join(mkdtempSync(path.join(tmpdir(), 'export-')), 'complet');
    exporter(c.etat(), vehiculeId, coffre, cible, 'complet', '2026-04-01');
    const manifest = JSON.parse(readFileSync(path.join(cible, 'manifest.json'), 'utf8')) as { fichiers: { chemin: string; sha256: string }[] };
    const { createHash } = await import('node:crypto');
    for (const f of manifest.fichiers) {
      expect(createHash('sha256').update(readFileSync(path.join(cible, f.chemin))).digest('hex')).toBe(f.sha256);
    }
    expect(manifest.fichiers.filter((f) => f.chemin.startsWith('originaux/'))).toHaveLength(2);
  });
});
