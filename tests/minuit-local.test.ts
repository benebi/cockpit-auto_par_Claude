import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/** Trouvé par la suite téléphone le 17/11 à minuit passé en France (23 h en UTC) : « Finalement, je ne sais pas » restait sans effet. */
describe('après minuit, heure du téléphone', () => {
  const dossiers: string[] = [];
  const tz = process.env.TZ;
  afterAll(() => { dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })); if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; });

  it('une réponse à peu près donnée à 0 h 10 se retire par « je ne sais pas » le même soir', () => {
    process.env.TZ = 'Europe/Paris';
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-minuit-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-17T23:10:00Z'));
    const id = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'ES' }).vehiculeId;
    app.declarerEntretien(id, { type: 'vidange', date: '2025-11-18', approx: true, remplace: true, km: '' });
    app.declarerEntretien(id, { type: 'vidange-inconnu', remplace: true });
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.quand).toBe('Au prochain passage au garage');
  });
});
