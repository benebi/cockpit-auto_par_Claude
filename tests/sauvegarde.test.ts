import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

const horloge = () => new Date('2026-11-12T10:00:00Z');

describe('sauvegarde complète et restauration', () => {
  const dossiers: string[] = [];
  const nouveau = () => {
    const d = mkdtempSync(join(tmpdir(), 'cockpit-sauvegarde-'));
    dossiers.push(d);
    return new Application(d, horloge);
  };
  let source: Application;
  let zip: Uint8Array;
  beforeAll(() => {
    source = nouveau();
    chargerDemo(source);
    zip = source.sauvegarde();
  });
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

  it('restaure à l’identique dans un espace vide : même garage, mêmes documents, mêmes originaux', async () => {
    const cible = nouveau();
    const r = await cible.restaurer(zip);
    expect(r.nbEntrees).toBe(source.journal.toutes().length);
    expect(r.nbFichiers).toBe(source.coffre.noms().length);
    expect(cible.garage()).toEqual(source.garage());
    const v = source.vehicules()[0]!;
    expect(cible.dossier(v.id)).toEqual(source.dossier(v.id));
    expect(cible.exportZip(v.id, 'complet').length).toBeGreaterThan(0);
    // Persistant : relu après réouverture.
    cible.fermer();
    expect(new Application(cible.racine, horloge).vehicules()).toEqual(source.vehicules());
  });

  it('refuse un espace qui contient déjà des données', async () => {
    await expect(source.restaurer(zip)).rejects.toThrow(/espace vide/);
  });

  it('refuse une sauvegarde altérée sans rien écrire', async () => {
    const contenu = unzipSync(zip);
    const nom = Object.keys(contenu).find((k) => k.startsWith('coffre/'))!;
    contenu[nom] = strToU8('falsifié');
    const cible = nouveau();
    await expect(cible.restaurer(zipSync(contenu))).rejects.toThrow(/altérée/);
    expect(cible.estVide()).toBe(true);
    expect(cible.coffre.noms()).toEqual([]);
  });

  it('refuse un export de véhicule, un chemin dangereux ou un fichier qui n’est pas un ZIP', async () => {
    const v = source.vehicules()[0]!;
    await expect(nouveau().restaurer(source.exportZip(v.id, 'complet'))).rejects.toThrow(/inattendu|sauvegarde complète/);
    await expect(nouveau().restaurer(strToU8('pas un zip'))).rejects.toThrow(/ZIP/);
    const contenu = unzipSync(zip);
    contenu['../evasion.txt'] = strToU8('x');
    await expect(nouveau().restaurer(zipSync(contenu))).rejects.toThrow(/inattendu/);
  });

  it('une sauvegarde faite après un effacement ne contient plus le document effacé', () => {
    const app = nouveau();
    chargerDemo(app);
    const zoe = app.vehicules().find((v) => v.plaque === 'GK-552-ZE')!;
    app.supprimerVehicule(zoe.id);
    const texte = Object.values(unzipSync(app.sauvegarde())).map((b) => Buffer.from(b).toString('latin1')).join('');
    expect(texte).not.toContain('VF1AG000565432198');
    expect(texte).toContain('VF3LBYHZ8KS512345');
  });
});
