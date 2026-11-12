import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe('recherche', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-recherche-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('trouve un véhicule par sa plaque, avec ou sans tirets', () => {
    expect(app.rechercher('FN318QR')[0]).toMatchObject({ type: 'vehicule', titre: 'PEUGEOT 308 · FN-318-QR' });
    expect(app.rechercher('fn-318')[0]?.type).toBe('vehicule');
  });

  it('ignore les accents et la casse, et exige tous les mots', () => {
    const r = app.rechercher('308 REVISION');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.detail.includes('FN-318-QR') || x.titre.includes('FN-318-QR'))).toBe(true);
    expect(app.rechercher('zoe distribution')).toEqual([]);
  });

  it('relie chaque information à sa preuve', () => {
    const info = app.rechercher('distribution').find((x) => x.type === 'information')!;
    expect(info.documentId).toBeTruthy();
    expect(app.document(info.documentId!)?.assertions.some((a) => a.id === info.assertionId)).toBe(true);
  });

  it("ne renvoie ni nom du titulaire, ni numéro de contrat, ni VIN complet", () => {
    const tout = JSON.stringify([...app.rechercher('proprietaire'), ...app.rechercher('contrat'), ...app.rechercher('VIN'), ...app.rechercher('carte grise')]);
    expect(tout).not.toContain('PROPRIETAIRE EXEMPLE');
    expect(tout).not.toContain('4471');
    expect(tout).not.toContain('VF3LBYHZ8KS512345');
  });

  it("oublie un document effacé et un véhicule supprimé", () => {
    const zoe = app.vehicules().find((v) => v.plaque === 'GK-552-ZE')!;
    expect(app.rechercher('zoe').length).toBeGreaterThan(0);
    app.supprimerVehicule(zoe.id);
    expect(app.rechercher('zoe')).toEqual([]);
    expect(app.rechercher('GK-552-ZE')).toEqual([]);
  });
});
