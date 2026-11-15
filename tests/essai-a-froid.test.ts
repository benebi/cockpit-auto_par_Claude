import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { toutElectrique } from '../web/src/marques.js';

/** Ce que cinq utilisateurs non techniciens ont trouvé à froid le 15/11/2026, et qui ne doit pas revenir. */
describe('essai à froid : corrections', () => {
  const dossiers: string[] = [];
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const neuve = (energie = 'ES') => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-froid-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
    return { app, id: app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie }).vehiculeId };
  };
  const ligne = (app: Application, id: string, cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;

  it('contrôle technique : « Je ne sais pas » est accepté, sans date inventée, et dit où lire la date', () => {
    const { app, id } = neuve();
    expect(ligne(app, id, 'ct').statut).toBe('inconnu');
    app.declarerEntretien(id, { type: 'ct-inconnu' });
    const l = ligne(app, id, 'ct');
    expect(l).toMatchObject({ statut: 'bientot', quand: 'Date à vérifier', restant: null });
    expect(l.detail).toContain('vignette');
    expect(app.tableauDeBord(id).echeances.filter((e) => /contrôle technique/i.test(e.libelle))).toEqual([]);
    // La date donnée ensuite reprend la main.
    app.declarerEntretien(id, { type: 'ct-validite', date: '2027-06-01' });
    expect(ligne(app, id, 'ct').quand).toMatch(/^Avant le 1er juin 2027|^Avant le 1 juin 2027/);
  });

  it('vidange inconnue : une seule consigne, dite pareil partout', () => {
    const { app, id } = neuve();
    app.declarerEntretien(id, { type: 'vidange-inconnu' });
    const l = ligne(app, id, 'vidange');
    expect(l.quand).toBe('Au prochain passage au garage');
    expect(l.detail).toContain('faites-la faire à votre prochain passage au garage');
  });

  it('la carte grise manquante ne contredit pas une date de contrôle technique déjà affichée', () => {
    const { app, id } = neuve();
    app.declarerEntretien(id, { type: 'ct-validite', date: '2027-06-01' });
    const tb = app.tableauDeBord(id);
    const carte = [tb.prioritaire, ...tb.suivantes, ...tb.autres].find((a) => a?.id === 'ajouter-carte-grise');
    expect(carte?.pourquoi ?? '').not.toMatch(/ne (peut|peuvent) pas être calculé/);
  });

  it('voiture électrique : « vidange faite hier » ne modifie aucun rappel et le dit', () => {
    const { app, id } = neuve('EL');
    expect(app.noter('vidange faite hier', id).explication).toContain('électrique n’a pas de vidange');
  });

  it('« e-208 », « ë-C4 », « e-Golf » sont électriques ; « e-Power » et « E-Tech » ne le sont pas d’office', () => {
    for (const [marque, modele] of [['Peugeot', 'e-208'], ['Citroën', 'ë-C4'], ['Volkswagen', 'e-Golf'], ['Peugeot', 'E-2008']]) expect(toutElectrique(marque!, modele!), modele).toBe(true);
    for (const [marque, modele] of [['Nissan', 'e-Power'], ['Renault', 'E-Tech'], ['Peugeot', '208']]) expect(toutElectrique(marque!, modele!), modele).toBe(false);
  });
});
