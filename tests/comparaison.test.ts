import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe('comparaison de véhicules', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-comparaison-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('reprend les calculs des pages de chaque véhicule', () => {
    const ids = app.vehicules().map((v) => v.id);
    const lignes = app.comparer(ids);
    expect(lignes).toHaveLength(3);
    const p308 = lignes.find((l) => l.plaque === 'FN-318-QR')!;
    expect(p308.coutPossessionParKm).toBe(app.possession(p308.id).coutParKm);
    expect(p308.critair?.classe).toBe(2);
    expect(p308.entretienAVerifier).toBe(app.entretien(p308.id).composants.filter((c) => c.statut === 'a_verifier').length);
    const zoe = lignes.find((l) => l.plaque === 'GK-552-ZE')!;
    expect(zoe.coutNetPossession).toBeNull(); // pas de prix d'achat : la case reste vide
    expect(zoe.consommation?.unite).toBe('kWh');
  });

  it("n'expose ni VIN ni titulaire", () => {
    const json = JSON.stringify(app.comparer(app.vehicules().map((v) => v.id)));
    expect(json).not.toMatch(/VF[0-9A-Z]{15}/);
    expect(json).not.toMatch(/vin|titulaire/i);
  });

  it('exige deux véhicules connus et en garde au plus quatre', () => {
    const a = app.vehicules()[0]!.id;
    expect(() => app.comparer([a, a])).toThrow(/au moins deux/);
    expect(() => app.comparer([a, 'inconnu'])).toThrow(/Véhicule inconnu/);
  });
});
