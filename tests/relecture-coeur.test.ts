import { describe, expect, it } from 'vitest';
import { chiffresDits, compteurDit, contreVisiteDite, kmParAnDit, intervalleVidangeDit, heureDite, lirePhrasesEntretien, rendezVous, rendezVousDit } from '../src/core/phraseEntretien.js';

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
import { lireKmSaisi as lireKm } from '../src/app/application.js';
import { titreEcheance } from '../src/core/alertes.js';
import { extraireLangageNaturel } from '../src/extraction/langage.js';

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
    expect(retardFr(77)).toBe('en retard de plus de 2 mois');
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
    expect(app.agenda(id).replace(/\r\n /g, '')).toMatch(/SUMMARY:Vidange · RENAULT TRAFIC · (?:à [\d  ]+ km\\, )?vers le \d+ (décembre 2026|janvier 2027)/i);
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
    expect(r.proposition?.entretiens).toEqual([{ type: 'plaquettes', date: '2026-03-15', km: '120000', ou: 'avant', approx: true }]);
    rmSync(dossier, { recursive: true, force: true });
  });
});

describe('quatrième essai à froid : premier contrôle technique et électrique', () => {
  it('premier contrôle dépassé : « pas encore passé » dit le retard ; « je ne sais pas » garde la date', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid4c-'));
    const app = new Application(dossier, () => new Date('2026-11-16T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Zoe', km: '52 000', miseEnCirculation: '14/06/2021' }) as { vehiculeId: string }).vehiculeId;
    const ct = () => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(ct()).toMatchObject({ statut: 'bientot', quand: 'Dû au plus tard le 13 juin 2025', restant: 'déjà passé ?' });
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

describe('réponse rapide sans kilométrage', () => {
  const voiture = (km: string, mise: string) => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-rapide-'));
    const app = new Application(dossier, () => new Date('2026-11-16T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Trafic', km, miseEnCirculation: mise }) as { vehiculeId: string }).vehiculeId;
    return { app, id, ligne: (cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!, fin: () => rmSync(dossier, { recursive: true, force: true }) };
  };

  it('gros rouleur : « il y a 3 mois » sans compteur ne promet pas neuf mois de tranquillité', () => {
    // 142 000 km en 7 ans et demi : environ 19 000 km par an, les 15 000 km arrivent avant l'année.
    const { app, id, ligne, fin } = voiture('142 000', '01/05/2019');
    app.declarerEntretien(id, { type: 'vidange', date: '2026-08-16' });
    const v = ligne('vidange');
    // Les 15 000 km arrivent des mois avant l'année : la date lointaine n'est pas redite, comme au calendrier.
    expect(v.quand).toMatch(/^Vers 15\d.\d00 km$/);
    expect(v.restant).toMatch(/^dans environ \d+.\d00 km$/);
    expect(v.detail).toContain('Compteur de ce jour-là estimé');
    expect(v.detail.length).toBeLessThanOrEqual(120);
    // Plaquettes changées il y a un an : 20 000 km à ce rythme, c'est à faire contrôler, pas « dans 12 mois ».
    app.declarerEntretien(id, { type: 'plaquettes', date: '2025-11-16', ou: 'tous' });
    expect(ligne('plaquettes').quand).not.toBe('Contrôle en novembre 2027');
    fin();
  });

  it('petit rouleur : rien n’est estimé, la date seule', () => {
    const { app, id, ligne, fin } = voiture('68 000', '01/05/2015');
    app.declarerEntretien(id, { type: 'vidange', date: '2026-08-16' });
    expect(ligne('vidange')).toMatchObject({ quand: 'En août 2027', restant: 'dans 9 mois' });
    expect(ligne('vidange').detail).not.toContain('estimé');
    fin();
  });
});

describe('voiture décrite à la main : utilitaire et mise en circulation rectifiables', () => {
  const creer = (corps: Record<string, unknown>) => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-prec-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Trafic', energie: 'GO', km: '120000', miseEnCirculation: '2019-03-15', ...corps });
    return { app, vehiculeId };
  };

  it('utilitaire dit à la création : le contrôle pollution annuel est rappelé', () => {
    const { app, vehiculeId } = creer({ utilitaire: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-10' });
    const t = app.tableauDeBord(vehiculeId);
    expect(t.essentiel!.voiture).toEqual({ miseEnCirculation: '2019-03-15', utilitaire: true, utilitaireModifiable: true, deuxRoues: false, genreModifiable: true, energie: 'GO' });
    expect(t.echeances.some((e) => /pollution/i.test(e.libelle) && e.date === '2027-03-09')).toBe(true);
  });

  it('sans le dire, rien n’est supposé ; le dire après coup suffit, et se défait', () => {
    const { app, vehiculeId } = creer({});
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-10' });
    expect(app.tableauDeBord(vehiculeId).echeances.some((e) => /pollution/i.test(e.libelle))).toBe(false);
    app.declarerEntretien(vehiculeId, { type: 'utilitaire', oui: true });
    expect(app.tableauDeBord(vehiculeId).echeances.some((e) => /pollution/i.test(e.libelle))).toBe(true);
    app.declarerEntretien(vehiculeId, { type: 'utilitaire', oui: false });
    const t = app.tableauDeBord(vehiculeId);
    expect(t.echeances.some((e) => /pollution/i.test(e.libelle))).toBe(false);
    expect(t.essentiel!.voiture!.utilitaire).toBe(false);
  });

  it('mise en circulation oubliée puis indiquée, puis corrigée : la date du premier contrôle suit', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-prec-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.voiture!.miseEnCirculation).toBeNull();
    app.declarerEntretien(vehiculeId, { type: 'mise-en-circulation', date: '2024-05-20' });
    let t = app.tableauDeBord(vehiculeId);
    expect(t.essentiel!.voiture!.miseEnCirculation).toBe('2024-05-20');
    expect(t.essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).toMatch(/2028/);
    app.declarerEntretien(vehiculeId, { type: 'mise-en-circulation', date: '20/05/2023' });
    t = app.tableauDeBord(vehiculeId);
    expect(t.essentiel!.voiture!.miseEnCirculation).toBe('2023-05-20');
    expect(t.essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).toMatch(/2027/);
  });

  it('mise en circulation future, ou postérieure à un entretien noté : refusée avec la raison', () => {
    const { app, vehiculeId } = creer({});
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-06-01' });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'mise-en-circulation', date: '2027-01-01' })).toThrow(/case B/);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'mise-en-circulation', date: '2026-01-01' })).toThrow(/01\/06\/2025/);
    expect(app.tableauDeBord(vehiculeId).essentiel!.voiture!.miseEnCirculation).toBe('2019-03-15');
  });
});

describe('derniers ajouts', () => {
  it('une note annulée ne laisse pas de ligne « annulé »', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-ajouts-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe' });
    const lotId = app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-05-02' }) as string;
    expect(app.tableauDeBord(vehiculeId).dernieres.length).toBe(2);
    app.cockpit.annulerLot(lotId);
    const d = app.tableauDeBord(vehiculeId).dernieres;
    expect(d.length).toBe(1);
    expect(d.some((x) => /annulé/.test(x.titre))).toBe(false);
  });
});

describe('cinquième essai à froid', () => {
  const creer = (corps: Record<string, unknown> = {}, jour = '2026-11-16') => {
    let maintenant = new Date(`${jour}T10:00:00Z`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid5-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Polo', energie: 'ES', km: '163000', miseEnCirculation: '2014-02-14', ...corps });
    const ligne = (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, vehiculeId, ligne, le: (j: string) => { maintenant = new Date(`${j}T10:00:00Z`); } };
  };

  it('réponse « il y a 1 an » : aucun jour affiché, retard sans nombre de jours, calendrier « vers »', () => {
    const { app, vehiculeId, ligne, le } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', approx: true, remplace: true });
    expect(ligne('vidange').detail).toMatch(/Dernière : vers novembre 2025/);
    expect(ligne('vidange').detail).not.toMatch(/16 nov/);
    expect(app.tableauDeBord(vehiculeId).dernieres[0]!.explication).toBe('Déclaré par vous : Vidange faite vers novembre 2025.');
    le('2026-12-07');
    expect(ligne('vidange').statut).toBe('depasse');
    expect(ligne('vidange').restant).toBe('en retard : prévue le mois dernier');
    expect(app.tableauDeBord(vehiculeId).echeances.find((e) => /^Vidange/.test(e.libelle))!.estimee).toBe(true);
  });

  it('la réponse précise remplace la réponse à peu près, même plus récente ; le contrôle redonné à cinq jours près aussi', () => {
    const { app, vehiculeId, ligne } = creer({}, '2026-12-07');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', approx: true, remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-18', km: '151200', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-01', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-06', remplace: true });
    const etat = app.cockpit.etat();
    const actives = [...etat.assertions.values()].filter((a) => (a.predicat === 'operation.realisee' || a.predicat === 'ct.date') && etat.lots.get(a.lotId)?.etat === 'applique');
    expect(actives.map((a) => a.dateEffet).sort()).toEqual(['2025-11-18', '2026-10-06']);
    expect(ligne('vidange').detail).toMatch(/le 18 nov\. 2025 à 151.200 km/);
    expect(ligne('ct').quand).toBe('Jusqu’au 5 oct. 2028');
  });

  it('une vraie vidange un an après la précédente ne remplace rien', () => {
    const { app, vehiculeId } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-06-01', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-06-10', remplace: true });
    const etat = app.cockpit.etat();
    expect([...etat.lots.values()].filter((l) => /Vidange faite/.test(l.explication) && l.etat === 'applique').length).toBe(2);
  });

  it('« Finalement, je ne sais pas » retire la réponse à peu près', () => {
    const { app, vehiculeId, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-05-16', approx: true, remplace: true });
    expect(ligne('pneus').approx).toBe(true);
    expect(ligne('pneus').detail).toMatch(/vers mai 2026/);
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu', remplace: true });
    expect(ligne('pneus').sansReponse).toBe(true);
    expect(ligne('pneus').detail).not.toMatch(/mai 2026/);
  });

  it('relevé corrigé : une faute de frappe ne remplace pas un chiffre juste', () => {
    const { app, vehiculeId } = creer({ km: '96000' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-16', km: '98500' });
    const k = app.tableauDeBord(vehiculeId).kilometrage;
    const id = k.releves.find((r) => r.km === 98500)!.assertionId;
    expect(() => app.corriger(id, '10200')).toThrow(/96.000 km sont connus/);
    app.corriger(id, '97500');
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier!.km).toBe(97500);
  });

  it('kilométrage d’une intervention sans rapport avec le compteur : demandé, pas un retard inventé', () => {
    const { app, vehiculeId } = creer({ km: '71000' });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-15', km: '50000' })).toThrow(/Kilométrage à vérifier/);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-02-05', km: '62000' });
  });

  it('contrôle technique daté du jour de la mise en circulation : refusé', () => {
    const { app, vehiculeId } = creer({ miseEnCirculation: '2025-04-08', km: '14000' });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-04-08' })).toThrow(/mise en circulation/);
  });

  it('pneus et plaquettes d’origine : dits sans inventer un remplacement daté', () => {
    const { app, vehiculeId, ligne } = creer({ miseEnCirculation: '2025-04-08', km: '14000' });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', origine: true, remplace: true });
    expect(ligne('plaquettes').detail).toMatch(/^D’origine, depuis le 8 avr\. 2025/);
    expect(ligne('plaquettes').statut).toBe('ok');
  });

  it('vidange dépassée au compteur : plus d’échéance future dans le calendrier', () => {
    const { app, vehiculeId, ligne, le } = creer({ marque: 'Renault', modele: 'Trafic', energie: 'GO', km: '148000', miseEnCirculation: '2020-09-12' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-08-16', approx: true, remplace: true });
    le('2027-04-15');
    app.noter('163000 km', vehiculeId);
    expect(ligne('vidange').statut).toBe('depasse');
    const e = app.tableauDeBord(vehiculeId).echeances.find((x) => /^Vidange/.test(x.libelle))!;
    expect(e.joursRestants).toBeLessThan(0);
  });

  it('utilitaire : la fenêtre pollution passée ne s’ajoute pas à un contrôle technique lui-même périmé', () => {
    const { app, vehiculeId } = creer({ marque: 'Renault', modele: 'Trafic', energie: 'GO', km: '148000', miseEnCirculation: '2020-09-12', utilitaire: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2024-09-10' });
    expect(app.tableauDeBord(vehiculeId).echeances.some((e) => /pollution/i.test(e.libelle))).toBe(false);
  });

  it('rappel de vidange à 150 000 km : refusé comme un chiffre en trop', () => {
    const { app, vehiculeId } = creer();
    expect(() => app.definirIntervalle(vehiculeId, 'vidange', '12', '150000')).toThrow(/chiffre en trop/);
  });

  it('notes : « passé de date », « périmé » et « c t » ne déclarent aucun contrôle', () => {
    for (const p of ['ct passé de date depuis le 3 juin', 'jai loupé le ct passé le 3 juin c mort', 'ct périmé depuis le 3 juin', 'mon ct est dépassé depuis le 3 juin']) {
      expect(lirePhrasesEntretien(p, '2026-11-16'), p).toBeNull();
    }
    const r = lirePhrasesEntretien('la vidange c t ya 6 mois', '2026-11-16');
    expect(r?.entretiens.map((e) => e.type)).toEqual(['vidange']);
  });
});

describe('notes : compteur, rendez-vous, dates refusées, contrôle redit', () => {
  const creer = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-notes5-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '71000', miseEnCirculation: '2019-06-03' });
    return { app, id: vehiculeId, compteur: () => app.tableauDeBord(vehiculeId).kilometrage.dernier!.km, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('« jai 72500 au compteur » met le compteur à jour et le dit ; un chiffre plus bas ou absurde ne change rien', () => {
    const { app, id, compteur } = creer();
    expect(app.noter('jai 72500 au compteur', id).explication).toMatch(/^Compteur mis à jour : 72.500 km\.$/);
    expect(compteur()).toBe(72500);
    expect(app.noter('compteur 60000', id).explication).toMatch(/moins que votre dernier relevé/);
    expect(app.noter('g 180000 au compteur', id).explication).toMatch(/Un chiffre en trop/);
    expect(compteur()).toBe(72500);
    expect(app.cockpit.enAttente().lots.length).toBe(0);
    for (const p of ['le compteur marche pas', 'compteur à 80000 pour la vidange', 'compteur 72500 ?']) {
      app.noter(p, id);
      expect(compteur(), p).toBe(72500);
    }
  });

  it('rendez-vous daté : un rappel à cette date, dans les échéances ; rien si c’est flou ou annulé', () => {
    const { app, id } = creer();
    expect(app.noter('rdv garage mardi pr les freins', id).explication).toBe('Noté, avec un rappel pour mardi 17/11/2026.');
    expect(app.noter('vidange prévue le 20/12', id).explication).toBe('Noté, avec un rappel pour dimanche 20/12/2026.');
    const dates = app.tableauDeBord(id).echeances.filter((e) => /^Note : /.test(e.libelle)).map((e) => e.date).sort();
    expect(dates).toEqual(['2026-11-17', '2026-12-20']);
    for (const p of ['faut prendre rdv pour la vidange', 'rdv garage annulé mardi', 'vidange prévue en janvier', 'rdv mardi ou mercredi', 'rdv garage mardi ?']) {
      expect(app.noter(p, id).explication, p).not.toMatch(/rappel pour/);
    }
    expect(app.tableauDeBord(id).essentiel!.lignes.every((l) => l.statut === 'inconnu')).toBe(true);
  });

  it('date future ou impossible : la note dit pourquoi rien ne change', () => {
    const { app, id, ligne } = creer();
    expect(app.noter('plaquettes changées le 3 janvier 2027', id).explication).toMatch(/dans le futur/);
    expect(app.noter('ct fait le 31/02', id).explication).toMatch(/n’existe pas/);
    expect(ligne('plaquettes').statut).toBe('inconnu');
    expect(ligne('ct').statut).toBe('inconnu');
  });

  it('« ct à passer avant le 3 juin 2027 » donne la date limite', () => {
    const { app, id, ligne } = creer();
    app.noter('ct a passer avant le 3 juin 2027', id);
    expect(ligne('ct').quand).toBe('Jusqu’au 3 juin 2027');
  });

  it('second contrôle technique noté quatre mois après le premier : une question, rien de remplacé d’office', () => {
    const { app, id, ligne } = creer();
    app.noter('ct ok le 12 mai', id);
    expect(ligne('ct').quand).toBe('Jusqu’au 11 mai 2028');
    const r = app.noter('ct fait le 3 septembre', id);
    expect(r.proposition?.question).toBe('Vous aviez noté un contrôle technique le 12/05/2026. Le remplacer par le 03/09/2026 ?');
    expect(ligne('ct').quand).toBe('Jusqu’au 11 mai 2028');
    app.declarerEntretien(id, r.proposition!.entretiens[0]!);
    expect(ligne('ct').quand).toBe('Jusqu’au 2 sept. 2028');
    const etat = app.cockpit.etat();
    expect([...etat.assertions.values()].filter((a) => a.predicat === 'ct.date' && etat.lots.get(a.lotId)?.etat === 'applique').length).toBe(1);
  });

  it('rappel de vidange réglé trois fois : une seule ligne en vigueur', () => {
    const { app, id } = creer();
    app.definirIntervalle(id, 'vidange', '12', '10000');
    app.definirIntervalle(id, 'vidange', '24', '10000');
    app.definirIntervalle(id, 'vidange', '12', '15000');
    const etat = app.cockpit.etat();
    expect([...etat.lots.values()].filter((l) => /Rappel d’entretien/.test(l.explication) && l.etat === 'applique').length).toBe(1);
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.repere).toMatchObject({ mois: 12, km: 15000, personnel: true });
  });
});

describe('énergie rectifiable après la création', () => {
  it('diesel touché pour électrique : la vidange disparaît, et revient si on se corrige', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-energie-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Megane', energie: 'GO' });
    const cles = () => app.tableauDeBord(vehiculeId).essentiel!.lignes.map((l) => l.cle);
    expect(cles()).toContain('vidange');
    app.declarerEntretien(vehiculeId, { type: 'energie', energie: 'EL' });
    expect(cles()).not.toContain('vidange');
    expect(app.tableauDeBord(vehiculeId).essentiel!.voiture!.energie).toBe('EL');
    app.declarerEntretien(vehiculeId, { type: 'energie', energie: 'EH' });
    expect(cles()).toContain('vidange');
    expect(() => app.declarerEntretien(vehiculeId, { type: 'energie', energie: 'XX' })).toThrow(/inconnue/);
  });
});

describe('sixième essai à froid', () => {
  const creer = (corps: Record<string, unknown> = {}, jour = '2026-11-16') => {
    let maintenant = new Date(`${jour}T10:00:00Z`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid6-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '2008', energie: 'ES', km: '9000', miseEnCirculation: '2026-01-15', ...corps });
    const t = () => app.tableauDeBord(vehiculeId);
    const ligne = (cle: string) => t().essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, vehiculeId, t, ligne, le: (j: string) => { maintenant = new Date(`${j}T10:00:00Z`); } };
  };

  it('réponse à peu près : au mois partout, « ce mois-ci » le mois de l’échéance, jamais de jour dans le calendrier ni les derniers ajouts', () => {
    const { app, vehiculeId, t, ligne } = creer({ marque: 'Renault', modele: 'Clio', km: '60000', miseEnCirculation: '2018-03-02' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', approx: true, remplace: true });
    expect(ligne('vidange').restant).toBe('ce mois-ci');
    expect(ligne('vidange').statut).not.toBe('depasse');
    const e = t().echeances.find((x) => /^Vidange/.test(x.libelle))!;
    expect(e).toMatchObject({ auMois: true, date: '2026-11-01' });
    expect(titreEcheance({ libelle: e.libelle, date: e.date, auMois: true }, 'RENAULT CLIO')).toMatch(/· en novembre 2026$/);
    expect(t().dernieres[0]).toMatchObject({ titre: 'Vidange', date: null });
  });

  it('« D’origine » se retire par « Finalement, je ne sais pas » et se remplace par une vraie réponse', () => {
    const { app, vehiculeId, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'pneus', origine: true, remplace: true });
    expect(ligne('pneus').origine).toBe(true);
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu', remplace: true });
    expect(ligne('pneus').sansReponse).toBe(true);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', origine: true, remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-09-01', km: '8000', remplace: true });
    expect(ligne('plaquettes').detail).toMatch(/^Changées le 1er sept\. 2026/);
    expect(ligne('plaquettes').origine).toBeUndefined();
  });

  it('voiture neuve : « vidange jamais faite » donne la première échéance, datée de la mise en circulation', () => {
    const { app, vehiculeId, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', origine: true, remplace: true });
    expect(ligne('vidange').quand).toMatch(/^Vers 15.000 km ou janvier 2027$/);
    expect(ligne('vidange').detail).toMatch(/^Jamais faite : voiture neuve du 15 janv\. 2026/);
    expect(ligne('vidange').origine).toBe(true);
    app.declarerEntretien(vehiculeId, { type: 'vidange-inconnu', remplace: true });
    expect(ligne('vidange').sansReponse).toBe(true);
  });

  it('voiture de dix ans : « vidange jamais faite » n’est pas acceptée comme telle', () => {
    const { app, vehiculeId, ligne } = creer({ miseEnCirculation: '2016-01-15', km: '90000' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', origine: true, date: '2026-11-16', remplace: true });
    expect(ligne('vidange').origine).toBeUndefined();
  });

  it('pneus d’origine à deux mois du repère : la ligne garde ses chiffres', () => {
    const { app, vehiculeId, ligne, le } = creer();
    app.declarerEntretien(vehiculeId, { type: 'pneus', origine: true, remplace: true });
    expect(ligne('pneus')).toMatchObject({ statut: 'bientot', restant: 'dans 2 mois' });
    expect(ligne('pneus').quand).toMatch(/^Contrôle vers 20.000 km ou janvier 2027$/);
    le('2027-03-01');
    expect(ligne('pneus')).toMatchObject({ statut: 'bientot', quand: 'À faire contrôler', restant: 'à faire regarder à la prochaine révision' }); // d'origine : rien d'alarmant (essai 58)
  });

  it('utilitaire déclaré après coup : la fenêtre pollution déjà passée n’est pas un retard affirmé', () => {
    const { app, vehiculeId, t, le } = creer({ marque: 'Citroën', modele: 'Berlingo', energie: 'GO', km: '176000', miseEnCirculation: '2019-05-03', utilitaire: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-04-28' });
    expect(t().echeances.some((e) => /pollution/i.test(e.libelle))).toBe(false);
    // Quinzième essai : rien n'est affirmé, mais la question est posée (un oubli se paie comme un contrôle manquant).
    const pollution = [t().prioritaire, ...t().suivantes, ...t().autres].filter((a) => a && /pollution/i.test(a.titre));
    expect(pollution.map((a) => a!.titre)).toEqual(['Contrôle pollution complémentaire : était-il fait avant le 27/04/2026 ?']);
    const fait = app.noter('contrôle pollution fait', vehiculeId);
    expect(JSON.stringify([t().prioritaire, t().suivantes, t().autres])).not.toMatch(/pollution/i);
    app.cockpit.annulerLot(fait.lotId!);
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-20', remplace: true });
    le('2027-09-01');
    expect(t().echeances.some((e) => /pollution/i.test(e.libelle))).toBe(true);
  });

  it('gros rouleur : la ligne dit aussi vers quel mois les kilomètres seront atteints', () => {
    const { app, vehiculeId, ligne, le } = creer({ marque: 'Citroën', modele: 'Berlingo', energie: 'GO', km: '150000', miseEnCirculation: '2019-05-03' }, '2026-02-15');
    le('2026-11-16');
    app.noter('176000 km', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-09-10', km: '168000', remplace: true });
    expect(ligne('vidange').restant!.replace(/\s/g, ' ')).toBe('dans 7 000 km');
    expect(ligne('vidange').aCeRythme).toMatch(/^vers (janvier|février) 2027$/);
  });

  it('plaquettes mesurées au-dessus du repère : la fiche dit que c’est bon', () => {
    const { app, vehiculeId, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-10', mm: '5', ou: 'avant' });
    expect(ligne('plaquettes').detail).toMatch(/5 mm à l’avant, mesuré le 10 nov\. 2026 : à suivre, à changer à 3 mm\./);
    expect(ligne('plaquettes').detail.length).toBeLessThanOrEqual(120);
  });

  it('kilométrage refusé : le message dit où corriger le relevé s’il est faux', () => {
    const { app, vehiculeId } = creer({ km: '17600' });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-09-10', km: '168000' })).toThrow(/corrigez-le d’abord dans « Compteur »/);
  });
});

describe('sixième essai à froid : notes dictées', () => {
  const creer = () => {
    let maintenant = new Date('2026-11-16T10:00:00Z');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid6n-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '124000', miseEnCirculation: '2021-09-09' });
    const t = () => app.tableauDeBord(vehiculeId);
    const ligne = (cle: string) => t().essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, vehiculeId, t, ligne, le: (j: string) => { maintenant = new Date(`${j}T10:00:00Z`); } };
  };

  it('rendez-vous : « jeudi 26 » est le 26, « le 15 » le prochain 15, une date passée ne part pas dans un an', () => {
    const j = '2026-11-16';
    expect(rendezVousDit('rdv garage jeudi 26', j)).toBe('2026-11-26');
    expect(rendezVousDit('rdv garage lundi 30', j)).toBe('2026-11-30');
    expect(rendezVousDit('rdv garage jeudi 3', j)).toBe('2026-12-03');
    expect(rendezVousDit('rdv garage le 15', j)).toBe('2026-12-15');
    expect(rendezVousDit('rdv garage jeudi 8h', j)).toBe('2026-11-19');
    expect(rendezVousDit('rdv garage dans 15 jours', j)).toBe('2026-12-01');
    expect(rendezVousDit('rdv garage jeudi 26 novembre', j)).toBe('2026-11-26');
    expect(rendezVousDit('rdv garage le 10 novembre', j)).toBeNull();
  });

  it('« ct réservé le 12 janvier » : un rendez-vous à venir, pas un contrôle passé', () => {
    const { app, vehiculeId, ligne } = creer();
    const r = app.noter('ct réservé le 12 janvier', vehiculeId);
    expect(r.explication).toBe('Noté, avec un rappel pour mardi 12/01/2027.');
    expect(r.proposition).toBeUndefined();
    expect(ligne('ct').statut).not.toBe('ok'); // toujours à vérifier, rien n'est marqué passé
  });

  it('un prix dans la phrase ne fait pas oublier l’entretien ; un devis n’est ni un entretien ni une dépense', () => {
    const { app, vehiculeId, ligne, t } = creer();
    expect(app.noter('vidange faite le 2/10 facture 189€', vehiculeId).explication).toMatch(/^Vidange : c’est noté, le 2 octobre/);
    expect(ligne('vidange').statut).toBe('ok');
    expect(app.noter('plaquettes changées hier 240 euros', vehiculeId).explication).toMatch(/^Plaquettes de frein : c’est noté, hier/);
    expect(lirePhrasesEntretien('devis vidange 189 euros reçu hier', '2026-11-16')).toBeNull();
    app.noter('devis vidange 189 euros reçu hier', vehiculeId);
    expect(t().dernieres[0]!.titre).not.toBe('Dépense');
  });

  it('une distance parcourue n’est pas un relevé de compteur', () => {
    const { app, vehiculeId, t } = creer();
    app.noter('j’ai fait 500 km ce week-end', vehiculeId);
    app.noter('aller retour Lyon 900 km', vehiculeId);
    expect(t().kilometrage.releves.map((r) => r.km)).toEqual([124000]);
    expect(app.noter('124500 au compteur', vehiculeId).explication).toBe('Compteur mis à jour : 124 500 km.'.replace('124 500', (124500).toLocaleString('fr-FR')));
  });

  it('compteur dit de plusieurs façons', () => {
    for (const [p, n] of [['compteur 125k', 125000], ['j’en suis à 126 000', 126000], ['km 127000', 127000], ['124500', 124500], ['124500 au compteur', 124500]] as const) expect(compteurDit(p), p).toBe(n);
    for (const p of ['124 500 km', 'vidange à 125000', '1234', 'rdv le 12']) expect(compteurDit(p), p).toBeNull();
  });

  it('deux relevés à deux jours d’écart ne font pas un rythme : aucune date de vidange extrapolée', () => {
    const { app, vehiculeId, t, le } = creer();
    app.noter('vidange faite hier à 124000', vehiculeId);
    le('2026-11-17');
    app.noter('124 900 km', vehiculeId);
    expect(t().kilometrage.rythmeJournalier).toBeNull();
    const e = t().echeances.find((x) => /^Vidange/.test(x.libelle))!;
    expect(e.date > '2027-03-01').toBe(true);
  });

  it('compteur corrigé le jour même : le kilométrage de la facture passe ensuite', () => {
    const { app, vehiculeId, ligne } = creer();
    expect(() => app.noter('vidange faite hier 124800 km', vehiculeId)).toThrow(/corrigez-le d’abord dans « Compteur »/);
    app.noter('compteur 124900 km', vehiculeId);
    app.noter('vidange faite hier 124800 km', vehiculeId);
    expect(ligne('vidange').detail).toMatch(/à 124.800 km/);
  });
});

describe('sixième essai à froid : reste', () => {
  const creer = (corps: Record<string, unknown> = {}, jour = '2026-11-16') => {
    let maintenant = new Date(`${jour}T10:00:00Z`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid6r-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '124000', miseEnCirculation: '2021-09-09', ...corps });
    return { app, vehiculeId, t: () => app.tableauDeBord(vehiculeId), le: (j: string) => { maintenant = new Date(`${j}T10:00:00Z`); } };
  };

  it('« rdv garage annulé » retire le rappel du rendez-vous', () => {
    const { app, vehiculeId } = creer();
    app.noter('rdv garage jeudi 8h', vehiculeId);
    expect(app.penseBetes(vehiculeId).filter((p) => p.date).length).toBe(1);
    expect(app.noter('rdv garage annulé', vehiculeId).explication).toBe('Ajouté à vos notes. Le rappel du 19/11/2026 est retiré.');
    expect(app.penseBetes(vehiculeId).filter((p) => p.date).length).toBe(0);
  });

  it('deux rendez-vous : celui que la note nomme est retiré, sinon rien n’est retiré d’office', () => {
    const { app, vehiculeId } = creer();
    app.noter('rdv garage jeudi 8h', vehiculeId);
    app.noter('rdv pneus le 15', vehiculeId);
    expect(app.noter('rdv annulé', vehiculeId).explication).toMatch(/touchez-le dans vos notes/);
    expect(app.penseBetes(vehiculeId).filter((p) => p.date).length).toBe(2);
    app.noter('rdv pneus annulé', vehiculeId);
    expect(app.penseBetes(vehiculeId).filter((p) => p.date).map((p) => p.date)).toEqual(['2026-11-19']);
  });

  it('entretien dit avec son prix : le rappel est mis à jour et la dépense gardée, les deux annulables', () => {
    const { app, vehiculeId, t } = creer();
    const r = app.noter('vidange faite hier 189 euros', vehiculeId);
    expect(r.explication).toMatch(/^Vidange : c’est noté, [^.]+/);
    expect(t().depenses.totalCentimes).toBe(18900);
    expect(t().kilometrage.releves.length).toBe(1);
    for (const l of r.lots ?? []) app.cockpit.annulerLot(l);
    expect(t().depenses.totalCentimes).toBe(0);
    expect(t().essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).toBe('inconnu');
  });

  it('utilitaire dans sa fenêtre pollution : la note « contrôle pollution fait » retire le rappel', () => {
    const { app, vehiculeId, t } = creer({ marque: 'Citroën', modele: 'Berlingo', miseEnCirculation: '2019-05-03', utilitaire: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-12-20' });
    expect(t().echeances.some((e) => /pollution/i.test(e.libelle))).toBe(true);
    app.noter('contrôle pollution pas encore fait', vehiculeId);
    expect(t().echeances.some((e) => /pollution/i.test(e.libelle))).toBe(true);
    app.noter('contrôle pollution fait le 10/11/2026', vehiculeId);
    expect(t().echeances.some((e) => /pollution/i.test(e.libelle))).toBe(false);
    expect(t().essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).toBe('Jusqu’au 19 déc. 2027');
  });
});

describe('septième lot : rendez-vous, validité du contrôle, projets de pneus', () => {
  const creer = (jour = '2026-11-16') => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-lot7-')), () => new Date(`${jour}T10:00:00Z`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '124000', miseEnCirculation: '2021-09-09' });
    return { app, vehiculeId, t: () => app.tableauDeBord(vehiculeId) };
  };

  it('l’heure dite est lue, et seulement une heure plausible', () => {
    expect(heureDite('rdv garage jeudi 26 à 8h30')).toBe('08:30');
    expect(heureDite('rdv ct le 3 décembre à 14 h')).toBe('14:00');
    expect(heureDite('rdv 9:15 chez Midas')).toBe('09:15');
    expect(heureDite('rdv garage jeudi')).toBeNull();
    expect(heureDite('rdv dans 2h')).toBeNull();
    expect(heureDite('rdv à 3h du matin')).toBeNull();
    expect(heureDite('vidange 15 000 km')).toBeNull();
  });

  it('« ce soir », « la semaine prochaine », contre-visite : un rappel daté, dit comme tel', () => {
    // Le 16/11/2026 est un lundi : « la semaine prochaine » part le lundi 23.
    expect(rendezVous('rdv ce soir chez midas', J)).toEqual({ date: J });
    expect(rendezVous('rdv garage la semaine prochaine', J)).toEqual({ date: '2026-11-23', debutDeSemaine: true });
    expect(rendezVous('rdv garage mardi la semaine prochaine', J)?.debutDeSemaine).toBeUndefined();
    expect(rendezVous('contre-visite le 12 décembre', J)).toEqual({ date: '2026-12-12' });
    expect(rendezVous('contre-visite le 12 décembre à 10h', J)).toEqual({ date: '2026-12-12', heure: '10:00' });
    // Une contre-visite passée, ou à prendre, n'est pas un rendez-vous.
    expect(rendezVous('contre-visite passée le 12 novembre', J)).toBeNull();
    expect(rendezVous('contre-visite à prendre avant le 12 décembre', J)).toBeNull();
    const { app, vehiculeId } = creer();
    expect(app.noter('rdv garage la semaine prochaine', vehiculeId).explication).toBe('Noté, avec un rappel lundi 23/11/2026, au début de la semaine : le jour n’est pas dit.');
    expect(app.noter('rdv ce soir chez midas', vehiculeId).explication).toBe('Noté, avec un rappel aujourd’hui.');
    expect(app.noter('rdv garage jeudi 26 à 8h30', vehiculeId).explication).toBe('Noté, avec un rappel pour jeudi 26/11/2026 à 8 h 30.');
    expect(app.noter('contre-visite le 12 décembre à 10h', vehiculeId).explication).toBe('Noté, avec un rappel pour samedi 12/12/2026 à 10 h.');
  });

  it('le calendrier reprend l’heure du rendez-vous, avec un rappel la veille et une heure avant', () => {
    const { app, vehiculeId } = creer();
    app.noter('rdv garage jeudi 26 à 8h30', vehiculeId);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    const evt = ics.split('BEGIN:VEVENT').find((x) => /rdv garage/.test(x))!;
    expect(evt).toContain('DTSTART:20261126T083000');
    expect(evt).toContain('DTEND:20261126T093000');
    expect(evt).toMatch(/SUMMARY:.*· 8 h 30/);
    expect(evt.match(/TRIGGER:[^\r\n]+/g)).toEqual(['TRIGGER:-P1D', 'TRIGGER:-PT1H']);
    // Sans heure : la journée entière, comme avant.
    app.noter('rdv pneus le 3 décembre', vehiculeId);
    const autre = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => /rdv pneus/.test(x))!;
    expect(autre).toContain('DTSTART;VALUE=DATE:20261203');
  });

  it('une date limite qui ne colle pas avec la date du contrôle est signalée, rien n’est appliqué', () => {
    const r = lire('ct fait le 4 septembre 2025 valable jusqu’au 10 octobre 2027');
    expect(r).toMatchObject({ doute: true, entretiens: [{ type: 'ct', date: '2025-09-04' }], ecartCt: { dite: '2027-10-10', attendue: '2027-09-03' } });
    // Concordantes : la date limite est gardée telle quelle.
    expect(lire('ct fait le 4 septembre 2025 valable jusqu’au 3 septembre 2027')?.entretiens[0]).toMatchObject({ type: 'ct-validite', date: '2027-09-03' });
    const { app, vehiculeId, t } = creer();
    const n = app.noter('ct fait le 4 septembre 2025 valable jusqu’au 10 octobre 2027', vehiculeId);
    expect(n.proposition?.question).toBe('Un contrôle passé le 04/09/2025 est valable jusqu’au 03/09/2027, pas le 10/10/2027. Vérifiez la vignette du pare-brise. Noter le contrôle du 04/09/2025 ?');
    expect(t().essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).not.toContain('2027');
  });

  it('« pneus à changer avant l’hiver » reste une note : aucun pneu neige déclaré monté', () => {
    const { app, vehiculeId } = creer();
    for (const phrase of ['pneus à changer avant l’hiver', 'penser à monter les pneus neige', 'pneus hiver à mettre bientôt']) {
      const r = app.noter(phrase, vehiculeId);
      expect([...app.cockpit.etat().assertions.values()].filter((a) => a.lotId === r.lotId).map((a) => a.predicat)).toEqual(['observation.symptome']);
    }
    expect(app.penseBetes(vehiculeId).map((p) => p.texte)).toContain('pneus à changer avant l’hiver');
    // Le montage fait, lui, est toujours compris.
    const fait = app.noter('pneus hiver montés hier', vehiculeId);
    expect([...app.cockpit.etat().assertions.values()].filter((a) => a.lotId === fait.lotId).map((a) => a.predicat)).toContain('pneu.montage');
  });

  it('mesures invraisemblables refusées : 11 mm de pneu, 21 mm de plaquettes', () => {
    const { app, vehiculeId } = creer();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: J, mm: '11', ou: 'tous' })).toThrow(/0 à 10/);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: J, mm: '21', ou: 'avant' })).toThrow(/0 à 20/);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: J, mm: '8', ou: 'tous' })).not.toThrow();
  });
});

describe('septième essai à froid : rendez-vous et calendrier', () => {
  const creer = (jour = '2026-11-16') => {
    let maintenant = new Date(`${jour}T10:00:00Z`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid7-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '308', energie: 'ES', km: '87000', miseEnCirculation: '2019-03-10' });
    return { app, vehiculeId, t: () => app.tableauDeBord(vehiculeId), le: (j: string) => { maintenant = new Date(`${j}T10:00:00Z`); } };
  };
  const evenement = (ics: string, motif: RegExp) => ics.replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => motif.test(x));

  it('une vidange due « ce mois-ci » part au calendrier, le lendemain', () => {
    const { app, vehiculeId } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', approx: true });
    const evt = evenement(app.agenda(vehiculeId), /Vidange/);
    expect(evt).toContain('DTSTART;VALUE=DATE:20261117');
    expect(evt).toMatch(/SUMMARY:Vidange · .*en novembre 2026/);
    expect(evt).toContain('TRIGGER:PT9H');
    expect(app.rappels(730).find((r) => /Vidange/.test(r.libelle))).toMatchObject({ auMois: true });
  });

  it('« rdv pneus demain matin » : la veille à 18 h, puis le jour même à 7 h', () => {
    const { app, vehiculeId } = creer();
    expect(app.noter('rdv pneus demain matin', vehiculeId).explication).toBe('Noté, avec un rappel pour mardi 17/11/2026.');
    const evt = evenement(app.agenda(vehiculeId), /rdv pneus/)!;
    expect(evt.match(/TRIGGER:[^\r\n]+/g)).toEqual(['TRIGGER:-PT6H', 'TRIGGER:PT7H']);
  });

  it('« rdv décalé à jeudi » déplace le rendez-vous et garde son heure', () => {
    const { app, vehiculeId } = creer();
    app.noter('rdv garage mardi 14h', vehiculeId);
    expect(app.noter('rdv décalé à jeudi', vehiculeId).explication).toBe('Rendez-vous déplacé au jeudi 19/11/2026 à 14 h. L’ancien rappel du 17/11/2026 est retiré.');
    const avenir = app.penseBetes(vehiculeId).filter((p) => p.date && p.etat !== 'fait');
    expect(avenir.map((p) => [p.date, p.texte])).toEqual([['2026-11-19', 'rdv garage mardi (déplacé au jeudi 19/11/2026 à 14 h)']]);
    expect(evenement(app.agenda(vehiculeId), /déplacé/)).toContain('DTSTART:20261119T140000');
    // Une nouvelle heure dite remplace l'ancienne.
    expect(app.noter('rdv reporté au 26 à 9h', vehiculeId).explication).toMatch(/^Rendez-vous déplacé au jeudi 26\/11\/2026 à 9 h\./);
    expect(evenement(app.agenda(vehiculeId), /déplacé/)).toContain('DTSTART:20261126T090000');
  });

  it('« garage la semaine prochaine » : un rappel ; une date de rendez-vous passée est dite', () => {
    const { app, vehiculeId, le } = creer();
    expect(app.noter('garage la semaine prochaine pour les plaquettes', vehiculeId).explication).toMatch(/rappel lundi 23\/11\/2026/);
    le('2027-01-26');
    expect(app.noter('contre-visite le 3 décembre 10h30', vehiculeId).explication).toBe('Ajouté à vos notes. Cette date est déjà passée : aucun rappel n’est créé. Pour une date de l’an prochain, ajoutez l’année.');
  });

  it('un rendez-vous passé n’est plus « à faire » : il se range, sans retard affiché', () => {
    const { app, vehiculeId, t, le } = creer();
    app.noter('rdv garage mardi 14h', vehiculeId);
    app.noter('changer les essuie-glaces', vehiculeId);
    le('2027-01-26');
    const p = app.penseBetes(vehiculeId).find((x) => /rdv garage/.test(x.texte))!;
    expect(p.etat).toBe('passe');
    expect([t().prioritaire, ...t().suivantes].map((a) => a?.titre ?? '').some((x) => /rdv garage/.test(x))).toBe(false);
  });
});

describe('septième essai à froid : contre-visite et validité du contrôle', () => {
  const creer = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid7ct-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero', energie: 'GO', km: '142000', miseEnCirculation: '2015-06-12' });
    return { app, vehiculeId, ct: () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')! };
  };

  it('la contre-visite ne repousse pas la validité : elle part du contrôle initial', () => {
    const { app, vehiculeId, ct } = creer();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-20', remplace: true });
    expect(ct().dernierControle).toBe('2026-10-20');
    app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2026-11-05' });
    expect(ct().quand).toBe('Jusqu’au 19 oct. 2028');
    expect(() => app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2026-10-01' })).toThrow(/deux mois/);
  });

  it('notes : « contre-visite ok le 5 novembre », « ct fait le 20/10, contre-visite le 5/11 »', () => {
    const a = creer();
    a.app.declarerEntretien(a.vehiculeId, { type: 'ct', date: '2026-10-20', remplace: true });
    expect(a.app.noter('contre-visite ok le 5 novembre', a.vehiculeId).explication).toBe('Contre-visite du 05/11/2026 notée. La validité part du contrôle du 20/10/2026 : jusqu’au 19 oct. 2028.');
    expect(a.ct().quand).toBe('Jusqu’au 19 oct. 2028');
    const b = creer();
    b.app.noter('ct fait le 20/10/2026, contre-visite le 5/11/2026', b.vehiculeId);
    expect(b.ct().quand).toBe('Jusqu’au 19 oct. 2028');
    const c = creer();
    const r = c.app.noter('ct le 20 octobre avec contre-visite', c.vehiculeId);
    expect(r.proposition).toMatchObject({ question: 'Contrôle technique du 20/10/2026 avec contre-visite à passer au plus tard le 20/12/2026 : l’enregistrer ?', entretiens: [{ type: 'ct-defavorable', date: '2026-10-20' }] });
    const d = creer();
    expect(d.app.noter('contre-visite favorable le 05/11/2026', d.vehiculeId).explication).toMatch(/date du contrôle d’origine/);
    expect(contreVisiteDite('contre-visite à passer avant le 20 décembre', J)).toBeNull();
    expect(contreVisiteDite('contre-visite ratée le 5 novembre', J)).toBeNull();
  });

  it('une date limite qui contredit le contrôle connu est demandée, pas écrite d’office', () => {
    const { app, vehiculeId, ct } = creer();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-20', remplace: true });
    const r = app.noter('ct valable jusqu’au 4/11/2027', vehiculeId);
    expect(r.proposition?.question).toBe('D’après votre contrôle du 20/10/2026, il est valable jusqu’au 19/10/2028. Remplacer par le 04/11/2027 ?');
    expect(ct().quand).toBe('Jusqu’au 19 oct. 2028');
  });

  it('après une date limite indiquée, redire le contrôle n’est pas « déjà à jour »', () => {
    const { app, vehiculeId } = creer();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-20', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-11-04' });
    expect(app.noter('contrôle technique le 20/10/2026', vehiculeId).explication).not.toMatch(/déjà à jour/);
  });
});

describe('septième essai à froid : mesures et deux voitures', () => {
  const garage = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid7m-')), () => new Date('2026-11-16T10:00:00Z'));
    const clio = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', km: '156000', miseEnCirculation: '2017-04-02' }).vehiculeId;
    const zoe = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '48000', miseEnCirculation: '2020-06-01' }).vehiculeId;
    const ligne = (v: string, cle: string) => app.tableauDeBord(v).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, clio, zoe, ligne };
  };

  it('une mesure qui nomme l’autre voiture va sur elle, même avec la marque commune', () => {
    const { app, clio, zoe, ligne } = garage();
    for (const t of ['zoé : pneus avant 3,5 mm', 'Renault Zoe pneus arrière 4 mm']) {
      const r = app.noter(t, clio);
      expect(r.vehiculeId).toBe(zoe);
      expect(r.explication).toMatch(/^Pour RENAULT ZOE : pneus : (3,5|4) mm[^.]* noté/);
    }
    expect(ligne(clio, 'pneus').statut).toBe('inconnu');
    expect(ligne(zoe, 'pneus').detail).toMatch(/3,5/);
    // « 308 km » ne parle pas d'une voiture nommée 308.
    expect(app.noter('Renault Clio pneus avant 5 mm', clio).vehiculeId).toBe(clio);
  });

  it('« changé les pneus avant hier » : deux lectures, une question', () => {
    const { app, clio } = garage();
    const r = app.noter('changé les pneus avant hier', clio);
    expect(r.proposition?.question).toMatch(/^« Avant hier » se lit de deux façons/);
    expect(app.noter('pneus changés avant-hier', clio).proposition).toBeUndefined();
  });

  it('plaquettes à 4 mm : à surveiller, contrôle dans 6 mois, pas dans 2 ans', () => {
    const { app, clio, ligne } = garage();
    app.declarerEntretien(clio, { type: 'plaquettes-mesure', date: '2026-11-15', mm: '4', ou: 'avant' });
    const l = ligne(clio, 'plaquettes');
    expect(l.detail).toMatch(/à suivre, à changer à 3 mm/);
    expect(l.quand).toMatch(/mai 2027/);
    app.declarerEntretien(clio, { type: 'plaquettes-mesure', date: '2026-11-16', mm: '8', ou: 'avant', remplace: true });
    expect(ligne(clio, 'plaquettes').detail).toMatch(/: bon, à changer à 3 mm/);
  });
});

describe('veille du 16/11 : à dire au garage', () => {
  it('réunit remarques et notes ouvertes, sans les rendez-vous ni ce qui est fait', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-garage-')), () => new Date('2026-11-16T10:00:00Z'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '64000', miseEnCirculation: '2018-02-01' });
    expect(app.aDireAuGarage(vehiculeId).vide).toBe(true);
    app.noter('bruit à l’avant en freinant', vehiculeId);
    app.noterPenseBete(vehiculeId, 'demander le prix des balais d’essuie-glace', '', '');
    app.noter('rdv garage jeudi 9h', vehiculeId);
    const d = app.aDireAuGarage(vehiculeId);
    expect(d.remarques.map((x) => x.texte)).toEqual(['bruit à l’avant en freinant']);
    expect(d.autres.map((x) => x.texte)).toEqual(['demander le prix des balais d’essuie-glace']);
    expect(d.texte).toMatch(/^PEUGEOT 208.*64 000 km\n\nCe que j’ai remarqué :\n- bruit à l’avant en freinant \(16\/11\/2026\)/);
    expect(d.texte).not.toMatch(/rdv/);
  });
});

describe('huitième essai à froid', () => {
  const creer = (jour = '2026-11-16', voiture: Record<string, string> = { marque: 'Volkswagen', modele: 'Golf', energie: 'GO', km: '171000', miseEnCirculation: '2015-03-10' }) => {
    let maintenant = new Date(`${jour}T10:00:00Z`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid8-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule(voiture);
    return { app, vehiculeId, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)!, le: (j: string) => { maintenant = new Date(`${j}T10:00:00Z`); } };
  };
  const evenements = (ics: string) => ics.replace(/\r\n /g, '').split('BEGIN:VEVENT').slice(1);

  it('« plaquettes changées vendredi », écrit le vendredi : c’est aujourd’hui, pas la semaine d’avant', () => {
    expect(lirePhrasesEntretien('plaquettes changées vendredi', '2026-11-20')?.entretiens[0]?.date).toBe('2026-11-20');
    expect(lirePhrasesEntretien('plaquettes changées vendredi dernier', '2026-11-20')?.entretiens[0]?.date).toBe('2026-11-13');
    expect(lirePhrasesEntretien('vidange faite lundi', '2026-11-20')?.entretiens[0]?.date).toBe('2026-11-16');
  });

  it('« je roule environ 25000 km par an » : le rythme compte pour la vidange, qui passe en retard au retour', () => {
    const { app, vehiculeId, ligne, le } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', approx: true });
    expect(app.noter('je roule environ 25000 km par an', vehiculeId).explication).toMatch(/^Noté : environ 25\s000 km par an\. .*Vidange : vers 173\s500 km/);
    le('2027-02-20');
    expect(ligne('vidange')).toMatchObject({ statut: 'depasse', quand: 'À faire maintenant' });
    expect(ligne('vidange').restant).toMatch(/en retard d’environ 4\s\d00 km/);
  });

  it.each([['je roule environ 25000 km par an', 25000], ['25 000 km/an', 25000], ['je fais 15k par an', 15000], ['environ 8000 bornes par an', 8000]])('« %s » dit le rythme', (t, n) => {
    expect(kmParAnDit(t)).toBe(n);
  });
  it.each(['combien de km par an ?', 'avant je faisais 30000 km par an', 'ma femme fait 10000 km par an', '25 km par an'])('« %s » ne dit rien', (t) => {
    expect(kmParAnDit(t)).toBeNull();
  });

  it('le rythme dit après le dernier relevé prime sur le rythme observé', () => {
    const { app, vehiculeId, le } = creer('2026-09-01');
    le('2026-11-01');
    app.noter('173000 km', vehiculeId);
    le('2026-11-16');
    app.noter('je roule 30000 km par an', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).kilometrage.rythmeJournalier! * 365).toBeCloseTo(30000, -1);
  });

  it('le calendrier garde le même identifiant pour la vidange et dit ses kilomètres', () => {
    const { app, vehiculeId } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', approx: true });
    const avant = evenements(app.agenda(vehiculeId)).find((e) => /Vidange/.test(e))!;
    app.noter('je roule environ 25000 km par an', vehiculeId);
    const apres = evenements(app.agenda(vehiculeId)).find((e) => /Vidange/.test(e))!;
    expect(apres.match(/UID:\S+/)![0]).toBe(avant.match(/UID:\S+/)![0]);
    expect(apres).toMatch(/SUMMARY:Vidange · .* · à 173 500 km ou vers décembre 2026/);
    expect(apres).toMatch(/SEQUENCE:\d+/);
  });

  it('un vieux relevé seul avance au rythme moyen depuis la mise en circulation', () => {
    const { app, vehiculeId, le } = creer();
    le('2027-05-16');
    const e = app.tableauDeBord(vehiculeId).essentiel!;
    expect(e.kmSur).toBe(false);
    expect(e.kmPropose!).toBeGreaterThan(171000);
  });

  it('« ct ok jusqu’au 12/2027 » : le mois de la vignette, demandé avec un rappel dès le 1er', () => {
    const { app, vehiculeId } = creer('2026-11-16', { marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '63500', miseEnCirculation: '2020-06-10' });
    const r = app.noter('ct ok jusqu’au 12/2027', vehiculeId);
    expect(r.proposition?.question).toBe('Mettre à jour vos rappels : contrôle technique à refaire en décembre 2027 au plus tard (rappel dès le 1er) ?');
    expect(r.proposition?.entretiens[0]).toMatchObject({ type: 'ct-validite', date: '2027-12-01' });
  });

  it('une note de mesure dit ce qu’elle change, et « plaquettes changées » n’invente pas l’arrière', () => {
    const { app, vehiculeId } = creer('2026-11-20', { marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '63500', miseEnCirculation: '2020-06-10' });
    expect(app.noter('le garagiste dit plaquettes a 3mm faut changer', vehiculeId).explication).toBe('Plaquettes de frein : 3 mm noté au 20/11/2026. À changer. Votre texte est gardé dans vos notes.');
    app.noter('plaquettes changées vendredi', vehiculeId);
    const ops = app.historique(vehiculeId).flatMap((h: { faits?: string[]; titre?: string }) => JSON.stringify(h)).join(' ');
    expect(ops).not.toMatch(/plaquettes de frein arrière/i);
  });

  it('« À dire au garage » laisse de côté ce qui est réglé', () => {
    const { app, vehiculeId, le } = creer('2026-11-16', { marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '63500', miseEnCirculation: '2020-06-10' });
    app.noter('bruit qd je freine', vehiculeId);
    app.noter('voyant moteur allumé ce matin', vehiculeId);
    app.noter('ct ok jusqu’au 12/2027', vehiculeId);
    app.noter('ct ok jusqu’au 12/2027', vehiculeId);
    le('2026-11-20');
    app.noter('plaquettes changées aujourd’hui', vehiculeId);
    expect(app.noter('pneu arriere droit crevé reparé', vehiculeId).explication).toBe('Ajouté à vos notes, sur le cockpit.');
    const g = app.aDireAuGarage(vehiculeId);
    expect(g.remarques.map((r) => r.texte)).toEqual(['voyant moteur allumé ce matin']);
    expect(g.autres).toEqual([]);
  });
});

describe('neuvième lot : rendez-vous du jour même', () => {
  it('« rdv garage vendredi 8h30 » écrit le vendredi à 7 h : c’est aujourd’hui ; à 10 h, c’est vendredi prochain', () => {
    expect(rendezVous('rdv garage vendredi 8h30', '2026-11-20', '07:05')?.date).toBe('2026-11-20');
    expect(rendezVous('rdv garage vendredi 8h30', '2026-11-20', '10:00')?.date).toBe('2026-11-27');
    expect(rendezVous('rdv garage vendredi prochain 8h30', '2026-11-20', '07:05')?.date).toBe('2026-11-27');
    expect(rendezVous('rdv garage vendredi', '2026-11-20', '07:05')?.date).toBe('2026-11-27');
  });
  it('dans une note, avec l’heure du téléphone', () => {
    let maintenant = new Date('2026-11-20T07:05:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid9-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '63500', miseEnCirculation: '2020-06-10' });
    expect(app.noter('rdv garage vendredi 8h30', vehiculeId).explication).toBe('Noté, avec un rappel aujourd’hui à 8 h 30.');
  });
});

describe('neuvième lot : compteur repris', () => {
  it('le compteur proposé (dernier relevé de la semaine) garde sa date : pas de relevé neuf au jour de l’entretien', () => {
    let maintenant = new Date('2026-11-14T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid9b-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '63500', miseEnCirculation: '2020-06-10' });
    maintenant = new Date('2026-11-20T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-11-20', km: '63 500' });
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier).toMatchObject({ date: '2026-11-14', km: 63500 });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')!.quand).toMatch(/83.500 km/);
  });
});

describe('dixième lot : rappel de vidange dit en une phrase', () => {
  it('« vidange tous les 20 000 km », « tous les 2 ans ou 30000 km », « chaque année » ; ni une question, ni un passé', () => {
    expect(intervalleVidangeDit('vidange tous les 20 000 km')).toEqual({ mois: null, km: 20000 });
    expect(intervalleVidangeDit("ma vidange c'est tous les 2 ans ou 30000 km")).toEqual({ mois: 24, km: 30000 });
    expect(intervalleVidangeDit('le garage dit vidange tous les 10 000 km ou 1 an')).toEqual({ mois: 12, km: 10000 });
    expect(intervalleVidangeDit('vidange chaque année')).toEqual({ mois: 12, km: null });
    expect(intervalleVidangeDit('vidange tous les 15k')).toEqual({ mois: null, km: 15000 });
    expect(intervalleVidangeDit('vidange tous les 6 mois')).toEqual({ mois: 6, km: null });
    expect(intervalleVidangeDit('vidange faite il y a 2 ans')).toBeNull();
    expect(intervalleVidangeDit('vidange tous les combien ?')).toBeNull();
    expect(intervalleVidangeDit('vidange tous les 150000 km')).toBeNull();
    expect(intervalleVidangeDit('je roule 20000 km par an')).toBeNull();
  });

  it('la note règle le rappel, garde ce qui n’est pas dit, et se défait d’un geste', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-intervalle-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroën', modele: 'C3', energie: 'ES', km: '54000', miseEnCirculation: '2019-03-10' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-10', km: '50 000' });
    const repere = () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!.repere;
    const r = app.noter('vidange tous les 20 000 km', vehiculeId);
    expect(r.explication).toMatch(/^Rappel de vidange : tous les 20.000 km ou 1 an\. Prochaine vidange : /);
    expect(repere()).toMatchObject({ km: 20000, mois: 12, personnel: true });
    app.noter('vidange tous les 2 ans', vehiculeId);
    expect(repere()).toMatchObject({ km: 20000, mois: 24 });
    for (const l of app.noter('vidange tous les ans ou 10000 km', vehiculeId).lots!) app.cockpit.annulerLot(l);
    expect(repere()).not.toMatchObject({ km: 10000 });
    // Rien n'encombre les notes : c'est un réglage, pas un pense-bête.
    expect(app.penseBetes(vehiculeId).some((p) => /tous les/.test(p.texte))).toBe(false);
  });
});

describe('relecture : rappel de vidange dit sur une électrique', () => {
  it('« vidange tous les 20 000 km » sur une électrique ne crée aucun rappel', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-intervalle-el-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoé', energie: 'EL', km: '30000', miseEnCirculation: '2021-03-10' });
    expect(app.noter('vidange tous les 20 000 km', vehiculeId).explication).not.toMatch(/^Rappel de vidange/);
  });
});

describe('dixième essai à froid', () => {
  it('« vidange tout les 10000 km » : la faute courante est comprise', () => {
    expect(intervalleVidangeDit('vidange tout les 10000 km')).toEqual({ mois: null, km: 10000 });
    expect(intervalleVidangeDit('vidange ts les 2 ans')).toEqual({ mois: 24, km: null });
  });

  it('un contrôle « fait le » ne se dit ni « Favorable » ni « sans contre-visite » dans l’historique, et l’échéance en km s’arrondit vers le bas', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid10-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '101900', miseEnCirculation: '2014-06-03' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-01' });
    const tout = JSON.stringify(app.historique(vehiculeId));
    expect(tout).not.toMatch(/Résultat : Favorable/);
    expect(tout).toMatch(/Résultat : non indiqué \(date donnée par vous\)/);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).toMatch(/2028/);
    app.definirIntervalle(vehiculeId, 'vidange', '12', '10000');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-16', km: '102 050' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!.quand).toMatch(/^Vers 112.000 km/);
  });
});

describe('dixième essai à froid : gros rouleur', () => {
  it('« non en fait vidange tous les 15k bornes », « 15000 kms » ; ce qui dit autre chose est gardé en note', () => {
    expect(intervalleVidangeDit('non en fait vidange tous les 15k bornes')).toEqual({ mois: null, km: 15000 });
    expect(intervalleVidangeDit('vidange tous les 15000 kms')).toEqual({ mois: null, km: 15000 });
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid10k-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Corolla', energie: 'EH', km: '210000', miseEnCirculation: '2021-09-15' });
    const r = app.noter('vidange tous les 10000km, je roule beaucoup', vehiculeId);
    expect(r.explication).toMatch(/^Ajouté à vos notes\. Rappel de vidange : tous les 10.000 km/);
    expect(app.penseBetes(vehiculeId).some((p) => /je roule beaucoup/.test(p.texte))).toBe(true);
    // Deux semaines de relevés suffisent pour un rythme.
    maintenant = new Date('2026-11-30T10:00:00');
    app.cockpit.noter('212300 km', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).kilometrage.rythmeJournalier).toBeGreaterThan(150);
  });
});

describe('onzième essai à froid', () => {
  it('« ct fait 12/02/2027 contre visite » pose la question ; « contre visite faite 05/03 » est comprise', () => {
    expect(contreVisiteDite('ct fait 12/02/2027 contre visite', '2027-05-17')).toEqual({ controle: '2027-02-12', contreVisite: null });
    expect(contreVisiteDite('contre visite faite 05/03', '2027-05-17')).toEqual({ controle: null, contreVisite: '2027-03-05' });
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid11-')), () => new Date('2027-05-17T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '187000', miseEnCirculation: '2016-02-08' });
    expect(app.noter('ct fait 12/02/2027 contre visite', vehiculeId).proposition?.entretiens[0]).toMatchObject({ type: 'ct-defavorable', date: '2027-02-12' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2027-02-12' });
    expect(app.noter('contre visite faite 05/03', vehiculeId).explication).toMatch(/^Contre-visite du 05\/03\/2027 notée\. La validité part du contrôle du 12\/02\/2027/);
  });

  it('un zéro de trop à la création, ou une vidange au même compteur un an plus tôt : refusés sur place', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid11b-')), () => new Date('2026-11-16T10:00:00'));
    expect(() => app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '1870000', miseEnCirculation: '2016-02-08' })).toThrow(/un chiffre en trop/);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '187000', miseEnCirculation: '2016-02-08' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-10-15', km: '186 500' });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-10-15', km: '186 500', remplace: true })).toThrow(/Vérifiez l’année/);
  });
});

describe('douzième lot : usure à changer au calendrier', () => {
  it('pneus mesurés à 2,5 mm : un rappel « Changer les pneus » un mois après la mesure ; sous 1,6 mm, dès demain', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-usure-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '64000', miseEnCirculation: '2019-05-22' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-10', mm: '2,5', ou: 'arriere' });
    const ics = () => app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics()).toMatch(/DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211\r\nSUMMARY:Changer les pneus/);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-15', mm: '1,4', ou: 'arriere' });
    expect(ics()).toMatch(/DTSTART;VALUE=DATE:20261117\r\nDTEND;VALUE=DATE:20261118\r\nSUMMARY:En retard : Changer les pneus/);
  });
});

describe('douzième essai : contrôle technique dit dans une note', () => {
  it('« ct sandero en juin » ne se lit pas comme un contrôle passé (ce peut être l’échéance)', () => {
    expect(lire('ct sandero en juin')).toBeNull();
    expect(lire('ct en mars')).toBeNull();
    expect(lire('ct le 3 juin')?.entretiens[0]).toMatchObject({ type: 'ct', date: '2026-06-03' });
    expect(lire('ct passé en juin')?.entretiens[0]).toMatchObject({ type: 'ct' });
  });

  it('« contre visite à refaire avant le 12 décembre » après un contrôle noté sans : la contre-visite est proposée, et remplace ce contrôle', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-cv-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '188000', miseEnCirculation: '2012-03-10' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-10-12' });
    const r = app.noter('ct kangoo contre visite a refaire avant le 12 decembre (pneu ar)', vehiculeId);
    expect(r.proposition?.question).toMatch(/contrôle technique du 12\/10\/2026 demande une contre-visite, à passer au plus tard le 12\/12\/2026/);
    expect(r.proposition?.entretiens).toEqual([{ type: 'ct-defavorable', date: '2026-10-12', km: '', ou: 'tous' }]);
    app.declarerEntretien(vehiculeId, r.proposition!.entretiens[0]!);
    const ct = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(ct.quand).toMatch(/contre-visite/i);
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/contre-visite/i);
  });
});

describe('douzième essai : contre-visite à faire et dates au mois', () => {
  it('« ct pas bon le 2 novembre… contre visite a faire » propose la contre-visite ; passé le délai, un contrôle complet est à refaire', () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-cv2-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '206', energie: 'ES', km: '96000', miseEnCirculation: '2004-05-01' });
    const r = app.noter('controle technique pas bon le 2 novembre, les feux et un pneu. contre visite a faire', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([{ type: 'ct-defavorable', date: '2026-11-02', km: '', ou: 'tous' }]);
    app.declarerEntretien(vehiculeId, r.proposition!.entretiens[0]!);
    const ct = () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(ct().quand).toBe('Contre-visite jusqu’au 2 janv. 2027');
    maintenant = new Date('2027-01-04T10:00:00');
    expect(ct().quand).toBe('Contrôle complet à refaire');
    expect(ct().detail).toMatch(/^Délai de contre-visite dépassé le 2 janv\. 2027 : un contrôle complet est à refaire\./);
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toContain('SUMMARY:En retard : Contrôle technique complet à refaire · PEUGEOT 206 · délai de contre-visite dépassé le 2 janvier 2027');
  });

  it('« vidange faite a 187500 en octobre » : gardée au mois (« vers octobre 2026 »), pas au 15 octobre', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-mois-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '188000', miseEnCirculation: '2012-03-10' });
    const r = app.noter('vidange kangoo faite a 187500 en octobre', vehiculeId);
    expect(r.explication.replace(/[  ]/g, ' ')).toContain('vidange faite vers octobre 2026 à 187 500 km ?');
    app.declarerEntretien(vehiculeId, r.proposition!.entretiens[0]!);
    const v = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!;
    expect(v.approx).toBe(true);
  });
});

describe('treizième lot : « à faire contrôler » au calendrier', () => {
  it('plaquettes mesurées près du repère : un rappel demain matin, « dès que possible » ; « je ne sais pas » n’en crée pas', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-ctrl-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero', energie: 'ES', km: '64000', miseEnCirculation: '2019-05-22' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu' });
    const ics = () => app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics()).not.toMatch(/SUMMARY:Faire contrôler les pneus/);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-10', mm: '3,2', ou: 'arriere' });
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!;
    // Quarante-quatrième essai : mesurées il y a six jours, elles sont à remesurer deux mois après, et le rappel part à cette date.
    expect(l.quand).toBe('À remesurer en janvier 2027');
    expect(ics()).toMatch(/DTSTART;VALUE=DATE:20270110\r\nDTEND;VALUE=DATE:20270111\r\nSUMMARY:Faire contrôler les plaquettes de frein/);
  });
});

describe('treizième lot : pneus hiver et été', () => {
  it('« pneus hiver montés en novembre » : note gardée, rappel « Remettre les pneus été » le 1er avril ; « pneus hiver à monter » n’en crée pas', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-saison-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero', energie: 'ES', km: '64000', miseEnCirculation: '2019-05-22' });
    expect(app.noter('pneus hiver à monter', vehiculeId).explication).not.toMatch(/rappel/);
    const r = app.noter('pneus hiver montés en novembre', vehiculeId);
    expect(r.explication).toBe('Ajouté à vos notes, avec un rappel « Remettre les pneus été » le 01/04/2027.');
    expect(r.lots).toHaveLength(2);
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/DTSTART;VALUE=DATE:20270401[\s\S]*?SUMMARY:Note : Remettre les pneus été/);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.statut).toBe('inconnu');
    expect(app.noter('remis les pneus été hier', vehiculeId).explication).toContain('« Remonter les pneus hiver » le 01/11/2027');
  });
});

describe('treizième essai : gros rouleur, pneus à suivre, fautes', () => {
  it('à 35 000 km/an, la ligne vidange ne redit plus la date d’un an : « Vers 165 000 km », comme le calendrier', () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-rouleur-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', km: '151000' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-14', km: '150000' });
    const v = () => { const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'vidange')!; return { ...l, quand: l.quand.replace(/[\u00a0\u202f]/g, ' ') }; };
    expect(v().quand).toBe('Vers 165 000 km ou novembre 2027');
    maintenant = new Date('2026-12-21T10:00:00');
    app.noter('154500 km', vehiculeId);
    expect(v()).toMatchObject({ quand: 'Vers 165 000 km', aCeRythme: 'vers mars 2027' });
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toContain('SUMMARY:Vidange · RENAULT CLIO · à 165 000 km\\, vers le 17 mars 2027');
  });

  it('pneus avant à 3,5 mm : contrôle dans 6 mois, l’essieu redit ; à 5 mm, un an', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-pneus35-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', km: '151000' });
    const p = () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!;
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '3,5', ou: 'avant' });
    expect(p().quand).toMatch(/mai 2027$/);
    expect(p().detail).toMatch(/^3,5 mm à l’avant, mesuré le 16 nov\. 2026 : à suivre de près\. Repère : un contrôle tous les 5.000 km ou 6 mois\.$/);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '5', ou: 'avant' });
    expect(p().quand).toMatch(/novembre 2027$/);
  });

  it('« plakettes av changé samedi » se lit comme « plaquettes »', () => {
    expect(lire('plakettes av changées samedi')?.entretiens[0]).toMatchObject({ type: 'plaquettes', ou: 'avant' });
  });
});

describe('treizième essai : mesure rapportée dans une note, usure ancienne', () => {
  it('« garage en mars : plaquettes avant correctes, arriere 5 mm » : 5 mm à l’arrière mesuré en mars, pas aujourd’hui', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-mesmars-')), () => new Date('2026-11-25T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '48000', miseEnCirculation: '2021-06-14' });
    const r = app.noter('garage en mars : plaquettes avant correctes, arriere 5 mm', vehiculeId);
    expect(r.explication).toMatch(/^Plaquettes de frein : 5 mm à l’arrière, mesuré en mars 2026\./);
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!;
    expect(l.detail).toMatch(/^5 mm à l’arrière, mesuré le 15 mars 2026/);
  });

  it('pneus mesurés à 2,5 mm il y a huit mois : « À changer maintenant », comme au calendrier', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-pneusvieux-')), () => new Date('2026-11-20T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '48000', miseEnCirculation: '2021-06-14' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-03-03', mm: '2,5', ou: 'avant' });
    const p = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!;
    expect(p).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant', dateChangement: '2026-04-03' });
    expect(p.detail).not.toMatch(/Minimum légal : 1,6 mm\.$/);
  });
});

describe('quatorzième lot : kilométrage du carnet sans date', () => {
  it('« vidange à 135 000 km » sans date : estimée au mois d’après la mise en circulation et le compteur', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-parkm-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', km: '151000', miseEnCirculation: '2016-11-16' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '', km: '135000', dateParKm: true });
    const v = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!;
    expect(v.approx).toBe(true);
    expect(v.detail).toMatch(/^Dernière : vers (septembre|octobre) 2025 à 135.000 km/);
    expect(v).toMatchObject({ quand: 'À faire maintenant', statut: 'depasse' }); // les 150 000 km sont passés
  });

  it('sans mise en circulation ni rythme : la moyenne (12 000 km par an) date « vers » ; au-delà du compteur : refusé ; sans compteur : demandé', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-parkm2-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'GO', km: '151000' });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '', km: '160000', dateParKm: true })).toThrow(/plus que votre compteur/);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '', km: '135000', dateParKm: true });
    // 16 000 km avant le relevé du jour, à 12 000 km par an : vers juillet 2025.
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!.detail).toMatch(/vers juillet 2025 à 135.000 km/);
    const v2 = app.creerVehicule({ marque: 'Renault', modele: 'Twingo', energie: 'ES' }).vehiculeId;
    expect(() => app.declarerEntretien(v2, { type: 'vidange', date: '', km: '88000', dateParKm: true })).toThrow(/indiquez d’abord le kilométrage actuel/);
  });
});

describe('alertes du téléphone : demain ajouté tard, relances après l’échéance', () => {
  it('échéance pour demain : la veille et le jour même ; dépassée : 7 jours après puis tous les 30 jours ; coupable', async () => {
    const { alertesEcheances } = await import('../src/core/alertes.js');
    const e = [{ libelle: 'Vidange', date: '2026-11-17' }];
    expect(alertesEcheances('v', 'CLIO', e, '2026-11-16').map((a) => [a.date, a.joursAvant])).toEqual([['2026-11-16', 1], ['2026-11-17', 0]]);
    expect(alertesEcheances('v', 'CLIO', e, '2026-11-17').map((a) => a.joursAvant)).toEqual([0]);
    expect(alertesEcheances('v', 'CLIO', e, '2026-11-18').map((a) => [a.date, a.texte])).toEqual([['2026-11-24', 'Vidange : en retard de 7 jours'], ['2026-12-24', 'Vidange : en retard de 37 jours'], ['2027-01-23', 'Vidange : en retard de 67 jours']]);
    expect(alertesEcheances('v', 'CLIO', e, '2026-11-18', undefined, false)).toEqual([]);
    expect(alertesEcheances('v', 'CLIO', e, '2026-11-18', undefined, { apresJours: 3, puisTousLesJours: 14, nombre: 1 }).map((a) => a.date)).toEqual(['2026-11-20']);
  });
});

describe('quinzième lot : contre-visite saisie après une erreur', () => {
  it('défavorable coché par erreur au 20/06, corrigé : contrôle du 05/06 avec contre-visite, puis « Fait le » 20/06 → validité au 4 juin 2027', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-cvcorr-')), () => new Date('2026-11-20T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '48000', miseEnCirculation: '2021-06-14' });
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2025-06-20' });
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2025-06-05' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-06-20', remplace: true });
    const ct = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(ct.quand).toBe('Jusqu’au 4 juin 2027');
    // « Non, un nouveau contrôle » reste possible.
    const app2 = new Application(mkdtempSync(join(tmpdir(), 'cockpit-cvcorr2-')), () => new Date('2026-11-20T10:00:00'));
    const v2 = app2.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '48000', miseEnCirculation: '2021-06-14' }).vehiculeId;
    app2.declarerEntretien(v2, { type: 'ct-defavorable', date: '2025-06-05' });
    app2.declarerEntretien(v2, { type: 'ct', date: '2025-06-20', nouveau: true });
    expect(app2.tableauDeBord(v2).essentiel!.lignes.find((l) => l.cle === 'ct')!.quand).toBe('Jusqu’au 19 juin 2027');
  });
});

describe('quatorzième essai : notes dictées', () => {
  it('« pneus arriere a 3 mm et les plaquettes avant a 4 » : seulement les pneus arrière ; « plaquettes j’en sais rien » ne reçoit pas les 6 mm des pneus', async () => {
    const { extraireLangageNaturel } = await import('../src/extraction/langage.js');
    const lu = (t: string) => extraireLangageNaturel(t, '2026-11-16').map((f) => [f.predicat, (f.valeur as { position?: string; essieu?: string }).position ?? (f.valeur as { essieu?: string }).essieu, (f.valeur as { valeur?: number }).valeur]);
    expect(lu('le garage ma dit que les pneus arriere du berlingo sont a 3 mm et les plaquettes avant a 4 il faut prevoir')).toEqual([['pneu.mesure', 'arriere', 3]]);
    expect(lu('jai remis les pneus hiver sur la twingo ils sont a 6 mm partout et les plaquettes jen sais rien')).toEqual([['pneu.mesure', 'tous', 6]]);
    expect(lu('plaquettes avant 4 mm, pneus arriere 3 mm')).toEqual([['pneu.mesure', 'arriere', 3], ['frein.mesure', 'avant', 4]]);
    expect(lu('reste 4 mm de plaquettes à l’arrière')).toEqual([['frein.mesure', 'arriere', 4]]);
  });
});

describe('quinzième essai : artisan à utilitaire, retraitée à faible kilométrage', () => {
  const nouvelle = (jour: string, voiture: Record<string, unknown>) => {
    let maintenant = `${jour}T10:00:00`;
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid15-')), () => new Date(maintenant));
    const { vehiculeId } = app.creerVehicule(voiture as never);
    const ligne = (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, vehiculeId, ligne, le: (j: string) => { maintenant = `${j}T10:00:00`; } };
  };

  it('le kilométrage du carnet daté d’après la moyenne ne fausse pas le rythme d’aujourd’hui', () => {
    const { app, vehiculeId, le } = nouvelle('2026-11-16', { marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '112000', miseEnCirculation: '2019-03-01' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', km: '98000', dateParKm: true });
    le('2027-01-16');
    app.noter('117000 km', vehiculeId);
    const rythme = app.tableauDeBord(vehiculeId).kilometrage.rythmeJournalier! * 365;
    // 5 000 km en 61 jours : environ 30 000 km par an, pas les 16 000 de la moyenne depuis 2019.
    expect(rythme).toBeGreaterThan(28000);
    expect(rythme).toBeLessThan(32000);
  });

  it('« ct ok le 12/09 » un an après un contrôle du 12/09 : la question est posée, rien n’est remplacé', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-11-16', { marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '112000', miseEnCirculation: '2019-03-01' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-09-12' });
    const r = app.noter('ct ok le 12/09', vehiculeId);
    expect(r.proposition?.question).toBe('Vous aviez déjà noté un contrôle technique le 12/09/2025. En noter un nouveau le 12/09/2026 ?');
    expect(r.proposition?.entretiens[0]).not.toHaveProperty('remplace');
    expect(ligne('ct').quand).toBe('Jusqu’au 11 sept. 2027');
  });

  it('« contre visite ok ce matin » enregistre la contre-visite, sans rappel du jour', () => {
    const { app, vehiculeId, ligne, le } = nouvelle('2027-09-10', { marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '140000', miseEnCirculation: '2019-03-01' });
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2027-09-10' });
    le('2027-10-05');
    const r = app.noter('contre visite ok ce matin', vehiculeId);
    expect(r.explication).toMatch(/^Contre-visite du 05\/10\/2027 notée/);
    expect(ligne('ct').quand).toBe('Jusqu’au 9 sept. 2029');
    expect(app.tableauDeBord(vehiculeId).echeances.some((e) => /contre visite ok/i.test(e.libelle))).toBe(false);
  });

  it('abréviations : « ojd », « auj », « ce jour »', () => {
    expect(lire('plaquette ar changé ojd a 112000')?.entretiens).toEqual([{ type: 'plaquettes', date: J, km: '112000', ou: 'arriere' }]);
    expect(lire('plaquette ar changé auj a 112000')?.entretiens[0]?.date).toBe(J);
    expect(lire('pneu ar changé 117000 ce jour')?.entretiens[0]?.date).toBe(J);
  });

  it('contrôle avec contre-visite passée depuis, sans sa date : valable deux ans à partir du contrôle', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-11-16', { marque: 'Peugeot', modele: '208', energie: 'ES', km: '57000', miseEnCirculation: '2014-04-01' });
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2025-10-01' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-10-01', cvPassee: true, remplace: true });
    expect(ligne('ct')).toMatchObject({ quand: 'Jusqu’au 30 sept. 2027' });
    expect(ligne('ct').statut).not.toBe('depasse');
  });

  it('pneus arrière à 2,5 mm : le rappel dit l’essieu et la mesure ; plaquettes avant seules : l’arrière n’est pas dit bon', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-12-16', { marque: 'Peugeot', modele: '208', energie: 'ES', km: '58000', miseEnCirculation: '2014-04-01' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-12-02', ou: 'arriere', mm: '2,5' });
    expect(app.tableauDeBord(vehiculeId).echeances.find((e) => /^Changer les pneus/.test(e.libelle))?.libelle).toBe('Changer les pneus (arrière, 2,5 mm mesurés)');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-12-02', ou: 'avant', mm: '7' });
    expect(ligne('plaquettes').detail).toMatch(/^7 mm à l’avant \(arrière non mesuré\)/);
  });

  it('une note dictée longue est gardée entière ; « 58 000 environ » est un kilométrage', async () => {
    const { lireKmSaisi } = await import('../src/app/application.js');
    expect(lireKmSaisi('58 000 environ')).toBe(58000);
    expect(lireKmSaisi('~58000')).toBe(58000);
    expect(lireKmSaisi('à peu près 58 000')).toBe(58000);
    expect(lireKmSaisi('je sais plus')).toBe(false);
    const { app, vehiculeId } = nouvelle('2026-11-16', { marque: 'Peugeot', modele: '208', energie: 'ES', km: '57000', miseEnCirculation: '2014-04-01' });
    const longue = 'bon alors le garagiste m’a dit que les pneus arrière sont à surveiller, '.repeat(4);
    app.noterPenseBete(vehiculeId, longue, '', '');
    expect(JSON.stringify(app.penseBetes(vehiculeId))).toContain(longue.trim().replace(/’/g, '’'));
  });
});

describe('seizième essai : jeune conductrice, foyer à deux voitures, électrique', () => {
  const nouvelle = (jour: string, voiture: Record<string, unknown>) => {
    let maintenant = `${jour}T10:00:00`;
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid16-')), () => new Date(maintenant));
    const { vehiculeId } = app.creerVehicule(voiture as never);
    const ligne = (cle: string, v = vehiculeId) => app.tableauDeBord(v).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, vehiculeId, ligne, le: (j: string) => { maintenant = `${j}T10:00:00`; } };
  };

  it('« pneus avant a changer bientot, 3mm jcrois » : la note reste, la mesure est seulement proposée', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-11-16', { marque: 'Renault', modele: 'Clio', energie: 'ES', km: '96000', miseEnCirculation: '2016-05-01' });
    const r = app.noter('le vendeur a dit pneus avant a changer bientot, 3mm jcrois', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([{ type: 'pneus-mesure', date: '2026-11-16', km: '', ou: 'avant', mm: '3' }]);
    expect(ligne('pneus').quand).not.toMatch(/À changer/);
    expect(JSON.stringify(app.penseBetes(vehiculeId))).toContain('3mm jcrois');
  });

  it('plus usé ne devient jamais moins urgent : le délai d’un mois court depuis la première mesure « à changer »', () => {
    const { app, vehiculeId, ligne, le } = nouvelle('2026-11-16', { marque: 'Renault', modele: 'Clio', energie: 'ES', km: '96000', miseEnCirculation: '2016-05-01' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', ou: 'avant', mm: '3' });
    le('2027-02-16');
    expect(ligne('pneus').quand).toBe('À changer maintenant');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-02-16', ou: 'avant', mm: '2,5' });
    expect(ligne('pneus').quand).toBe('À changer maintenant');
    expect(ligne('pneus').statut).toBe('depasse');
  });

  it('contrôle des plaquettes passé : la ligne dit depuis quand ; l’agenda le montre, comme le calendrier', () => {
    const { app, vehiculeId, ligne, le } = nouvelle('2027-02-16', { marque: 'Renault', modele: 'Clio', energie: 'ES', km: '99000', miseEnCirculation: '2016-05-01' });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2027-02-16', ou: 'avant', mm: '4' });
    le('2028-01-16');
    expect(ligne('plaquettes')).toMatchObject({ quand: 'À faire contrôler' });
    expect(ligne('plaquettes').restant).toMatch(/^repère dépassé de/);
    expect(app.rappels(730).filter((r) => r.libelle === 'Faire contrôler les plaquettes de frein')).toMatchObject([{ date: '2028-01-16', desQuePossible: true }]);
  });

  it('« pneus avant du 3008 à 2,5 mm » écrit sur la fiche de la Yaris va au 3008 ; « j’ai fait 308 km » ne parle pas d’une 308', () => {
    const { app, vehiculeId: yaris, ligne } = nouvelle('2026-11-16', { marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '80000', miseEnCirculation: '2018-04-10' });
    const p3008 = app.creerVehicule({ marque: 'Peugeot', modele: '3008', energie: 'GO', km: '65000', miseEnCirculation: '2020-03-01' } as never).vehiculeId;
    const r = app.noter('pneus avant du 3008 à 2,5 mm, vu au garage', yaris);
    expect(r.explication).toMatch(/^Pour PEUGEOT 3008/i);
    expect(ligne('pneus', yaris).quand).not.toMatch(/À changer/);
    expect(ligne('pneus', p3008).quand).toMatch(/À changer/);
  });

  it('les alarmes du calendrier nomment la voiture', () => {
    const { app, vehiculeId } = nouvelle('2026-11-16', { marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '80000', miseEnCirculation: '2018-04-10' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-01' });
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    const descriptions = ics.split('\r\n').filter((l) => l.startsWith('DESCRIPTION:') && !/Rappel préparé/.test(l));
    expect(descriptions.length).toBeGreaterThan(0);
    for (const d of descriptions) expect(d).toMatch(/YARIS|Yaris/);
  });

  it('vidange dite au mois : la ligne et le calendrier disent le même mois', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-11-16', { marque: 'Renault', modele: 'Clio', energie: 'ES', km: '96000' });
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', km: '88000', approx: true });
    expect(ligne('vidange').quand.replace(/\s/g, ' ')).toBe('Vers 103 000 km');
    expect(app.tableauDeBord(vehiculeId).echeances.find((e) => /^Vidange/.test(e.libelle))?.date.slice(0, 7)).toBe('2027-04');
  });
});

describe('relecture d’ensemble de la PR 119 : une seule règle partout', () => {
  const nouvelle = (jour: string) => {
    const h = { jour };
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-relecture-')), () => new Date(`${h.jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '60000', miseEnCirculation: '2016-05-01' } as never);
    return { app, vehiculeId, h, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('vignette « 11/2026 » le 16/11 : ce mois-ci partout (écran, action, agenda, calendrier, alertes) ; en retard seulement en décembre', () => {
    const { app, vehiculeId, h, ligne } = nouvelle('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2026-11-01' });
    expect(ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'En novembre 2026 au plus tard', restant: 'ce mois-ci' });
    const t = app.tableauDeBord(vehiculeId);
    expect([t.prioritaire, ...t.suivantes].find((a) => a?.id === 'ct-periodique')?.titre).toBe('Faire le contrôle technique en novembre 2026 au plus tard');
    expect(app.rappels(730).filter((r) => /contrôle technique/.test(r.libelle) && r.joursRestants < 0)).toEqual([]);
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toContain('à faire ce mois-ci');
    expect(app.alertes(vehiculeId).filter((a) => /contrôle technique/.test(a.texte)).map((a) => a.texte)).toEqual(['Prochain contrôle technique : à faire ce mois-ci']);
    h.jour = '2026-12-05';
    expect(ligne('ct')).toMatchObject({ statut: 'depasse', restant: 'en retard de 5 jours' });
  });

  it('vidange dite au mois : les alertes disent « ce mois-ci », pas « en retard de 37 jours »', () => {
    const { app, vehiculeId } = nouvelle('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-15', approx: true });
    expect(app.alertes(vehiculeId).filter((a) => /^Vidange/.test(a.texte)).map((a) => a.texte)).toEqual(['Vidange : à faire ce mois-ci']);
  });

  it('notifications du navigateur : « dès que possible » une seule fois ; au mois, pas de jour inventé', async () => {
    const { aNotifier } = await import('../web/src/notifications-regles.js');
    const dqp = (date: string) => ({ vehiculeId: 'v', vehicule: 'CLIO', libelle: 'Faire contrôler les plaquettes de frein', date, joursRestants: 0, desQuePossible: true });
    const j1 = aNotifier([dqp('2026-11-16')], {});
    expect(j1.notifications).toHaveLength(1);
    expect(aNotifier([dqp('2026-11-17')], j1.etat).notifications).toHaveLength(0);
    const mois = aNotifier([{ vehiculeId: 'v', vehicule: 'CLIO', libelle: 'Vidange', date: '2026-11-01', joursRestants: 3, auMois: true }], {});
    expect(mois.notifications[0]!.corps).toBe('CLIO · en novembre 2026');
  });

  it('rendez-vous : « j’ai changé d’avis, rdv vendredi pour les pneus » en crée un autre ; deux rdv et « rdv décalé » : on demande lequel', () => {
    const { app, vehiculeId } = nouvelle('2026-11-16');
    app.noter('rdv garage jeudi 9h pour les freins', vehiculeId);
    const r = app.noter('j’ai changé d’avis, rdv vendredi pour les pneus', vehiculeId);
    expect(r.explication).not.toMatch(/déplacé/);
    const textes = () => app.penseBetes(vehiculeId).map((p: { texte: string }) => p.texte);
    expect(textes()).toContain('rdv garage jeudi 9h pour les freins');
    app.noter('rdv controle technique le 30/11', vehiculeId);
    const avant = textes().length;
    const r2 = app.noter('rdv décalé à jeudi', vehiculeId);
    expect(r2.explication).toMatch(/rendez-vous notés : pour en déplacer un/);
    expect(app.tableauDeBord(vehiculeId).echeances.filter((e) => /^Note : rdv décalé/.test(e.libelle))).toEqual([]);
    expect(textes().length).toBe(avant + 1);
  });

  it('« rdv garage mardi 14h, j’ai 72500 au compteur » : le compteur et le rendez-vous', () => {
    const { app, vehiculeId } = nouvelle('2026-11-16');
    const r = app.noter('rdv garage mardi 14h, j’ai 72500 au compteur', vehiculeId);
    expect(r.explication).toMatch(/^Compteur mis à jour : 72.500 km\. Rendez-vous noté, avec un rappel pour mardi/);
    expect(app.tableauDeBord(vehiculeId).echeances.some((e) => /^Note : rdv garage mardi/.test(e.libelle))).toBe(true);
  });

  it('« ct passé le 10/11 » après un contrôle défavorable du 01/10 : on demande si c’est sa contre-visite ; pneus hiver dits deux fois : un seul rappel', () => {
    const { app, vehiculeId } = nouvelle('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2026-10-01' });
    const r = app.noter('ct passé le 10/11/2026', vehiculeId);
    expect(r.proposition).toMatchObject({ question: 'Vous aviez noté un contrôle défavorable le 01/10/2026. Le 10/11/2026, est-ce sa contre-visite ?', entretiens: [{ type: 'ct-contre-visite', date: '2026-11-10' }] });
    app.noter('pneus hiver montés hier', vehiculeId);
    app.noter('changé les pneus hiver hier', vehiculeId);
    expect(app.penseBetes(vehiculeId).filter((p: { texte: string }) => p.texte === 'Remettre les pneus été')).toHaveLength(1);
  });
});

describe('dix-septième essai à froid : corriger, annuler, refaire', () => {
  const nouvelle = (jour: string) => {
    const h = { jour };
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid17-')), () => new Date(`${h.jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero', energie: 'ES', km: '70000', miseEnCirculation: '2017-03-01' } as never);
    return { app, vehiculeId, h, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('« Annuler » une correction remet la réponse d’avant, et « Rétablir » la correction', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', km: '65000', approx: true });
    const avant = ligne('vidange');
    const correction = app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-08-16', km: '68000', approx: true, remplace: true });
    expect(ligne('vidange')).not.toEqual(avant);
    app.cockpit.annulerLot(correction);
    expect(ligne('vidange')).toEqual(avant);
    app.cockpit.retablirLot(correction);
    expect(ligne('vidange').quand).toMatch(/68 000|août/);
  });

  it('« Annuler » un contrôle technique corrigé remet le contrôle d’avant', () => {
    const { app, vehiculeId, ligne } = nouvelle('2027-11-20');
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2027-04-10' });
    const avant = ligne('ct');
    const correction = app.declarerEntretien(vehiculeId, { type: 'ct', date: '2027-04-12', remplace: true });
    app.cockpit.annulerLot(correction);
    expect(ligne('ct')).toEqual(avant);
    expect(ligne('ct').statut).not.toBe('depasse');
  });

  it('une vidange faite après une réponse « il y a 6 mois » s’ajoute : l’ancienne reste dans l’historique', () => {
    const { app, vehiculeId, h } = nouvelle('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', km: '65000', approx: true });
    h.jour = '2027-01-16';
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2027-01-16', km: '71800', remplace: true });
    const vidanges = app.historique(vehiculeId).filter((e) => /Vidange faite/.test(e.explication));
    expect(vidanges).toHaveLength(2);
  });

  it('plaquettes « changées le 10/11/2025 », corrigées « à l’avant, il y a 2 ans » : la correction remplace la réponse', () => {
    const { app, vehiculeId, ligne } = nouvelle('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2025-11-10', ou: 'inconnu' });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2024-11-16', ou: 'avant', approx: true, remplace: true });
    expect(app.historique(vehiculeId).filter((e) => /Plaquettes/.test(e.explication))).toHaveLength(1);
    expect(ligne('plaquettes').detail ?? '').not.toMatch(/2025/);
  });
});

describe('dix-septième essai à froid : gros rouleur (70 000 km par an)', () => {
  const creer = () => {
    const h = { jour: '2026-11-16' };
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-vtc-')), () => new Date(`${h.jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Corolla', energie: 'ES', km: '176000', miseEnCirculation: '2022-01-10' } as never);
    return { app, vehiculeId, h, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('repère dépassé seulement d’après le compteur estimé, deux semaines après un relevé : pas de retard annoncé', () => {
    const { app, vehiculeId, h, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-16', km: '176000' });
    for (const [j, km] of [['2026-12-16', '182000'], ['2027-01-16', '188000']] as const) { h.jour = j; app.noter(`${km} km`, vehiculeId); }
    // Relevé à 188 000 (repère 191 000), puis 16 jours sans relevé : environ 191 100 d'après le rythme.
    h.jour = '2027-02-01';
    expect(ligne('vidange')).toMatchObject({ statut: 'bientot', restant: 'maintenant, d’après votre rythme' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.filter((l) => l.statut === 'depasse')).toEqual([]);
    // Un vrai relevé au-delà du repère : là, c'est un retard.
    app.noter('191500 km', vehiculeId);
    expect(ligne('vidange')).toMatchObject({ statut: 'depasse', restant: 'en retard de 500 km' });
    // Le même retard, en kilomètres, à l'agenda et au garage.
    expect(app.rappels().find((r) => /^Vidange/.test(r.libelle))).toMatchObject({ retardKm: 500 });
    const t = app.tableauDeBord(vehiculeId);
    expect([t.prioritaire, ...t.suivantes, ...t.autres].find((x) => x?.id === 'entretien-vidange')?.retardKm).toBe(500);
  });

  it('plaquettes à 4 mm, posées 21 000 km plus tôt : contrôle dans 3 000 km, pas 10 000', () => {
    const { app, vehiculeId, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-03-01', km: '163000', ou: 'arriere' });
    app.noter('184000 km', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-16', km: '', ou: 'arriere', mm: '4' });
    const l = ligne('plaquettes');
    expect(l.detail).toMatch(/3 mm vers 187\s000 km/);
    expect(l.restant).toMatch(/dans 3\s000 km/);
  });
});

describe('dix-septième essai à froid : vidange « il y a 1 mois » à un compteur donné, gros rouleur', () => {
  it('le calendrier la place au jour estimé d’après les kilomètres, pas au 1er du mois', () => {
    const h = { jour: '2026-11-16' };
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-vtc2-')), () => new Date(`${h.jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Corolla', energie: 'ES', km: '170000', miseEnCirculation: '2022-01-10' } as never);
    h.jour = '2026-11-01'; app.noter('173000 km', vehiculeId);
    h.jour = '2026-11-16'; app.noter('176000 km', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-10-16', km: '176000', approx: true });
    const e = app.tableauDeBord(vehiculeId).echeances.find((x) => /^Vidange/.test(x.libelle))!;
    expect(e.auMois).toBeFalsy();
    expect(e.date.slice(8)).not.toBe('01');
  });
});

describe('dix-septième essai à froid : points restants', () => {
  const nouvelle = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-reste17-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero', energie: 'ES', km: '70000', miseEnCirculation: '2017-03-01' } as never);
    return { app, vehiculeId, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('« pneus 4 neufs michelin » : la marque ne bloque pas la question, et la même note retapée ne fait pas de doublon', () => {
    const { app, vehiculeId } = nouvelle();
    expect(app.noter('pneus 4 neufs michelin', vehiculeId).proposition?.question).toBe('Mettre à jour vos rappels : pneus changés aujourd’hui ?');
    expect(app.noter('pneus 4 neufs michelin', vehiculeId).proposition).toBeTruthy();
    expect(app.penseBetes(vehiculeId).filter((p) => p.texte === 'pneus 4 neufs michelin')).toHaveLength(1);
  });

  it('vidange « il y a 1 an » à 6 500 km quand le compteur dit 70 000 : un zéro oublié, demandé', () => {
    const { app, vehiculeId } = nouvelle();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', km: '6500', approx: true })).toThrow(/zéro oublié/);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', km: '60000', approx: true })).not.toThrow();
  });

  it('historique : une date limite dite n’est pas un contrôle passé ce jour-là ; une note reste « Note »', () => {
    const { app, vehiculeId } = nouvelle();
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-03-01' });
    app.noter('bruit à l’avant en freinant', vehiculeId);
    const titres = app.historique(vehiculeId).map((e) => e.titre);
    expect(titres).toContain('Validité du contrôle technique');
    expect(titres).not.toContain('Observation');
  });

  it('pneus mesurés à l’avant et à l’arrière : la ligne redit les deux', () => {
    const { app, vehiculeId, ligne } = nouvelle();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '', ou: 'avant', mm: '4' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '', ou: 'arriere', mm: '5,5' });
    expect(ligne('pneus').detail).toMatch(/4 mm à l’avant, 5,5 mm à l’arrière/);
  });
});

describe('dix-huitième essai à froid : vérification', () => {
  const nouvelle = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid18-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '308', energie: 'ES', km: '95000', miseEnCirculation: '2018-03-01' } as never);
    return { app, vehiculeId, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('contrôle corrigé du 12 au 10 mars puis remis au 12 : un seul contrôle, et la date limite donnée au départ est remplacée', () => {
    const { app, vehiculeId } = nouvelle();
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2028-03-01' });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-12', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-10', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-12', remplace: true });
    const ct = app.historique(vehiculeId).filter((e) => /contrôle technique/i.test(e.titre));
    expect(ct.map((e) => [e.titre, e.date])).toEqual([['Contrôle technique', '2026-03-12']]);
  });

  it('la même note retapée trois fois : une seule note', () => {
    const { app, vehiculeId } = nouvelle();
    for (let i = 0; i < 3; i++) app.noter('pneus 4 neufs michelin', vehiculeId);
    expect(app.penseBetes(vehiculeId).filter((p) => p.texte === 'pneus 4 neufs michelin')).toHaveLength(1);
  });

  it('« 9000 » sans date pour des plaquettes, compteur à 95 000 : un zéro oublié, pas une date en 2020', () => {
    const { app, vehiculeId } = nouvelle();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'plaquettes', km: '9000', dateParKm: true, ou: 'inconnu' })).toThrow(/zéro oublié/);
  });

  it('plaquettes à 4 mm trois mois après leur pose : pas de contrôle à 500 km déduit d’une usure invraisemblable', () => {
    const { app, vehiculeId, ligne } = nouvelle();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-08-16', km: '90000', ou: 'avant' });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-16', km: '', ou: 'avant', mm: '4' });
    expect(ligne('plaquettes').restant).not.toMatch(/dans 500 km/);
    expect(ligne('plaquettes').detail).not.toMatch(/usure depuis la pose/);
  });
});

describe('dix-neuvième essai à froid : petit rouleur (3 000 km par an)', () => {
  const creer = () => {
    const h = { jour: '2026-11-16' };
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-odile-')), () => new Date(`${h.jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Twingo', energie: 'ES', km: '54000', miseEnCirculation: '2011-04-01' } as never);
    return { app, vehiculeId, h, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };

  it('pneus mesurés à 3 mm : trois mois pour les changer, pas un retard au bout de 30 jours', () => {
    const { app, vehiculeId, h, ligne } = creer();
    h.jour = '2026-11-16';
    app.noter('je roule 3000 km par an', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '', ou: 'avant', mm: '3' });
    expect(ligne('pneus').dateChangement).toBe('2027-02-16');
    h.jour = '2026-12-20';
    expect(ligne('pneus').statut).toBe('bientot');
  });

  it('« Finalement, je ne sais pas » ne fait pas disparaître une vidange en retard connue depuis longtemps', () => {
    const { app, vehiculeId, h, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-10-16', approx: true });
    h.jour = '2028-01-16';
    expect(ligne('vidange').statut).toBe('depasse');
    app.declarerEntretien(vehiculeId, { type: 'vidange-inconnu', remplace: true });
    expect(ligne('vidange').statut).toBe('depasse');
  });

  it('vidange « il y a 1 mois » chez un petit rouleur : échéance dite au mois partout, jamais « le 1 déc. »', () => {
    const { app, vehiculeId, h } = creer();
    h.jour = '2028-01-16';
    app.noter('je roule 3000 km par an', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2027-12-16', approx: true });
    const e = app.tableauDeBord(vehiculeId).echeances.find((x) => /^Vidange/.test(x.libelle))!;
    expect(e).toMatchObject({ auMois: true, date: '2028-12-01' });
  });

  it('pneus de plus de 6 ans : l’âge est dit, même sans usure', () => {
    const { app, vehiculeId, h, ligne } = creer();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2021-06-01', ou: 'tous' });
    h.jour = '2028-01-16';
    expect(ligne('pneus').detail).toMatch(/plus de 6 ans : le caoutchouc durcit/);
  });
});

describe('dix-neuvième essai à froid : occasion sans historique', () => {
  it('une note de révision complète, mesure comprise : vidange, plaquettes et pneus recalés d’un coup', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-karim-')), () => new Date('2026-12-05T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Golf', energie: 'GO', km: '148000', miseEnCirculation: '2016-03-01' } as never);
    const r = app.noter('revision complete au garage aujourd’hui a 149300 km : vidange faite, plaquettes avant changées, pneus avant mesurés a 3 mm', vehiculeId);
    expect(r.explication).toMatch(/Vidange : c’est noté.*Plaquettes avant : c’est noté.*Pneus : 3 mm mesurés/);
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes;
    expect(l.find((x) => x.cle === 'vidange')!.quand).toMatch(/164\s300 km/);
    expect(l.find((x) => x.cle === 'pneus')!.quand).toBe('À changer bientôt');
  });
});

describe('vingtième essai à froid : deux voitures, personne peu à l’aise', () => {
  it('« contre-visite pour les feux » : le contrôle est daté, la contre-visite reste à passer', () => {
    expect(contreVisiteDite('CT de la 208 passé le 10 novembre, contre-visite pour les feux', J)).toEqual({ controle: '2026-11-10', contreVisite: null });
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-gerard-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '114000', miseEnCirculation: '2015-06-01' } as never);
    const r = app.noter('CT passé le 10 novembre, contre-visite pour les feux', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([{ type: 'ct-defavorable', date: '2026-11-10', km: '', ou: 'tous' }]);
    expect(r.explication).toMatch(/contre-visite à passer au plus tard le 10\/01\/2027/);
  });

  it('le rappel de vidange par défaut ne parle plus de « repère courant »', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-gerard-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '65000', miseEnCirculation: '2019-06-01' } as never);
    app.noter('vidange faite le 10 octobre 2026', vehiculeId);
    const libelles = app.tableauDeBord(vehiculeId).echeances.map((e) => e.libelle).join(' | ');
    expect(libelles).not.toMatch(/repère/);
  });

  it('un contrôle à faire dès que possible revient chaque mois dans le fichier d’agenda', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-gerard-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '65000', miseEnCirculation: '2019-06-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2024-11-16', km: '', ou: 'tous' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!.quand).toBe('À faire contrôler');
    const evt = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => /pneus/i.test(x) && /dès que possible/.test(x));
    expect(evt).toMatch(/RRULE:FREQ=MONTHLY;COUNT=3/);
  });
});

describe('vingtième essai à froid : voiture électrique', () => {
  it('« révision, liquide de frein changé et plaquettes ok, 240 € » : texte gardé, plaquettes contrôlées', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-lea-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '79500', miseEnCirculation: '2020-03-01' } as never);
    const r = app.noter('révision chez Renault ce matin à 80100 km, liquide de frein changé et plaquettes ok, 240€', vehiculeId);
    expect(r.explication).toMatch(/Plaquettes : contrôle noté/);
    expect(r.explication).toMatch(/Votre texte est gardé dans vos notes/);
    const pl = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!;
    expect(pl.statut).toBe('ok');
    expect(pl.detail).toMatch(/^Contrôlées le 16 nov\. 2026 à 80\s100 km, jugées bonnes\./);
  });

  it('« plaquettes à changer » n’est pas un contrôle « ok »', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-lea-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '80000', miseEnCirculation: '2020-03-01' } as never);
    const r = app.noter('garage : plaquettes pas ok, à changer bientôt', vehiculeId);
    expect(r.explication).not.toMatch(/contrôle noté/);
  });
});


describe('vingtième essai à froid : contrôle donné au mois', () => {
  it('contrôle et contre-visite choisis au mois : redits « vers », la validité reste juste', () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-gerard-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '114000', miseEnCirculation: '2015-06-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2026-11-10' });
    maintenant = new Date('2027-02-16T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2027-01-01', approx: true });
    const h = JSON.stringify(app.historique(vehiculeId));
    expect(h).toMatch(/Contre-visite passée vers janvier 2027/);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'ct')!.quand).toMatch(/2028/);
  });
});

describe('vingt et unième essai : gros rouleur revenu après six mois', () => {
  const nouvelle = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-marc-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '508', energie: 'GO', km: '236000', miseEnCirculation: '2017-03-01' } as never);
    return { app, vehiculeId };
  };
  const pneus = (app: Application, id: string) => app.tableauDeBord(id).essentiel!.lignes.find((x) => x.cle === 'pneus')!;

  it('« Arrière » puis « je ne sais pas » : les pneus avant déjà dits restent', () => {
    const { app, vehiculeId } = nouvelle();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-08-16', ou: 'avant', km: '', approx: true });
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu', remplace: true, ou: 'arriere' });
    expect(pneus(app, vehiculeId).detail).toMatch(/Avant changés vers août 2026/);
  });

  it('« Les 4 » dits tout à l’heure, puis « Arrière, je ne sais pas » : l’avant garde la réponse', () => {
    const { app, vehiculeId } = nouvelle();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-08-16', ou: 'tous', km: '', approx: true });
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu', remplace: true, ou: 'arriere' });
    const d = pneus(app, vehiculeId).detail;
    expect(d).toMatch(/Avant changés vers août 2026/);
    expect(d).toMatch(/arrière inconnu/);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Je ne sais pas : pneus arrière/);
  });
});

describe('vingt et unième essai : première voiture, sans carnet', () => {
  it('« ça fait un bruit quand je freine » se dit au garage (« fait » n’est pas « réglé »)', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-ines-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroen', modele: 'C3', energie: 'ES', km: '98000', miseEnCirculation: '2014-01-01' } as never);
    app.noter('sa fait un bruit qd je freine un peu', vehiculeId);
    app.noter('vidange faite, ça va mieux', vehiculeId);
    expect(app.aDireAuGarage(vehiculeId).remarques.map((r) => r.texte)).toEqual(['sa fait un bruit qd je freine un peu']);
  });

  it('énergie et mise en circulation précisées : l’historique dit laquelle, pas « Note » vide', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-ines-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroen', modele: 'C3', km: '98000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'energie', energie: 'ES' });
    expect((app.historique(vehiculeId) as { titre: string }[]).map((e) => e.titre)).toContain('Énergie : essence');
  });

  it('trois « je ne sais pas » : aucune date inventée, un rappel au calendrier dans deux semaines pour faire vérifier', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-ines-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroen', modele: 'C3', energie: 'ES', km: '98000', miseEnCirculation: '2014-01-01' } as never);
    for (const type of ['vidange-inconnu', 'plaquettes-inconnu', 'pneus-inconnu']) app.declarerEntretien(vehiculeId, { type });
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/DTSTART;VALUE=DATE:20261130[\s\S]*?SUMMARY:Faire vérifier au garage : vidange\\, plaquettes de frein et pneus \(historique inconnu\)/);
  });
});


describe('vingt-deuxième essai : notes dictées, contre-visite', () => {
  const app0 = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-paul-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '41000', miseEnCirculation: '2019-03-01' } as never);
    return { app, vehiculeId };
  };
  it('une dictée avec « euh », « au mois de mai », « kilomètres » et « je crois bien » propose la vidange, sans contrôle des plaquettes daté du jour', () => {
    const { app, vehiculeId } = app0();
    const r = app.noter('alors euh la vidange elle a été faite chez toyota au mois de mai je crois bien que c’était à 38000 kilomètres et ils ont dit que les plaquettes c’était bon encore', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([{ type: 'vidange', date: '2026-05-15', km: '38000', ou: 'tous', approx: true }]);
    expect(r.explication).not.toMatch(/Plaquettes : contrôle noté/);
  });
  it('« contrôle technique fait en mars 2025 » : le 1er, redit « vers mars 2025 »', () => {
    const { app, vehiculeId } = app0();
    const r = app.noter('euh contrôle technique fait en mars 2025 tout était bon', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([{ type: 'ct', date: '2025-03-01', km: '', ou: 'tous', approx: true }]);
    app.declarerEntretien(vehiculeId, { ...r.proposition!.entretiens[0]!, remplace: true });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!.detail).toMatch(/Dernier contrôle vers mars 2025/);
  });
  it('« l’année dernière au mois de mars » : mars de l’an dernier', () => {
    expect(lirePhrasesEntretien('et le contrôle technique euh je l’ai passé l’année dernière au mois de mars', J)?.entretiens[0]).toMatchObject({ type: 'ct', date: '2025-03-15' });
  });
  it('« plaquettes avant 6 millimètres » est une mesure', () => {
    const { app, vehiculeId } = app0();
    expect(app.noter('le garagiste il m’a dit plaquettes avant 6 millimètres', vehiculeId).explication).toMatch(/^Plaquettes de frein : 6 mm à l’avant noté/);
  });
  it('« hier changé disques et plaquettes avant au garage, 152600 km » : plaquettes avant changées', () => {
    expect(lirePhrasesEntretien('hier changé disques et plaquettes avant au garage, 152600 km', J)?.entretiens).toEqual([{ type: 'plaquettes', date: '2026-11-15', km: '152600', ou: 'avant' }]);
  });
});

describe('vingt-troisième essai : pneus hiver et été, rendez-vous', () => {
  const app0 = () => {
    let now = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-claire-')), () => now);
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '118000', miseEnCirculation: '2018-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { now = new Date(`${d}T10:00:00`); } };
  };
  const pneus = (app: Application, id: string) => app.tableauDeBord(id).essentiel!.lignes.find((x) => x.cle === 'pneus')!;

  it('« le 2/11 » n’est pas 2 mm, et la mesure du jeu démonté ne compte pas', () => {
    const { app, vehiculeId } = app0();
    app.noter('Pneus hiver montés le 2/11, achetés en 2023, 6 mm. Les pneus été démontés étaient à 3,5 mm', vehiculeId);
    expect(pneus(app, vehiculeId).detail).toMatch(/^6 mm au plus bas/);
  });

  it('pneus été remontés, hiver démontés à 5 mm : « Pneus été montés », et la mesure de l’hiver ne vaut plus', () => {
    const { app, vehiculeId, le } = app0();
    app.noter('Pneus hiver montés le 2/11, 6 mm', vehiculeId);
    le('2027-04-15');
    app.noter('pneus été remontés ce matin, 125 200 km. pneus hiver démontés à 5 mm', vehiculeId);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Pneus été montés/);
    expect(pneus(app, vehiculeId).detail).not.toMatch(/mm au plus bas/);
  });

  it('« rdv samedi 9h pour la vidange » se ferme quand la vidange est notée faite', () => {
    const { app, vehiculeId, le } = app0();
    app.noter('rdv centre auto samedi 9h pour la vidange', vehiculeId);
    le('2026-11-21');
    app.noter('vidange faite ce matin, 118 400 km', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).echeances.map((e) => e.libelle).join(' | ')).not.toMatch(/rdv/);
  });

  it('vignette « 04/2027 » choisie au mois : redite « en avril 2027 au plus tard »', () => {
    const { app, vehiculeId } = app0();
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-04-01', approx: true });
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Contrôle technique à refaire en avril 2027 au plus tard/);
  });
});

describe('vingt-troisième essai : moto et voiture', () => {
  it('pneus changés en juin 2026 (sans essieu), puis « avant : mai 2024 » : l’arrière garde juin 2026', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-yann-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Yamaha', modele: 'MT-07', energie: 'ES', km: '18000', miseEnCirculation: '2018-03-15' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-06-15', km: '16500', ou: 'inconnu', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2024-05-15', km: '', ou: 'avant', remplace: true });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!.detail).toMatch(/Avant changés le 15 mai 2024, arrière le 15 juin 2026/);
  });
  it('pneus « il y a 1 an » : le contrôle de ce mois-ci est au calendrier', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-yann-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '2008', energie: 'ES', km: '52000', miseEnCirculation: '2020-03-15' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2025-11-16', km: '', ou: 'inconnu', approx: true, remplace: true });
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/pneus/i);
  });
});

describe('vingt-quatrième essai : voiture neuve, mécanicien amateur', () => {
  const neuve = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-sandrine-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '2008', energie: 'ES', km: '6200', miseEnCirculation: '2026-03-03' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  const ligne = (app: Application, id: string, cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((x) => x.cle === cle)!;

  it('révision dépassée de 10 mois et de 300 km : le retard dit est celui de 10 mois', () => {
    const { app, vehiculeId, le } = neuve();
    app.definirIntervalle(vehiculeId, 'vidange', '24', '25000');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-03-03', origine: true, remplace: true });
    le('2029-01-16');
    app.noter('compteur 25 300 km', vehiculeId);
    expect(ligne(app, vehiculeId, 'vidange').restant).toMatch(/10 mois/);
  });

  it('« ils ont regardé les plaquettes : encore bonnes, rien à changer » note un contrôle', () => {
    const { app, vehiculeId } = neuve();
    app.noter('Révision faite chez Peugeot, ils ont regardé les plaquettes : encore bonnes, rien à changer', vehiculeId);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Plaquettes de frein contrôlées/);
  });

  it('plaquettes « Vues, bonnes » sur la fiche : un contrôle, sans effacer le changement', () => {
    const { app, vehiculeId } = neuve();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-05-10', ou: 'avant', km: '', remplace: true });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-ok', date: '2026-11-16', km: '', remplace: true });
    const h = JSON.stringify(app.historique(vehiculeId));
    expect(h).toMatch(/Plaquettes de frein contrôlées le 16\/11\/2026, bonnes|contrôlées .*bonnes/);
    expect(h).toMatch(/changées/);
    expect(ligne(app, vehiculeId, 'plaquettes').statut).not.toBe('inconnu');
  });
});

describe('vingt-quatrième essai : mécanicien amateur', () => {
  const megane = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-thomas-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Mégane', energie: 'GO', km: '187400', miseEnCirculation: '2012-05-10' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('« vidange 5W30 + filtre huile faite le 04/09/2027 à 201800 » est une vidange', () => {
    const { app, vehiculeId, le } = megane();
    le('2027-11-16');
    app.noter('compteur 203 000 km', vehiculeId);
    app.noter('vidange 5W30 + filtre huile faite le 04/09/2027 à 201800', vehiculeId);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Vidange faite le 04\/09\/2027/);
  });
  it('« pneus AR 6mm AV 4.5/4 » : deux mesures du jour, pas le 5 avril', () => {
    const { app, vehiculeId } = megane();
    const r = app.noter('pneus AR 6mm AV 4.5/4', vehiculeId);
    expect(r.explication).toMatch(/6 mm à l’arrière/);
    expect(r.explication).not.toMatch(/avril/);
  });
  it('« pneus AV 3.5mm AR 5.5mm à 190900 » : le compteur dit est retenu', () => {
    const { app, vehiculeId, le } = megane();
    le('2027-02-16');
    app.noter('pneus AV 3.5mm AR 5.5mm à 190900', vehiculeId);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/190.900/);
  });
  it('changement sans essieu en juin 2025, puis l’avant en décembre 2026 : l’arrière n’est pas dit changé en juin', () => {
    const { app, vehiculeId, le } = megane();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2025-06-15', km: '171000', ou: 'inconnu', remplace: true });
    le('2027-02-16');
    app.noter('plaquettes AV changées le 05/12 à 188600 km', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!.detail).toMatch(/arrière inconnu \(un changement le 15 juin 2025.*essieu non précisé\)/);
  });
  it('plaquettes avant changées le 05/12 à 188 600, puis l’ancien changement de juin 2025 à 171 000 : le récent reste', () => {
    const { app, vehiculeId, le } = megane();
    le('2027-02-16');
    app.noter('plaquettes AV changées le 05/12 à 188600 km', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2025-06-15', km: '171000', ou: 'avant', remplace: true });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!.detail).toMatch(/5 déc\.? 2026 à 188/);
  });
});

describe('vingt-cinquième essai : senior et occasion récente', () => {
  const yaris = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-julie-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'ES', km: '41300', miseEnCirculation: '2022-06-14' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('premier contrôle technique « pas encore passé » : au calendrier, et nommé ainsi dans l’historique', () => {
    const { app, vehiculeId } = yaris();
    app.declarerEntretien(vehiculeId, { type: 'ct-jamais' });
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/SUMMARY:Passer le contrôle technique \(en retard\)/);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Premier contrôle technique pas encore passé/);
    expect(JSON.stringify(app.historique(vehiculeId))).not.toMatch(/Je ne sais pas/);
  });
  it('plaquettes d’origine, puis l’avant changé : « arrière d’origine »', () => {
    const { app, vehiculeId, le } = yaris();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', origine: true, remplace: true });
    le('2026-12-05');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-12-05', km: '42400', ou: 'avant', remplace: true });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!.detail).toMatch(/arrière d’origine/);
  });
  it('« plaquettes avant usées » relevé au contrôle, puis plaquettes changées : la remarque n’est plus « à faire en premier »', () => {
    const { app, vehiculeId, le } = yaris();
    app.noter('bruit de frottement en freinant', vehiculeId);
    expect(JSON.stringify(app.tableauDeBord(vehiculeId))).toMatch(/Signaler votre observation/);
    le('2026-12-05');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-12-05', km: '42400', ou: 'avant', remplace: true });
    expect(JSON.stringify(app.tableauDeBord(vehiculeId))).not.toMatch(/Signaler votre observation/);
  });
  it('« ct ok jusqua avril 2027 » est lu comme la date limite', () => {
    const { app, vehiculeId } = yaris();
    expect(app.noter('ct ok jusqua avril 2027', vehiculeId).explication).toMatch(/avril 2027/);
  });
  it('« contre visite faite en mai 2027 cest bon » après un contrôle avec contre-visite', () => {
    const { app, vehiculeId, le } = yaris();
    le('2027-04-16');
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2027-04-15' });
    le('2028-05-16');
    expect(app.noter('contre visite faite en mai 2027 cest bon', vehiculeId).explication).toMatch(/Contre-visite de mai 2027 notée/);
  });
});

describe('vingt-sixième essai : gros rouleur, saisies fréquentes', () => {
  const p3008 = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-helene-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '3008', energie: 'ES', km: '98000', miseEnCirculation: '2021-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('« vidange faite hier à 106300, garage dit plaquettes av 8mm ar 7mm » : la vidange n’est pas perdue', () => {
    const { app, vehiculeId, le } = p3008();
    le('2027-02-25');
    const r = app.noter('vidange faite hier à 106300, garage dit plaquettes av 8mm ar 7mm', vehiculeId);
    expect(r.explication).toMatch(/vidange/i);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Vidange faite/);
  });
  it('« CT fait le 28 mars, contre visite pour un feu stop, repassé le 10 avril ok » : contre-visite passée, validité depuis le 28 mars', () => {
    const { app, vehiculeId, le } = p3008();
    le('2027-05-18');
    const r = app.noter('CT fait le 28 mars, contre visite pour un feu stop, repassé le 10 avril ok', vehiculeId);
    expect(r.explication).toMatch(/Contre-visite du 10\/04\/2027 notée/);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'ct')!.quand).toMatch(/27 mars 2029/);
  });
  it('pneus à 4 mm à l’avant : contrôle rapproché, pas dans 20 000 km', () => {
    const { app, vehiculeId } = p3008();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '4', ou: 'avant' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!.detail).toMatch(/5.000 km ou 6 mois/);
  });
  it('pneus « il y a 1 an » à 84 000 km, puis la vraie date (15/09/2025, 84 000 km) : la correction passe', () => {
    const { app, vehiculeId } = p3008();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2025-11-16', km: '84000', ou: 'tous', approx: true, remplace: true });
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2025-09-15', km: '84000', ou: 'tous', remplace: true })).not.toThrow();
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!.detail).toMatch(/15 sept/);
  });
  it('rythme : 9 000 km en 8 mois, puis 33 000 km/an depuis six mois : le rythme récent est retenu', () => {
    const { app, vehiculeId, le } = p3008();
    app.noter('compteur 98000 km', vehiculeId);
    le('2027-02-16'); app.noter('compteur 106000 km', vehiculeId);
    le('2027-05-18'); app.noter('compteur 114000 km', vehiculeId);
    const r = app.tableauDeBord(vehiculeId).kilometrage.rythmeJournalier!;
    expect(r * 365).toBeGreaterThan(28_000);
  });
});

describe('vingt-septième essai : voiture vendue, contrôle « dès que possible », dossier sans document', () => {
  const scenic = () => {
    let maintenant = new Date('2027-03-08T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-patrick-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Scénic', energie: 'GO', km: '180000', miseEnCirculation: '2015-03-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-12', km: '168500' } as never);
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('vendue : plus aucune échéance, ni rappel, ni alerte, ni agenda ; l’historique reste', () => {
    const { app, vehiculeId } = scenic();
    expect(app.tableauDeBord(vehiculeId).echeances.length).toBeGreaterThan(0);
    const r = app.definirUsage(vehiculeId, 'vendue');
    const t = app.tableauDeBord(vehiculeId);
    expect(t.echeances).toEqual([]);
    expect(t.prioritaire).toBeNull();
    expect(t.essentiel).toBeNull();
    expect(app.rappels(730).filter((x) => x.vehiculeId === vehiculeId)).toEqual([]);
    expect(app.alertes().filter((x) => x.vehiculeId === vehiculeId)).toEqual([]);
    expect(app.agenda()).not.toMatch(/BEGIN:VEVENT/);
    expect(JSON.stringify(app.historique(vehiculeId))).toMatch(/Vidange faite/);
    // Annuler : la voiture revient, ses rappels aussi.
    (app as unknown as { cockpit: { annulerLot: (l: string) => void } }).cockpit.annulerLot(r);
    expect(app.tableauDeBord(vehiculeId).echeances.length).toBeGreaterThan(0);
  });
  it('vendue puis « Je ne l’ai pas vendue » : les rappels reprennent', () => {
    const { app, vehiculeId } = scenic();
    app.definirUsage(vehiculeId, 'vendue');
    app.definirUsage(vehiculeId, 'possede');
    expect(app.tableauDeBord(vehiculeId).echeances.length).toBeGreaterThan(0);
    expect(app.vehicules().find((v) => v.id === vehiculeId)!.usage).toBe('possede');
  });
  it('contrôle des pneus au repère passé : « dès que possible », jamais une date d’aujourd’hui qui glisse', () => {
    const { app, vehiculeId } = scenic();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2024-02-17', km: '150000', ou: 'tous' } as never);
    const p = app.rappels().find((x) => /pneus/.test(x.libelle))!;
    expect('desQuePossible' in p && p.desQuePossible).toBe(true);
  });
  it('contre-visite déclarée : passée, sans résultat « Favorable » inventé', () => {
    const { app, vehiculeId } = scenic();
    app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2026-03-20' } as never);
    const h = JSON.stringify(app.historique(vehiculeId));
    expect(h).toMatch(/Contre-visite passée le 20\/03\/2026/);
    expect(h).not.toMatch(/Résultat : Favorable/);
  });
  it('après une contre-visite, le dernier contrôle garde sa date (la contre-visite est dite à part)', () => {
    const { app, vehiculeId } = scenic();
    app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2026-03-20' } as never);
    const ct = app.tableauDeBord(vehiculeId).ct as { date: string; contreVisite?: boolean; dateControle?: string };
    expect(ct).toMatchObject({ date: '2026-03-20', contreVisite: true, dateControle: '2026-03-01' });
  });
  it('dossier fait de déclarations seules : pas de « concordent sur N documents »', () => {
    const { app, vehiculeId } = scenic();
    const c = app.controle(vehiculeId).points.find((x) => x.id === 'contradictions')!;
    expect(c.titre).toBe('Aucun document à comparer');
    expect(c.detail).not.toMatch(/concordent/);
  });
});

describe('vingt-huitième essai : gros rouleur qui dicte ses notes', () => {
  const octavia = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-mathieu-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '162000', miseEnCirculation: '2019-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('nombres dictés en lettres : remis en chiffres, sans toucher « un bruit » ni « pneu neuf »', () => {
    expect(chiffresDits('vidange faite ce matin à cent quatre vingt dix mille')).toBe('vidange faite ce matin à 190000');
    expect(chiffresDits('pneus arrière changés le dix janvier')).toBe('pneus arrière changés le 10 janvier');
    expect(chiffresDits('pneus avant mesurés trois virgule cinq millimètres')).toBe('pneus avant mesurés 3,5 mm');
    expect(chiffresDits('à soixante et onze mille km')).toBe('à 71000 km');
    expect(chiffresDits('un bruit à l’avant, pneu neuf, les deux pneus')).toBe('un bruit à l’avant, pneu neuf, les deux pneus');
  });
  it('« vidange faite ce matin à cent quatre vingt dix mille » : le compteur est pris', () => {
    const { app, vehiculeId, le } = octavia();
    le('2027-06-28');
    app.noter('vidange faite ce matin à cent quatre vingt dix mille', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier!.km).toBe(190_000);
  });
  it('pneus arrière bas puis changés, avant mesurés bas plus tard : le délai part de la mesure de l’avant', () => {
    const { app, vehiculeId, le } = octavia();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2025-06-01', ou: 'tous' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '3', ou: 'arriere' } as never);
    le('2027-01-12');
    app.noter('pneus arrière changés le 10 janvier', vehiculeId);
    le('2027-06-28');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-06-28', mm: '3', ou: 'avant' } as never);
    const e = app.tableauDeBord(vehiculeId).echeances.find((x) => /^Changer les pneus/.test(x.libelle))!;
    expect(e.date > '2027-06-28').toBe(true);
  });
  it('pneus arrière bas jamais changés, puis avant bas : l’arrière reste en retard (plus usé ne devient pas moins urgent)', () => {
    const { app, vehiculeId, le } = octavia();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '3', ou: 'arriere' } as never);
    le('2027-06-28');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-06-28', mm: '3', ou: 'avant' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.statut).toBe('depasse');
  });
  it('contrôle technique dépassé : il est dit que la voiture n’est plus en règle', () => {
    const { app, vehiculeId, le } = octavia();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2024-11-01' } as never);
    le('2026-11-20');
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!.detail).toMatch(/plus en règle pour rouler/);
  });
  it('vidange saisie : l’historique dit « Vidange », sans filtre à huile que personne n’a dit', () => {
    const { app, vehiculeId } = octavia();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-10-01', km: '160000' } as never);
    const h = JSON.stringify(app.historique(vehiculeId));
    expect(h).not.toMatch(/filtre à huile/);
  });
});

describe('vingt-neuvième essai : utilitaire d’artisan qui tape vite', () => {
  const kangoo = (le0 = '2026-11-16') => {
    let maintenant = new Date(`${le0}T10:00:00`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-gerard-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '214000', miseEnCirculation: '2016-05-01', utilitaire: true } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  const pollution = (app: Application, id: string) => { const t = app.tableauDeBord(id); return [t.prioritaire, ...t.suivantes, ...t.autres].some((a) => a?.id === 'ct-pollution-passe'); };
  it('pollution passée sans trace : elle part au calendrier ; « ctrl polution fé le 20/02/2026 » la retire', () => {
    const { app, vehiculeId } = kangoo();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-03-03' } as never);
    expect(pollution(app, vehiculeId)).toBe(true);
    expect(app.agenda(vehiculeId)).toMatch(/pollution/i);
    app.noter('ctrl polution fé le 20/02/2026', vehiculeId);
    expect(pollution(app, vehiculeId)).toBe(false);
  });
  it('« controle pollution a faire » ne la retire pas', () => {
    const { app, vehiculeId } = kangoo();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-03-03' } as never);
    app.noter('controle pollution a faire', vehiculeId);
    expect(pollution(app, vehiculeId)).toBe(true);
  });
  it('« vidnage fé a 221500 » : une vidange est proposée', () => {
    const { app, vehiculeId, le } = kangoo();
    le('2027-02-26');
    expect(app.noter('vidnage fé a 221500', vehiculeId).proposition).toBeTruthy();
  });
  it('« ct fé le 25 fev contre visite plakette » : contrôle avec contre-visite à passer', () => {
    const { app, vehiculeId, le } = kangoo();
    le('2027-02-26');
    expect(app.noter('ct fé le 25 fev contre visite plakette', vehiculeId).explication).toMatch(/contre-visite à passer au plus tard le 25\/04\/2027/);
  });
  it('kilométrage tapé avec la lettre O : « 219 2OO » vaut 219 200', () => {
    expect(lireKm('219 2OO')).toBe(219_200);
  });
});

describe('trentième essai : retour après huit mois, rattrapage en une note', () => {
  const picasso = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-bernard-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroën', modele: 'C4 Picasso', energie: 'GO', km: '96000', miseEnCirculation: '2017-04-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-03-14', km: '92100' } as never);
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-06-10' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('une longue note de rattrapage est lue phrase par phrase : contrôle appliqué, compteur juste, une seule question pour le reste', () => {
    const { app, vehiculeId, le } = picasso();
    le('2027-07-20');
    const r = app.noter("Bon, je rattrape tout. Pneus avant changés en mai chez Norauto. Le contrôle technique je l'ai passé le 12 juin, ok du premier coup pas de contre visite. Et la vidange faite en mars au garage, ils ont noté 99 800 km. Compteur aujourd'hui 102 650.", vehiculeId);
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier).toMatchObject({ km: 102_650, date: '2027-07-20' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!.statut).not.toBe('depasse');
    expect(r.proposition!.entretiens.map((e) => e.type).sort()).toEqual(['pneus', 'vidange']);
    expect(r.explication).toMatch(/Mettre à jour vos rappels : .*pneus.*vidange/);
  });
  it('plaquettes avant changées, arrière mesurées bonnes : le contrôle de l’avant, plus proche, reste annoncé', () => {
    const { app, vehiculeId } = picasso();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2025-09-20', km: '88500', ou: 'avant' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-16', mm: '6', ou: 'arriere', km: '96000' } as never);
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'plaquettes')!;
    expect(l.quand).toMatch(/108.500 km ou septembre 2027/);
    expect(l.detail).toMatch(/6 mm à l’arrière/);
  });
  it('une plaquette de 18 mm est refusée : c’est sans doute le disque', () => {
    const { app, vehiculeId } = picasso();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-16', mm: '18', ou: 'avant' } as never)).toThrow(/épaisseur du disque/);
  });
  it('« j’ai fait changer l’huile aujourd’hui » est lu comme une vidange', () => {
    const { app, vehiculeId } = picasso();
    const r = app.noter('j’ai fait changer l’huile aujourd’hui', vehiculeId);
    expect(r.proposition?.entretiens.map((e) => e.type) ?? r.lots?.map(() => 'vidange')).toContain('vidange');
  });
});

describe('trente et unième essai : électrique d’occasion, voiture reprise avec ses factures', () => {
  const zoe = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-malik-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '61000', miseEnCirculation: '2019-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  const notes = (app: Application, id: string) => (app.historique(id) as { titre: string }[]).map((e) => e.titre);
  it('un relevé dit avec une remarque : le compteur est pris, la remarque reste dans les notes', () => {
    const { app, vehiculeId } = zoe();
    const r = app.noter('compteur 62 100 km, bruit au freinage', vehiculeId);
    expect(r.explication).toMatch(/^Compteur mis à jour : 62.100 km\. Le reste est ajouté à vos notes\./);
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier?.km).toBe(62_100);
    expect(app.aDireAuGarage(vehiculeId).remarques.map((x) => x.texte)).toContain('compteur 62 100 km, bruit au freinage');
    expect(app.noter('j’ai 63000 au compteur', vehiculeId).explication).toMatch(/^Compteur mis à jour : 63.000 km\.$/);
  });
  it('électrique : « vidange faite aujourd’hui à 62 100 km » garde la phrase, en plus du compteur', () => {
    const { app, vehiculeId } = zoe();
    app.noter('vidange faite aujourd’hui à 62 100 km', vehiculeId);
    expect(notes(app, vehiculeId)).toContain('Note');
  });
  it('« je ne sais pas » : le rappel de faire vérifier ne disparaît pas après trois mois, ni de l’agenda ni du calendrier', () => {
    const { app, vehiculeId, le } = zoe();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    le('2027-05-16');
    expect(app.rappels().map((x) => x.libelle)).toContain('Faire vérifier au garage : plaquettes de frein (historique inconnu)');
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/DTSTART;VALUE=DATE:20270517[\s\S]*?SUMMARY:Faire vérifier au garage : plaquettes de frein \(historique inconnu\)/);
  });
  it('contrôle technique « je ne sais pas » : un rappel de vérifier sa date, à l’agenda puis au calendrier', () => {
    const { app, vehiculeId, le } = zoe();
    app.declarerEntretien(vehiculeId, { type: 'ct-inconnu' } as never);
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/SUMMARY:Vérifier la date du dernier contrôle technique \(vignette du pare-brise\)/);
    le('2027-11-16');
    expect(app.rappels().map((x) => x.libelle)).toContain('Vérifier la date du dernier contrôle technique (vignette du pare-brise)');
  });
  it('pneus mesurés à changer : la date annoncée ne bouge pas quand on renseigne l’âge de la voiture', () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-malik-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '62000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '2,5', ou: 'avant' } as never);
    const avant = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.dateChangement;
    expect(avant).toBe('2026-12-16');
    app.declarerEntretien(vehiculeId, { type: 'mise-en-circulation', date: '2019-03-01' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.dateChangement).toBe(avant);
    void maintenant;
  });
  it('« mon mari avait fait la vidange le 20 mai 2025 » : lu, proposé, pas perdu en simple note', () => {
    const { app, vehiculeId } = zoe();
    const app2 = new Application(mkdtempSync(join(tmpdir(), 'cockpit-jeanne-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId: clio } = app2.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '118000' } as never);
    const r = app2.noter('Bonjour, mon mari avait fait la vidange le 20 mai 2025.', clio);
    expect(r.proposition?.entretiens).toEqual([expect.objectContaining({ type: 'vidange', date: '2025-05-20' })]);
    expect(app2.noter('vidange de la voiture de mon mari faite hier', clio).proposition).toBeFalsy();
    void app; void vehiculeId;
  });
});

describe('trente-deuxième essai : SMS et courriels du garage collés tels quels', () => {
  const loa = (jour = '2026-11-16') => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-nadia-')), () => new Date(`${jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '3008', energie: 'EH', km: '30000', miseEnCirculation: '2023-03-15' } as never);
    return { app, vehiculeId };
  };
  it('« votre contrôle technique est à effectuer avant le 15/03/2027 » : la date limite est lue', () => {
    expect(lirePhrasesEntretien('Rappel : votre contrôle technique est à effectuer avant le 15/03/2027', '2026-11-16')?.entretiens).toEqual([expect.objectContaining({ type: 'ct-validite', date: '2027-03-15' })]);
  });
  it('courriel « contrôle réalisé le…, défavorable, contre-visite à effectuer avant le… » : contrôle avec contre-visite à passer', () => {
    const { app, vehiculeId } = loa('2027-03-10');
    const r = app.noter('PEUGEOT SERVICE : Contrôle technique réalisé le 10/03/2027. Résultat : défavorable, contre-visite à effectuer avant le 10/05/2027.', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([expect.objectContaining({ type: 'ct-defavorable', date: '2027-03-10' })]);
  });
  it('SMS de sortie d’atelier : plaquettes avant seules jugées bonnes, révision proposée d’un toucher', () => {
    const { app, vehiculeId } = loa();
    const r = app.noter('PEUGEOT SERVICE : Votre véhicule GH-123-AB est prêt. Prestations : révision 2 ans, plaquettes AV OK, pneus OK. Montant 0,00 EUR (contrat entretien).', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([expect.objectContaining({ type: 'vidange', date: '2026-11-16' })]);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')!.detail).toMatch(/^Avant contrôlées le 16 nov\. 2026, jugées bonnes \(arrière non contrôlées\)/);
  });
  it('plaquettes à 2 mm : à changer maintenant', () => {
    const { app, vehiculeId } = loa();
    app.noter('plaquettes arrière 2mm', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
  });
});

describe('trente-deuxième essai : mécanicien amateur, mesures précises', () => {
  const golf = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-thomas-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Golf', energie: 'GO', km: '178000', miseEnCirculation: '2015-05-01' } as never);
    return { app, vehiculeId };
  };
  const plaquettes = (app: Application, id: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'plaquettes')!;
  it('plaquettes avant et arrière mesurées à des dates différentes : chacune garde sa date', () => {
    const { app, vehiculeId } = golf();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-10-20', mm: '7,5', ou: 'avant', km: '177000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-09-15', mm: '4', ou: 'arriere', km: '175500' } as never);
    expect(plaquettes(app, vehiculeId).detail).toMatch(/^7,5 mm à l’avant \(20 oct\. 2026\), 4 mm à l’arrière \(15 sept\. 2026\)/);
  });
  it('plaquettes arrière changées après les mesures : la fiche le dit', () => {
    const { app, vehiculeId } = golf();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-10-20', mm: '7,5', ou: 'avant', km: '177000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-09-15', mm: '4', ou: 'arriere', km: '175500' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-11-16', ou: 'arriere', km: '178000' } as never);
    expect(plaquettes(app, vehiculeId).detail).toMatch(/7,5 mm à l’avant, mesuré le 20 oct\. 2026 ; arrière changées le 16 nov\. 2026 : bon/);
  });
  it('0,6 mm le même jour qu’une mesure à 6 mm : refusé, virgule mal placée', () => {
    const { app, vehiculeId } = golf();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '6', ou: 'arriere' } as never);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '0,6', ou: 'arriere' } as never)).toThrow(/virgule mal placée/);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', mm: '3,2', ou: 'avant' } as never)).not.toThrow();
  });
});

describe('trente-troisième essai : petit budget, dates floues, obligation', () => {
  const twingo = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-hugo-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Twingo', energie: 'ES', km: '212000', miseEnCirculation: '2004-03-01' } as never);
    return { app, vehiculeId };
  };
  it('« vidange y a 1 an et demi jcrois » : vers mai 2025, gardé au mois', () => {
    const { app, vehiculeId } = twingo();
    const r = app.noter('vidange y a 1 an et demi jcrois', vehiculeId);
    expect(r.proposition?.question).toMatch(/vidange faite vers mai 2025/);
    expect(r.proposition?.entretiens[0]).toMatchObject({ type: 'vidange', approx: true });
  });
  it('contrôle donné au mois : « Dernier contrôle périodique connu vers mars 2025 », pas le 01/03', () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-hugo-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Twingo', energie: 'ES', km: '212000', miseEnCirculation: '2004-03-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-03-01', approx: true } as never);
    maintenant = new Date('2027-02-20T10:00:00');
    const d = app.tableauDeBord(vehiculeId) as unknown as { prioritaire: { pourquoi?: string } | null; suivantes: { pourquoi?: string }[]; autres: { pourquoi?: string }[] };
    const textes = [d.prioritaire, ...d.suivantes, ...d.autres].map((a) => a?.pourquoi ?? '').join(' ');
    expect(textes).toMatch(/Dernier contrôle périodique connu vers mars 2025\./);
  });
});

describe('trente-troisième essai : trois voitures dans la famille', () => {
  const famille = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-claire-')), () => maintenant);
    const { vehiculeId: c3 } = app.creerVehicule({ marque: 'Citroen', modele: 'C3', energie: 'ES', km: '62000', miseEnCirculation: '2018-04-01' } as never);
    const { vehiculeId: yaris } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '38500', miseEnCirculation: '2020-09-10' } as never);
    const { vehiculeId: megane } = app.creerVehicule({ marque: 'Renault', modele: 'Megane', energie: 'GO', km: '148000', miseEnCirculation: '2012-06-01' } as never);
    return { app, c3, yaris, megane, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('un compteur tapé sur la mauvaise voiture : le message propose l’autre, et le ranger avec elle change son compteur, pas celui d’origine', () => {
    const { app, c3, yaris } = famille();
    const r = app.noter('63 400 km', yaris);
    expect(r.explication).toMatch(/peut-être le compteur de la CITROEN C3/);
    app.cockpit.rattacherLot(r.lotId!, c3);
    expect(app.tableauDeBord(c3).kilometrage.dernier?.km).toBe(63_400);
    expect(app.tableauDeBord(yaris).kilometrage.dernier?.km).toBe(38_500);
  });
  it('garage : la voiture en retard passe devant celle à qui il manque seulement un papier', () => {
    const { app, yaris, megane } = famille();
    app.declarerEntretien(megane, { type: 'vidange', date: '2024-02-01', approx: true } as never);
    const g = app.garage();
    const rang = (id: string) => g.find((v) => v.id === id)!.urgence;
    expect(rang(megane)).toBeLessThan(rang(yaris));
    expect(g.find((v) => v.id === megane)!.enRetard?.map((l) => l.libelle)).toContain('Vidange');
  });
  it('contrôle défavorable donné au mois : « contrôle d’octobre 2026 », pas « du 01/10/2026 »', () => {
    const { app, megane } = famille();
    app.declarerEntretien(megane, { type: 'ct-defavorable', date: '2026-10-01', approx: true } as never);
    const d = app.tableauDeBord(megane) as unknown as { prioritaire: { pourquoi?: string } | null; suivantes: { pourquoi?: string }[] };
    const textes = [d.prioritaire, ...d.suivantes].map((a) => a?.pourquoi ?? '').join(' ');
    expect(textes).toMatch(/Contrôle d’octobre 2026 défavorable/);
    expect(textes).not.toMatch(/01\/10\/2026/);
  });
});

describe('étiquette de l’atelier : la prochaine vidange annoncée l’emporte sur le repère général', () => {
  const avecEtiquette = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-etiquette-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '308', energie: 'GO', km: '99000', miseEnCirculation: '2018-01-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-03-14', km: '98450' } as never);
    app.cockpit.declarerEntretien(vehiculeId, 'Étiquette : prochaine vidange', '2026-03-14', null, [{ predicat: 'entretien.prochain_annonce', valeur: { type: 'echeance_entretien', composant: 'vidange', libelle: 'Prochaine vidange', km: 113_450, date: '2027-03-01', precision: 'mois' } as never }]);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  const vidange = (app: Application, id: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!;
  it('l’échéance de l’étiquette remplace « 15 000 km ou 1 an »', () => {
    const { app, vehiculeId } = avecEtiquette();
    const l = vidange(app, vehiculeId);
    expect(l.detail).toMatch(/Annoncé par l’atelier : à 113.450 km ou en mars 2027\./);
    expect(l.quand).toMatch(/^À 113.450 km ou en mars 2027$/);
  });
  it('une vidange faite après l’étiquette reprend le repère général', () => {
    const { app, vehiculeId, le } = avecEtiquette();
    le('2027-02-10');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2027-02-10', km: '112000' } as never);
    expect(vidange(app, vehiculeId).detail).not.toMatch(/Annoncé par l’atelier/);
  });
});

describe('trente-quatrième essai : petite rouleuse, mots simples et dates en toutes lettres', () => {
  const p207 = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-lucienne-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '207', energie: 'ES', km: '64000', miseEnCirculation: '2009-05-01' } as never);
    return { app, vehiculeId };
  };
  it('« il faut revenir pour les feux » après un contrôle : une contre-visite, avec l’année dite en lettres', () => {
    const { app, vehiculeId } = p207();
    const r = app.noter('Contrôle technique fait le douze mars deux mille vingt-cinq, il faut revenir pour les feux', vehiculeId);
    expect(r.proposition?.entretiens).toEqual([expect.objectContaining({ type: 'ct-defavorable', date: '2025-03-12' })]);
  });
  it('« deux mille vingt-sept, » : la virgule ne coupe plus le nombre', () => {
    expect(chiffresDits('le douze mars deux mille vingt-sept, il faut')).toBe('le 12 mars 2027, il faut');
  });
  it('« au printemps dernier » : redit et gardé au mois', () => {
    const { app, vehiculeId } = p207();
    const r = app.noter('Vidange faite au printemps dernier', vehiculeId);
    expect(r.proposition?.entretiens[0]).toMatchObject({ type: 'vidange', approx: true });
    expect(r.proposition?.question).toMatch(/vers avril 2026/);
  });
});

describe('trente-quatrième essai : un « Je ne sais pas » remplacé quitte l’historique', () => {
  it('« Je ne sais pas » puis « Changées » : l’historique ne garde que la vraie réponse, et Annuler le rend', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-lucienne-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '207', energie: 'ES', km: '64000', miseEnCirculation: '2009-05-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    const lot = app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-02-01', approx: true } as never);
    const titres = () => (app.historique(vehiculeId) as { titre: string }[]).map((e) => e.titre).join(' | ');
    expect(titres()).not.toMatch(/Je ne sais pas|inconnu/i);
    app.cockpit.annulerLot(lot);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')!.sansReponse).toBe(true);
  });
});

describe('trente-quatrième essai : un essieu renseigné, l’autre resté inconnu', () => {
  it('« Je ne sais pas » aux pneus, puis pneus avant changés : l’arrière reste à faire contrôler', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-marc-')), () => new Date('2027-03-02T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '72000', miseEnCirculation: '2023-03-15' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2027-03-02', km: '72000', ou: 'avant' } as never);
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!;
    expect(l).toMatchObject({ statut: 'bientot', quand: 'À faire contrôler' });
    expect(l.detail).toMatch(/L’arrière : usure inconnue/);
  });
});

describe('trente-quatrième essai : note de contrôle tapée vite', () => {
  it('« ct fait contre visite feux arriere 70k » : contrôle du jour avec contre-visite, proposé', () => {
    expect(contreVisiteDite('ct fait contre visite feux arriere 70k', '2027-02-16')).toEqual({ controle: '2027-02-16', contreVisite: null });
  });
});

describe('trente-cinquième essai : repère d’usure passé', () => {
  it('pneus d’origine au-delà des kilomètres, date du repère dans trois semaines : l’échéance est aujourd’hui, comme sur le cockpit', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-antoine-')), () => new Date('2027-03-01T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '21300', miseEnCirculation: '2026-03-20' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', origine: true, remplace: true } as never);
    const vue = app.tableauDeBord(vehiculeId);
    expect(vue.essentiel!.lignes.find((x) => x.cle === 'pneus')!.quand).toBe('À faire contrôler');
    expect(vue.echeances.find((x) => /pneus/i.test(x.libelle))).toMatchObject({ date: '2027-03-01', joursRestants: 0 });
  });
});

describe('trente-cinquième essai : VTC qui roule 5 000 km par mois', () => {
  const vtc = (debut: string, km = '191800') => {
    let maintenant = new Date(`${debut}T10:00:00`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-fatou-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'C-HR', energie: 'EH', km, miseEnCirculation: '2021-06-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('« je suis VTC, ct tous les ans » : l’appli dit qu’elle compte 2 ans et comment indiquer la date limite', () => {
    const { app, vehiculeId } = vtc('2026-12-16');
    expect(app.noter('je suis VTC, ct tous les ans', vehiculeId).explication).toMatch(/tous les 2 ans.*date limite écrite sur la vignette/);
    expect(app.noter('vidange faite', vehiculeId).explication).not.toMatch(/tous les 2 ans/);
  });
  it('« arrière 2,5 » un mois après 4,8 à l’arrière et 3 à l’avant : l’essieu est redemandé', () => {
    const { app, vehiculeId, le } = vtc('2026-12-16');
    app.noter('pneus avant 3 mm arriere 4,8', vehiculeId);
    le('2027-01-16');
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'arriere', mm: '2,5', date: '2027-01-16' } as never)).toThrow(/est-ce plutôt l’avant/);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'avant', mm: '2,5', date: '2027-01-16' } as never);
  });
  it('mesure notée sans compteur, compteur du jour connu : le contrôle part de ce compteur, pas d’une estimation', () => {
    const { app, vehiculeId, le } = vtc('2026-12-16');
    le('2027-01-16');
    app.noter('197000 km', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'tous', mm: '6', date: '2027-01-16' } as never);
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!;
    expect(l.detail).not.toMatch(/estimé/);
    expect(l.quand).toMatch(/217.000 km/);
  });
  it('vidange à 3 200 km quand on en fait 170 par jour : « à prévoir », pas « tout va bien »', () => {
    const { app, vehiculeId, le } = vtc('2027-01-10', '195500');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2027-01-10', km: '195500' } as never);
    le('2027-02-10'); app.noter('200800 km', vehiculeId);
    le('2027-03-16'); app.noter('207300 km', vehiculeId);
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'vidange')!;
    expect(l.restant).toMatch(/3.200 km/);
    expect(l.statut).toBe('bientot');
  });
});

describe('trente-sixième essai : petit rouleur méfiant', () => {
  const c3 = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-roger-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroën', modele: 'C3', energie: 'ES', km: '142000', miseEnCirculation: '2008-05-01' } as never);
    const ligne = (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)!;
    return { app, vehiculeId, ligne, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('« Vues, bonnes » sans essieu après « avant changées », arrière inconnu : la ligne n’est plus « À faire contrôler »', () => {
    const { app, vehiculeId, ligne, le } = c3();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    le('2027-04-16');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', ou: 'avant', date: '2027-03-20', km: '144500' } as never);
    expect(ligne('plaquettes').quand).toBe('À faire contrôler');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-ok', ou: 'inconnu', date: '2027-03-20' } as never);
    expect(ligne('plaquettes').statut).toBe('ok');
  });
  it('validité du CT au mois, dépassée : « Valable jusqu’en mars 2027 », pas « jusqu’au 1er mars »', () => {
    const { app, vehiculeId, ligne, le } = c3();
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-03-01', approx: true } as never);
    le('2027-04-16');
    expect(ligne('ct').detail).toMatch(/^Valable jusqu’en mars 2027 : plus en règle/);
    expect(ligne('ct').restant).toBe('en retard de 16 jours');
  });
  it('mesure de l’avant un an après une mesure des quatre : l’arrière garde sa propre date', () => {
    const { app, vehiculeId, ligne, le } = c3();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'inconnu', mm: '5', date: '2026-11-16' } as never);
    le('2027-12-16');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'avant', mm: '3,5', date: '2027-12-16' } as never);
    expect(ligne('pneus').detail).toMatch(/^3,5 mm à l’avant, mesuré le 16 déc\. 2027, 5 mm à l’arrière le 16 nov\. 2026/);
  });
});

describe('trente-sixième essai : carnet papier, saisie pressée', () => {
  const p3008 = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-sophie-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '3008', energie: 'GO', miseEnCirculation: '2017-04-01' } as never);
    const ligne = (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)!;
    return { app, vehiculeId, ligne, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('« 1048000 » pour une voiture de 2017 : refusé, un zéro de trop', () => {
    const { app, vehiculeId } = p3008();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', km: '1048000', approx: true } as never)).toThrow(/Un zéro de trop/);
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-16', km: '104800', approx: true } as never)).not.toThrow();
  });
  it('contre-visite « Je ne sais pas », délai passé : à vérifier, jamais « plus de contrôle valide »', () => {
    const { app, vehiculeId, ligne } = p3008();
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2025-03-01', approx: true, cvInconnue: true } as never);
    expect(ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Contre-visite à vérifier' });
    const vue = app.tableauDeBord(vehiculeId);
    expect(JSON.stringify(vue)).not.toMatch(/plus de contrôle valide|complet est nécessaire/);
    expect(app.agenda(vehiculeId)).not.toMatch(/délai de contre-visite dépassé/i);
    app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2025-04-10' } as never);
    expect(ligne('ct').quand).toMatch(/^Jusqu’au/);
  });
  it('« 26 mm » aux plaquettes : l’épaisseur d’un disque, et c’est dit', () => {
    const { app, vehiculeId } = p3008();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'avant', mm: '26' } as never)).toThrow(/épaisseur d’un disque/);
  });
});

describe('trente-septième essai : jeune conducteur, occasion', () => {
  const clio = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-kevin-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '96000', miseEnCirculation: '2016-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('pneus à 2,5 mm : le changement se dit « vers le », c’est un délai estimé', () => {
    const { app, vehiculeId } = clio();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'avant', mm: '2,5', date: '2026-11-16' } as never);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/SUMMARY:Changer les pneus[^\r\n]* · vers le /);
    expect(ics).not.toMatch(/SUMMARY:Changer les pneus[^\r\n]* · avant le /);
  });
  it('contrôle donné au mois, puis validité indiquée : le dernier contrôle reste dit au mois', () => {
    const { app, vehiculeId, le } = clio();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2026-06-01', approx: true, remplace: true } as never);
    le('2027-05-17');
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2028-04-28', remplace: true } as never);
    expect(app.tableauDeBord(vehiculeId).ct).toMatchObject({ date: '2026-06-01', periodiqueAuMois: true });
  });
});

describe('trente-septième essai : tout par les notes, jauge à pneus', () => {
  const duster = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-nathalie-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '231000', miseEnCirculation: '2014-03-01' } as never);
    return { app, vehiculeId, ligne: (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)! };
  };
  it('« pneus av 2,9 ar 4,1 mesurés ce matin » et sans « mm » : les deux mesures sont lues', () => {
    const { app, vehiculeId } = duster();
    expect(app.noter('pneus av 2,9 ar 4,1 mesurés ce matin', vehiculeId).explication).toMatch(/2,9 mm à l’avant, 4,1 mm à l’arrière/);
    expect(app.noter('pneus arrière 3,2 avant 7,8', vehiculeId).explication).toMatch(/3,2 mm à l’arrière, 7,8 mm à l’avant/);
  });
  it('« pneus avant 29 mm » : la mesure impossible n’est pas notée, et c’est dit', () => {
    const { app, vehiculeId } = duster();
    expect(app.noter('pneus avant 29 mm arrière 4,1 mm', vehiculeId).explication).toMatch(/« 29 mm » n’est pas noté.*2,9 mm/);
  });
  it('« prochaine vidange 245 000 » écrit par le garage : le rappel le suit, et la vidange de la phrase est proposée', () => {
    const { app, vehiculeId, ligne } = duster();
    const r = app.noter('vidange faite le mois dernier à 230 000, prochaine vidange 245 000', vehiculeId);
    expect(r.explication).toMatch(/Prochaine vidange à 245.000 km/);
    expect(r.proposition?.entretiens[0]).toMatchObject({ type: 'vidange', km: expect.stringMatching(/230/) });
    app.declarerEntretien(vehiculeId, r.proposition!.entretiens[0] as never);
    expect(ligne('vidange').quand).toMatch(/^À 245.000 km/);
  });
});

describe('trente-huitième essai : location longue durée, et garage qui fait tout', () => {
  const voiture = (km: string, mec: string, debut = '2026-11-16') => {
    let maintenant = new Date(`${debut}T10:00:00`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-samir-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '308', energie: 'GO', km, miseEnCirculation: mec } as never);
    return { app, vehiculeId, ligne: (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)!, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('« 61k », « 84,2k », « trente huit mille » : des kilomètres entiers', () => {
    expect(lireKm('61k')).toBe(61000);
    expect(lireKm('84,2k')).toBe(84200);
    expect(lireKm('trente huit mille')).toBe(38000);
    expect(lireKm('trente neuf mille cinq cents')).toBe(39500);
  });
  it('« vidange dans 4200 km d’après la voiture » : la ligne suit l’ordinateur de bord', () => {
    const { app, vehiculeId, ligne } = voiture('61000', '2023-06-01');
    expect(app.noter('vidange dans 4200 km d’après la voiture', vehiculeId).explication).toMatch(/65.200 km/);
    expect(ligne('vidange')).toMatchObject({ quand: expect.stringMatching(/^À 65.200 km$/), detail: expect.stringMatching(/ordinateur de bord/) });
    expect(app.tableauDeBord(vehiculeId).echeances.find((e) => /^Vidange/.test(e.libelle))).toMatchObject({ km: 65200 });
  });
  it('« Il y a 1 an » après une vidange exacte plus récente avec compteur : refusé, la récente est gardée', () => {
    const { app, vehiculeId, le } = voiture('38000', '2019-04-01');
    le('2027-03-20');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2027-03-15', km: '39500', remplace: true } as never);
    le('2028-01-16');
    expect(() => app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2027-01-16', approx: true, remplace: true } as never)).toThrow(/plus récente est déjà notée : le 15\/03\/2027 à 39.500 km/);
  });
  it('contrôle « mars 2027 » avec contre-visite, le 16 mai : le jour manque, rien n’est affirmé', () => {
    const { app, vehiculeId, ligne, le } = voiture('38000', '2019-04-01');
    le('2027-05-16');
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2027-03-01', approx: true } as never);
    expect(ligne('ct')).toMatchObject({ quand: 'Contre-visite à vérifier', detail: expect.stringMatching(/le jour du contrôle manque/) });
    le('2027-06-02');
    expect(ligne('ct').quand).toBe('Contrôle complet à refaire');
  });
});

describe('trente-neuvième essai : deux voitures, électrique et cas limites', () => {
  const voiture = (marque: string, modele: string, energie: string, km: string, mec: string) => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid39-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque, modele, energie, km, miseEnCirculation: mec } as never);
    return { app, vehiculeId, ligne: (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)!, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('relevé du jour noté deux fois (création, puis mesure « à 48 000 ») : la correction s’applique vraiment', () => {
    const { app, vehiculeId } = voiture('Tesla', 'Model 3', 'EL', '48000', '2021-03-01');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'avant', mm: '8', date: '2026-11-16', km: '48000' } as never);
    const id = (app.tableauDeBord(vehiculeId).kilometrage.releves.at(-1) as { assertionId: string }).assertionId;
    app.corriger(id, '47000');
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier!.km).toBe(47000);
  });
  it('« Les 4 » changés, puis l’avant mesuré : la ligne dit « Les 4 changés », jamais « Arrière changés »', () => {
    const { app, vehiculeId, ligne } = voiture('Tesla', 'Model 3', 'EL', '48000', '2021-03-01');
    app.declarerEntretien(vehiculeId, { type: 'pneus', ou: 'tous', date: '2026-02-01', km: '35000', approx: true, remplace: true } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'avant', mm: '3,5', date: '2026-11-16' } as never);
    expect(ligne('pneus').detail).toMatch(/^Les 4 changés vers février 2026/);
    expect(ligne('pneus').detail).toMatch(/3,5 mm à l’avant, mesuré le 16 nov\. 2026 : à suivre de près/);
  });
  it('plaquettes changées en 2020, avant mesuré bon : l’arrière jamais contrôlé reste « À faire contrôler »', () => {
    const { app, vehiculeId, ligne, le } = voiture('Renault', 'Captur', 'ES', '34120', '2020-06-15');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', ou: 'tous', date: '2020-06-15', km: '0', remplace: true } as never);
    le('2027-01-16');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'avant', mm: '7', date: '2027-01-16' } as never);
    expect(ligne('plaquettes')).toMatchObject({ statut: 'bientot', quand: 'À faire contrôler' });
  });
  it('contrôle « vers février 2025 », le 16 février 2027 : à repasser ce mois-ci, pas un retard affirmé', () => {
    const { app, vehiculeId, ligne, le } = voiture('Tesla', 'Model 3', 'EL', '48000', '2021-03-01');
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-02-01', approx: true, remplace: true } as never);
    le('2027-02-16');
    expect(ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'En février 2027 au plus tard', restant: 'ce mois-ci' });
    le('2027-03-02');
    expect(ligne('ct').statut).toBe('depasse');
  });
});

describe('quarantième essai : rappel « Je ne sais pas » retiré du calendrier une fois répondu', () => {
  it('plaquettes « je ne sais pas », puis changées : le rappel garage repart annulé, sous le même identifiant', () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid40-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '60000', miseEnCirculation: '2019-05-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    const avant = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => /Faire vérifier au garage/.test(x))!;
    const uid = /UID:(\S+)/.exec(avant)![1];
    maintenant = new Date('2026-11-20T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', ou: 'tous', date: '2026-11-20', km: '60200', remplace: true } as never);
    const apres = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => x.includes(`UID:${uid}`))!;
    expect(apres).toMatch(/STATUS:CANCELLED/);
  });
});

describe('quarante et unième essai : retraité en contre-visite, notes sans accents', () => {
  const clio = () => {
    let maintenant = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid41-')), () => maintenant);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '56000', miseEnCirculation: '2012-04-01' } as never);
    return { app, vehiculeId, le: (d: string) => { maintenant = new Date(`${d}T10:00:00`); } };
  };
  it('contre-visite passée : le rappel « Contre-visite » déjà au calendrier repart annulé, sous le même identifiant', () => {
    const { app, vehiculeId, le } = clio();
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2026-11-10' } as never);
    const avant = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => /SUMMARY:Contre-visite/.test(x))!;
    const uid = /UID:(\S+)/.exec(avant)![1];
    le('2026-12-15');
    app.declarerEntretien(vehiculeId, { type: 'ct-contre-visite', date: '2026-12-10' } as never);
    const apres = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => x.includes(`UID:${uid}`))!;
    expect(apres).toMatch(/STATUS:CANCELLED/);
  });
  it('« contre visite passer le 10 decembre c bon » : la contre-visite est notée, pas un rendez-vous passé', () => {
    expect(contreVisiteDite('contre visite passer le 10 decembre c bon', '2026-12-12')).toMatchObject({ contreVisite: '2026-12-10' });
    expect(contreVisiteDite('contre visite a passer le 20 decembre', '2026-12-12')).toBeNull();
  });
  it('« plaquette changer vers 2023 » : compris, redit « vers 2023 » et enregistré à peu près', () => {
    const { app, vehiculeId } = clio();
    const r = app.noter('plaquette changer vers 2023', vehiculeId) as { explication: string; proposition?: { entretiens: { approx?: boolean }[] } };
    expect(r.explication).toMatch(/plaquettes changées vers 2023 \?/);
    expect(r.proposition!.entretiens[0]).toMatchObject({ approx: true });
  });
});

describe('quarante et unième essai : infirmière pressée, notes du garage', () => {
  const sandero = (jour: string) => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid41b-')), () => new Date(`${jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Sandero', energie: 'GO', km: '244900', miseEnCirculation: '2018-04-01' } as never);
    return { app, vehiculeId, ligne: (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)! };
  };
  it('« pneus AR 3mm, plaquettes AR 5mm. a refaire avant l ete » : les deux mesures, du jour, et la note gardée', () => {
    const { app, vehiculeId, ligne } = sandero('2027-02-16');
    const r = app.noter('garage: pneus AR 3mm, plaquettes AR 5mm. a refaire avant l ete', vehiculeId);
    expect(r.explication).toMatch(/Pneus : 3 mm à l’arrière/);
    expect(r.explication).toMatch(/Plaquettes de frein : 5 mm à l’arrière/);
    expect(ligne('pneus').detail).toMatch(/mesuré le 16 févr\. 2027/);
    expect(ligne('plaquettes').detail).toMatch(/5 mm à l’arrière, mesuré le 16 févr\. 2027/);
  });
  it('« pneus arriere changes juste avant l ete » : l’arrière, vers juin', () => {
    const { app, vehiculeId } = sandero('2027-07-16');
    const r = app.noter('pneus arriere changes juste avant l ete', vehiculeId) as { proposition?: { entretiens: { ou: string; date: string }[] } };
    expect(r.proposition!.entretiens[0]).toMatchObject({ ou: 'arriere', date: '2027-06-15' });
  });
});

describe('quarante-deuxième essai : hybride, pneus été et hiver, premier contrôle en retard', () => {
  const yaris = (jour: string) => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid42-')), () => new Date(`${jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '36000', miseEnCirculation: '2022-03-15' } as never);
    return { app, vehiculeId, ligne: (c: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === c)! };
  };
  it('« Remonté les pneus été. Garage : été avant 4, arrière 5. Hiver 5,5 partout. » : l’été monté, ses mesures, pas celles de l’hiver rangé', () => {
    const { app, vehiculeId, ligne } = yaris('2027-04-12');
    app.noter("Remonté les pneus été aujourd'hui. Garage : été avant 4, arrière 5. Hiver 5,5 partout.", vehiculeId);
    const pneus = [...app.cockpit.etat().assertions.values()].filter((a) => a.vehiculeId === vehiculeId && /^pneu\./.test(a.predicat)).map((a) => a.valeur as { saison?: string; valeur?: number | null });
    expect(pneus.filter((v) => v.saison).map((v) => v.saison)).toEqual(['ete']);
    expect(pneus.filter((v) => typeof v.valeur === 'number').map((v) => v.valeur).sort()).toEqual([4, 5]);
    expect(ligne('pneus').detail).toMatch(/^4 mm à l’avant, 5 mm à l’arrière/);
  });
  it('premier contrôle technique en retard : l’alarme du calendrier renvoie au centre de contrôle, pas au garage', () => {
    const { app, vehiculeId } = yaris('2026-11-16');
    app.declarerEntretien(vehiculeId, { type: 'ct-jamais' } as never);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/contr[ôo]le technique[^\r\n]*dans un centre de contrôle/i);
    expect(ics).not.toMatch(/contr[ôo]le technique \(en retard\) : dès que possible, au prochain passage au garage/i);
  });
});

describe('quarante-deuxième essai : occasion récente, gros rouleur', () => {
  it('pneus mesurés, six mois sans relevé à 167 km par jour : le retard estimé se dit en kilomètres, pas « 2 jours »', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid42b-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '68000', miseEnCirculation: '2019-06-01' } as never);
    m = new Date('2027-01-18T10:00:00');
    app.noter('78500 km', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'avant', mm: '3,5', date: '2027-01-18', km: '78500' } as never);
    m = new Date('2027-07-20T10:00:00');
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.restant).toMatch(/^repère dépassé d’environ [\d\s\u202f\u00a0]+ km$/);
  });
  it('« 4mm partout » dans la case de mesure : 4 mm', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid42c-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '68000', miseEnCirculation: '2019-06-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'tous', mm: '4mm partout', date: '2026-11-16' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.detail).toMatch(/^4 mm/);
  });
});

describe('quarante-troisième essai : étudiante qui dicte, plombier en utilitaire', () => {
  const voiture = (c: Record<string, unknown>, jour = '2026-11-16') => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid43-')), () => new Date(`${jour}T10:00:00`));
    const { vehiculeId } = app.creerVehicule(c as never);
    const t = () => app.tableauDeBord(vehiculeId);
    return { app, vehiculeId, t, ligne: (k: string) => t().essentiel!.lignes.find((x) => x.cle === k)! };
  };
  const twingo = { marque: 'Renault', modele: 'Twingo', energie: 'ES', km: '182000', miseEnCirculation: '2008-05-01' };
  it('« contrôle technique 03/2027 » : la vignette, à refaire en mars 2027, jamais un contrôle passé aujourd’hui', () => {
    const { app, vehiculeId } = voiture(twingo);
    const r = app.noter('contrôle technique 03/2027', vehiculeId) as { proposition?: { entretiens: { type: string; date: string }[] } };
    expect(r.proposition!.entretiens[0]).toMatchObject({ type: 'ct-validite', date: '2027-03-01' });
  });
  it('plaquettes à 3 mm puis « grincement au freinage » : à changer maintenant', () => {
    const { app, vehiculeId, ligne } = voiture(twingo);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'avant', mm: 'trois millimètres', date: '2026-11-16' } as never);
    expect(ligne('plaquettes').quand).toBe('À changer');
    app.noter("j'entends un grincement au freinage, c'est urgent ?", vehiculeId);
    expect(ligne('plaquettes').quand).toBe('À changer maintenant');
  });
  it('pneus avant changés, puis arrière « d’origine » : l’avant reste changé', () => {
    const { app, vehiculeId, ligne } = voiture({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '165000', miseEnCirculation: '2017-06-15' });
    app.declarerEntretien(vehiculeId, { type: 'pneus', ou: 'avant', date: '2026-01-10', remplace: true } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', ou: 'arriere', origine: true, remplace: true } as never);
    expect(ligne('pneus').detail).toMatch(/^Avant changés le 10 janv\. 2026, arrière d’origine/);
    expect(ligne('pneus').restant).toBe('jamais changés : à faire vérifier');
  });
  it('utilitaire, seule la date limite connue (juin 2027) : le contrôle pollution de 2026 est demandé, et « fait » le retire', () => {
    const { app, vehiculeId, t } = voiture({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '165000', miseEnCirculation: '2017-06-15', utilitaire: true });
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-06-01' } as never);
    const titres = () => [t().prioritaire, ...t().suivantes, ...t().autres].filter((a) => a && /pollution/i.test(a.titre)).map((a) => a!.titre);
    expect(titres()).toEqual(['Contrôle pollution complémentaire : était-il fait vers juin 2026 ?']);
    app.noter('ctrl pollution fait 06/26 ok', vehiculeId);
    expect(titres()).toEqual([]);
  });
});

describe('quarante-quatrième essai : moto 125, corrections répétées', () => {
  it('moto dite à la création : pneus jugés au témoin d’usure, jamais « sous le minimum légal » des voitures', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid44-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Yamaha', modele: 'MT-125', energie: 'ES', km: '30000', miseEnCirculation: '2021-04-15', deuxRoues: true } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', ou: 'arriere', mm: '1,5', date: '2026-11-16' } as never);
    const pneus = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!;
    expect(pneus.detail).toMatch(/témoin d’usure/);
    expect(pneus.detail).not.toMatch(/Minimum légal/);
  });
  const golf = () => {
    let m = new Date('2027-03-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid44b-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Golf', energie: 'GO', km: '218700', miseEnCirculation: '2016-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')! };
  };
  it('plaquettes mesurées à 3,5 mm aujourd’hui : à remesurer dans deux mois, pas « faites mesurer »', () => {
    const { app, vehiculeId, ligne } = golf();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'avant', mm: '6', date: '2027-03-16' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'arriere', mm: '3,5', date: '2027-03-16' } as never);
    expect(ligne()).toMatchObject({ quand: 'À remesurer en mai 2027', dateControle: '2027-05-16' });
    expect(ligne().detail).toMatch(/\(6 mm à l’avant\)/);
  });
  it('« Avant et arrière : 5,5 mm » mesuré ensuite : l’ancienne mesure d’un seul essieu ne compte plus', () => {
    const { app, vehiculeId, ligne, le } = golf();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'arriere', mm: '3,5', date: '2027-03-16' } as never);
    le('2027-11-16');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', ou: 'tous', mm: '5,5', date: '2027-11-16', km: '232000' } as never);
    expect(ligne().detail).toMatch(/^5,5 mm, mesuré le 16 nov\. 2027/);
  });
  it('date du contrôle corrigée le même jour : le calendrier monte son numéro de version', () => {
    const { app, vehiculeId } = golf();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-02-05' } as never);
    const seq = () => Number(/SEQUENCE:(\d+)/.exec(app.agenda(vehiculeId))![1]);
    const avant = seq();
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2025-05-02', remplace: true } as never);
    expect(seq()).toBeGreaterThan(avant);
  });
});

describe('quarante-cinquième essai : voiture neuve, méfiance envers l’entretien inutile', () => {
  const clio = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid45-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '450', miseEnCirculation: '2026-10-02' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', origine: true, remplace: true } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  it('« contrôlé pneus et freins à la révision du 2 octobre, tout est bon » : le contrôle des pneus repart de là', () => {
    const { app, vehiculeId, le, ligne } = clio();
    le('2027-10-05');
    app.noter('compteur 10500', vehiculeId);
    expect(ligne('pneus').quand).toBe('À faire contrôler');
    app.noter('le garage a contrôlé pneus et freins à la révision du 2 octobre, tout est bon', vehiculeId);
    expect(ligne('pneus')).toMatchObject({ statut: 'ok', quand: 'Contrôle en octobre 2028' });
    expect(ligne('pneus').detail).toMatch(/^Contrôlés le 2 oct\. 2027, jugés bons/);
  });
  it('pneus « Vus, bons » dans la fiche : même effet', () => {
    const { app, vehiculeId, le, ligne } = clio();
    le('2027-10-05');
    app.declarerEntretien(vehiculeId, { type: 'pneus-ok', date: '2027-10-02' } as never);
    expect(ligne('pneus').statut).toBe('ok');
  });
  it('« plaquettes avant changées pour la contre-visite, 39 800 km » : les plaquettes sont proposées, pas seulement le compteur', () => {
    const { app, vehiculeId, le } = clio();
    le('2030-09-26');
    app.noter('compteur 39000', vehiculeId);
    const r = app.noter('plaquettes avant changées pour la contre-visite, 39 800 km', vehiculeId) as { proposition?: { entretiens: { type: string; ou: string }[] } };
    expect(r.proposition!.entretiens[0]).toMatchObject({ type: 'plaquettes', ou: 'avant' });
  });
  it('premier contrôle passé : le rappel « Premier contrôle technique » et le suivant partagent l’identifiant', () => {
    const { app, vehiculeId, le } = clio();
    const uid = (ics: string) => /UID:(\S+)/.exec(ics.replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => /SUMMARY:(?:Premier|Prochain) contrôle technique/.test(x)) ?? '')?.[1];
    const avant = uid(app.agenda(vehiculeId));
    le('2030-09-12');
    app.declarerEntretien(vehiculeId, { type: 'ct', date: '2030-09-12' } as never);
    expect(avant).toBeTruthy();
    expect(uid(app.agenda(vehiculeId))).toBe(avant);
  });
  it('« vidange faite en juin » quand elle était connue « vers mai » : la date est corrigée, pas « déjà à jour »', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid45n-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroën', modele: 'C3', energie: 'GO', km: '143000', miseEnCirculation: '2015-04-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', approx: true, remplace: true });
    m = new Date('2026-11-17T10:00:00');
    const r = app.noter('vidange faite en juin', vehiculeId) as { explication?: string; proposition?: unknown };
    expect(r.explication ?? '').not.toMatch(/déjà à jour/);
    const r2 = app.noter('révision faite en mai', vehiculeId) as { explication?: string };
    expect(r2.explication ?? '').toMatch(/révision comprend presque toujours la vidange/);
  });
});

describe('quarante-sixième essai : hybride sans carnet, petit rouleur sur petit écran', () => {
  const yaris = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid46-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '82000', miseEnCirculation: '2019-03-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', mesure: '7', ou: 'avant', date: '2026-11-10' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  it('« garagiste dit plaquette ar a changer bientot » : la ligne n’est plus « à jour », la réponse le dit, un seul rappel', () => {
    const { app, vehiculeId, le, ligne } = yaris();
    le('2026-11-30');
    const r = app.noter('garagiste dit plaquette ar a changer bientot', vehiculeId);
    expect(r.explication).toMatch(/Plaquettes de frein : à changer bientôt, rappel vers le 30\/12\/2026/);
    expect(ligne('plaquettes')).toMatchObject({ statut: 'bientot', quand: 'À changer bientôt' });
    expect(ligne('plaquettes').detail).toMatch(/à l’arrière/);
    const ics = app.agenda(vehiculeId).split('BEGIN:VEVENT').filter((x) => /SUMMARY:.*plaquettes/i.test(x.replace(/\r\n /g, '')) && !/STATUS:CANCELLED/.test(x));
    expect(ics).toHaveLength(1);
  });
  it('« ct fait le 12 sept contre visite pr feu stop, repassé le 22 sept ok » sept mois plus tard : la contre-visite est comprise', () => {
    const { app, vehiculeId, le, ligne } = yaris();
    le('2028-04-28');
    const r = app.noter('ct fait le 12 sept contre visite pr feu stop, repassé le 22 sept ok', vehiculeId);
    expect(r.explication).toMatch(/Contre-visite du 22\/09\/2027 notée/);
    expect(ligne('ct').quand).toBe('Jusqu’au 11 sept. 2029');
  });
  it('« pneus arriere a 5 mm, plaquettes arriere bonnes » : les deux sont pris, et la phrase reste dans les notes', () => {
    const { app, vehiculeId, le, ligne } = yaris();
    le('2026-11-25');
    const r = app.noter('le garagiste dit pneus arriere a 5 mm, plaquettes arriere bonnes', vehiculeId);
    expect(r.explication).toMatch(/Plaquettes arrière : contrôle noté/);
    expect(r.explication).toMatch(/gardé dans vos notes/);
    expect(ligne('plaquettes').detail).toMatch(/^Arrière contrôlées le 25 nov\. 2026/);
  });
  it('« Plaquettes avant changées hier » : l’essieu et « hier » sont redits, l’arrière qui reste à changer aussi', () => {
    const { app, vehiculeId, le } = yaris();
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', mm: '2,8', ou: 'arriere', date: '2026-11-16' } as never);
    le('2026-11-17');
    const r = app.noter('Plaquettes avant changées au garage hier, 185 €', vehiculeId);
    expect(r.explication).toMatch(/^Plaquettes avant : c’est noté, hier\. L’arrière reste à changer/);
  });
  it('un retard de 211 jours se dit « plus de 6 mois »', async () => {
    const { retardFr } = await import('../src/core/essentiel.js');
    expect(retardFr(-211)).toBe('en retard de plus de 6 mois');
    expect(retardFr(-185)).toBe('en retard de 6 mois');
  });
  it('« Je ne sais pas » pour les plaquettes : le rappel à deux semaines n’est pas « dès que possible », et ne se répète pas', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid46b-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '82000', miseEnCirculation: '2019-03-01' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    const ev = app.agenda(vehiculeId).replace(/\r\n /g, '').split('BEGIN:VEVENT').find((x) => /SUMMARY:Faire vérifier au garage/.test(x));
    expect(ev).toMatch(/DTSTART;VALUE=DATE:20261130/);
    expect(ev).not.toMatch(/dès que possible/);
    expect(ev).not.toMatch(/RRULE/);
  });
});

describe('quarante-septième essai : utilitaire dicté le soir, occasion aux infos floues', () => {
  const kangoo = () => {
    let m = new Date('2026-11-16T20:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid47-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Kangoo', energie: 'GO', km: '189900', miseEnCirculation: '2017-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T20:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  type R = { explication: string; proposition?: { entretiens: { type: string; ou: string; date: string }[] } };
  it('« vidange et filtres faits hier à 189 900, pneus avant neufs, et le garage dit que les disques arrière sont limite » : vidange et pneus avant proposés, rien d’inventé', () => {
    const { app, vehiculeId, ligne } = kangoo();
    const r = app.noter('vidange et filtres faits hier à 189 900, pneus avant neufs, et le garage dit que les disques arrière sont limite', vehiculeId) as R;
    expect(r.proposition!.entretiens.map((e) => [e.type, e.ou, e.date])).toEqual([['vidange', 'tous', '2026-11-15'], ['pneus', 'avant', '2026-11-15']]);
    expect(ligne('pneus').quand).not.toMatch(/À changer/);
  });
  it('« ah j’avais oublié : vidange faite début février vers 200 500 » et « pneus arrière changés ce matin, les plaquettes pas besoin de les changer » : proposés', () => {
    const { app, vehiculeId, le } = kangoo();
    le('2027-03-20');
    expect((app.noter('ah j’avais oublié : vidange faite début février vers 200 500', vehiculeId) as R).proposition!.entretiens[0]).toMatchObject({ type: 'vidange', date: '2027-02-01' });
    le('2027-04-12');
    expect((app.noter('pneus arrière changés ce matin à 208 000, et les plaquettes le garage dit pas besoin de les changer', vehiculeId) as R).proposition!.entretiens[0]).toMatchObject({ type: 'pneus', ou: 'arriere' });
  });
  it('un changement saisi après l’avis l’efface, même daté de la veille de la note', () => {
    const { app, vehiculeId, le, ligne } = kangoo();
    app.noter('le garage dit pneus avant a changer bientot', vehiculeId);
    expect(ligne('pneus').quand).toBe('À changer bientôt');
    le('2026-11-17');
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-11-15', ou: 'avant', remplace: true } as never);
    expect(ligne('pneus').quand).not.toMatch(/À changer/);
  });
  it('« vidange et filtres faits hier », « disques et plaquettes changés hier » : proposés, jamais appliqués seuls', async () => {
    const { lirePhrasesEntretien } = await import('../src/core/phraseEntretien.js');
    expect(lirePhrasesEntretien('vidange et filtres faits hier', '2026-11-16')).toMatchObject({ doute: true, entretiens: [{ type: 'vidange' }] });
    expect(lirePhrasesEntretien('disques et plaquettes changés hier', '2026-11-16')).toMatchObject({ doute: true, entretiens: [{ type: 'plaquettes' }] });
  });
});

describe('quarante-septième essai : pneus à 3 mm chez un petit rouleur', () => {
  it('mesurés à 3 mm, 300 km plus tard : « à changer bientôt », sans retard affirmé', () => {
    let m = new Date('2026-06-01T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid47p-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '62000', miseEnCirculation: '2013-03-01' } as never);
    m = new Date('2026-11-25T10:00:00');
    app.noter('compteur 64000', vehiculeId);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', mm: '3', ou: 'avant', date: '2026-11-25' } as never);
    m = new Date('2027-04-01T10:00:00');
    const l = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((x) => x.cle === 'pneus')!;
    expect(l).toMatchObject({ statut: 'bientot', quand: 'À changer bientôt' });
    expect(l.dateChangement).toBeUndefined();
  });
});

describe('quarante-huitième essai : voiture en leasing, deux voitures entretenues soi-même', () => {
  const deux = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid48-')), () => m);
    const { vehiculeId: duster } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '210300', miseEnCirculation: '2014-03-01' } as never);
    const { vehiculeId: clio } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '148500', miseEnCirculation: '2004-03-01' } as never);
    return { app, duster, clio, le: (d: string) => { m = new Date(`${d}T10:00:00`); } };
  };
  type R = { explication: string; proposition?: { question: string; entretiens: { type: string; ou: string }[] } };
  it('« plaquettes avant changées moi même à 210 300 km » sur la Clio relevée à 148 500 : la question dit que c’est sans doute le Duster', () => {
    const { app, clio } = deux();
    const r = app.noter('plaquettes avant changées moi même à 210 300 km', clio) as R;
    expect(r.proposition!.question).toMatch(/^210\s300 km, c’est 61\s800 km de plus que le dernier relevé de cette voiture : peut-être la DACIA DUSTER \?/);
  });
  it('« vidange faite moi-même 5W40 à 210 300 » le jour où la vidange est notée : déjà à jour, pas de doublon', () => {
    const { app, duster } = deux();
    app.declarerEntretien(duster, { type: 'vidange', date: '2026-11-16', km: '210300', remplace: true } as never);
    const r = app.noter('vidange faite moi-même 5W40 à 210 300', duster) as R;
    expect(r.explication).toMatch(/déjà à jour/);
    expect(r.proposition).toBeUndefined();
  });
  it('« changé moi-même les plaquettes avant et les 2 pneus avant la semaine dernière » : les deux sont proposés', () => {
    const { app, duster, le } = deux();
    le('2027-05-18');
    const r = app.noter('changé moi-même les plaquettes avant et les 2 pneus avant la semaine dernière, vers 220 000', duster) as R;
    expect(r.proposition!.entretiens.map((e) => e.type)).toEqual(['plaquettes', 'pneus']);
  });
  it('« pneus arr 6mm » : l’arrière est compris, la mesure de l’avant reste', () => {
    const { app, duster } = deux();
    app.declarerEntretien(duster, { type: 'pneus-mesure', mm: '4', ou: 'avant', date: '2026-11-16' } as never);
    app.noter('pneus arr 6mm', duster);
    expect(app.tableauDeBord(duster).essentiel!.lignes.find((l) => l.cle === 'pneus')!.detail).toMatch(/4 mm à l’avant/);
  });
});

describe('quarante-neuvième essai : méfiance envers le garage, carnet ressaisi dans le désordre', () => {
  const corsa = (km = '115000') => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid49-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Opel', modele: 'Corsa', energie: 'ES', km, miseEnCirculation: '2016-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  type R = { explication: string; proposition?: { entretiens: { type: string; date: string }[] } };
  it('une question sur une mesure reçoit une réponse (obligatoire ou conseillé), et rien n’est enregistré', () => {
    const { app, vehiculeId, ligne } = corsa();
    expect((app.noter('est-ce que je dois changer les pneus à 3 mm ?', vehiculeId) as R).explication).toMatch(/minimum légal est de 1,6 mm.*conseillé.*pas obligatoire/);
    expect((app.noter('le garage veut changer les plaquettes à 5 mm c’est normal ?', vehiculeId) as R).explication).toMatch(/rien ne presse/);
    expect(ligne('pneus').statut).toBe('inconnu');
    expect(ligne('plaquettes').statut).toBe('inconnu');
  });
  it('« plaquettes + disques 380€, j’ai refusé » n’est pas une dépense ; « bon pour l’hiver » n’est pas une date', async () => {
    const { app, vehiculeId } = corsa();
    app.noter('garage : plaquettes + disques 380€, j’ai refusé', vehiculeId);
    expect(JSON.stringify(app.historique(vehiculeId))).not.toMatch(/cout\.depense/);
    const { dateMesureDite } = await import('../src/core/phraseEntretien.js');
    expect(dateMesureDite('pneus vérifiés : 3 mm, ils disent que c’est bon pour l’hiver', '2026-12-07')).toBeNull();
  });
  it('« Vidange le 2026-06-18 à 155 800 km » : la date AAAA-MM-JJ est lue', () => {
    const { app, vehiculeId } = corsa('165000');
    expect((app.noter('Vidange le 2026-06-18 à 155 800 km', vehiculeId) as R).proposition!.entretiens[0]).toMatchObject({ type: 'vidange', date: '2026-06-18' });
  });
  it('une vidange ancienne déjà notée, redite par une note : déjà connue, pas doublée', () => {
    const { app, vehiculeId } = corsa('165000');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-06-20', km: '134000', remplace: true } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-06-18', km: '155800' } as never);
    expect((app.noter('vidange faite le 20/06/2025 à 134 000 km', vehiculeId) as R).explication).toMatch(/déjà à jour/);
  });
  it('« pneus été montés le 05/04/2026 », noté en novembre : remonter les hiver maintenant, pas dans un an', () => {
    const { app, vehiculeId } = corsa();
    expect((app.noter('pneus été montés le 05/04/2026 à 151 400 km', vehiculeId) as R).explication).toMatch(/« Remonter les pneus hiver » le 16\/11\/2026/);
  });
});

describe('cinquantième essai : voiture héritée sans papiers, note du garagiste dictée d’un bloc', () => {
  const p206 = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid50-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '206', energie: 'ES', km: '190000', miseEnCirculation: '2005-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  it('une longue note dictée : les mesures sont prises, et la réponse dit que la vidange et le contrôle technique ne le sont pas', () => {
    const { app, vehiculeId, le } = p206();
    le('2026-11-30');
    const r = app.noter('alors le garagiste a dit la vidange c fait aujourd’hui a 191200 km les plaquettes avant il reste 3 mm faut les changer bientot l’arriere ca va les pneus avant 2 mm faut changer les pneus arriere 5 mm et le controle technique il est passé le 25 novembre mais contre visite pour les freins avant', vehiculeId);
    expect(r.explication).toMatch(/La vidange et le contrôle technique ne sont pas notés : redites-les en une phrase courte/);
  });
  it('plaquettes arrière « Vues, bonnes » avant le changement de l’avant : l’arrière n’est plus « inconnu »', () => {
    const { app, vehiculeId, le, ligne } = p206();
    le('2027-01-10');
    app.noter('plaquettes avant changées ajd 191900km', vehiculeId);
    le('2027-01-20');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-ok', date: '2026-11-25', ou: 'arriere' } as never);
    expect(ligne('plaquettes').detail).toMatch(/arrière vues bonnes le 25 nov\. 2026/);
    expect(ligne('plaquettes').detail).not.toMatch(/inconnu/);
  });
});

describe('cinquantième essai : vocabulaire précis, essieu dit après la valeur', () => {
  it('« 7 mm AV, 4 mm AR », « 2,3 bar AV, 2,5 bar AR », « plaquettes 3 mm AV, 6 mm AR » : l’avant et l’arrière ne sont pas inversés', async () => {
    const { extraireLangageNaturel } = await import('../src/extraction/langage.js');
    const lu = (t: string) => extraireLangageNaturel(t, '2027-09-16').filter((f) => /mesure/.test(f.predicat)).map((f) => { const v = f.valeur as { position?: string; essieu?: string; valeur: number }; return [v.position ?? v.essieu, v.valeur]; });
    expect(lu('pneus mesurés ce jour : 7 mm AV, 4 mm AR')).toEqual([['avant', 7], ['arriere', 4]]);
    expect(lu('pressions à froid 2,3 bar AV, 2,5 bar AR')).toEqual([['avant', 2.3], ['arriere', 2.5]]);
    expect(lu('plaquettes 3 mm AV, 6 mm AR')).toEqual([['avant', 3], ['arriere', 6]]);
    expect(lu('pneus AV 7 mm, AR 8 mm')).toEqual([['avant', 7], ['arriere', 8]]);
  });
  it('« CT fait aujourd’hui à 245 200 km » : le kilométrage est gardé comme relevé', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid50j-')), () => new Date('2027-05-10T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Mercedes', modele: 'Classe C', energie: 'GO', km: '244300' } as never);
    app.noter('CT fait aujourd’hui à 245 200 km, favorable sans défaillance', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier?.km).toBe(245200);
  });
});

describe('cinquante et unième essai : livreur en électrique, contrôles « vus, bons » et rendez-vous déplacés', () => {
  it('« Vues, bonnes » et « Vus, bons » après une mesure bonne : le rappel repart du contrôle du jour', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid51-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '86000', miseEnCirculation: '2020-03-01' } as never);
    const ligne = (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)!;
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '86000', ou: 'tous', mm: '6' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-16', km: '86000', ou: 'tous', mm: '7' } as never);
    m = new Date('2027-05-18T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-ok', date: '2027-05-18', km: '114800', ou: 'tous' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-ok', date: '2027-05-18', km: '114800', ou: 'tous' } as never);
    expect(ligne('plaquettes').quand).toMatch(/^Contrôle vers 134\s800 km$/);
    expect(ligne('pneus').quand).toMatch(/^Contrôle vers 134\s800 km/);
  });
  it('une mesure proche du repère garde la main sur un simple coup d’œil', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid51b-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Zoe', energie: 'EL', km: '86000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-16', km: '86000', ou: 'tous', mm: '3,5' } as never);
    m = new Date('2026-11-20T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-ok', date: '2026-11-20', km: '86200', ou: 'tous' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')!.detail).toMatch(/3,5 mm/);
  });
  it('« rdv reporté à lundi 14h », « (reporté) » : la nouvelle date est lue ; « rdv de jeudi reporté » reste sans date', () => {
    expect(rendezVous('rdv garage reporté à lundi 14h', '2026-11-18')).toEqual({ date: '2026-11-23', heure: '14:00' });
    expect(rendezVous('rdv reporté lundi 14h', '2026-11-18')).toEqual({ date: '2026-11-23', heure: '14:00' });
    expect(rendezVous('rdv garage lundi 23 à 14h pour vidange (reporté)', '2026-11-18')).toEqual({ date: '2026-11-23', heure: '14:00' });
    expect(rendezVous('rdv de jeudi reporté', '2026-11-18')).toBeNull();
  });
  it('rendez-vous déplacé, supprimé ou fait : l’ancien événement est annulé dans l’agenda', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid51c-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroen', modele: 'C4 Picasso', energie: 'GO', km: '175000' } as never);
    app.noter('rdv garage jeudi 9h pour vidange', vehiculeId);
    const r = app.noter('rdv norauto samedi 10h pour les pneus', vehiculeId);
    m = new Date('2026-11-18T10:00:00');
    expect(app.noter('rdv garage reporté à lundi 14h', vehiculeId).explication).toMatch(/déplacé au lundi 23\/11\/2026 à 14 h/);
    (app as unknown as { cockpit: { annulerLot: (id: string) => void } }).cockpit.annulerLot(r.lotId!);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/STATUS:CANCELLED\r\nSUMMARY:Rappel retiré : rdv garage jeudi 9h pour vidange/);
    expect(ics).toMatch(/STATUS:CANCELLED\r\nSUMMARY:Rappel retiré : rdv norauto samedi 10h pour les pneus/);
    expect(ics).toMatch(/DTSTART:20261123T140000/);
  });
});

describe('cinquante-deuxième essai : Twingo d’occasion, contre-visite et « je ne sais pas »', () => {
  const twingo = () => {
    let m = new Date('2026-11-17T19:25:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid52-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Twingo 2', energie: 'ES', km: '132000', miseEnCirculation: '2012-05-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  it('pneus avant connus, arrière « Je ne sais pas » : le rappel à vérifier dans deux semaines, pas un rappel du jour déjà passé', () => {
    const { app, vehiculeId, ligne } = twingo();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-08-17', km: '', ou: 'avant', approx: true } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu', ou: 'arriere' } as never);
    expect(ligne('pneus')).toMatchObject({ quand: 'À faire contrôler', sansReponse: true });
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202\r\nSUMMARY:Faire vérifier au garage : pneus/);
    expect(ics).not.toMatch(/DTSTART;VALUE=DATE:20261117/);
    expect(ics).not.toMatch(/Rappel retiré : historique/);
  });
  it('contre-visite dite dans une note : le reste du texte est gardé, la note qui la préparait est marquée faite', () => {
    const { app, vehiculeId, le } = twingo();
    app.declarerEntretien(vehiculeId, { type: 'ct-defavorable', date: '2026-10-02' } as never);
    app.noterPenseBete(vehiculeId, 'feu stop gauche a changer pour la contre visite', '2026-12-02', '');
    le('2026-11-30');
    const r = app.noter('contre visite faite ajd, ok. feu stop changé 15€ chez norauto', vehiculeId);
    expect(r.explication).toMatch(/jusqu’au 1er oct\. 2028\. La note « feu stop gauche a changer pour la contre visite » est marquée faite\. Votre texte est gardé dans vos notes\.$/);
    expect(app.agenda(vehiculeId).replace(/\r\n /g, '')).toMatch(/Rappel retiré : feu stop gauche/);
  });
  it('« vidange faite ajd au garage, il a dit plaquettes ok et pneus arrière 4 mm » : les plaquettes contrôlées comptent, le texte est gardé', () => {
    const { app, vehiculeId, le, ligne } = twingo();
    le('2027-03-20');
    const r = app.noter('vidange faite ajd au garage 133800km, il a dit plaquettes ok et pneus arriere 4 mm', vehiculeId);
    expect(r.explication).toMatch(/Plaquettes : contrôle noté.*Votre texte est gardé dans vos notes\.$/);
    expect(ligne('plaquettes').quand).toMatch(/^Contrôle vers 153\s800 km/);
  });
});

describe('cinquante-deuxième essai : petit rouleur, carnet papier', () => {
  it('plaquettes de 2022 à 5 000 km par an : à regarder à la prochaine révision, pas « repère dépassé de 2 ans » ; pneus avant mesurés, l’arrière reste à mesurer', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid52g-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Megane', energie: 'ES', km: '68000', miseEnCirculation: '2011-05-01' } as never);
    const ligne = (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)!;
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-03-15', km: '66500' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2022-06-01', km: '', ou: 'tous', approx: true } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2019-06-01', km: '', ou: 'tous' } as never);
    expect(ligne('plaquettes').restant).toBe('à faire regarder à la prochaine révision');
    m = new Date('2027-03-25T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-03-25', km: '', ou: 'avant', mm: '4' } as never);
    expect(ligne('pneus').restant).toBe('l’arrière reste à mesurer');
  });
});

describe('cinquante-troisième essai : SMS du garage collé tel quel', () => {
  it('« votre véhicule est prêt. Révision effectuée, plaquettes AV remplacées » : vidange et plaquettes avant proposées au jour même, texte gardé', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid53-')), () => new Date('2026-11-17T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '2008', energie: 'ES', km: '95000', miseEnCirculation: '2019-03-01' } as never);
    const r = app.noter('Bonjour, votre véhicule est prêt. Révision effectuée, plaquettes AV remplacées. Montant 389,90 €. Garage Dupont', vehiculeId);
    expect(r.explication).toBe('Votre texte est gardé dans vos notes. Le garage a fini : noter la vidange et les plaquettes avant au 17/11/2026 ?');
    expect((r as { proposition?: { entretiens: unknown[] } }).proposition?.entretiens).toEqual([{ type: 'vidange', date: '2026-11-17', km: '', ou: 'tous' }, { type: 'plaquettes', date: '2026-11-17', km: '', ou: 'avant' }]);
    expect((app as unknown as { penseBetes: (v: string) => { texte: string }[] }).penseBetes(vehiculeId).map((p) => p.texte)).toContain('Bonjour, votre véhicule est prêt. Révision effectuée, plaquettes AV remplacées. Montant 389,90 €. Garage Dupont');
  });
});

describe('cinquante-troisième essai : gros rouleur qui fait tout lui-même', () => {
  const golf = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid53k-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Golf', energie: 'GO', km: '210000', miseEnCirculation: '2015-03-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, ligne: (k: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === k)! };
  };
  it('« correction km vidange 233540 et pas 233450 » : rien n’est changé en silence, la réponse dit comment corriger', () => {
    const { app, vehiculeId } = golf();
    expect(app.noter('correction km vidange 233540 et pas 233450', vehiculeId).explication).toMatch(/^Ajouté à vos notes, sans rien changer\. Pour corriger, ouvrez « Vidange »/);
  });
  it('« vidange 5W30 + filtre huile fait ce jour 210450 » : la vidange est notée et le texte gardé', () => {
    const { app, vehiculeId } = golf();
    expect(app.noter('vidange 5W30 + filtre huile fait ce jour 210450', vehiculeId).explication).toMatch(/Votre texte est gardé dans vos notes\.$/);
  });
  it('pneus passés de « à contrôler » à « à changer » : l’ancien rappel est annulé dans l’agenda', () => {
    const { app, vehiculeId, le } = golf();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-10-01', km: '209000', ou: 'tous' } as never);
    le('2027-09-20');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-09-20', km: '233500', ou: 'arriere', mm: '2,8' } as never);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/SUMMARY:Changer les pneus/);
    expect(ics).toMatch(/STATUS:CANCELLED\r\nSUMMARY:Rappel remplacé : Faire contrôler les pneus · /);
  });
});

describe('cinquante-quatrième essai : utilitaire et conseils du garagiste, deux voitures mélangées', () => {
  const app0 = (d = '2026-11-16') => new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid54-')), () => new Date(`${d}T10:00:00`));
  it('« faut changer l’avant avant l’hiver » : la mesure est du jour, pas de l’hiver dernier', () => {
    const app = app0();
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Trafic', energie: 'GO', km: '245000' } as never);
    app.noter('pneus av 3mm, ar 6mm, faut changer l\'avant avant l\'hiver', vehiculeId);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.detail).toMatch(/mesuré le 16 nov\. 2026/);
  });
  it('« plaquettes av à 4mm à revoir dans 5000 km » : pas un relevé du compteur, une note qui revient 5 000 km plus loin', () => {
    const app = app0();
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Trafic', energie: 'GO', km: '245000' } as never);
    const r = app.noter('plaquettes av à 4mm à revoir dans 5000 km', vehiculeId);
    expect(r.explication).toMatch(/Votre note revient vers 250\s000 km\.$/);
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier?.km).toBe(245000);
  });
  it('« ct c3 refusé hier pour les pneus » sur la fiche de la Clio : va à la C3, contre-visite proposée', () => {
    const app = app0();
    const clio = app.creerVehicule({ marque: 'Renault', modele: 'Clio 4', energie: 'GO', km: '148000' } as never).vehiculeId;
    app.creerVehicule({ marque: 'Citroen', modele: 'C3', energie: 'ES', km: '172000' } as never);
    expect(app.noter('ct c3 refusé hier pour les pneus', clio).explication).toBe('Pour CITROEN C3 : ajouté à ses notes. Contrôle technique du 15/11/2026 avec contre-visite à passer au plus tard le 15/01/2027 : l’enregistrer ?');
  });
  it('compteur corrigé le même jour (148 000 tapé pour l’autre voiture, puis 172 000) : accepté', () => {
    const app = app0();
    const c3 = app.creerVehicule({ marque: 'Citroen', modele: 'C3', energie: 'ES', km: '' } as never).vehiculeId;
    app.noter('148000 km', c3);
    expect(app.noter('172000 km', c3).etat).toBe('applique');
    expect(app.tableauDeBord(c3).kilometrage.dernier?.km).toBe(172000);
  });
});

describe('cinquante-cinquième essai : jeune conducteur, langage SMS, budget serré', () => {
  const p206 = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid55-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '206', energie: 'ES', km: '189000', miseEnCirculation: '2008-05-01' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); } };
  };
  it('les questions reçoivent une réponse : obligatoire (CT, pneus sous 1,6 mm) ou conseillé (vidange)', () => {
    const { app, vehiculeId } = p206();
    expect(app.noter('faut faire koi pour le ct ?', vehiculeId).explication).toMatch(/^Le contrôle technique est obligatoire/);
    expect(app.noter('c grave si les pneus sont lisses ?', vehiculeId).explication).toMatch(/interdit.*1,6 mm/);
    expect(app.noter('la vidange c koi ? c obligatoire ?', vehiculeId).explication).toMatch(/La loi ne l’impose pas/);
  });
  it('« plaquettes avant 3mm jcrois, arriere ok » : l’arrière vu bon est proposé avec la mesure', () => {
    const { app, vehiculeId } = p206();
    const r = app.noter('le garagiste a dit plaquettes avant 3mm jcrois, arriere ok', vehiculeId) as { proposition?: { entretiens: { type: string; ou: string }[] } };
    expect(r.proposition?.entretiens.map((e) => `${e.type} ${e.ou}`)).toEqual(['plaquettes-mesure avant', 'plaquettes-ok arriere']);
  });
  it('« ct fait ajd, contre visite a cause des plaquettes avant » : contrôle avec contre-visite proposé ; « 120e » est une dépense', () => {
    const { app, vehiculeId } = p206();
    expect(app.noter('ct fait ajd, contre visite a cause des plaquettes avant, jdois y retourner', vehiculeId).explication).toMatch(/contre-visite à passer au plus tard le 16\/01\/2027 : l’enregistrer \?$/);
    expect(app.noter('jai changer les 2 pneu avant ajd au garage 120e', vehiculeId).explication).toMatch(/Votre texte est gardé dans vos notes\.$/);
    expect(app.depenses(vehiculeId).lignes?.some?.((l: { centimes: number | null }) => l.centimes === 12000) ?? JSON.stringify(app.depenses(vehiculeId)).includes('12000')).toBe(true);
  });
});

describe('cinquante-cinquième essai : deux ans de rappels au calendrier', () => {
  const yaris = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid55s-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Yaris', energie: 'EH', km: '52000' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); } };
  };
  it('plaquettes « Je ne sais pas », vidange connue : le rappel de vérification tombe à la vidange, pas deux semaines plus tard', () => {
    const { app, vehiculeId } = yaris();
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-05-16', km: '45000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).not.toMatch(/DTSTART;VALUE=DATE:20261130/);
    const vidange = /DTSTART;VALUE=DATE:(\d{8})[\s\S]*?SUMMARY:Vidange/.exec(ics.split('BEGIN:VEVENT').find((b) => /SUMMARY:Vidange/.test(b))!)![1];
    const verif = ics.split('BEGIN:VEVENT').find((b) => /Faire vérifier au garage : plaquettes/.test(b))!;
    expect(verif).toContain(`DTSTART;VALUE=DATE:${vidange}`);
  });
  it('premier calendrier : aucun « Rappel remplacé » pour des rappels jamais envoyés', () => {
    const { app, vehiculeId } = yaris();
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-06-01', km: '47000', ou: 'tous' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '52000', ou: 'arriere', mm: '2,5' } as never);
    expect(app.agenda(vehiculeId)).not.toMatch(/STATUS:CANCELLED/);
  });
  it('CT valable jusqu’en mars : le compte à rebours va jusqu’au 31 mars', () => {
    const { app, vehiculeId, le } = yaris();
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-03-01' } as never);
    le('2027-02-01');
    const ct = app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(ct.quand).toBe('En mars 2027 au plus tard');
    expect(ct.restant).toBe('dans 58 jours');
  });
});

describe('cinquante-sixième essai : veuve qui dicte, électrique d’occasion', () => {
  const nouvelle = (corps: Record<string, unknown>, d = '2026-11-16') => {
    let m = new Date(`${d}T10:00:00`);
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid56-')), () => m);
    const { vehiculeId } = app.creerVehicule(corps as never);
    const ligne = (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)!;
    return { app, vehiculeId, ligne, le: (x: string) => { m = new Date(`${x}T10:00:00`); } };
  };
  it('dicté : « quatre-vingt-dix-huit mille kilomètres » à la création, « pneus de devant », « printemps deux mille vingt quatre »', () => {
    const { app, vehiculeId, ligne } = nouvelle({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: 'quatre-vingt-dix-huit mille kilomètres' });
    expect(app.tableauDeBord(vehiculeId).kilometrage.dernier?.km).toBe(98000);
    app.noter('le garagiste a dit que les pneus de devant sont à trois millimètres', vehiculeId);
    expect(ligne('pneus').detail).toMatch(/^3 mm à l’avant/);
    expect(app.noter('vidange et filtre faits au printemps deux mille vingt quatre', vehiculeId).explication).toMatch(/vidange faite vers avril 2024 \?$/);
  });
  it('pneus à 3 mm puis « Vus, bons » au garage : le délai repart du contrôle, plus « à changer maintenant »', () => {
    const { app, vehiculeId, ligne, le } = nouvelle({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '98000' });
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', ou: 'avant', mm: '3' } as never);
    le('2027-02-16');
    expect(ligne('pneus').quand).toBe('À changer maintenant');
    app.declarerEntretien(vehiculeId, { type: 'pneus-ok', date: '2027-02-16', km: '' } as never);
    expect(ligne('pneus')).toMatchObject({ statut: 'bientot', quand: 'À changer bientôt', dateChangement: '2027-03-16' });
  });
  it('« megane elec » : électrique dès la création, aucune vidange', () => {
    const { ligne, app, vehiculeId } = nouvelle({ marque: 'Renault', modele: 'megane elec', km: '31000' });
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.some((l) => l.cle === 'vidange')).toBe(false);
    expect(ligne('ct')).toBeDefined();
  });
  it('plaquettes d’origine au repère dépassé : à regarder à la prochaine révision, quel que soit le kilométrage', () => {
    const { app, vehiculeId, ligne } = nouvelle({ marque: 'Renault', modele: 'Megane E-Tech electric', km: '31000', miseEnCirculation: '2023-06-12' });
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', origine: true, date: '2023-06-12', remplace: true } as never);
    expect(ligne('plaquettes').restant).toBe('à faire regarder à la prochaine révision');
  });
  it('« pneus av neufs janv » : pneus avant changés vers janvier', () => {
    const { app, vehiculeId } = nouvelle({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '98000' });
    expect(app.noter('pneus av neufs janv', vehiculeId).explication).toMatch(/pneus avant changés vers janvier 2026 \?$/);
  });
});

describe('cinquante-septième essai : carnet constructeur suivi en concession', () => {
  it('révision tous les 25 000 km ou 2 ans : plaquettes et pneus au repère passé attendent la révision', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid57-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '3008', energie: 'GO', km: '87000', miseEnCirculation: '2019-03-15' } as never);
    app.definirIntervalle(vehiculeId, 'vidange', '24', '25000');
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-09-14', km: '74200' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2024-02-02', km: '61500', ou: 'avant' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2023-10-20', km: '55000', ou: 'tous' } as never);
    const lignes = app.tableauDeBord(vehiculeId).essentiel!.lignes;
    for (const cle of ['plaquettes', 'pneus']) expect(lignes.find((l) => l.cle === cle)!.restant).toBe('à faire regarder à la prochaine révision');
    expect(app.agenda(vehiculeId)).not.toMatch(/RRULE/);
  });
  it('scooter : pneus contrôlés tous les 5 000 km ; « Moto ou scooter » se remet après coup', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid57t-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Yamaha', modele: 'XMAX 125', energie: 'ES', km: '24000', miseEnCirculation: '2020-04-30' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.voiture?.deuxRoues).toBe(false);
    app.declarerEntretien(vehiculeId, { type: 'deux-roues', oui: true } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.voiture?.deuxRoues).toBe(true);
    app.declarerEntretien(vehiculeId, { type: 'pneus', date: '2026-11-16', km: '24000', ou: 'arriere' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.quand).toMatch(/^Contrôle vers 29.000 km/);
  });
  it('plaquettes avant changées, arrière jamais dit : le rappel nomme l’arrière', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid57d-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Dacia', modele: 'Duster', energie: 'GO', km: '112000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes', date: '2026-06-01', km: '108000', ou: 'avant' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu', ou: 'arriere' } as never);
    const ics = app.agenda(vehiculeId).replace(/\r\n /g, '');
    expect(ics).toMatch(/plaquettes de frein arrière \(historique inconnu\)/);
  });
});

describe('cinquante-huitième essai : voiture neuve en location longue durée, gros rouleur', () => {
  const p208 = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid58-')), () => new Date('2026-11-28T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Peugeot', modele: '208', energie: 'ES', km: '14500', miseEnCirculation: '2025-04-10' } as never);
    return { app, vehiculeId, ligne: (cle: string) => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === cle)! };
  };
  it('« pneus et plaquettes vérifiés hier au garage, bons » : les deux contrôles sont notés', () => {
    const { app, vehiculeId } = p208();
    const r = app.noter('pneus et plaquettes vérifiés hier au garage, bons', vehiculeId);
    expect(r.explication).toMatch(/Plaquettes : contrôle noté.*Pneus : contrôle noté/);
  });
  it('« révision faite » : freins et pneus vus bons proposés avec la vidange, d’un seul oui', () => {
    const { app, vehiculeId } = p208();
    const r = app.noter('révision annuelle faite ce matin chez Peugeot, 15 900 km', vehiculeId) as { explication: string; proposition?: { entretiens: { type: string }[] } };
    expect(r.explication).toMatch(/vidange faite le 28\/11\/2026 à 15\s900 km, freins et pneus vus bons à la révision \?$/);
    expect(r.proposition?.entretiens.map((e) => e.type)).toEqual(['vidange', 'plaquettes-ok', 'pneus-ok']);
  });
  it('pneus « D’origine » sur une voiture de 19 mois : à regarder à la prochaine révision, sans alarme', () => {
    const { app, vehiculeId, ligne } = p208();
    app.declarerEntretien(vehiculeId, { type: 'pneus', origine: true, date: '2025-04-10', remplace: true } as never);
    expect(ligne('pneus').restant).toBe('à faire regarder à la prochaine révision');
  });
  it('marque dite d’un geste après coup : la voiture est nommée', () => {
    const { app, vehiculeId } = p208();
    app.declarerEntretien(vehiculeId, { type: 'marque', marque: 'Citroën' } as never);
    expect(app.vehicules().find((v) => v.id === vehiculeId)?.marque).toBe('CITROËN');
  });
  it('Fatou : « compteur 186 3OO » et « 186.300 » sont des compteurs ; « pneus usés derrière » garde l’arrière, puis passe à « maintenant » un mois plus tard', () => {
    let m = new Date('2027-03-25T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid58f-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Toyota', modele: 'Corolla', energie: 'EH', km: '175600' } as never);
    expect(app.noter('compteur 186 3OO', vehiculeId).explication).toMatch(/Compteur mis à jour : 186\s300 km/);
    expect(app.noter('186.400', vehiculeId).explication).toMatch(/Compteur mis à jour : 186\s400 km/);
    app.noter('pneus usés derrière', vehiculeId);
    const pneus = () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!;
    expect(pneus().detail).toMatch(/à l’arrière/);
    m = new Date('2027-05-08T10:00:00');
    expect(pneus()).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
  });
  it('« la moitié » dans l’épaisseur : on dit quoi toucher', () => {
    const { app, vehiculeId } = p208();
    expect(() => app.declarerEntretien(vehiculeId, { type: 'plaquettes-mesure', date: '2026-11-28', ou: 'avant', mm: 'la moitié' } as never)).toThrow(/Vues, bonnes/);
  });
});

describe('cinquante-neuvième essai : retour après quatorze mois, mécanicien amateur', () => {
  it('« vidange faite chez mon garagiste en mai 2027, je sais plus le kilométrage » : proposée vers mai 2027', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid59-')), () => new Date('2028-01-20T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Citroen', modele: 'C4', energie: 'ES', km: '87000' } as never);
    expect(app.noter('vidange faite chez mon garagiste en mai 2027, je sais plus le kilométrage', vehiculeId).explication).toMatch(/vidange faite vers mai 2027 \?$/);
    expect(app.noter('vidange faite en mai 2027, km pas connu', vehiculeId).explication).toMatch(/vidange faite vers mai 2027 \?$/);
  });
});

describe('cinquante-neuvième essai : mesures suivies de près', () => {
  const golf = () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid59b-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Volkswagen', modele: 'Golf 7', energie: 'GO', km: '196000' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, pneus: () => app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')! };
  };
  it('3,9 puis 3,2 mm en 2 600 km : le contrôle est avancé d’après l’usure mesurée, jamais reculé', () => {
    const { app, vehiculeId, le, pneus } = golf();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '196000', ou: 'avant', mm: '3,9', remplace: true } as never);
    const avant = pneus().quand;
    le('2027-01-16');
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-01-16', km: '198600', ou: 'avant', mm: '3,2', remplace: true } as never);
    expect(pneus().quand).toMatch(/^Contrôle vers 199.100 km/);
    expect(pneus().detail).toMatch(/à cette usure, 3 mm vers 199.300 km/);
    expect(avant).toMatch(/201.000 km/);
  });
  it('3,2 mm puis 9,3 mm deux mois plus tard, sans changement : on demande', () => {
    const { app, vehiculeId, le } = golf();
    app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2026-11-16', km: '196000', ou: 'avant', mm: '3,2', remplace: true } as never);
    le('2027-01-16');
    expect(() => app.declarerEntretien(vehiculeId, { type: 'pneus-mesure', date: '2027-01-16', km: '198600', ou: 'avant', mm: '9,3', remplace: true } as never)).toThrow(/une usure ne remonte pas/);
  });
});

describe('soixantième essai : occasion achetée avec un CT à défaillances mineures', () => {
  it('« usure pneus avant » notée : à faire contrôler à l’avant, sans « à changer maintenant » ; « Je ne sais pas » dit « à votre prochaine vidange »', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid60-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '92300' } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2026-11-09', km: '92250' } as never);
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-inconnu' } as never);
    app.declarerEntretien(vehiculeId, { type: 'pneus-inconnu' } as never);
    app.noter('CT du 25/09/2026 favorable avec défaillances mineures : usure pneus avant, jeu rotule', vehiculeId);
    const lignes = app.tableauDeBord(vehiculeId).essentiel!.lignes;
    expect(lignes.find((l) => l.cle === 'pneus')).toMatchObject({ statut: 'bientot', quand: 'À faire contrôler', restant: 'usure signalée à l’avant' });
    // Essai du 4/12 : la vérification tombe à la vidange prévue, et la ligne le dit avec sa date.
    expect(lignes.find((l) => l.cle === 'plaquettes')!.affiche).toMatch(/^Faire vérifier à la vidange, vers le /);
  });
});

describe('soixantième essai : pneus hiver et été en montagne', () => {
  const octavia = () => {
    let m = new Date('2026-11-17T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid60b-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Skoda', modele: 'Octavia', energie: 'GO', km: '' } as never);
    return { app, vehiculeId, le: (d: string) => { m = new Date(`${d}T10:00:00`); }, rappels: () => app.penseBetes(vehiculeId).filter((p) => !p.fait).map((p) => [p.texte, p.date]) };
  };
  it('« montés le 2 novembre, 6 mm ; été rangés 5,5 mm ; on remet les été mi-avril » : 6 mm seulement, rappel le 15 avril', () => {
    const { app, vehiculeId, rappels } = octavia();
    const faits = extraireLangageNaturel('Pneus hiver montés le 2 novembre au garage, 6 mm. Les pneus été sont rangés, 5,5 mm au démontage. On remet les été mi-avril.', '2026-11-17');
    expect(faits.filter((f) => f.predicat === 'pneu.mesure').map((f) => (f.valeur as { valeur: number }).valeur)).toEqual([6]);
    expect(app.noter('Pneus hiver montés le 2 novembre au garage, 6 mm. Les pneus été sont rangés, 5,5 mm au démontage. On remet les été mi-avril.', vehiculeId).explication).toMatch(/le 15\/04\/2027/);
    expect(rappels()).toEqual([['Remettre les pneus été', '2027-04-15']]);
  });
  it('« 4,5 mm sur les pneus été qu’on vient de démonter » : pas une mesure des pneus hiver remontés', () => {
    const faits = extraireLangageNaturel('Pneus hiver remontés ce matin. Le garage dit 4,5 mm sur les pneus été qu\'on vient de démonter.', '2027-11-02');
    expect(faits.map((f) => f.predicat)).toEqual(['pneu.montage']);
  });
  it('« Remettre les pneus été » fait : montage enregistré, rappel du 1er novembre ; « pneus hiver démontés » compris', () => {
    const { app, vehiculeId, le, rappels } = octavia();
    app.noter('Pneus hiver montés le 2 novembre au garage, 6 mm.', vehiculeId);
    le('2027-04-15');
    app.penseBeteFait(vehiculeId, app.penseBetes(vehiculeId).find((p) => p.texte === 'Remettre les pneus été')!.id);
    expect(rappels()).toEqual([['Remonter les pneus hiver', '2027-11-01']]);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'pneus')!.detail).not.toMatch(/6 mm/);
    le('2027-11-02');
    app.noter('Pneus hiver remontés ce matin.', vehiculeId);
    expect(rappels()).toEqual([['Remettre les pneus été', '2028-04-01']]);
    le('2028-04-15');
    expect(app.noter('Pneus hiver démontés aujourd hui, il leur reste 5 mm', vehiculeId).explication).toMatch(/Remonter les pneus hiver » le 01\/11\/2028/);
    expect(rappels()).toEqual([['Remonter les pneus hiver', '2028-11-01']]);
  });
});

describe('soixante et unième essai : petite rouleuse et hybride rechargeable', () => {
  it('« ford kuga phev » : hybride ; premier CT peut-être en retard : au calendrier', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid61-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'ford kuga phev', modele: 'kuga', energie: '', km: '72600' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.voiture!.energie).toBe('EH');
    app.declarerEntretien(vehiculeId, { type: 'mise-en-circulation', date: '2021-06-15' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'ct')!.restant).toBe('déjà passé ?');
    expect(app.rappels().map((r) => r.libelle)).toContain('Premier contrôle technique : fait ? sinon, à passer');
  });
  it('plaquettes « à suivre » puis vues bonnes au garage sept mois plus tard : le contrôle rapproché repart de ce jour', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid61b-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Ford', modele: 'Kuga', energie: 'EH', km: '72600' } as never);
    app.noter('plaquettes av 7mm ar 5mm', vehiculeId);
    m = new Date('2027-06-12T10:00:00');
    app.declarerEntretien(vehiculeId, { type: 'plaquettes-ok', date: '2027-06-12' } as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'plaquettes')).toMatchObject({ statut: 'ok', quand: 'Contrôle en décembre 2027' });
  });
  it('facture retrouvée après « il y a 1 an » : la date exacte remplace l’estimation ; « vidange faite hier…, plaquettes ça va » : la vidange est lue', () => {
    let m = new Date('2026-11-16T10:00:00');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid61c-')), () => m);
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Twingo', energie: 'ES', km: '89000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'vidange', date: '2025-11-01', approx: true, dit: 'il y a environ 1 an' } as never);
    m = new Date('2026-11-18T10:00:00');
    const r = app.noter('trouve la facture vidange 3/10/2025 a 86950 km', vehiculeId);
    app.declarerEntretien(vehiculeId, r.proposition!.entretiens[0] as never);
    expect(app.tableauDeBord(vehiculeId).essentiel!.lignes.find((l) => l.cle === 'vidange')!.detail).toMatch(/le 3 oct\. 2025 à 86.950 km/);
    m = new Date('2026-12-03T10:00:00');
    expect(app.noter('vidange faite hier au garage 89900 km, il a regarde les plaquettes ca va', vehiculeId).explication).toMatch(/vidange faite le 02\/12\/2026 à 89.900 km \?/);
  });
});

describe('soixante et unième essai : SMS du concessionnaire', () => {
  it('« votre KUGA est attendu le 03/12/2026 à 8h30 pour Révision annuelle… » : un rendez-vous, avec rappel', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-froid61d-')), () => new Date('2026-11-16T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Ford', modele: 'Kuga', energie: 'EH', km: '72600' } as never);
    const r = app.noter('FORD AUTO SUD : Bonjour, votre KUGA GF-482-KT est attendu le 03/12/2026 à 8h30 pour Révision annuelle + contrôle technique. Merci de confirmer au 04 00 00 00 00. Cordialement.', vehiculeId);
    expect(r.explication).toMatch(/rappel pour jeudi 03\/12\/2026 à 8 h 30|rappel .*03\/12/);
  });
});

describe('parcours simplifié (17/11, planche validée par Ben)', () => {
  it('un avis de contravention n’est plus suivi : document non reconnu', async () => {
    const { classer } = await import('../src/extraction/classifier.js');
    expect(classer(['AVIS DE CONTRAVENTION\nANTAI\nImmatriculation : GH-482-KT\nMontant de l\'amende forfaitaire : 135,00 €']).type).toBe('inconnu');
  });
  it('alertes : un mois, puis une semaine avant ; le jour même en option', () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-simple-')), () => new Date('2026-11-17T10:00:00'));
    const { vehiculeId } = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES', km: '80000' } as never);
    app.declarerEntretien(vehiculeId, { type: 'ct-validite', date: '2027-03-09' } as never);
    const ct = (o = {}) => app.alertes(vehiculeId, o).filter((a) => a.echeance === '2027-03-09').map((a) => [a.date, a.texte]);
    expect(ct()).toEqual([['2027-02-07', 'Prochain contrôle technique : dans un mois'], ['2027-03-02', 'Prochain contrôle technique : dans une semaine']]);
    expect(ct({ jourMeme: true }).at(-1)).toEqual(['2027-03-09', 'Prochain contrôle technique : aujourd’hui']);
  });
});
