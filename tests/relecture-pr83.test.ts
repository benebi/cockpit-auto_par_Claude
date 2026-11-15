import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { dateDite } from '../src/core/phraseEntretien.js';
import { extraireLangageNaturel } from '../src/extraction/langage.js';

const J = '2026-11-12';

/** Défauts trouvés à la relecture de la version « L'essentiel » : chacun a son test. */
describe('notes : rien n’est daté ni compté de travers', () => {
  it('un rendez-vous à venir ou un numéro de téléphone ne datent pas la note dans le passé', () => {
    expect(dateDite('rdv garage le 20 decembre', J)).toBeNull();
    expect(dateDite('penser à la vidange le 20 décembre', J)).toBeNull();
    expect(dateDite('tel garage 06.12.20.45.78 bruit avant', J)).toBeNull();
    // Une date récente dite sans année, ou une date complète, restent lues.
    expect(dateDite('bruit entendu le 3 novembre', J)).toBe('2026-11-03');
    expect(dateDite('plein fait le 06.12.25', J)).toBe('2025-12-06');
    expect(dateDite('vu hier', J)).toBe('2026-11-11');
  });

  it('le compteur : « 12 km » seul est un relevé, un nombre trop long n’est pas mordu par le milieu', () => {
    const km = (t: string) => extraireLangageNaturel(t, J).filter((f) => f.predicat === 'odometre.releve').map((f) => (f.valeur as { nombre: number }).nombre);
    expect(km('12 km')).toEqual([12]);
    expect(km('91 200 km')).toEqual([91200]);
    expect(km('123456789 km')).toEqual([]);
    expect(km('garage à 12 km de la maison')).toEqual([]);
  });
});

describe('voiture décrite à la main : annulation et rattachement', () => {
  const dossiers: string[] = [];
  let app: Application;
  beforeEach(() => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-relecture-'));
    dossiers.push(dossier);
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  });
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

  it('annuler la création après avoir répondu à une question retire la voiture entière, jamais une voiture sans nom', () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio' });
    app.declarerEntretien(r.vehiculeId, { type: 'vidange', date: '2026-10-01', km: '' });
    expect(app.cockpit.annulerLot(r.lotId).vehiculesRetires).toEqual([r.vehiculeId]);
    expect(app.vehicules()).toEqual([]);
  });

  it('la carte grise rattachée l’emporte sur ce qui avait été dit de mémoire (énergie, date de mise en circulation)', async () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', miseEnCirculation: '01/01/2020' });
    const imp = await app.importer('carte-grise.txt', readFileSync(new URL('./fixtures/carte-grise.txt', import.meta.url)));
    const lu = app.vehicules().find((x) => x.id === imp.vehiculeId)!;
    expect(lu.premiereImmatriculation).not.toBe('2020-01-01');
    app.reconnaitreVehicule(imp.vehiculeId!, r.vehiculeId);
    const v = app.vehicules().find((x) => x.id === r.vehiculeId)!;
    expect(v.premiereImmatriculation).toBe(lu.premiereImmatriculation);
    expect(v.energie).toBe(lu.energie);
  });

  it('« c’est ma voiture » se défait : le document repropose son véhicule, la voiture décrite retrouve ce qui avait été dit', async () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', miseEnCirculation: '01/01/2020' });
    const imp = await app.importer('carte-grise.txt', readFileSync(new URL('./fixtures/carte-grise.txt', import.meta.url)));
    app.reconnaitreVehicule(imp.vehiculeId!, r.vehiculeId);
    expect(app.vehicules()).toHaveLength(1);
    const d = app.defaireReconnaissance(r.vehiculeId);
    const [decrite, proposee] = [app.vehicules().find((x) => x.id === r.vehiculeId)!, app.vehicules().find((x) => x.id === d.vehiculeId)!];
    expect(decrite).toMatchObject({ plaque: null, energie: 'GO', premiereImmatriculation: '2020-01-01', confirme: true });
    expect(proposee).toMatchObject({ plaque: 'GH-482-KT', confirme: false });
    expect(() => app.defaireReconnaissance(r.vehiculeId)).toThrow(/Rien à annuler/);
    // Et on peut la rattacher de nouveau.
    app.reconnaitreVehicule(d.vehiculeId, r.vehiculeId);
    expect(app.vehicules()).toHaveLength(1);
  });

  it('le kilométrage ajouté à une facture qui ne le portait pas compte pour le rappel de vidange', async () => {
    await app.importer('carte-grise.txt', readFileSync(new URL('./fixtures/carte-grise.txt', import.meta.url)));
    const id = app.vehicules()[0]!.id;
    app.cockpit.confirmerVehicule(id);
    const facture = 'Garage du Centre\nFACTURE n° 2026-0031 du 20/03/2026\nImmatriculation : GH-482-KT\nVidange huile moteur et filtre à huile          89,90 €\nTotal TTC : 89,90 €\n';
    const imp = await app.importer('facture.txt', new TextEncoder().encode(facture));
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.quand).not.toMatch(/km/);
    expect(() => app.completerKilometrage(imp.documentId, 'beaucoup')).toThrow(/Kilométrage invalide/);
    app.completerKilometrage(imp.documentId, '88 120');
    // Le rappel se compte maintenant aussi en kilomètres, à partir de ceux de la facture.
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.quand).toMatch(/103[\s\u202f\u00a0]?100 km/);
    // Un chiffre qui contredit ce relevé est refusé avec une phrase claire.
    const suivante = await app.importer('facture2.txt', new TextEncoder().encode(facture.replace('20/03/2026', '20/09/2026').replace('2026-0031', '2026-0099')));
    expect(() => app.completerKilometrage(suivante.documentId, '50 000')).toThrow(/Kilométrage à vérifier/);
  });

  it('défaire un rattachement ne s’applique qu’à une voiture du garage, jamais à un véhicule seulement proposé', async () => {
    const r = app.creerVehicule({ marque: 'Renault', modele: 'Clio' });
    const imp = await app.importer('carte-grise.txt', readFileSync(new URL('./fixtures/carte-grise.txt', import.meta.url)));
    app.reconnaitreVehicule(imp.vehiculeId!, r.vehiculeId);
    const d = app.defaireReconnaissance(r.vehiculeId);
    expect(() => app.defaireReconnaissance(d.vehiculeId)).toThrow();
    expect(app.vehicules()).toHaveLength(2);
  });

  it('sur une voiture électrique, « vidange faite hier » reste une note au lieu d’être refusée', () => {
    const r = app.creerVehicule({ marque: 'Tesla', modele: 'Model 3', energie: 'EL' });
    const n = app.noter('vidange faite hier', r.vehiculeId);
    expect(n.etat).toBe('applique');
    expect(n.documentId).not.toBe('');
  });
});
