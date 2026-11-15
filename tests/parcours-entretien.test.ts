import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/** Parcours d’entretien du mode simple, joués par des profils types : rien d’inventé, rien de faux, peu de texte. */
describe('parcours d’entretien : profils types', () => {
  const dossiers: string[] = [];
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
  function voiture(creer: Record<string, unknown> = {}, faits: Record<string, unknown>[] = []) {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-parcours-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio', ...creer }) as { vehiculeId: string }).vehiculeId;
    for (const f of faits) app.declarerEntretien(id, f);
    const t = () => app.tableauDeBord(id);
    const ligne = (cle: string) => t().essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, id, t, ligne, fait: (f: Record<string, unknown>) => app.declarerEntretien(id, f) };
  }
  const NE_SAIT_RIEN = ['vidange', 'ct', 'plaquettes', 'pneus'].map((c) => ({ type: `${c}-inconnu` }));

  it('ne connaît ni son kilométrage ni ses dates : quatre conseils, aucun chiffre inventé, rien « en retard »', () => {
    const v = voiture({}, NE_SAIT_RIEN);
    const lignes = v.t().essentiel!.lignes;
    expect(lignes.map((l) => [l.cle, l.statut, l.quand])).toEqual([
      ['vidange', 'bientot', 'Au prochain passage au garage'],
      ['ct', 'bientot', 'Date à vérifier'],
      ['plaquettes', 'bientot', 'À faire contrôler'],
      ['pneus', 'bientot', 'À faire contrôler'],
    ]);
    for (const l of lignes) {
      expect(l.sansReponse, l.cle).toBe(true);
      expect(`${l.quand} ${l.restant ?? ''} ${l.detail}`, l.cle).not.toMatch(/\d/);
    }
    expect(v.t().echeances).toEqual([]);
  });

  it('occasion de 2015 sans historique : le contrôle technique reste « à vérifier », sans date ni retard affirmé', () => {
    const v = voiture({ km: '142 000', miseEnCirculation: '12/05/2015' }, [{ type: 'vidange-inconnu' }, { type: 'ct-inconnu' }]);
    expect(v.ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Date à vérifier', restant: null });
    expect(v.ligne('vidange')).toMatchObject({ statut: 'bientot', quand: 'Au prochain passage au garage', restant: null });
    expect(v.t().essentiel!.lignes.some((l) => l.statut === 'depasse')).toBe(false);
  });

  it('gros rouleur : la vidange se compte en kilomètres, les contrôles d’usure sont demandés', () => {
    const v = voiture({ km: '210 000', miseEnCirculation: '01/03/2021' }, [
      { type: 'vidange', date: '2026-09-01', km: '198 000' },
      { type: 'plaquettes', date: '2026-01-10', km: '160 000', ou: 'avant' },
      { type: 'pneus', date: '2025-11-20', km: '150 000', ou: 'tous' },
    ]);
    expect(v.ligne('vidange').restant!.replace(/\s/g, ' ')).toBe('dans 3 000 km');
    expect(v.ligne('plaquettes')).toMatchObject({ statut: 'bientot', quand: 'À faire contrôler' });
    expect(v.ligne('pneus')).toMatchObject({ statut: 'bientot', quand: 'À faire contrôler' });
  });

  it('petit rouleur : la date passe avant les kilomètres, le retard se dit en mois', () => {
    const v = voiture({ km: '31 000', miseEnCirculation: '01/03/2017' }, [{ type: 'vidange', date: '2024-06-01', km: '29 500' }]);
    expect(v.ligne('vidange')).toMatchObject({ statut: 'depasse', quand: 'À faire maintenant', restant: 'en retard de 18 mois' });
  });

  it('fautes de frappe refusées sur place : avant la mise en circulation, kilométrage impossible', () => {
    const v = voiture({ km: '20 000', miseEnCirculation: '01/03/2022' });
    expect(() => v.fait({ type: 'vidange', date: '2020-06-01' })).toThrow(/mise en circulation le 01\/03\/2022/);
    expect(() => v.fait({ type: 'ct', date: '2021-06-01' })).toThrow(/mise en circulation/);
    expect(v.ligne('vidange').statut).toBe('inconnu');
    // « Je ne sais pas » reste toujours accepté.
    v.fait({ type: 'vidange-inconnu' });
    const sansKm = voiture();
    expect(() => sansKm.fait({ type: 'vidange', date: '2026-06-01', km: '9 999 999' })).toThrow(/Kilométrage invalide/);
    expect(sansKm.ligne('vidange').statut).toBe('inconnu');
  });

  it('peu de texte : aucune explication de ligne ne dépasse 120 caractères', () => {
    const profils = [
      voiture(), voiture({}, NE_SAIT_RIEN),
      voiture({ km: '210 000' }, [{ type: 'vidange', date: '2026-09-01', km: '198 000' }, { type: 'plaquettes', date: '2026-01-10', km: '160 000', ou: 'avant' }, { type: 'pneus', date: '2025-11-20', km: '150 000', ou: 'tous' }, { type: 'ct-validite', date: '2027-02-28' }]),
      voiture({ km: '31 000', miseEnCirculation: '01/03/2017' }, [{ type: 'vidange', date: '2024-06-01', km: '29 500' }, { type: 'ct', date: '2025-03-10' }, { type: 'pneus-mesure', date: '2026-11-01', mm: '1,5', ou: 'avant' }, { type: 'plaquettes-mesure', date: '2026-11-01', mm: '3', ou: 'avant' }]),
    ];
    for (const p of profils) for (const l of p.t().essentiel!.lignes) expect(l.detail.length, `${l.cle} : ${l.detail}`).toBeLessThanOrEqual(120);
  });
});
