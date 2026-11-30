import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { chiffrerSauvegarde } from '../src/chiffrement.js';
import { phraseVerifiee, relireSauvegarde } from '../web/src/relireSauvegarde.js';

describe('Sauvegarde relue juste après sa création', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-relue-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));
  const app = new Application(dossier, () => new Date('2026-11-30T10:00:00Z'));
  chargerDemo(app);
  const zip = app.sauvegarde();

  it('dit combien de voitures et de documents elle contient', async () => {
    const v = await relireSauvegarde(zip);
    expect(v.voitures).toBe(app.vehicules().length);
    // Comme la liste « Documents » de chaque voiture.
    expect(v.documents).toBe(app.vehicules().reduce((n, x) => n + app.dossier(x.id).length, 0));
    expect(v.documents).toBeGreaterThan(0);
    expect(phraseVerifiee(v)).toMatch(/^Sauvegarde vérifiée : \d+ voitures?, \d+ documents?\.$/);
  });

  it('une sauvegarde protégée se relit avec son mot de passe, et pas sans', async () => {
    const chiffree = await chiffrerSauvegarde(zip, 'cheval-batterie-agrafe');
    expect(await relireSauvegarde(chiffree, 'cheval-batterie-agrafe')).toEqual(await relireSauvegarde(zip));
    await expect(relireSauvegarde(chiffree, 'autre-mot-de-passe')).rejects.toThrow();
  });

  it('une sauvegarde abîmée est signalée', async () => {
    const contenu = unzipSync(zip);
    const nom = Object.keys(contenu).find((k) => k.startsWith('coffre/'))!;
    contenu[nom] = strToU8('abîmé');
    await expect(relireSauvegarde(zipSync(contenu))).rejects.toThrow();
  });

  it('accorde au singulier', () => {
    expect(phraseVerifiee({ voitures: 1, documents: 0 })).toBe('Sauvegarde vérifiée : 1 voiture, 0 document.');
  });
});
