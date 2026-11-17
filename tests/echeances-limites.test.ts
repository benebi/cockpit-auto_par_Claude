import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/** Ce que dit l’appli quand une échéance approche, tombe aujourd’hui ou est dépassée : ni faux, ni flou, ni rassurant à tort. */
describe('échéances : bientôt, aujourd’hui, dépassé, puis « c’est fait »', () => {
  const dossiers: string[] = [];
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const J = '2026-11-15';
  function voiture(creer: Record<string, unknown> = {}, jour = J) {
    const horloge = { jour };
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-echeances-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date(`${horloge.jour}T10:00:00Z`));
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio', ...creer }) as { vehiculeId: string }).vehiculeId;
    const propre = (s: string | null) => (s ?? '').replace(/[  ]/g, ' ');
    const ligne = (cle: string) => {
      const l = app.tableauDeBord(id).essentiel!.lignes.find((x) => x.cle === cle)!;
      return { statut: l.statut, quand: propre(l.quand), restant: propre(l.restant), detail: propre(l.detail) };
    };
    const actions = () => { const t = app.tableauDeBord(id); return [t.prioritaire, ...t.suivantes, ...t.autres].filter((a) => !!a); };
    return { app, id, horloge, ligne, actions, fait: (corps: Record<string, unknown>) => app.declarerEntretien(id, corps) };
  }

  it('vidange au kilomètre près : « maintenant », jamais « dans 0 km »', () => {
    const v = voiture({ km: '95 000' });
    v.fait({ type: 'vidange', date: '2026-03-01', km: '80 000' });
    expect(v.ligne('vidange')).toMatchObject({ statut: 'bientot', quand: 'Vers 95 000 km ou mars 2027', restant: 'maintenant' });
    // Le premier du mois s’écrit « 1er ».
    expect(v.ligne('vidange').detail).toContain('le 1er mars 2026 à 80 000 km');
  });

  it('vidange : bientôt à 1 000 km, dépassée 2 000 km plus loin, à jour après « c’est fait »', () => {
    const proche = voiture({ km: '94 000' });
    proche.fait({ type: 'vidange', date: '2026-03-01', km: '80 000' });
    expect(proche.ligne('vidange')).toMatchObject({ statut: 'bientot', restant: 'dans 1 000 km' });
    const tard = voiture({ km: '97 000' });
    tard.fait({ type: 'vidange', date: '2026-03-01', km: '80 000' });
    expect(tard.ligne('vidange')).toMatchObject({ statut: 'depasse', quand: 'À faire maintenant', restant: 'en retard de 2 000 km' });
    tard.fait({ type: 'vidange', date: J, km: '97 000' });
    expect(tard.ligne('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 112 000 km' });
  });

  it('vidange sans aucun compteur : la date seule suffit, y compris le jour anniversaire et après le nouvel an', () => {
    const v = voiture();
    v.fait({ type: 'vidange', date: '2025-11-15' });
    expect(v.ligne('vidange')).toMatchObject({ statut: 'bientot', quand: 'En novembre 2026', restant: "aujourd’hui" });
    v.horloge.jour = '2026-11-16';
    expect(v.ligne('vidange')).toMatchObject({ statut: 'depasse', restant: 'en retard de 1 jour' });
    const hiver = voiture({}, '2026-12-20');
    hiver.fait({ type: 'vidange', date: '2026-12-20' });
    hiver.horloge.jour = '2027-01-02';
    expect(hiver.ligne('vidange')).toMatchObject({ statut: 'ok', quand: 'En décembre 2027', restant: 'dans 12 mois' });
  });

  it('contrôle technique : voiture de moins de 4 ans calculée, la veille, le jour même et le lendemain de la date limite', () => {
    expect(voiture({ miseEnCirculation: '10/03/2024' }).ligne('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 9 mars 2028' });
    expect(voiture({ miseEnCirculation: '05/12/2022' }).ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Jusqu’au 4 déc. 2026', restant: 'dans 19 jours' });
    // Quatre ans passés sans procès-verbal connu : une question, pas une date inventée ni une alarme.
    const quatreAns = voiture({ miseEnCirculation: '14/11/2022' });
    expect(quatreAns.ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Dû au plus tard le 13 nov. 2026', restant: 'déjà passé ?' });
    expect(quatreAns.ligne('ct').detail).toMatch(/S’il est fait, indiquez jusqu’à quand il est valable.*sinon, passez-le sans attendre\./);
    // Voiture plus ancienne : le premier contrôle est loin derrière, on pose seulement la question.
    expect(voiture({ miseEnCirculation: '10/03/2015' }).ligne('ct')).toMatchObject({ statut: 'inconnu', quand: 'À renseigner', restant: '' });
    const v = voiture({ miseEnCirculation: '10/03/2015' }, '2026-12-20');
    v.fait({ type: 'ct-validite', date: '2027-01-05' });
    expect(v.ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Jusqu’au 5 janv. 2027', restant: 'dans 16 jours' });
    v.horloge.jour = '2027-01-05';
    expect(v.ligne('ct')).toMatchObject({ statut: 'bientot', restant: "aujourd’hui" });
    v.horloge.jour = '2027-01-06';
    expect(v.ligne('ct')).toMatchObject({ statut: 'depasse', quand: 'À refaire maintenant', restant: 'en retard de 1 jour' });
    v.fait({ type: 'ct', date: '2027-01-06' });
    expect(v.ligne('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 5 janv. 2029' });
  });

  it('plaquettes mesurées juste au-dessus du repère : un contrôle au prochain passage, pas deux ans de tranquillité', () => {
    const v = voiture();
    v.fait({ type: 'plaquettes-mesure', ou: 'avant', mm: '3,5' });
    // Quarante-quatrième essai : mesurées aujourd'hui, elles sont à remesurer dans deux mois (pas « faites mesurer » juste après une mesure).
    expect(v.ligne('plaquettes')).toMatchObject({ statut: 'bientot', quand: 'À remesurer en janvier 2027' });
    expect(v.ligne('plaquettes').detail).toMatch(/^3,5 mm à l’avant, mesuré le 15 nov\. 2026 : proche du repère de 3 mm/);
    // À 3 mm pile, le repère est atteint : c’est « à changer », comme le disent les guides d’entretien.
    const pile = voiture();
    pile.fait({ type: 'plaquettes-mesure', ou: 'avant', mm: '3' });
    expect(pile.ligne('plaquettes')).toMatchObject({ statut: 'bientot', quand: 'À changer' });
    expect(pile.ligne('plaquettes').detail).toContain('Repère : à changer à 3 mm ou moins.');
    const quatre = voiture();
    quatre.fait({ type: 'plaquettes-mesure', ou: 'avant', mm: '4' });
    expect(quatre.ligne('plaquettes')).toMatchObject({ statut: 'ok' });
    const large = voiture();
    large.fait({ type: 'plaquettes-mesure', ou: 'avant', mm: '6' });
    expect(large.ligne('plaquettes')).toMatchObject({ statut: 'ok', quand: 'Contrôle en novembre 2028' });
    const usees = voiture();
    usees.fait({ type: 'plaquettes-mesure', ou: 'avant', mm: '1,5' });
    expect(usees.ligne('plaquettes')).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
    usees.fait({ type: 'plaquettes', ou: 'avant', date: J });
    expect(usees.ligne('plaquettes')).toMatchObject({ statut: 'ok' });
  });

  it('pneus sous le minimum légal : dit une fois pour les quatre, puis réglé par « changés »', () => {
    const v = voiture();
    v.fait({ type: 'pneus-mesure', mm: '1,5', date: '2026-11-01' });
    expect(v.ligne('pneus')).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
    const alerte = v.actions().find((a) => a.id === 'pneus-minimum')!;
    expect(alerte.titre).toBe('Les 4 pneus sous le minimum légal');
    expect(alerte.pourquoi.replace(/[  ]/g, ' ')).toMatch(/^Votre mesure : 1,5 mm \(01\/11\/2026\)\. Le minimum est de 1,6 mm\./);
    v.fait({ type: 'pneus', date: J });
    expect(v.ligne('pneus')).toMatchObject({ statut: 'ok', quand: 'Contrôle en novembre 2027' });
    expect(v.actions().some((a) => a.id === 'pneus-minimum')).toBe(false);
    const avant = voiture();
    avant.fait({ type: 'pneus-mesure', ou: 'avant', mm: '1,2' });
    expect(avant.actions().find((a) => a.id === 'pneus-minimum')!.titre).toBe('Pneus avant sous le minimum légal');
  });

  it('alertes : contre-visite à 2 semaines, 1 semaine et la veille ; papiers et paiements à 30 jours, 7 jours et la veille ; contrôle et entretien à 4 puis 2 semaines', async () => {
    const { alertesEcheances, avancesPour } = await import('../src/core/alertes.js');
    expect(avancesPour('Prochain contrôle technique')).toEqual([28, 14]);
    expect(avancesPour('Contrôle pollution complémentaire (à partir du 01/08/2026)')).toEqual([28, 14]);
    expect(avancesPour('Contre-visite')).toEqual([14, 7, 1]);
    expect(avancesPour("Fin de l'attestation d'assurance")).toEqual([30, 7, 1]);
    expect(avancesPour('Amende minorée (90 €)')).toEqual([30, 7, 1]);
    expect(avancesPour('Stationnement (35 €)')).toEqual([30, 7, 1]);
    expect(avancesPour('Vidange (conseil habituel)')).toEqual([28, 14]);
    expect(avancesPour('Note : rendez-vous : garage')).toEqual([28, 14]);
    const assurance = alertesEcheances('v', 'RENAULT CLIO', [{ libelle: "Fin de l'attestation d'assurance", date: '2027-03-31' }], '2027-01-01');
    expect(assurance.map((a) => [a.date, a.texte])).toEqual([
      ['2027-03-01', "Fin de l'attestation d'assurance : dans 30 jours"],
      ['2027-03-24', "Fin de l'attestation d'assurance : dans 7 jours"],
      ['2027-03-30', "Fin de l'attestation d'assurance : demain"],
    ]);
    // Avances imposées : elles l'emportent sur le rythme propre à l'échéance.
    expect(alertesEcheances('v', 'RENAULT CLIO', [{ libelle: 'Contre-visite', date: '2027-03-31' }], undefined, [28, 14]).map((a) => a.joursAvant)).toEqual([28, 14]);
  });

  it('alertes : quatre puis deux semaines avant chaque échéance, prêtes pour le calendrier comme pour une notification du téléphone', () => {
    const v = voiture({ miseEnCirculation: '10/03/2015' });
    v.fait({ type: 'ct-validite', date: '2027-01-01' });
    const ct = v.app.alertes(v.id).filter((a) => a.echeance === '2027-01-01');
    expect(ct.map((a) => [a.date, a.joursAvant])).toEqual([['2026-12-04', 28], ['2026-12-18', 14]]);
    expect(ct[0]!.titre).toBe('Prochain contrôle technique · RENAULT CLIO · en janvier 2027');
    expect(ct[0]!.texte).toBe('Prochain contrôle technique : dans 4 semaines');
    expect(new Set(v.app.alertes(v.id).map((a) => a.id)).size).toBe(v.app.alertes(v.id).length);
    // Le calendrier porte les mêmes alertes et le même titre ; elles sonnent à 9 h, et les lignes longues sont repliées.
    const deplie = (ics: string) => ics.replace(/\r\n /g, '');
    expect(deplie(v.app.agenda(v.id))).toContain('SUMMARY:Prochain contrôle technique · RENAULT CLIO · en janvier 2027');
    expect(v.app.agenda(v.id)).toMatch(/TRIGGER:-P27DT15H[\s\S]*TRIGGER:-P13DT15H/);
    expect(v.app.agenda(v.id).split('\r\n').every((l) => Buffer.byteLength(l, 'utf8') <= 75)).toBe(true);
    // Une alerte dont le jour est passé n’est plus à programmer.
    v.horloge.jour = '2026-12-10';
    expect(v.app.alertes(v.id).filter((a) => a.echeance === '2027-01-01').map((a) => a.joursAvant)).toEqual([14]);
    // Moins de deux semaines avant : il reste une alerte, la veille, au lieu d’aucune.
    v.horloge.jour = '2026-12-25';
    const derniere = v.app.alertes(v.id).filter((a) => a.echeance === '2027-01-01');
    // La veille, puis le jour même : ajoutée la veille après l'heure de l'alerte, l'échéance sonne quand même le jour venu.
    expect(derniere.map((a) => [a.date, a.texte])).toEqual([['2026-12-31', 'Prochain contrôle technique : demain'], ['2027-01-01', 'Prochain contrôle technique : aujourd’hui']]);
    expect(v.app.agenda(v.id)).toContain('TRIGGER:-P0DT15H');
    expect(v.app.agenda(v.id)).not.toContain('TRIGGER:-P13DT15H');
    // Le jour même, puis une fois dépassée : plus d’alerte à programmer, et aucune alarme « dans N semaines » dans le calendrier.
    v.horloge.jour = '2027-01-01';
    expect(v.app.alertes(v.id).filter((a) => a.echeance === '2027-01-01').map((a) => [a.date, a.texte])).toEqual([['2027-01-01', "Prochain contrôle technique : aujourd’hui"]]);
    v.horloge.jour = '2027-01-10';
    // Indiquée au 1er (la vignette ne donne que le mois) : janvier est « ce mois-ci », comme à l'écran et au calendrier.
    expect(v.app.alertes(v.id).filter((a) => a.echeance === '2027-01-01').map((a) => [a.date, a.texte])).toEqual([['2027-01-10', 'Prochain contrôle technique : à faire ce mois-ci']]);
    v.horloge.jour = '2027-02-10';
    // Dépassée : des relances sobres (7 jours après la fin du mois, puis tous les 30 jours), les trois prochaines ; celle du 7e jour est passée.
    expect(v.app.alertes(v.id).filter((a) => a.echeance === '2027-01-01').map((a) => a.date)).toEqual(['2027-03-09', '2027-04-08', '2027-05-08']);
    v.horloge.jour = '2027-01-10';
    // Une validité dite au mois (« 01/2027 ») reste « à faire ce mois-ci » jusqu'à la fin du mois, puis n'a plus d'alarme.
    expect(v.app.agenda(v.id).replace(/\r\n /g, '')).toContain('à faire ce mois-ci');
    // Le mois passé, le contrôle technique en retard reste au calendrier : une seule alarme, demain matin, sans « dans N semaines ».
    v.horloge.jour = '2027-02-10';
    const retard = deplie(v.app.agenda(v.id));
    expect(retard).toContain('DTSTART;VALUE=DATE:20270211');
    expect(retard).toContain('Prochain contrôle technique : en retard\\, à faire dès que possible');
    expect(retard.match(/BEGIN:VALARM/g)).toHaveLength(1);
  });

  it('titre du calendrier : « avant le » pour une obligation, « jusqu’au » pour une validité, « le » pour une fin ou une note', async () => {
    const { titreEcheance } = await import('../src/core/alertes.js');
    expect(titreEcheance({ libelle: "Fin de l’attestation d’assurance", date: '2026-12-31' }, 'CLIO')).toBe("Fin de l’attestation d’assurance · CLIO · le 31 décembre 2026");
    expect(titreEcheance({ libelle: 'Validité du contrôle technique', date: '2027-03-01' }, 'CLIO')).toBe('Validité du contrôle technique · CLIO · jusqu’au 1er mars 2027');
    expect(titreEcheance({ libelle: 'Note : rendez-vous garage', date: '2027-03-02' }, 'CLIO')).toBe('Note : rendez-vous garage · CLIO · le 2 mars 2027');
    expect(titreEcheance({ libelle: 'Contrôle pollution complémentaire (à partir du 01/02/2027)', date: '2027-02-01' }, 'CLIO')).toBe('Contrôle pollution complémentaire (à partir du 01/02/2027) · CLIO');
    expect(titreEcheance({ libelle: 'Vidange (conseil habituel)', date: '2027-10-01' }, 'CLIO')).toBe('Vidange · CLIO · avant le 1er octobre 2027');
  });

  it('retour après 3 mois, 6 mois et 1 an : compteur vieilli, échéances passées, deux voitures', () => {
    const v = voiture({ marque: 'Peugeot', modele: '208', km: '40 000', miseEnCirculation: '10/02/2023' });
    v.fait({ type: 'vidange', date: '2026-10-01', km: '39 000' });
    const autre = (v.app.creerVehicule({ marque: 'Renault', modele: 'Clio', miseEnCirculation: '10/03/2015' }) as { vehiculeId: string }).vehiculeId;
    v.app.declarerEntretien(autre, { type: 'ct-validite', date: '2027-03-10' });
    expect(v.ligne('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 9 févr. 2027' });

    // Trois mois plus tard : le premier contrôle de la 208 est passé de six jours. La date reste dite, avec la question.
    v.horloge.jour = '2027-02-15';
    expect(v.ligne('ct')).toMatchObject({ statut: 'bientot', quand: 'Dû au plus tard le 9 févr. 2027', restant: 'déjà passé ?' });
    expect(v.ligne('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 54 000 km ou octobre 2027' });
    // Le compteur a 92 jours : il est redemandé, et la valeur estimée n’est que proposée, jamais enregistrée.
    const km = v.actions().find((a) => a.id === 'kilometrage')!;
    expect(km.pourquoi.replace(/[\u202f\u00a0]/g, ' ')).toMatch(/Dernier relevé : 40 000 km il y a 92 jours \(estimation actuelle ≈ 42 0\d\d km, non enregistrée\)/);
    expect(v.app.tableauDeBord(v.id).essentiel).toMatchObject({ kmSur: false });
    expect(v.app.tableauDeBord(v.id).kilometrage.dernier!.km).toBe(40000);
    // Les rappels : le premier contrôle de la 208, peut-être en retard, d'abord ; puis la Clio, son contrôle est dans 23 jours.
    expect(v.app.rappels().map((r) => [r.vehicule.split(' ')[0], r.libelle, r.joursRestants]).slice(0, 2)).toEqual([['PEUGEOT', 'Premier contrôle technique : fait ? sinon, à passer', 0], ['RENAULT', expect.anything(), 23]]);

    // Six mois : le contrôle de la Clio est dépassé, celui de la 208 attend toujours une réponse.
    v.horloge.jour = '2027-05-15';
    const clio = () => v.app.tableauDeBord(autre).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    expect(clio()).toMatchObject({ statut: 'depasse', quand: 'À refaire maintenant', restant: 'en retard de 2 mois' });
    expect(v.ligne('ct')).toMatchObject({ quand: 'Dû au plus tard le 9 févr. 2027' });

    // Un an : la vidange de la 208 est dépassée à la date (le compteur estimé n’y est pas encore), et dite sans faute de français.
    v.horloge.jour = '2027-11-15';
    expect(v.ligne('vidange')).toMatchObject({ statut: 'depasse', quand: 'À faire maintenant', restant: 'en retard de 45 jours' });
    expect(v.actions().find((a) => a.id === 'entretien-vidange')!.pourquoi).toContain('il y a 13 mois : au-delà du repère général');
    // Le contrôle déclaré passé remet la 208 d’aplomb pour deux ans.
    v.fait({ type: 'ct', date: '2027-11-10' });
    expect(v.ligne('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 9 nov. 2029' });
  });
});
