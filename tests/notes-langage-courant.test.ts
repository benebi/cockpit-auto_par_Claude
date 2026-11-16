import { describe, expect, it } from 'vitest';
import { lirePhrasesEntretien } from '../src/core/phraseEntretien.js';

/** Jeudi 12 novembre 2026. */
const J = '2026-11-12';
const lire = (t: string) => lirePhrasesEntretien(t, J);
/** Résumé lisible : « vidange@2026-11-11 », « plaquettes/avant@2026-11-03#95000 », « ~ » devant une date approximative. */
const resume = (t: string) => {
  const r = lire(t);
  if (!r) return null;
  return `${r.doute ? '? ' : ''}${r.entretiens.map((e) => `${e.type}${e.ou !== 'tous' ? `/${e.ou}` : ''}@${e.approx ? '~' : ''}${e.date ?? 'sans-date'}${e.km ? `#${e.km}` : ''}`).join(' + ')}`;
};

describe('notes en langage courant : ce qui est dit sans ambiguïté est appliqué', () => {
  it.each([
    // Vidange : tournures, fautes, abréviations.
    ['vidange faite hier', 'vidange@2026-11-11'],
    ['Vidange faite hier.', 'vidange@2026-11-11'],
    ['VIDANGE FAITE HIER', 'vidange@2026-11-11'],
    ['vidange fait hier', 'vidange@2026-11-11'],
    ['vidange fais hier', 'vidange@2026-11-11'],
    ['videnge faite hier', 'vidange@2026-11-11'],
    ['vidnage faite avant hier', 'vidange@2026-11-10'],
    ['vidange effectuée ce matin', 'vidange@2026-11-12'],
    ['vidange réalisée aujourd’hui à 95 900 km', 'vidange@2026-11-12#95900'],
    ['j’ai fait la vidange hier', 'vidange@2026-11-11'],
    ['jai fait la vidange hier', 'vidange@2026-11-11'],
    ['on a fait la vidange lundi', 'vidange@2026-11-09'],
    ['vidange faite lundi dernier', 'vidange@2026-11-09'],
    ['vidange faite jeudi', 'vidange@2026-11-05'],
    ['vidange faite samedi à 95000 km', 'vidange@2026-11-07#95000'],
    ['vidange faite le 3 novembre', 'vidange@2026-11-03'],
    ['vidange faite le 3 nov 2026', 'vidange@2026-11-03'],
    ['vidange faite fin sept', '? vidange@~2026-09-30'],
    ['vidange faite le 03/11', 'vidange@2026-11-03'],
    ['vidange faite le 3/11/26', 'vidange@2026-11-03'],
    ['vidange faite le 03.11.2026', 'vidange@2026-11-03'],
    ['vidange faite le 1er octobre 2026 à 94 000 kms', 'vidange@2026-10-01#94000'],
    ['vidange faite il y a 15 jours', 'vidange@2026-10-28'],
    ['vidange faite il y a quinze jours', 'vidange@2026-10-28'],
    ['vidange faite y a 2 mois', '? vidange@~2026-09-12'],
    ['vidange faite ya une semaine', 'vidange@2026-11-05'],
    ['vidange faite il y a six mois', '? vidange@~2026-05-12'],
    ['vidange faite il y a 1 an', '? vidange@~2025-11-12'],
    ['vidange faite hier à 95k', 'vidange@2026-11-11#95000'],
    ['vidange faite hier à 95 000', 'vidange@2026-11-11#95000'],
    ['vidange faite hier, 95 000 km', 'vidange@2026-11-11#95000'],
    ['vidange faite hier 95000km', 'vidange@2026-11-11#95000'],
    ['vidange ok hier', 'vidange@2026-11-11'],
    ['huile moteur changée hier', 'vidange@2026-11-11'],
    ['changement d’huile fait hier', 'vidange@2026-11-11'],
    // Contrôle technique.
    ['ct passé hier', 'ct@2026-11-11'],
    ['CT ok le 02/11/2026', 'ct@2026-11-02'],
    ['c.t. passé le 2 novembre', 'ct@2026-11-02'],
    ['contrôle technique passé mardi', 'ct@2026-11-10'],
    ['controle tecnique ok hier', 'ct@2026-11-11'],
    ['contrôle tech fait hier', 'ct@2026-11-11'],
    ['ct validé hier sans contre-visite', 'ct@2026-11-11'],
    ['ct passé hier, pas de contre visite', 'ct@2026-11-11'],
    ['ct favorable il y a 3 jours', 'ct@2026-11-09'],
    ['ct ok jusqu’au 12 mars 2027', 'ct-validite@2027-03-12'],
    ['ct ok jusqu au 12/03/2027', 'ct-validite@2027-03-12'],
    ['contrôle technique valable jusqu’au 12 mars', 'ct-validite@2027-03-12'],
    ['prochain ct avant le 12/03/2028', 'ct-validite@2028-03-12'],
    ['ct à refaire avant le 5 décembre', 'ct-validite@2026-12-05'],
    ['ct à refaire au plus tard le 5 décembre', 'ct-validite@2026-12-05'],
    ['date limite ct 12/03/2027', 'ct-validite@2027-03-12'],
    // Plaquettes.
    ['plaquettes changées hier', 'plaquettes@2026-11-11'],
    ['plaquette changée hier', 'plaquettes@2026-11-11'],
    ['plaquetes changé hier', 'plaquettes@2026-11-11'],
    ['plaquettes changer hier', 'plaquettes@2026-11-11'],
    ['plaquettes av changées hier', 'plaquettes/avant@2026-11-11'],
    ['plaquettes AR remplacées le 3 novembre à 95 000 km', 'plaquettes/arriere@2026-11-03#95000'],
    ['plaquettes avant et arrière changées hier', 'plaquettes@2026-11-11'],
    ['plaquettes de frein avant neuves depuis hier', 'plaquettes/avant@2026-11-11'],
    ['j’ai changé les plaquettes avant avant-hier', 'plaquettes/avant@2026-11-10'],
    ['plaquettes faites hier', 'plaquettes@2026-11-11'],
    // Pneus.
    ['pneus changés hier', 'pneus@2026-11-11'],
    ['pneux changés hier', 'pneus@2026-11-11'],
    ['4 pneus neufs aujourd’hui', 'pneus@2026-11-12'],
    ['2 pneus avant neufs le 3/11', 'pneus/avant@2026-11-03'],
    ['pneus arr remplacés il y a 2 mois', '? pneus/arriere@~2026-09-12'],
    ['pneus changés hier à 82 000', 'pneus@2026-11-11#82000'],
    ['pneus changés le 3 novembre à 82 000 km', 'pneus@2026-11-03#82000'],
    ['pneu avant changé hier', '? pneus/avant@2026-11-11'],
    ['pneumatiques remplacés hier', 'pneus@2026-11-11'],
    // Deux informations dans une phrase.
    ['vidange faite et plaquettes changées hier', 'vidange@2026-11-11 + plaquettes@2026-11-11'],
    ['vidange et ct faits hier', 'vidange@2026-11-11 + ct@2026-11-11'],
    ['vidange faite hier à 95 000 km et pneus avant changés', 'vidange@2026-11-11#95000 + pneus/avant@2026-11-11#95000'],
    ['hier : vidange faite, plaquettes avant changées', 'vidange@2026-11-11 + plaquettes/avant@2026-11-11'],
    ['vidange faite le 3 novembre, ct passé le 5 novembre', 'vidange@2026-11-03 + ct@2026-11-05'],
    ['j’ai fait la vidange et changé les plaquettes arrière lundi', 'vidange@2026-11-09 + plaquettes/arriere@2026-11-09'],
    ['pneus et plaquettes changés hier', 'pneus@2026-11-11 + plaquettes@2026-11-11'],
    ['vidange faite hier + ct ok', 'vidange@2026-11-11 + ct@2026-11-11'],
  ])('« %s »', (phrase, attendu) => {
    expect(resume(phrase)).toBe(attendu);
  });
});

describe('notes en langage courant : au moindre flou, une question et rien d’appliqué', () => {
  it.each([
    ['vidange faite', '? vidange@sans-date'],
    ['ct ok', '? ct@sans-date'],
    ['pneus neufs', '? pneus@sans-date'],
    ['vidange faite la semaine dernière', '? vidange@~2026-11-05'],
    ['vidange faite le mois dernier', '? vidange@~2026-10-12'],
    ['ct passé l’an dernier', '? ct@~2025-11-12'],
    ['vidange faite en mars', '? vidange@~2026-03-15'],
    ['vidange faite en décembre', '? vidange@~2025-12-15'],
    ['vidange faite début octobre', '? vidange@~2026-10-01'],
    ['plaquettes changées fin septembre', '? plaquettes@~2026-09-30'],
    ['pneus changés mi-octobre', '? pneus@~2026-10-15'],
    ['vidange faite en juin 2025', '? vidange@~2025-06-15'],
    ['vidange faite il y a environ 2 mois', '? vidange@~2026-09-12'],
    ['vidange hier', '? vidange@2026-11-11'],
    ['vidange le 3 novembre à 95 000 km', '? vidange@2026-11-03#95000'],
    ['ct hier', '? ct@2026-11-11'],
    ['révision faite hier', '? vidange@2026-11-11'],
    ['révision faite hier à 95 000 km', '? vidange@2026-11-11#95000'],
    ['entretien fait lundi', '? vidange@2026-11-09'],
    ['freins changés hier', '? plaquettes@2026-11-11'],
    ['freins avant refaits hier', '? plaquettes/avant@2026-11-11'],
    ['ct ok jusqu’en mars', '? ct-validite@~2027-03-01'],
    ['ct valable jusqu’en mars 2028', '? ct-validite@~2028-03-01'],
    ['prochain ct en juin 2027', '? ct-validite@~2027-06-01'],
  ])('« %s »', (phrase, attendu) => {
    expect(resume(phrase)).toBe(attendu);
  });
});

describe('notes en langage courant : ce qui n’est pas un « c’est fait » reste une note', () => {
  it.each([
    'vidange', 'vidange à faire', 'vidange à prévoir', 'penser à la vidange', 'vidange faite ?', 'vidange pas faite', 'vidange pas encore faite', 'jamais fait la vidange',
    'faut faire la vidange', 'il faudra changer les plaquettes', 'je vais faire la vidange', 'je dois faire la vidange samedi', 'vidange prévue le 20 novembre', 'vidange demain',
    'vidange dans 2000 km', 'prochaine vidange à 110 000 km', 'rdv vidange lundi', 'rendez-vous ct le 20 novembre', 'devis vidange 120 €', 'vidange 89 €', 'vidange faite pour 89 euros hier',
    'vidange peut-être faite en mars', 'je crois que la vidange a été faite', 'rappel vidange',
    'ct refusé hier', 'ct défavorable hier', 'contre-visite passée hier', 'ct à passer avant mars', 'ct bientôt', 'ct', 'ct dans 2 mois',
    'ct ok jusqu’au 12 mars 2020', 'ct ok jusqu’au 31/02/2027', 'ct valable ?',
    'plaquettes à changer', 'plaquettes à changer hier', 'plaquettes usées', 'plaquettes avant 6 mm', 'plaquettes 3 mm hier', 'plaquettes', 'plaquettes hier', 'bruit de plaquettes hier',
    'plaquettes changer', 'faut changer les plaquettes', 'voyant plaquettes allumé',
    'pneus', 'pneus hier', 'pneus hiver montés le 02/11/2026', 'pneus été neufs hier', 'pneus usés', 'pneus à 2,3 bar', 'pneus à 4 mm', 'permutation des pneus faite hier', 'devis pneus neufs 420 €',
    'disques et plaquettes changés hier', 'courroie changée hier', 'batterie neuve hier', 'filtre à air changé hier', 'vidange et filtres faits hier', 'liquide de frein fait hier',
    'vidange faite le 31/02/2026', 'vidange faite le 25/12/2026', 'vidange faite le 3 novembre, ct passé demain', 'vidange faite le 3 novembre et plaquettes changées le 5 novembre, pneus neufs',
    '91 200 km', 'plein 42 L 76,50 € à 88 500 km', 'bruit à l’avant en freinant', 'acheté le 3 mars', 'entretien', 'révision', 'révision à faire', 'freins', 'freins qui couinent',
    'tel garage 06.12.20.45.78', 'assurance payée hier', 'lavage fait hier', 'j’ai fait le plein hier', 'vidange faite et vidange faite hier',
  ])('« %s »', (phrase) => {
    expect(resume(phrase)).toBeNull();
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach } from 'vitest';
import { Application } from '../src/serveur/application.js';

describe('notes en langage courant : ce que l’application en fait', () => {
  const dossiers: string[] = [];
  let app: Application;
  let v: string;
  beforeEach(() => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-notes-'));
    dossiers.push(dossier);
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    v = app.creerVehicule({ marque: 'Renault', modele: 'Clio', km: '96 000' }).vehiculeId;
  });
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const ligne = (cle: string) => app.tableauDeBord(v).essentiel!.lignes.find((l) => l.cle === cle)!;

  it('deux informations sûres : les deux rappels sont mis à jour, et tout s’annule', () => {
    const r = app.noter('vidange faite hier à 95 900 km et plaquettes av changées', v);
    expect(r).toMatchObject({ etat: 'applique', nbAppliques: 2 });
    expect(r.lots).toHaveLength(2);
    expect(r.proposition).toBeUndefined();
    expect(r.explication).toMatch(/Vidange : c’est noté au 11\/11\/2026\..*Plaquettes de frein : c’est noté au 11\/11\/2026\./);
    expect(ligne('vidange').statut).toBe('ok');
    expect(ligne('plaquettes').statut).not.toBe('inconnu');
    for (const l of r.lots!) app.cockpit.annulerLot(l);
    expect(ligne('vidange').statut).toBe('inconnu');
    expect(ligne('plaquettes').statut).toBe('inconnu');
  });

  it('la date limite du contrôle technique dite dans une note devient l’échéance, telle quelle', () => {
    const r = app.noter('ct ok jusqu’au 12 mars 2027', v);
    expect(r).toMatchObject({ etat: 'applique', nbAppliques: 1 });
    expect(r.explication).toContain('valable jusqu’au 12/03/2027');
    expect(ligne('ct').quand).toMatch(/12 mars 2027/);
  });

  it('au moindre flou, la note est gardée, rien n’est appliqué, et la question tient en une ligne', () => {
    for (const [phrase, question, corps] of [
      ['vidange faite la semaine dernière', 'vidange faite vers le 05/11/2026 ?', { type: 'vidange', date: '2026-11-05' }],
      ['vidange faite', 'vidange faite aujourd’hui ?', { type: 'vidange', date: '2026-11-12' }],
      ['révision faite hier à 95 900 km', 'vidange faite le 11/11/2026 à 95 900 km ?', { type: 'vidange', date: '2026-11-11', km: '95900' }],
      ['freins avant changés hier', 'plaquettes avant changées le 11/11/2026 ?', { type: 'plaquettes', ou: 'avant' }],
      ['ct ok jusqu’en mars', 'contrôle technique à refaire au plus tard le 01/03/2027 ?', { type: 'ct-validite', date: '2027-03-01' }],
    ] as const) {
      const r = app.noter(phrase, v);
      expect(r.etat, phrase).toBe('applique');
      expect(r.lots, phrase).toBeUndefined();
      expect(r.explication.replace(/[\u202f\u00a0]/g, ' '), phrase).toContain(`Ajouté à vos notes. Mettre à jour vos rappels : ${question}`);
      expect(r.proposition!.entretiens, phrase).toMatchObject([corps]);
      expect(app.tableauDeBord(v).essentiel!.lignes.every((l) => l.statut === 'inconnu'), phrase).toBe(true);
      // Le « oui » applique exactement ce qui a été proposé.
      const lot = app.declarerEntretien(v, r.proposition!.entretiens[0]!);
      expect(ligne(corps.type === 'ct-validite' ? 'ct' : corps.type).statut, phrase).not.toBe('inconnu');
      app.cockpit.annulerLot(lot);
    }
  });

  it('un kilométrage qui contredit le compteur fait tout refuser : aucun des deux rappels n’est gardé', () => {
    expect(() => app.noter('vidange faite hier et pneus changés hier à 120 000 km', v)).toThrow(/Kilométrage à vérifier/);
    expect(app.tableauDeBord(v).essentiel!.lignes.every((l) => l.statut === 'inconnu')).toBe(true);
  });

  it('voiture électrique : « vidange faite hier » reste une note ; sans voiture désignée parmi plusieurs, rien n’est appliqué', () => {
    const tesla = app.creerVehicule({ marque: 'Tesla', modele: 'Model 3', energie: 'EL' }).vehiculeId;
    expect(app.noter('vidange faite hier', tesla).lots).toBeUndefined();
    expect(app.noter('vidange et ct faits hier', tesla).lots).toBeUndefined();
    const r = app.noter('vidange faite hier');
    expect(r.lots).toBeUndefined();
    expect(ligne('vidange').statut).toBe('inconnu');
  });
});
