import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

const dossiers: string[] = [];
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

async function depart() {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-autre-'));
  dossiers.push(dossier);
  const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
  const id = app.vehicules()[0]!.id;
  app.cockpit.confirmerVehicule(id);
  const proche = await app.importer('facture.txt', new TextEncoder().encode('GARAGE DU LAC\nFACTURE N° 30 du 10/09/2026\nImmatriculation : GH-482-KY  Kilométrage : 91 200 km\nVidange moteur 89,00\nTotal TTC : 89,00 €\n'));
  return { app, id, proche };
}

describe('plaque voisine d’une voiture connue : « C’est une autre voiture »', () => {
  it('propose un nouveau véhicule avec la plaque lue, à confirmer une fois, sans toucher à la voiture connue', async () => {
    const { app, id, proche } = await depart();
    expect(proche).toMatchObject({ vehiculeId: id, etat: 'en_attente' });
    const r = app.cockpit.autreVoiture(proche.lotId!);
    expect(r.vehiculeId).not.toBe(id);
    expect(r.lotsAnnules).toEqual([proche.lotId]);
    expect(r.vehicule).toMatchObject({ nouveau: true, confirme: false, plaque: 'GH-482-KY' });
    expect(app.vehicules().map((v) => v.plaque).sort()).toEqual(['GH-482-KT', 'GH-482-KY']);
    // Confirmé une fois : la vidange compte pour la nouvelle voiture, pas pour l'ancienne.
    app.cockpit.confirmerVehicule(r.vehiculeId!);
    expect(app.tableauDeBord(r.vehiculeId!).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).toBe('ok');
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).toBe('inconnu');
  });

  it('annulable : le nouveau véhicule disparaît et le document revient en attente sur la voiture connue', async () => {
    const { app, id, proche } = await depart();
    const r = app.cockpit.autreVoiture(proche.lotId!);
    app.cockpit.annulerLot(r.lotId!);
    for (const l of r.lotsAnnules) app.cockpit.retablirLot(l);
    expect(app.vehicules().map((v) => v.plaque)).toEqual(['GH-482-KT']);
    const lot = app.cockpit.etat().lots.get(proche.lotId!)!;
    expect(lot).toMatchObject({ etat: 'en_attente', vehiculeId: id });
    expect(lot.explication).toMatch(/diffère d'un caractère/);
  });

  it('un second appui, ou un document déjà rangé, ne crée pas de véhicule en trop', async () => {
    const { app, id, proche } = await depart();
    app.cockpit.autreVoiture(proche.lotId!);
    expect(() => app.cockpit.autreVoiture(proche.lotId!)).toThrow(/n'attend plus ce choix/);
    expect(app.vehicules().map((v) => v.plaque).sort()).toEqual(['GH-482-KT', 'GH-482-KY']);
    const { app: autre, id: connu, proche: p2 } = await depart();
    autre.cockpit.rattacherLot(p2.lotId!, connu);
    expect(() => autre.cockpit.autreVoiture(p2.lotId!)).toThrow(/n'attend plus ce choix/);
    expect(autre.vehicules()).toHaveLength(1);
    expect(id).toBeTruthy();
  });

  it('le document montre ensuite le nouveau rangement, pas le lot annulé, et chaque valeur une seule fois', async () => {
    const { app, proche } = await depart();
    const r = app.cockpit.autreVoiture(proche.lotId!);
    const vue = app.document(proche.documentId)!;
    expect(vue.lot).toMatchObject({ id: r.lotId, vehiculeId: r.vehiculeId });
    expect(vue.assertions.filter((a) => a.predicat === 'odometre.releve')).toHaveLength(1);
  });
});
