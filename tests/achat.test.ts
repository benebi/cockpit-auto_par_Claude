import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

let dossier: string;
let app: Application;
let c3: string;

beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), 'cockpit-achat-'));
  app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  chargerDemo(app);
  c3 = app.vehicules().find((v) => v.plaque === 'EX-904-TB')!.id;
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe("achat d'occasion", () => {
  it('signale un kilométrage annoncé inférieur au dernier relevé, sans l’enregistrer comme relevé', () => {
    const a = app.achat(c3);
    expect(a.usage).toBe('etude');
    expect(a.alertes[0]).toMatch(/inférieur au dernier relevé documenté/);
    expect(app.tableauDeBord(c3).kilometrage.dernier?.km).toBe(88400);
  });

  it('chiffre les travaux de devis non réalisés et le coût total', () => {
    const a = app.achat(c3);
    expect(a.travaux).toEqual([{ libelle: 'Remplacement amortisseurs avant', centimes: 42000, date: '2024-09-18' }]);
    expect(a.coutTotal).toBe(980000 + 42000);
  });

  it('formule des questions au vendeur, sans diagnostic', () => {
    const a = app.achat(c3);
    const textes = a.questions.map((q) => q.question).join('\n');
    expect(textes).toMatch(/certificat de situation administrative/);
    expect(textes).toMatch(/Amortisseurs : les recommandations/);
    expect(textes).not.toMatch(/\bsain\b|diagnostic/i);
    expect(a.avertissement).toMatch(/inspection du véhicule par un professionnel/);
  });

  it('les déclarations internes ne comptent pas comme des documents du dossier', () => {
    const trous = app.controle(c3).points.find((p) => p.id === 'trous')!;
    expect(trous.detail).not.toMatch(/12\/11\/2026/);
  });

  it('refuse une annonce vide et compare les véhicules à l’étude', () => {
    expect(() => app.annonce(c3, '', '', '')).toThrow();
    const liste = app.achats();
    expect(liste.map((x) => x.plaque)).toEqual(['EX-904-TB']);
  });

  it('« je l’ai acheté » fait entrer le véhicule dans le garage', () => {
    app.definirUsage(c3, 'possede');
    expect(app.achats()).toHaveLength(0);
    expect(app.vehicules().find((v) => v.id === c3)?.usage).toBe('possede');
  });
});
