import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { lireDateSaisie, lireKmSaisi } from '../src/app/application.js';

/** Créer sa voiture sans aucun document : marque et modèle suffisent, rien d'autre n'est supposé. */
describe('voiture décrite à la main', () => {
  const dossiers: string[] = [];
  let app: Application;
  beforeEach(() => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-main-'));
    dossiers.push(dossier);
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  });
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

  it('marque et modèle suffisent : la voiture est créée, confirmée, et l’essentiel pose ses quatre questions', () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio' });
    const v = app.vehicules().find((x) => x.id === r.vehiculeId)!;
    expect(v).toMatchObject({ marque: 'RENAULT', modele: 'CLIO', confirme: true, plaque: null, premiereImmatriculation: null });
    const e = app.tableauDeBord(r.vehiculeId).essentiel!;
    expect(e.lignes.map((l) => l.cle)).toEqual(['vidange', 'ct', 'plaquettes', 'pneus']);
    // Aucune date n'est inventée : sans date de mise en circulation, le contrôle technique reste une question.
    expect(e.lignes.every((l) => l.statut === 'inconnu')).toBe(true);
    expect(app.tableauDeBord(r.vehiculeId).echeances).toEqual([]);
  });

  it('avec la date de mise en circulation, le contrôle technique est calculé ; avec le compteur, il est connu', () => {
    const r = app.creerVehicule({ marque: 'peugeot', modele: '208', plaque: 'gh 482 kt', km: '85 000 km', energie: 'ES', miseEnCirculation: '15/03/2024' });
    const v = app.vehicules().find((x) => x.id === r.vehiculeId)!;
    expect(v).toMatchObject({ plaque: 'GH-482-KT', energie: 'ES', premiereImmatriculation: '2024-03-15' });
    const tb = app.tableauDeBord(r.vehiculeId);
    expect(tb.essentiel!.lignes.find((l) => l.cle === 'ct')).toMatchObject({ statut: 'ok' });
    expect(tb.essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).toMatch(/14 mars 2028/);
    expect(JSON.stringify(tb)).toContain('85000');
  });

  it('une voiture électrique n’a pas de question sur la vidange', () => {
    const r = app.creerVehicule({ marque: 'Tesla', modele: 'Model 3', energie: 'EL' });
    expect(app.tableauDeBord(r.vehiculeId).essentiel!.lignes.map((l) => l.cle)).not.toContain('vidange');
  });

  it('annuler la création retire la voiture', () => {
    const r = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero' });
    app.cockpit.annulerLot(r.lotId);
    expect(app.vehicules()).toEqual([]);
  });

  it('refuse avec une phrase claire : marque vide, plaque illisible ou déjà au garage, date future, compteur illisible', () => {
    expect(() => app.creerVehicule({ marque: ' ', modele: 'Clio' })).toThrow(/marque/);
    expect(() => app.creerVehicule({ marque: 'Renault', modele: '' })).toThrow(/modèle/);
    expect(() => app.creerVehicule({ marque: 'Renault', modele: 'Clio', plaque: '?' })).toThrow(/Plaque illisible/);
    expect(() => app.creerVehicule({ marque: 'Renault', modele: 'Clio', miseEnCirculation: '2030-01-01' })).toThrow(/mise en circulation/);
    expect(() => app.creerVehicule({ marque: 'Renault', modele: 'Clio', km: 'beaucoup' })).toThrow(/Kilométrage/);
    app.creerVehicule({ marque: 'Renault', modele: 'Clio', plaque: 'AB-123-CD' });
    expect(() => app.creerVehicule({ marque: 'Renault', modele: 'Twingo', plaque: 'ab123cd' })).toThrow(/déjà celle/);
    expect(app.vehicules()).toHaveLength(1);
  });

  it('un document photographié ensuite avec la même plaque retrouve la voiture décrite à la main', async () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio', plaque: 'GH-482-KT' });
    const facture = new TextEncoder().encode('FACTURE\nGarage du Centre\nImmatriculation : GH-482-KT\nDate : 20/03/2026\nKilométrage : 88 120 km\nVidange moteur\nTotal TTC : 89,90 €\n');
    const imp = await app.importer('facture.txt', facture);
    expect(imp.vehiculeId).toBe(r.vehiculeId);
    expect(app.vehicules()).toHaveLength(1);
  });

  const FACTURE = 'FACTURE\nGarage du Centre\nImmatriculation : GH-482-KT\nDate : 20/03/2026\nKilométrage : 88 120 km\nVidange moteur\nTotal TTC : 89,90 €\n';

  it('décrite sans plaque : un document à plaque propose un véhicule, « c’est ma voiture » le fond dans la voiture décrite', async () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio' });
    const imp = await app.importer('facture.txt', new TextEncoder().encode(FACTURE));
    // Rien n'est supposé : le document propose d'abord un véhicule à part.
    expect(imp.vehiculeId).not.toBe(r.vehiculeId);
    expect(app.vehicules()).toHaveLength(2);
    const resume = app.reconnaitreVehicule(imp.vehiculeId!, r.vehiculeId);
    expect(resume.vehicule).toMatchObject({ id: r.vehiculeId, plaque: 'GH-482-KT', marque: 'RENAULT', modele: 'CLIO', confirme: true });
    expect(app.vehicules()).toHaveLength(1);
    // La vidange de la facture compte maintenant pour la voiture décrite à la main.
    const vidange = app.tableauDeBord(r.vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!;
    expect(vidange.statut).not.toBe('inconnu');
    // Le document suivant, à la même plaque, la retrouve tout seul.
    const suivant = await app.importer('autre.txt', new TextEncoder().encode(FACTURE.replace('20/03/2026', '21/09/2026').replace('88 120', '95 300')));
    expect(suivant.vehiculeId).toBe(r.vehiculeId);
  });

  it('« c’est ma voiture » est refusé pour une voiture qui a déjà une plaque, et rien ne change', async () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio', plaque: 'AB-123-CD' });
    const imp = await app.importer('facture.txt', new TextEncoder().encode(FACTURE));
    expect(() => app.reconnaitreVehicule(imp.vehiculeId!, r.vehiculeId)).toThrow(/déjà une plaque/);
    expect(app.vehicules()).toHaveLength(2);
  });
});

describe('dates et kilométrages tapés à la main', () => {
  it('lit les formats de date courants et refuse les dates impossibles', () => {
    expect(lireDateSaisie('2019-03-15')).toBe('2019-03-15');
    expect(lireDateSaisie('15/03/2019')).toBe('2019-03-15');
    expect(lireDateSaisie('15.3.2019')).toBe('2019-03-15');
    expect(lireDateSaisie('5-3-19')).toBe('2019-03-05');
    expect(lireDateSaisie('15 03 2019')).toBe('2019-03-15');
    expect(lireDateSaisie('15/03/98')).toBe('1998-03-15');
    expect(lireDateSaisie('')).toBeNull();
    expect(lireDateSaisie('31/02/2019')).toBe(false);
    expect(lireDateSaisie('mars 2019')).toBe(false);
  });
  it('lit les kilométrages comme on les écrit', () => {
    for (const t of ['85000', '85 000', '85.000', '85 000 km', '85 000', '85000kms', '85k', '85 k']) expect(lireKmSaisi(t), t).toBe(85000);
    expect(lireKmSaisi('')).toBeNull();
    expect(lireKmSaisi('85,5')).toBe(false);
    expect(lireKmSaisi('beaucoup')).toBe(false);
  });
});
