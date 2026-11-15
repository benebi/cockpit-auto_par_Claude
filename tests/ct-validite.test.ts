import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/** Voiture de plus de 4 ans sans procès-verbal : une seule question, la date limite du timbre de la carte grise. */
describe('contrôle technique : date limite indiquée sans procès-verbal', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-ct-validite-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));
  const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  let id: string;
  const ct = () => {
    const l = app.tableauDeBord(id).essentiel!.lignes.find((x) => x.cle === 'ct')!;
    return { ...l, quand: l.quand.replace(/[  ]/g, ' ') };
  };
  beforeAll(async () => {
    await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
    id = app.vehicules().find((v) => v.plaque === 'GH-482-KT')!.id;
  });

  it('sans réponse : aucune date n’est affichée, la ligne pose la question', () => {
    expect(ct()).toMatchObject({ statut: 'inconnu', quand: 'À renseigner', restant: null });
    expect(ct().detail).toMatch(/vignette du pare-brise/);
  });

  it('refuse une date impossible : au-delà de 2 ans pour une voiture, ou mal écrite', () => {
    expect(() => app.declarerEntretien(id, { type: 'ct-validite', date: '2029-01-01' })).toThrow(/trop lointaine/);
    expect(() => app.declarerEntretien(id, { type: 'ct-validite', date: '' })).toThrow(/timbre/);
    expect(ct().statut).toBe('inconnu');
  });

  it('la date indiquée devient l’échéance, telle quelle, et s’annule', () => {
    const lot = app.declarerEntretien(id, { type: 'ct-validite', date: '2027-09-14' });
    expect(ct()).toMatchObject({ statut: 'ok', quand: 'Au plus tard le 14 sept. 2027' });
    expect(ct().detail).toMatch(/indiquée par vous/);
    expect(app.tableauDeBord(id).echeances.some((e) => e.libelle === 'Prochain contrôle technique' && e.date === '2027-09-14')).toBe(true);
    app.cockpit.annulerLot(lot);
    expect(ct().statut).toBe('inconnu');
  });

  it('une date limite lue sur un document n’est pas attribuée à l’utilisateur', () => {
    // Même fait que celui lu dans le champ X.1 de la carte grise : relevé sur un document, pas déclaré.
    const lot = (app.cockpit as unknown as { declarer: (...a: unknown[]) => string }).declarer(id, 'entretien', 'VISITE AVANT LE 14/03/2027', 'Lu sur la carte grise.', [
      { predicat: 'ct.date_validite', valeur: { type: 'date', date: '2027-03-14' }, nature: 'releve', dateEffet: '2026-11-12' },
    ]);
    expect(ct()).toMatchObject({ statut: 'ok', quand: 'Au plus tard le 14 mars 2027' });
    expect(ct().detail).toMatch(/lue sur votre carte grise/);
    expect(ct().detail).not.toMatch(/par vous/);
    app.cockpit.annulerLot(lot);
  });

  it('une date limite passée le dit sans détour ; un vrai contrôle déclaré ensuite l’emporte', () => {
    app.declarerEntretien(id, { type: 'ct-validite', date: '2026-10-01' });
    expect(ct().statut).toBe('depasse');
    app.declarerEntretien(id, { type: 'ct', date: '2026-11-10' });
    expect(ct()).toMatchObject({ statut: 'ok', quand: 'Au plus tard le 9 nov. 2028' });
  });

});
