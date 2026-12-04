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
      // Aucun chiffre inventé sur la voiture ; seule une date de vérification par défaut, dite comme telle (essai du 4/12).
      expect(`${l.quand} ${l.detail}`, l.cle).not.toMatch(/\d/);
      expect(l.precision, l.cle).toMatch(/par défaut/);
    }
    expect(v.t().echeances).toEqual([]);
  });

  it('occasion de 2015 sans historique : le contrôle technique reste « à vérifier », sans date ni retard affirmé', () => {
    const v = voiture({ km: '142 000', miseEnCirculation: '12/05/2015' }, [{ type: 'vidange-inconnu' }, { type: 'ct-inconnu' }]);
    expect(v.ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Date à vérifier', restant: 'dans 14 jours' });
    expect(v.ligne('vidange')).toMatchObject({ statut: 'bientot', quand: 'Au prochain passage au garage', restant: 'dans 14 jours' });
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
    expect(v.ligne('vidange')).toMatchObject({ statut: 'depasse', quand: 'À faire maintenant', restant: 'en retard de 17 mois' });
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

/** Troisième essai à froid (15/11/2026) : ce que cinq nouveaux profils ont trouvé et qui ne doit pas revenir. */
describe('troisième essai à froid : corrections', () => {
  const dossiers: string[] = [];
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
  function voiture(creer: Record<string, unknown> = {}) {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid3-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', ...creer }) as { vehiculeId: string }).vehiculeId;
    const ligne = (cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, id, ligne };
  }

  it('gros rouleur avec un seul relevé : le rythme moyen depuis la mise en circulation fait passer les kilomètres avant la date', () => {
    const v = voiture({ km: '160 000', miseEnCirculation: '01/03/2019' });
    v.app.declarerEntretien(v.id, { type: 'vidange', date: '2026-11-14', km: '160 000' });
    expect(v.ligne('vidange').restant!.replace(/\s/g, ' ')).toBe('dans 15 000 km');
    // Petit rouleur, même saisie : la date arrive d’abord.
    const p = voiture({ km: '38 000', miseEnCirculation: '01/03/2019' });
    p.app.declarerEntretien(p.id, { type: 'vidange', date: '2026-11-14', km: '38 000' });
    expect(p.ligne('vidange').restant).toBe('dans 12 mois');
  });

  it('pneus mesurés à 3 mm : « à changer bientôt », avec l’endroit, jamais un contrôle « dans 12 mois »', () => {
    const v = voiture();
    v.app.declarerEntretien(v.id, { type: 'pneus-mesure', date: '2026-11-15', mm: '3', ou: 'avant' });
    expect(v.ligne('pneus')).toMatchObject({ statut: 'bientot', quand: 'À changer bientôt' });
    expect(v.ligne('pneus').detail).toMatch(/^3 mm à l’avant/);
  });

  it('contrôle technique lu au mois sur la vignette : « En mars 2027 au plus tard », pas un jour que personne n’a lu', () => {
    const v = voiture();
    v.app.declarerEntretien(v.id, { type: 'ct-validite', date: '2027-03-01' });
    expect(v.ligne('ct').quand).toBe('En mars 2027 au plus tard');
    v.app.declarerEntretien(v.id, { type: 'ct-validite', date: '2027-03-14' });
    expect(v.ligne('ct').quand.replace(/\s/g, ' ')).toBe('Jusqu’au 14 mars 2027');
  });

  it('le calendrier contient ce que l’essentiel affiche avec une date, contrôles d’usure compris, et rien de passé', () => {
    const v = voiture({ km: '60 000' });
    v.app.declarerEntretien(v.id, { type: 'plaquettes', date: '2026-10-12', km: '59 000', ou: 'avant' });
    v.app.declarerEntretien(v.id, { type: 'pneus-mesure', date: '2026-11-15', mm: '6', ou: 'tous' });
    v.app.declarerEntretien(v.id, { type: 'ct-validite', date: '2026-06-19' });
    const libelles = v.app.tableauDeBord(v.id).echeances.map((e) => e.libelle);
    expect(libelles).toEqual(expect.arrayContaining(['Faire contrôler les plaquettes de frein', 'Faire contrôler les pneus']));
    const ics = v.app.agenda(v.id).replace(/\r\n /g, '');
    expect(ics).toMatch(/SUMMARY:Faire contrôler les pneus · [^\r\n]+ · à 80 000 km ou vers le 15 novembre 2027/);
    expect(ics).toMatch(/SUMMARY:Faire contrôler les plaquettes de frein/);
    // Le contrôle technique, déjà dépassé : pas d’événement au passé, mais il ne disparaît pas non plus. Il revient demain matin, « en retard ».
    expect(ics).not.toMatch(/DTSTART;VALUE=DATE:20260619/);
    expect(ics).toMatch(/contrôle technique : en retard\\, à faire dès que possible/i);
  });
});
