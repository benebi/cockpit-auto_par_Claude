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
