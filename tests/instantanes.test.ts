import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NB_INSTANTANES } from '../src/instantanes.js';
import { lireSauvegarde } from '../src/sauvegarde.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe('instantanés automatiques', () => {
  let dossier: string;
  let maintenant: Date;
  let app: Application;
  const avancer = (minutes: number) => { maintenant = new Date(maintenant.getTime() + minutes * 60_000); };
  beforeEach(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-instantanes-'));
    maintenant = new Date('2026-11-12T10:00:00Z');
    app = new Application(dossier, () => maintenant);
  });
  afterEach(() => { app.fermer(); rmSync(dossier, { recursive: true, force: true }); });

  it("ne prend rien sur un espace vide, puis une copie complète et vérifiable dès qu'il y a des données", () => {
    expect(app.instantanes.prendre()).toBeNull();
    chargerDemo(app);
    const i = app.instantanes.prendre()!;
    expect(i).toMatchObject({ nom: '2026-11-12.zip', jour: '2026-11-12', nbEntrees: app.journal.toutes().length });
    const { manifest } = lireSauvegarde(new Uint8Array(app.instantanes.fichier(i.nom)!));
    expect(manifest.nbEntrees).toBe(i.nbEntrees);
    expect(manifest.fichiers.some((f) => f.chemin.startsWith('coffre/'))).toBe(true);
  });

  it("n'en reprend pas trop souvent, ni quand rien n'a changé, et n'en garde que 7", () => {
    chargerDemo(app);
    expect(app.instantanes.prendre()).not.toBeNull();
    avancer(2);
    app.cockpit.noterPenseBete(app.vehicules()[0]!.id, 'Pression des pneus', null, null);
    expect(app.instantanes.prendre()).toBeNull(); // moins de 10 minutes
    avancer(15);
    expect(app.instantanes.prendre()?.nbEntrees).toBe(app.journal.toutes().length);
    avancer(15);
    expect(app.instantanes.prendre()).toBeNull(); // rien de nouveau
    for (let j = 1; j <= 9; j++) {
      avancer(24 * 60);
      app.cockpit.noterPenseBete(app.vehicules()[0]!.id, `Note ${j}`, null, null);
      app.instantanes.prendre();
    }
    const liste = app.instantanes.lister();
    expect(liste.length).toBe(NB_INSTANTANES);
    expect(liste[0]!.jour).toBe('2026-11-21');
    expect(readdirSync(join(dossier, 'instantanes')).filter((f) => f.endsWith('.zip')).length).toBe(NB_INSTANTANES);
  });

  it('un effacement définitif ne laisse le document dans aucun instantané', () => {
    chargerDemo(app);
    app.instantanes.prendre();
    avancer(24 * 60);
    app.cockpit.noterPenseBete(app.vehicules()[0]!.id, 'Lavage', null, null);
    app.instantanes.prendre();
    expect(app.instantanes.lister().length).toBe(2);
    const v308 = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!;
    const att = app.dossier(v308.id).find((d) => d.type === 'attestation_assurance')!;
    const r = app.effacerDocument(att.id);
    expect(r).toMatchObject({ verifie: true, instantanesEffaces: 2 });
    const liste = app.instantanes.lister();
    expect(liste.length).toBe(1);
    const contenu = unzipSync(new Uint8Array(app.instantanes.fichier(liste[0]!.nom)!));
    expect(Buffer.from(contenu['journal.jsonl']!).includes(Buffer.from('MUTUELLE EXEMPLE'))).toBe(false);
  });

  it('refuse un nom de fichier hors du format attendu', () => {
    chargerDemo(app);
    app.instantanes.prendre();
    expect(app.instantanes.fichier('../journal.db')).toBeNull();
    expect(app.instantanes.fichier('2026-11-12.json')).toBeNull();
  });
});
