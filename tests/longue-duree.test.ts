import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

const dossiers: string[] = [];
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));
function appli(h: { t: string }) {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-duree-'));
  dossiers.push(dossier);
  return new Application(dossier, () => new Date(h.t));
}
const propre = (s: string | null | undefined) => (s ?? '').replace(/[  ]/g, ' ');
const lignes = (app: Application, id: string) => app.tableauDeBord(id).essentiel!.lignes;
const ligne = (app: Application, id: string, cle: string) => { const l = lignes(app, id).find((x) => x.cle === cle)!; return { statut: l.statut, quand: propre(l.quand), restant: propre(l.restant) }; };

/** Trois ans d’usage : chaque vidange et chaque contrôle repartent du bon jour, année bissextile comprise ; l’écran et le calendrier disent la même date. */
describe('trois ans d’usage', () => {
  const h = { t: '2026-01-10T10:00:00Z' };
  const app = appli(h);
  const a = (app.creerVehicule({ marque: 'Dacia', modele: 'Duster', km: '62 000', miseEnCirculation: '15/03/2021' }) as { vehiculeId: string }).vehiculeId;

  it('mois après mois : jamais d’alerte au passé, et la vidange du calendrier tombe le même jour que celle de l’écran', () => {
    app.declarerEntretien(a, { type: 'vidange', date: '2025-07-10', km: '55 000' });
    app.declarerEntretien(a, { type: 'ct', date: '2025-03-01' });
    let km = 62_000;
    for (let m = 1; m <= 36; m++) {
      h.t = new Date(Date.UTC(2026, m, 10, 10)).toISOString();
      const jour = h.t.slice(0, 10);
      if (m % 3 === 0) { km += 3_900; expect(app.noter(`${km} km`, a).etat).toBe('applique'); }
      if (m % 12 === 6) app.declarerEntretien(a, { type: 'vidange', date: jour, km: String(km) });
      if (m === 14) app.declarerEntretien(a, { type: 'ct', date: '2027-02-20' });
      const t = app.tableauDeBord(a);
      for (const x of app.alertes()) expect(x.echeance >= jour, `${jour} : ${x.titre}`).toBe(true);
      // Entre deux vidanges faites à temps, la ligne n’est jamais « en retard ».
      expect(ligne(app, a, 'vidange').statut, jour).not.toBe('depasse');
      const vidange = t.echeances.find((e) => /^Vidange/.test(e.libelle));
      if (vidange && !vidange.estimee) expect(vidange.date.slice(8), `${jour} : vidange du calendrier le ${vidange.date}`).toBe('10');
    }
    // Vidange du 10 juillet 2027 : la suivante est le 10 juillet 2028 (année bissextile), pas la veille.
    expect(ligne(app, a, 'ct').quand).toBe('Jusqu’au 19 févr. 2029');
    expect(app.tableauDeBord(a).echeances.map((e) => e.date)).toContain('2029-07-10');
  });

  it('sauvegarde restaurée sur un autre téléphone en cours d’année : mêmes échéances, mêmes alertes', async () => {
    const autre = appli(h);
    await autre.restaurer(app.sauvegarde());
    expect(JSON.stringify(autre.tableauDeBord(a).essentiel)).toBe(JSON.stringify(app.tableauDeBord(a).essentiel));
    expect(JSON.stringify(autre.alertes())).toBe(JSON.stringify(app.alertes()));
    // La vie continue sur le nouveau téléphone, sans toucher l’ancien.
    autre.declarerEntretien(a, { type: 'pneus', date: '2029-01-05', ou: 'tous' });
    expect(ligne(autre, a, 'pneus').statut).toBe('ok');
    expect(ligne(app, a, 'pneus').statut).toBe('inconnu');
  });

  it('voiture vendue puis remplacée : ses rappels disparaissent, la nouvelle repart de zéro sans rien hériter', () => {
    const b = (app.creerVehicule({ marque: 'Renault', modele: 'Clio', km: '10 000' }) as { vehiculeId: string }).vehiculeId;
    expect(app.alertes().length).toBeGreaterThan(0);
    app.supprimerVehicule(a);
    expect(app.alertes()).toEqual([]);
    expect(app.agenda()).not.toContain('BEGIN:VEVENT');
    expect(() => app.declarerEntretien(a, { type: 'vidange', date: '2029-01-01' })).toThrow(/inconnu/i);
    expect(lignes(app, b).map((l) => l.statut)).toEqual(['inconnu', 'inconnu', 'inconnu', 'inconnu']);
  });
});

/** Le « jour » de l’appli est celui du téléphone : minuit passé en France, c’est demain, été comme hiver. */
describe('heure et fuseau du téléphone', () => {
  const TZ = process.env.TZ;
  afterEach(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

  it('minuit et demi à Paris : l’échéance d’hier est en retard, « aujourd’hui » est bien le jour local', () => {
    process.env.TZ = 'Europe/Paris';
    const h = { t: '2026-09-14T10:00:00Z' };
    const app = appli(h);
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio' }) as { vehiculeId: string }).vehiculeId;
    app.declarerEntretien(id, { type: 'ct-validite', date: '2026-09-14' });
    expect(ligne(app, id, 'ct')).toMatchObject({ statut: 'bientot', restant: 'aujourd’hui' });
    h.t = '2026-09-14T22:30:00Z'; // 0 h 30 le 15 à Paris (heure d’été)
    expect(ligne(app, id, 'ct')).toMatchObject({ statut: 'depasse', restant: 'en retard de 1 jour' });
    // Une vidange « aujourd’hui » porte la date du téléphone, et n’est pas refusée comme « dans le futur ».
    app.declarerEntretien(id, { type: 'vidange', date: '2026-09-15' });
    expect(ligne(app, id, 'vidange').restant).toBe('dans 12 mois');
  });

  it('nuit du changement d’heure : chaque jour ne dure qu’un jour', () => {
    process.env.TZ = 'Europe/Paris';
    const h = { t: '2026-10-24T21:59:00Z' }; // 23 h 59 le 24 (heure d’été)
    const app = appli(h);
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio' }) as { vehiculeId: string }).vehiculeId;
    app.declarerEntretien(id, { type: 'ct-validite', date: '2026-10-26' });
    expect(ligne(app, id, 'ct').restant).toBe('dans 2 jours');
    h.t = '2026-10-24T22:01:00Z'; // 0 h 01 le 25
    expect(ligne(app, id, 'ct').restant).toBe('dans 1 jour');
    h.t = '2026-10-25T22:59:00Z'; // 23 h 59 le 25 (heure d’hiver : la journée a duré 25 heures)
    expect(ligne(app, id, 'ct').restant).toBe('dans 1 jour');
    h.t = '2026-10-25T23:01:00Z'; // 0 h 01 le 26
    expect(ligne(app, id, 'ct').restant).toBe('aujourd’hui');
  });

  it('voyage dans un autre fuseau : les échéances restent des jours de calendrier, aucune ne change de date', () => {
    process.env.TZ = 'Europe/Paris';
    const h = { t: '2026-06-01T10:00:00Z' };
    const app = appli(h);
    const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio' }) as { vehiculeId: string }).vehiculeId;
    app.declarerEntretien(id, { type: 'vidange', date: '2026-06-01' });
    app.declarerEntretien(id, { type: 'ct', date: '2026-05-20' });
    const avant = app.tableauDeBord(id).echeances.map((e) => e.date);
    process.env.TZ = 'America/Los_Angeles';
    expect(app.tableauDeBord(id).echeances.map((e) => e.date)).toEqual(avant);
    process.env.TZ = 'Pacific/Auckland';
    expect(app.tableauDeBord(id).echeances.map((e) => e.date)).toEqual(avant);
  });
});
