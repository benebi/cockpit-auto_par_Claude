import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe("carnet d'entretien imprimable", () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-carnet-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  const p308 = () => app.vehicules().find((v) => v.plaque === 'FN-318-QR')!;

  it('reprend les factures, les contrôles et les échéances, dans l’ordre chronologique', () => {
    const html = app.carnet(p308().id);
    expect(html).toContain("Carnet d'entretien");
    expect(html).toContain('15/03/2024');
    expect(html.indexOf('15/03/2024')).toBeLessThan(html.indexOf('20/05/2026'));
    expect(html).toContain('Défavorable (contre-visite)');
    expect(html).toContain('Prochain contrôle technique');
    expect(html).toMatch(/1\s109,30\s€/);
    expect(html).toContain("Recommandé par l'atelier");
  });

  it("n'expose ni VIN complet, ni titulaire, ni script, ni ressource externe", () => {
    const html = app.carnet(p308().id);
    expect(html).not.toMatch(/VF3[A-Z0-9]{14}/);
    expect(html).toContain('VF3••••');
    expect(html).not.toMatch(/<script|src=|href=|https?:\/\//i);
    expect(html).not.toMatch(/Titulaire/);
  });

  it('dit qu’un montant facturé ne prouve pas le paiement et que le constructeur fait foi', () => {
    const html = app.carnet(p308().id);
    expect(html).toMatch(/n'indique pas que la facture a été payée/);
    expect(html).toMatch(/carnet du constructeur, qui fait foi/);
  });

  it('refuse un véhicule inconnu', () => {
    expect(() => app.carnet('inconnu')).toThrow(/Véhicule inconnu/);
  });
});
