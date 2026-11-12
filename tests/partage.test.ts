import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe('partage minimal et révocable', () => {
  let dossier: string;
  let app: Application;
  let maintenant = new Date('2026-11-12T10:00:00Z');
  let id308: string;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-partage-'));
    app = new Application(dossier, () => maintenant);
    chargerDemo(app);
    id308 = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!.id;
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  const jeton = (lien: string) => lien.replace('/partage/', '');

  it('ne montre que les sections choisies, jamais le VIN', () => {
    const p = app.creerPartage(id308, ['controles'], 7, 'acheteur');
    const html = app.pagePartage(jeton(p.lien))!;
    expect(html).toContain('Contrôles techniques');
    expect(html).not.toContain('Interventions');
    expect(html).not.toContain('Kilométrages relevés');
    expect(html).not.toContain('FN-318-QR');
    expect(html).not.toMatch(/VF3/);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('acheteur'); // le libellé reste privé

    const complet = app.pagePartage(jeton(app.creerPartage(id308, ['entretien', 'kilometrage', 'plaque'], 30, '').lien))!;
    expect(complet).toContain('Interventions');
    expect(complet).toContain('FN-318-QR');
    expect(complet).not.toContain('€'); // montants non cochés
  });

  it('compte les consultations sans rien noter du visiteur', () => {
    const p = app.creerPartage(id308, ['entretien'], 7, '');
    app.pagePartage(jeton(p.lien));
    app.pagePartage(jeton(p.lien));
    const l = app.listePartages(id308).partages.find((x) => x.id === p.id)!;
    expect(l.consultations).toBe(2);
    expect(l.derniereConsultation).toBe(maintenant.toISOString());
    expect(Object.keys(JSON.parse(readFileSync(join(dossier, 'partages.json'), 'utf8'))[0]).sort()).toEqual(
      ['consultations', 'creeLe', 'derniereConsultation', 'expireLe', 'id', 'jeton', 'libelle', 'revoqueLe', 'sections', 'vehiculeId'],
    );
  });

  it("coupe l'accès immédiatement, et expire de lui-même", () => {
    const p = app.creerPartage(id308, ['entretien'], 1, '');
    expect(app.pagePartage(jeton(p.lien))).not.toBeNull();
    app.revoquerPartage(p.id);
    expect(app.pagePartage(jeton(p.lien))).toBeNull();
    expect(app.listePartages(id308).partages.find((x) => x.id === p.id)!.etat).toBe('revoque');

    const q = app.creerPartage(id308, ['entretien'], 1, '');
    maintenant = new Date('2026-11-13T10:00:01Z');
    expect(app.pagePartage(jeton(q.lien))).toBeNull();
    expect(app.listePartages(id308).partages.find((x) => x.id === q.id)!.etat).toBe('expire');
    maintenant = new Date('2026-11-12T10:00:00Z');
  });

  it('refuse un jeton inconnu ou malformé, une section ou une durée non prévue', () => {
    expect(app.pagePartage('inconnu')).toBeNull();
    expect(app.pagePartage('A'.repeat(32))).toBeNull();
    expect(app.pagePartage('../../journal.db')).toBeNull();
    expect(() => app.creerPartage(id308, ['vin'], 7, '')).toThrow(/au moins une section/);
    expect(() => app.creerPartage(id308, ['entretien'], 365, '')).toThrow(/Durée/);
  });

  it('efface les partages avec le véhicule', () => {
    const autre = app.vehicules().find((v) => v.id !== id308)!.id;
    const p = app.creerPartage(autre, ['entretien'], 30, '');
    app.supprimerVehicule(autre);
    expect(app.pagePartage(jeton(p.lien))).toBeNull();
    expect(readFileSync(join(dossier, 'partages.json'), 'utf8')).not.toContain(autre);
  });
});
