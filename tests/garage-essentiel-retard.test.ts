import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

describe('garage : l’essentiel en retard se voit sur la carte de la voiture', () => {
  it('vidange dépassée au kilométrage estimé : la carte du garage la dit en retard, comme l’accueil', () => {
    let maintenant = new Date('2026-11-16T10:00:00Z');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-garage-retard-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Golf', energie: 'GO', km: '171000', miseEnCirculation: '2015-03-10' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', approx: true });
    app.noter('je roule environ 25000 km par an', vehiculeId);
    maintenant = new Date('2027-02-20T10:00:00Z');
    const carte = app.garage().find((v) => v.id === vehiculeId)!;
    expect(carte.enRetard).toEqual([expect.objectContaining({ libelle: 'Vidange', restant: expect.stringMatching(/^en retard d’environ 4\s\d00 km$/) })]);
  });

  it('rien en retard : la liste est vide', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-garage-ok-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '20000', miseEnCirculation: '2024-03-10' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-10-01' });
    expect(app.garage().find((v) => v.id === vehiculeId)!.enRetard.filter((l) => l.libelle === 'Vidange')).toEqual([]);
  });
});
