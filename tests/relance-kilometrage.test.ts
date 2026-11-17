import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

/** Le kilométrage n'est redemandé que s'il change une réponse : échéance en kilomètres proche, ou relevé vraiment ancien. */
describe('relance du kilométrage', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-relance-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));
  let maintenant = new Date('2026-11-12T10:00:00Z');
  const app = new Application(dossier, () => maintenant);
  chargerDemo(app);
  const id = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!.id;
  const relance = () => {
    const d = app.tableauDeBord(id);
    return [d.prioritaire, ...d.suivantes, ...d.autres].some((a) => a?.id === 'kilometrage');
  };

  it('relevé de 51 jours, aucune échéance en kilomètres proche : on ne demande rien', () => {
    maintenant = new Date('2026-12-12T10:00:00Z'); // dernier relevé de la démo : 22/10/2026
    app.definirIntervalle(id, 'vidange', '12', '20000'); // à 64 km par jour, 15 000 km tomberaient dans moins d’un mois : « à prévoir », à juste titre
    expect(app.tableauDeBord(id).kilometrage.dernier!.ageJours).toBe(51);
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).toBe('ok');
    expect(relance()).toBe(false);
  });

  it('même relevé, mais la vidange approche en kilomètres : le relevé devient utile', () => {
    app.definirIntervalle(id, 'vidange', '12', '10000'); // dernière vidange à 86 120 km : prochaine vers 96 100 km
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).not.toBe('ok');
    expect(relance()).toBe(true);
    app.definirIntervalle(id, 'vidange', '12', '30000');
    expect(relance()).toBe(false);
  });

  it('au-delà de trois mois sans relevé, on le redemande', () => {
    maintenant = new Date('2027-02-01T10:00:00Z');
    expect(app.tableauDeBord(id).kilometrage.dernier!.ageJours).toBeGreaterThan(90);
    expect(relance()).toBe(true);
  });
});
