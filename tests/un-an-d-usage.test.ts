import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/**
 * Un an d’usage simulé, mois après mois, avec deux voitures : les rappels arrivent, « c’est fait » les remplace,
 * le compteur avance, et jamais une voiture ne bouge quand on agit sur l’autre.
 */
describe('un an d’usage, deux voitures', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-an-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));
  const h = { jour: '2026-01-10' };
  const app = new Application(dossier, () => new Date(`${h.jour}T10:00:00Z`));
  const creer = (c: Record<string, unknown>) => (app.creerVehicule(c) as { vehiculeId: string }).vehiculeId;
  const a = creer({ marque: 'Dacia', modele: 'Duster', km: '62 000', miseEnCirculation: '15/03/2021' });
  const b = creer({ marque: 'Renault', modele: 'Clio', km: '120 000', miseEnCirculation: '10/02/2015' });
  const propre = (s: string | null | undefined) => (s ?? '').replace(/[  ]/g, ' ');
  const ligne = (id: string, cle: string) => { const l = app.tableauDeBord(id).essentiel!.lignes.find((x) => x.cle === cle)!; return { statut: l.statut, quand: propre(l.quand), restant: propre(l.restant) }; };
  const etat = (id: string) => JSON.stringify(app.tableauDeBord(id).essentiel!.lignes.map((l) => [l.cle, l.statut, l.quand, l.restant]));
  const alertes = () => app.alertes().map((x) => `${x.date} ${propre(x.titre)}`);
  const le = (jour: string) => { h.jour = jour; };

  /** À chaque étape : aucune alerte au passé, aucun événement passé dans le calendrier, et tout ce que l’essentiel date à venir est dans le calendrier. */
  const coherent = () => {
    // Une échéance passée n'a que des relances (jours après), ou « ce mois-ci » pour une échéance dite au mois, jamais une alerte au passé.
    for (const x of app.alertes()) expect(x.date >= h.jour && (x.echeance >= h.jour || x.joursAvant <= 0), `${h.jour} : alerte au passé (${x.titre})`).toBe(true);
    for (const id of [a, b]) {
      const ics = app.agenda(id);
      for (const m of ics.matchAll(/DTSTART;VALUE=DATE:(\d{4})(\d{2})(\d{2})/g)) expect(`${m[1]}-${m[2]}-${m[3]}` >= h.jour, `${h.jour} : événement passé dans le calendrier`).toBe(true);
      // Les kilomètres arrivent avant la date : le rappel part à la date estimée d'après le rythme (comme l'échéance de l'écran).
      const vue = app.tableauDeBord(id);
      for (const l of vue.essentiel!.lignes) if (l.dateControle) {
        const e = vue.echeances.find((x) => x.libelle === (l.cle === 'pneus' ? 'Faire contrôler les pneus' : 'Faire contrôler les plaquettes de frein'));
        expect(ics, `${h.jour} : ${l.cle} absent du calendrier`).toContain(`DTSTART;VALUE=DATE:${(e?.date ?? l.dateControle).replaceAll('-', '')}`);
      }
    }
  };

  it('janvier : ce qui est su est daté, ce qui ne l’est pas ne l’est pas', () => {
    app.declarerEntretien(a, { type: 'vidange', date: '2025-07-10', km: '55 000' });
    app.declarerEntretien(a, { type: 'ct', date: '2025-03-01' });
    app.declarerEntretien(a, { type: 'pneus-mesure', date: '2026-01-10', mm: '4,5', ou: 'tous' });
    app.declarerEntretien(b, { type: 'vidange-inconnu' });
    app.declarerEntretien(b, { type: 'ct-validite', date: '2026-04-01' });
    expect(ligne(a, 'vidange')).toEqual({ statut: 'ok', quand: 'Vers 70 000 km ou juillet 2026', restant: 'dans 6 mois' });
    expect(ligne(a, 'ct')).toEqual({ statut: 'ok', quand: 'Jusqu’au 28 févr. 2027', restant: 'dans 14 mois' });
    expect(ligne(b, 'vidange')).toEqual({ statut: 'bientot', quand: 'Au prochain passage au garage', restant: 'dans 14 jours' });
    expect(ligne(b, 'ct').quand).toBe('En avril 2026 au plus tard');
    // Les alertes : un mois puis une semaine avant, sans jargon dans le titre.
    expect(alertes()).toEqual(expect.arrayContaining([
      '2026-03-02 Prochain contrôle technique · RENAULT CLIO · en avril 2026',
      '2026-03-25 Prochain contrôle technique · RENAULT CLIO · en avril 2026',
      '2026-06-10 Vidange · DACIA DUSTER · à 70 000 km ou avant le 10 juillet 2026',
      '2026-07-03 Vidange · DACIA DUSTER · à 70 000 km ou avant le 10 juillet 2026',
    ]));
    coherent();
  });

  it('mars : le compteur avance sur une voiture, l’autre ne bouge pas', () => {
    le('2026-03-10');
    const avantB = etat(b);
    expect(app.noter('64 600 km', a).etat).toBe('applique');
    expect(ligne(a, 'vidange').restant).toBe('dans 4 mois');
    expect(etat(b)).toBe(avantB);
    expect(ligne(b, 'ct')).toMatchObject({ statut: 'bientot', restant: 'dans 51 jours' }); // au mois : jusqu’au 30 avril
    coherent();
  });

  it('avril : le contrôle technique oublié est « à refaire maintenant », puis « c’est fait » le remet à deux ans', () => {
    le('2026-04-10');
    // Vignette « 04/2026 » : le jour n'est pas connu, avril est « ce mois-ci » ; le retard court après la fin d'avril.
    expect(ligne(b, 'ct')).toEqual({ statut: 'bientot', quand: 'En avril 2026 au plus tard', restant: 'ce mois-ci' });
    le('2026-05-10');
    expect(ligne(b, 'ct')).toEqual({ statut: 'depasse', quand: 'À refaire maintenant', restant: 'en retard de 10 jours' });
    le('2026-04-10');
    coherent();
    const avantA = etat(a);
    // Saisie après coup d’une intervention passée : le contrôle a été fait le 28 mars.
    app.declarerEntretien(b, { type: 'ct', date: '2026-03-28' });
    expect(ligne(b, 'ct')).toEqual({ statut: 'ok', quand: 'Jusqu’au 27 mars 2028', restant: 'dans 24 mois' });
    expect(etat(a)).toBe(avantA);
    coherent();
  });

  it('juin et juillet : la vidange approche, tombe aujourd’hui, puis repart pour un an après « c’est fait »', () => {
    le('2026-06-10');
    expect(ligne(a, 'vidange')).toMatchObject({ statut: 'bientot', restant: 'dans 30 jours' });
    le('2026-07-10');
    expect(ligne(a, 'vidange')).toMatchObject({ statut: 'bientot', restant: 'aujourd’hui' });
    coherent();
    app.declarerEntretien(a, { type: 'vidange', date: '2026-07-10', km: '69 800' });
    expect(ligne(a, 'vidange')).toEqual({ statut: 'ok', quand: 'Vers 84 800 km ou juillet 2027', restant: 'dans 12 mois' });
    // Les anciennes alertes ont disparu, les nouvelles sont là.
    expect(alertes().some((x) => /Vidange .* 10 juillet 2026/.test(x))).toBe(false);
    expect(alertes()).toEqual(expect.arrayContaining(['2027-06-10 Vidange · DACIA DUSTER · à 84 800 km ou avant le 10 juillet 2027']));
    coherent();
  });

  it('une vidange plus ancienne, saisie après coup, ne remplace pas la plus récente ; un kilométrage impossible est refusé', () => {
    le('2026-08-10');
    const avant = etat(a);
    app.declarerEntretien(a, { type: 'vidange', date: '2024-07-01', km: '41 000' });
    expect(etat(a)).toBe(avant);
    expect(() => app.declarerEntretien(a, { type: 'vidange', date: '2026-02-01', km: '90 000' })).toThrow(/Kilométrage à vérifier/);
    expect(etat(a)).toBe(avant);
    coherent();
  });

  it('décembre : le contrôle des pneus approche, son rappel ne disparaît pas au moment de sonner', () => {
    le('2026-12-10');
    // À l'approche du repère, la ligne garde sa date au lieu de la remplacer par « À faire contrôler ».
    expect(ligne(a, 'pneus')).toMatchObject({ statut: 'bientot' });
    expect(ligne(a, 'pneus').quand).toMatch(/^Contrôle .*janvier 2027$/);
    expect(alertes()).toEqual(expect.arrayContaining([
      '2026-12-11 Faire contrôler les pneus · DACIA DUSTER · à 82 000 km ou vers le 10 janvier 2027',
      '2027-01-03 Faire contrôler les pneus · DACIA DUSTER · à 82 000 km ou vers le 10 janvier 2027',
    ]));
    coherent();
    // Mesure refaite : le rappel repart d’aujourd’hui.
    app.declarerEntretien(a, { type: 'pneus-mesure', date: '2026-12-10', mm: '4', ou: 'tous' });
    // 4 mm : contrôle rapproché (5 000 km ou 6 mois), plus un an de tranquillité.
    expect(ligne(a, 'pneus')).toMatchObject({ statut: 'ok', quand: 'Contrôle vers 81 000 km' });
    expect(alertes().some((x) => /pneus .* 10 janvier 2027/.test(x))).toBe(false);
    coherent();
  });

  it('janvier suivant : chaque voiture a gardé son histoire, rien n’a été inventé pour l’autre', () => {
    le('2027-01-10');
    expect(ligne(a, 'ct')).toMatchObject({ statut: 'bientot', restant: 'dans 49 jours' });
    expect(ligne(b, 'vidange').quand).toBe('Au prochain passage au garage');
    expect(ligne(b, 'pneus').statut).toBe('inconnu');
    expect(ligne(b, 'plaquettes').statut).toBe('inconnu');
    coherent();
  });
});

describe('saisie à la main : gestes répétés', () => {
  it('deux touchers de suite sur la même réponse ne créent qu’une entrée ; la même réponse plus tard, après autre chose, compte', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-double-'));
    const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
    const id = (app.creerVehicule({ marque: 'Toyota', modele: 'Yaris' }) as { vehiculeId: string }).vehiculeId;
    const un = app.declarerEntretien(id, { type: 'pneus', date: '2024-11-15', ou: 'tous' });
    const deux = app.declarerEntretien(id, { type: 'pneus', date: '2024-11-15', ou: 'tous' });
    expect(deux).toBe(un);
    const trois = app.declarerEntretien(id, { type: 'vidange', date: '2026-11-15' });
    expect(trois).not.toBe(un);
    rmSync(dossier, { recursive: true, force: true });
  });
});
