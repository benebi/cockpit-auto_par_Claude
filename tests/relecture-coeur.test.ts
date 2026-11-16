import { describe, expect, it } from 'vitest';
import { lirePhrasesEntretien } from '../src/core/phraseEntretien.js';

// Points relevés à la relecture de la PR 83 : aucune de ces phrases ne doit mettre un rappel à jour à tort.
const J = '2026-11-16';
const lire = (t: string) => lirePhrasesEntretien(t, J);

describe('phrases d’entretien : relecture', () => {
  it('la date de la visite n’est pas prise pour la date limite', () => {
    const r = lire('ct passé le 3 novembre, valable 2 ans');
    expect(r?.entretiens).toEqual([{ type: 'ct', date: '2026-11-03', km: '', ou: 'tous' }]);
    const s = lire('ct fait le 3 novembre, valable jusqu’en 2028');
    expect(s?.entretiens[0]).toMatchObject({ type: 'ct', date: '2026-11-03' });
    expect(lire('ct passé le 3 novembre 2026, valable jusqu’au 2 novembre 2028')?.entretiens[0]).toMatchObject({ type: 'ct-validite', date: '2028-11-02' });
    expect(lire('ct ok jusqu’au 12 mars 2027')?.entretiens[0]).toMatchObject({ type: 'ct-validite', date: '2027-03-12' });
  });

  it.each(['vidange non faite hier', 'vidange annulée hier', 'ct passé hier, une défaillance majeure', 'ct raté hier', 'ct passé hier, défauts à corriger'])('« %s » reste une note', (t) => {
    expect(lire(t)).toBeNull();
  });

  it('« sans défaillance » est un contrôle favorable', () => {
    expect(lire('ct passé hier sans défaillance')?.entretiens[0]).toMatchObject({ type: 'ct', date: '2026-11-15' });
  });

  it.each(['contrôle tension ok hier', 'amende contestée hier', 'contrôle terminé hier'])('« %s » n’est pas un contrôle technique', (t) => {
    expect(lire(t)).toBeNull();
  });

  it.each(['controle technique ok hier', 'contrôle tech passé hier', 'controle tehcnique ok hier', 'CT ok hier'])('« %s » en est un', (t) => {
    expect(lire(t)?.entretiens[0]).toMatchObject({ type: 'ct', date: '2026-11-15' });
  });

  it('« 2/4 » sans « le » demande confirmation, « le 3/11 » non', () => {
    expect(lire('pneus changés 2/4')?.doute).toBe(true);
    expect(lire('pneus changés le 3/11')).toMatchObject({ doute: false, entretiens: [{ date: '2026-11-03' }] });
  });

  it('« il y a 2 ans » demande confirmation, « il y a 3 jours » non', () => {
    expect(lire('vidange faite il y a 2 ans')).toMatchObject({ doute: true, entretiens: [{ date: '2024-11-16', approx: true }] });
    expect(lire('vidange faite il y a 3 jours')).toMatchObject({ doute: false, entretiens: [{ date: '2026-11-13' }] });
  });

  it('« il y a 5000 km » n’est pas un compteur', () => {
    expect(lire('vidange faite il y a 5000 km')?.entretiens[0]?.km).toBe('');
    expect(lire('vidange faite hier à 95 000 km')?.entretiens[0]?.km).toBe('95000');
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Application } from '../src/serveur/application.js';

describe('saisies répétées et notes : relecture', () => {
  const nouvelle = (km = '95 000') => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-relecture-'));
    let maintenant = Date.parse('2026-11-16T10:00:00Z');
    const app = new Application(dossier, () => new Date(maintenant));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio', km }) as { vehiculeId: string }).vehiculeId;
    const ligne = (cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, id, ligne, plusTard: (s: number) => { maintenant += s * 1000; }, fin: () => rmSync(dossier, { recursive: true, force: true }) };
  };

  it('une note refusée n’annule pas une saisie plus ancienne', () => {
    const { app, id, ligne, fin } = nouvelle();
    app.noter('vidange faite hier', id);
    expect(ligne('vidange').statut).not.toBe('inconnu');
    expect(() => app.noter('vidange faite hier, pneus changés avant-hier à 200 000 km', id)).toThrow();
    expect(ligne('vidange').statut).not.toBe('inconnu');
    fin();
  });

  it('deux touchers de suite : une seule entrée ; la même réponse redonnée plus tard est bien enregistrée', () => {
    const { app, id, ligne, plusTard, fin } = nouvelle();
    const a = app.declarerEntretien(id, { type: 'ct-validite', date: '2027-03-12' });
    expect(app.declarerEntretien(id, { type: 'ct-validite', date: '2027-03-12' })).toBe(a);
    plusTard(60);
    app.declarerEntretien(id, { type: 'ct-validite', date: '2028-03-12' });
    plusTard(60);
    const c = app.declarerEntretien(id, { type: 'ct-validite', date: '2027-03-12' });
    expect(c).not.toBe(a);
    expect(ligne('ct').quand).toContain('12 mars 2027');
    plusTard(60);
    expect(app.declarerEntretien(id, { type: 'ct-validite', date: '2027-03-12' })).not.toBe(c);
    fin();
  });

  it('le kilométrage d’un entretien ancien ne devient pas le relevé du jour', () => {
    const { app, id, fin } = nouvelle();
    const r = app.noter('vidange faite l’an dernier à 80 000 km', id);
    expect(r.etat).toBe('applique');
    expect(r.proposition?.entretiens[0]).toMatchObject({ type: 'vidange', km: '80000' });
    expect(app.tableauDeBord(id).kilometrage.dernier?.km).toBe(95000);
    fin();
  });

  it('un vieux contrôle ajouté après coup ne raccourcit pas la validité déclarée', () => {
    const { app, id, ligne, plusTard, fin } = nouvelle();
    app.declarerEntretien(id, { type: 'ct-validite', date: '2027-03-12' });
    plusTard(60);
    app.declarerEntretien(id, { type: 'ct', date: '2023-03-13' });
    expect(ligne('ct').quand).toContain('12 mars 2027');
    // Un contrôle passé depuis, lui, fait foi.
    plusTard(60);
    app.declarerEntretien(id, { type: 'ct', date: '2026-11-10' });
    expect(ligne('ct').quand).toContain('2028');
    fin();
  });
});

describe('quatrième essai à froid', () => {
  const nouvelle = () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid4-'));
    let maintenant = Date.parse('2026-11-16T10:00:00Z');
    const app = new Application(dossier, () => new Date(maintenant));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio', km: '68 000' }) as { vehiculeId: string }).vehiculeId;
    const ligne = (cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, id, ligne, lendemain: () => { maintenant += 86_400_000; }, fin: () => rmSync(dossier, { recursive: true, force: true }) };
  };

  it('corriger une réponse par une date plus ancienne : la fiche remplace, l’erreur ne reste pas affichée', () => {
    const { app, id, ligne, lendemain, fin } = nouvelle();
    app.declarerEntretien(id, { type: 'ct', date: '2026-11-16', remplace: true });
    app.declarerEntretien(id, { type: 'vidange', date: '2026-11-16', remplace: true });
    lendemain();
    app.declarerEntretien(id, { type: 'ct', date: '2026-04-01', remplace: true });
    expect(ligne('ct').quand).toBe('Jusqu’au 31 mars 2028');
    app.declarerEntretien(id, { type: 'vidange', date: '2026-05-17', remplace: true });
    expect(ligne('vidange').detail).toContain('17 mai 2026');
    fin();
  });

  it('une note sur une intervention plus ancienne n’efface rien ; « avant » ne remplace pas « arrière »', () => {
    const { app, id, ligne, fin } = nouvelle();
    app.declarerEntretien(id, { type: 'vidange', date: '2026-11-10', remplace: true });
    app.declarerEntretien(id, { type: 'vidange', date: '2024-03-15' });
    expect(ligne('vidange').detail).toContain('10 nov. 2026');
    app.declarerEntretien(id, { type: 'pneus', date: '2026-10-01', ou: 'tous', remplace: true });
    app.declarerEntretien(id, { type: 'pneus', date: '2026-05-16', ou: 'avant', remplace: true });
    expect(ligne('pneus').detail).toContain('1er oct. 2026');
    fin();
  });

  it('pneus avant changés seulement : l’arrière n’est pas dit changé', () => {
    const { app, id, ligne, fin } = nouvelle();
    app.declarerEntretien(id, { type: 'pneus', date: '2026-05-16', ou: 'avant' });
    expect(ligne('pneus').detail).toContain('Avant changés le 16 mai 2026 ; arrière inconnu');
    app.declarerEntretien(id, { type: 'pneus', date: '2025-05-16', ou: 'arriere' });
    expect(ligne('pneus').detail).toContain('Avant changés le 16 mai 2026, arrière le 16 mai 2025');
    // Le contrôle part du plus ancien des deux.
    expect(ligne('pneus').quand).toBe('À faire contrôler');
    fin();
  });

  it('un retard ne s’arrondit pas vers le haut', async () => {
    const { retardFr } = await import('../src/core/essentiel.js');
    expect(retardFr(77)).toBe('en retard de 2 mois');
    expect(retardFr(45)).toBe('en retard de 45 jours');
    expect(retardFr(800)).toBe('en retard de 2 ans');
  });
});

describe('quatrième essai à froid : gros rouleur et notes redondantes', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid4b-'));
  let maintenant = Date.parse('2026-07-15T10:00:00Z');
  const app = new Application(dossier, () => new Date(maintenant));
  const id = (app.creerVehicule({ marque: 'Renault', modele: 'Trafic', km: '131 000' }) as { vehiculeId: string }).vehiculeId;
  const ligne = (cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;

  it('la vidange arrive par les kilomètres : le calendrier part à la date estimée, dite « vers le »', () => {
    app.declarerEntretien(id, { type: 'vidange', date: '2026-07-15', km: '131 000' });
    maintenant = Date.parse('2026-11-16T10:00:00Z');
    app.noter('142 000 km', id);
    expect(ligne('vidange').quand).toMatch(/146.000 km/);
    const e = app.tableauDeBord(id).echeances.find((x) => /^Vidange/.test(x.libelle))!;
    expect(e.estimee).toBe(true);
    // 11 000 km en 124 jours : les 4 000 km restants font environ 45 jours, pas juillet 2027.
    expect(e.date >= '2026-12-20' && e.date <= '2027-01-10').toBe(true);
    expect(app.agenda(id)).toMatch(/SUMMARY:Vidange · RENAULT TRAFIC · vers le \d+ (décembre 2026|janvier 2027)/i);
  });

  it('une note qui redit, à peu près, ce qui est déjà noté avec précision ne remplace rien', () => {
    const avant = ligne('vidange').quand;
    const r = app.noter('vidange 131000 il y a 4 mois', id);
    expect(r.proposition).toBeUndefined();
    expect(r.explication).toBe('Ajouté à vos notes. Vos rappels sont déjà à jour : vidange au 15/07/2026.');
    expect(ligne('vidange').quand).toBe(avant);
    // La même chose dite au jour près : pas de doublon dans l'historique.
    const n = () => app.historique(id).length;
    const h = n();
    expect(app.noter('vidange faite le 15/07/2026', id).explication).toContain('déjà à jour');
    expect(n()).toBe(h + 1);
  });

  it('un kilométrage écrit seul dans la note est lu', () => {
    const r = app.noter('plaquettes avant changées en mars 120000', id);
    expect(r.proposition?.entretiens).toEqual([{ type: 'plaquettes', date: '2026-03-15', km: '120000', ou: 'avant' }]);
    rmSync(dossier, { recursive: true, force: true });
  });
});

describe('quatrième essai à froid : premier contrôle technique et électrique', () => {
  it('premier contrôle dépassé : « pas encore passé » dit le retard ; « je ne sais pas » garde la date', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid4c-'));
    const app = new Application(dossier, () => new Date('2026-11-16T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Zoe', km: '52 000', miseEnCirculation: '14/06/2021' }) as { vehiculeId: string }).vehiculeId;
    const ct = () => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(ct()).toMatchObject({ statut: 'inconnu', quand: 'Dû au plus tard le 13 juin 2025', restant: 'déjà passé ?' });
    const lot = app.declarerEntretien(id, { type: 'ct-inconnu' });
    expect(ct()).toMatchObject({ statut: 'bientot', quand: 'Dû au plus tard le 13 juin 2025' });
    app.cockpit.annulerLot(lot);
    app.declarerEntretien(id, { type: 'ct-jamais' });
    expect(ct()).toMatchObject({ statut: 'depasse', quand: 'À passer maintenant', restant: 'en retard de 17 mois' });
    // Une fois passé, la règle habituelle reprend.
    app.declarerEntretien(id, { type: 'ct', date: '2026-11-15' });
    expect(ct().quand).toBe('Jusqu’au 14 nov. 2028');
    rmSync(dossier, { recursive: true, force: true });
  });

  it('« 208 électrique » écrit dans le modèle : pas de vidange', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid4d-'));
    const app = new Application(dossier, () => new Date('2026-11-16T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Peugeot', modele: '208 électrique', km: '20 000' }) as { vehiculeId: string }).vehiculeId;
    expect(app.tableauDeBord(id).essentiel!.lignes.map((l) => l.cle)).not.toContain('vidange');
    rmSync(dossier, { recursive: true, force: true });
  });
});
