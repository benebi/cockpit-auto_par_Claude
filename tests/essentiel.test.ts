import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

/** L’essentiel : vidange, contrôle technique, plaquettes, pneus. Une réponse par ligne, et « c’est fait » en deux champs. */
describe("l’essentiel de l’entretien", () => {
  const dossiers: string[] = [];
  let app: Application;
  let id: string;
  let electrique: string;
  beforeEach(() => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-essentiel-'));
    dossiers.push(dossier);
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
    id = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!.id;
    electrique = app.vehicules().find((v) => v.energie === 'EL')!.id;
  });
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
  /** Les espaces insécables des nombres sont ramenées à des espaces simples, pour comparer du texte lisible. */
  const ligne = (cle: string, v = id) => {
    const l = app.tableauDeBord(v).essentiel!.lignes.find((x) => x.cle === cle);
    return l && { ...l, quand: l.quand.replace(/[\u202f\u00a0]/g, ' '), detail: l.detail.replace(/[\u202f\u00a0]/g, ' ') };
  };

  it('répond aux quatre questions, dans l’ordre, sur la voiture de démo', () => {
    const e = app.tableauDeBord(id).essentiel!;
    // Essai du 4/12 : du plus urgent au moins urgent (plaquettes et pneus à changer dans le mois, puis vidange et contrôle technique).
    expect(e.lignes.map((l) => l.cle)).toEqual(['plaquettes', 'pneus', 'vidange', 'ct']);
    // Vidange facturée le 20/05/2026 à 86 120 km, repère courant 15 000 km ou 1 an.
    expect(ligne('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 101 100 km' });
    expect(ligne('vidange')!.detail).toMatch(/86 120 km.*Conseil habituel : tous les 15 000 km ou 1 an/);
    expect(ligne('ct')).toMatchObject({ statut: 'ok' });
    expect(ligne('ct')!.quand).toMatch(/^Jusqu’au \d+ \S+ 2027$/);
    // Plaquettes arrière mesurées à 2,8 mm (repère 3 mm) ; pneu arrière gauche à 2,6 mm (repère 3 mm, minimum 1,6 mm).
    expect(ligne('plaquettes')).toMatchObject({ statut: 'bientot', quand: 'À changer' });
    expect(ligne('plaquettes')!.detail).toContain("2,8 mm à l’arrière");
    expect(ligne('pneus')).toMatchObject({ statut: 'bientot', quand: 'À changer bientôt' });
    expect(ligne('pneus')!.detail).toContain("2,6 mm à l’arrière gauche");
  });

  it('dit le prochain rendez-vous seulement quand rien n’est à prévoir, et choisit ce qui arrive en premier', () => {
    // Démo : plaquettes et pneus sont à changer bientôt, la carte n’annonce donc pas de « prochain rendez-vous ».
    expect(app.tableauDeBord(id).essentiel!.prochain).toBeNull();
    app.declarerEntretien(id, { type: 'plaquettes', date: '2026-11-12', km: '', ou: 'tous' });
    app.declarerEntretien(id, { type: 'pneus', date: '2026-11-12', km: '', ou: 'tous' });
    const e = app.tableauDeBord(id).essentiel!;
    expect(e.lignes.every((l) => l.statut === 'ok')).toBe(true);
    const attendu = e.lignes.filter((l) => typeof l.joursEstimes === 'number').sort((a, b) => a.joursEstimes! - b.joursEstimes!)[0]!;
    expect(e.prochain).toEqual({ cle: attendu.cle, libelle: attendu.libelle, restant: attendu.restant });
    // La vidange (mai 2027 au plus tard) passe avant le contrôle des plaquettes et des pneus tout juste changés.
    expect(e.prochain!.cle === 'vidange' || e.prochain!.cle === 'ct').toBe(true);
    // Une vidange dépassée : plus de « prochain », la ligne à faire parle d’elle-même.
    app.definirIntervalle(id, 'vidange', '5', '');
    expect(app.tableauDeBord(id).essentiel!.prochain).toBeNull();
  });

  it('écrit à la main : « vidange faite hier » met le rappel à jour, sans date rien n’est deviné, et tout s’annule', () => {
    const avant = ligne('vidange')!.quand;
    // Sans date : simple note, le rappel ne bouge pas, et on dit comment faire.
    const sans = app.noter('vidange faite', id);
    expect(sans.explication).toMatch(/Mettre à jour vos rappels : vidange faite aujourd’hui \?/);
    expect(ligne('vidange')!.quand).toBe(avant);
    // Avec date et kilométrage : le rappel repart de là (15 000 km ou 1 an).
    const r = app.noter('Vidange faite hier à 96 500 km', id);
    expect(r).toMatchObject({ etat: 'applique', vehiculeId: id });
    expect(r.explication.replace(/[\u202f\u00a0]/g, ' ')).toMatch(/^Vidange : c’est noté, [^.]+\. Vers 111 500 km/);
    expect(ligne('vidange')!.detail).toMatch(/Dernière : le 11 nov\. 2026 à 96 500 km/);
    app.cockpit.annulerLot(r.lotId!);
    expect(ligne('vidange')!.quand).toBe(avant);
    // Un kilométrage qui contredit les relevés est refusé, comme sur la carte.
    expect(() => app.noter('vidange faite hier à 50 000 km', id)).toThrow(/Kilométrage à vérifier/);
    // Plaquettes et pneus : la ligne passe à un rappel de contrôle ; le contrôle technique repart pour 2 ans.
    app.noter('plaquettes arrière changées hier', id);
    expect(ligne('plaquettes')!.quand).toMatch(/^Contrôle/);
    app.noter('4 pneus neufs aujourd’hui', id);
    expect(ligne('pneus')!.quand).toMatch(/^Contrôle/);
    app.noter('ct passé le 02/11/2026', id);
    expect(ligne('ct')!.quand).toBe('Jusqu’au 1er nov. 2028');
    // Une remarque reste une remarque.
    expect(app.noter('bruit à l’avant en freinant', id).explication).toMatch(/Ajouté à vos notes/);
  });

  it('« je ne sais pas » est retenu : la ligne ne réclame plus, aucune échéance n’est inventée, et cela s’annule', () => {
    const tous = app.vehicules().flatMap((v) => (app.tableauDeBord(v.id).essentiel?.lignes ?? []).filter((l) => l.statut === 'inconnu' && l.cle !== 'ct').map((l) => ({ v: v.id, cle: l.cle })));
    expect(tous.length).toBeGreaterThan(0);
    for (const { v, cle } of tous) {
      const lotId = app.declarerEntretien(v, { type: `${cle}-inconnu` });
      const l = ligne(cle, v)!;
      expect(l.statut).toBe('bientot');
      expect(l.quand).toBe(cle === 'vidange' ? 'Au prochain passage au garage' : 'À faire contrôler');
      // Essai du 4/12 : une date de vérification par défaut (deux semaines), ou la vidange prévue quand elle est connue.
      expect(l.dateVerification).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(l.restant).toMatch(/^dans /);
      expect(l.precision).toMatch(/par défaut|vidange prévue/);
      expect(l.detail).toMatch(/inconnu/);
      app.cockpit.annulerLot(lotId);
      expect(ligne(cle, v)!.statut).toBe('inconnu');
    }
    // Une vraie réponse ensuite l’emporte sur « je ne sais pas ».
    const { v, cle } = tous[0]!;
    app.declarerEntretien(v, { type: `${cle}-inconnu` });
    app.declarerEntretien(v, { type: cle, date: '2026-06-01', km: '' });
    expect(ligne(cle, v)!.detail).not.toMatch(/inconnu/);
  });

  it('ne montre pas de vidange pour une électrique, et la refuse à la saisie', () => {
    expect(ligne('vidange', electrique)).toBeUndefined();
    expect(() => app.declarerEntretien(electrique, { type: 'vidange', date: '2026-11-12', km: '' })).toThrow(/électrique/);
  });

  it('la prochaine vidange apparaît dans les échéances (agenda), même sans rappel réglé', () => {
    // Les kilomètres arriveront avant la date (mai 2027) : l'agenda part à la date estimée d'après le rythme de roulage.
    const e = app.tableauDeBord(id).echeances.find((x) => x.libelle.startsWith('Vidange'))!;
    expect(e).toMatchObject({ libelle: 'Vidange (conseil habituel)', estimee: true });
    // Au rythme des derniers mois (64 km/j), plus rapide que la moyenne sur deux ans : début janvier.
    expect(e.date >= '2027-01-01' && e.date <= '2027-01-20', e.date).toBe(true);
  });

  it('« vidange faite » avec date et kilométrage : la prochaine se recalcule, et tout s’annule', () => {
    const lot = app.declarerEntretien(id, { type: 'vidange', date: '2026-11-12', km: '97 000' });
    expect(ligne('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 112 000 km' });
    expect(app.tableauDeBord(id).kilometrage.dernier).toMatchObject({ km: 97000, date: '2026-11-12' });
    app.cockpit.annulerLot(lot);
    expect(ligne('vidange')!.quand).toBe('Vers 101 100 km');
  });

  it('sans kilométrage, le compteur du jour est estimé d’après les relevés : au rythme récent (64 km/j), les km arrivent avant la date', () => {
    app.declarerEntretien(id, { type: 'vidange', date: '2026-11-01', km: '' });
    expect(ligne('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 111 500 km' });
  });

  it('une vidange dépassée le dit sans détour', () => {
    app.definirIntervalle(id, 'vidange', '5', '');
    expect(ligne('vidange')).toMatchObject({ statut: 'depasse', quand: 'À faire maintenant' });
    expect(ligne('vidange')!.detail).toContain('Votre rappel');
  });

  it('refuse un kilométrage qui contredit les relevés connus, une date future, une mesure absurde', () => {
    expect(() => app.declarerEntretien(id, { type: 'vidange', date: '2026-11-12', km: '50000' })).toThrow(/Kilométrage à vérifier/);
    expect(() => app.declarerEntretien(id, { type: 'vidange', date: '2027-01-01', km: '' })).toThrow(/futur/);
    // Juste après minuit, le téléphone a un jour d’avance sur l’horloge UTC : le lendemain est accepté.
    expect(() => app.declarerEntretien(id, { type: 'ct', date: '2026-11-14', km: '' })).toThrow(/futur/);
    expect(app.declarerEntretien(id, { type: 'ct', date: '2026-11-13', km: '' })).toBeTruthy();
    expect(() => app.declarerEntretien(id, { type: 'pneus-mesure', date: '2026-11-12', km: '', mm: '45' })).toThrow(/millimètres/);
    expect(() => app.declarerEntretien(id, { type: 'autre', date: '2026-11-12', km: '' })).toThrow(/inconnu/);
  });

  it('plaquettes changées à l’arrière : la mesure basse ne compte plus, un contrôle est rappelé plus tard', () => {
    app.declarerEntretien(id, { type: 'plaquettes', ou: 'arriere', date: '2026-11-12', km: '97000' });
    const l = ligne('plaquettes')!;
    expect(l.statut).toBe('ok');
    expect(l.quand).toMatch(/^Contrôle /); // reste la mesure de l’avant (6 mm) : simple rappel de contrôle
  });

  it('plaquettes mesurées sous 2 mm : à changer maintenant', () => {
    app.declarerEntretien(id, { type: 'plaquettes-mesure', ou: 'avant', mm: '1,5', date: '2026-11-12', km: '' });
    expect(ligne('plaquettes')).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
  });

  it('pneus : sous 1,6 mm à changer maintenant ; les 4 changés, plus rien à prévoir', () => {
    app.declarerEntretien(id, { type: 'pneus-mesure', ou: 'avant', mm: '1,4', date: '2026-11-12', km: '' });
    expect(ligne('pneus')).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
    expect(ligne('pneus')!.detail).toContain('Minimum légal : 1,6 mm');
    app.declarerEntretien(id, { type: 'pneus', ou: 'tous', date: '2026-11-12', km: '97000' });
    expect(ligne('pneus')).toMatchObject({ statut: 'ok', quand: 'Contrôle vers 117 000 km' });
  });

  it('contrôle technique déclaré : l’échéance repart pour 2 ans', () => {
    app.declarerEntretien(id, { type: 'ct', date: '2026-11-10', km: '' });
    expect(ligne('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 9 nov. 2028' }); // veille de l’anniversaire, comme pour un procès-verbal lu
    expect(ligne('ct')!.detail).toContain('10 nov. 2026');
  });
});
