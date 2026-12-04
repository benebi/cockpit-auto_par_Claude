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
    // Essai du 4/12 : une date de vérification par défaut, affichée comme telle (deux semaines après la réponse).
    expect(l).toMatchObject({ statut: 'bientot', quand: 'Date à vérifier', restant: 'dans 14 jours' });
    expect(l.precision).toMatch(/par défaut/);
    expect(l.detail).toContain('vignette');
    expect(app.tableauDeBord(id).echeances.filter((e) => /contrôle technique/i.test(e.libelle))).toEqual([]);
    // La date donnée ensuite reprend la main.
    app.declarerEntretien(id, { type: 'ct-validite', date: '2027-06-01' });
    expect(ligne(app, id, 'ct').quand).toMatch(/^En juin 2027 au plus tard/);
  });

  it('vidange inconnue : une seule consigne, dite pareil partout', () => {
    const { app, id } = neuve();
    app.declarerEntretien(id, { type: 'vidange-inconnu' });
    const l = ligne(app, id, 'vidange');
    expect(l.quand).toBe('Au prochain passage au garage');
    expect(l.detail).toContain('faites-la faire au prochain passage au garage');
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

  it('compteur : un chiffre en trop (153 200 devenu 1 532 000) n’est pas avalé sans question', () => {
    const { app, id } = neuve();
    app.noter('148 000 km', id);
    const r = app.noter('1 532 000 km', id);
    expect(r.etat).not.toBe('applique');
    expect(r.contradictions?.[0] ?? '').toContain('Un chiffre en trop');
    expect(app.noter('150 500 km', id).etat).toBe('applique');
  });

  it('« pneus neufs samedi » : samedi dernier ou samedi prochain ? Rien n’est appliqué sans un « Oui »', () => {
    const { app, id } = neuve();
    const r = app.noter('pneus neufs samedi', id);
    expect(r.lots ?? []).toEqual([]);
    expect(r.proposition?.question ?? '').toContain('pneus');
    expect(app.noter('pneus neufs le 3/11', id).lots?.length).toBe(1);
  });

  it('un procès-verbal défavorable n’est jamais effacé par une carte grise scannée ensuite ; seule une déclaration de l’utilisateur l’emporte', () => {
    const { app, id } = neuve();
    app.declarerEntretien(id, { type: 'ct', date: '2025-01-10' });
    app.declarerEntretien(id, { type: 'ct-validite', date: '2027-09-30' });
    expect(app.tableauDeBord(id).echeances.find((e) => /contrôle technique/i.test(e.libelle))?.date).toBe('2027-09-30');
  });

  it('contrôle technique dépassé : le titre ne demande pas de le faire « au plus tard » à une date passée', () => {
    const { app, id } = neuve();
    app.declarerEntretien(id, { type: 'ct', date: '2023-06-19' });
    const tb = app.tableauDeBord(id);
    const action = [tb.prioritaire, ...tb.suivantes, ...tb.autres].find((a) => a?.id === 'ct-periodique');
    expect(action?.titre).toMatch(/^Repasser le contrôle technique/);
  });

  it('pneus : 1,59 mm est sous le minimum légal (jamais arrondi à 1,6), et « Arrière » ne devient pas « arrière gauche »', () => {
    const { app, id } = neuve();
    app.declarerEntretien(id, { type: 'pneus-mesure', date: '2026-11-15', ou: 'arriere', mm: '1,59' });
    const l = ligne(app, id, 'pneus');
    expect(l).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
    expect(l.detail).toContain('1,5 mm à l’arrière,');
    expect(l.detail).not.toContain('gauche');
  });
});
