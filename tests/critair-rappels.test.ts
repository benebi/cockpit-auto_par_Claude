import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { vueCritair } from '../src/core/critair.js';
import { JournalMemoire } from '../src/core/journal.js';
import { chargerPack } from '../src/rules/moteur.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

const regles = chargerPack().regles.critair!;

function critair(lignes: string) {
  const horloge = () => new Date('2026-11-12T09:00:00Z');
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: [`CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nE. VF1RH000123456789\n${lignes}`] });
  c.confirmerVehicule(r.vehiculeId!);
  return vueCritair(c.etat(), r.vehiculeId!, regles);
}

describe("classe Crit'Air probable", () => {
  it('se déduit de l’énergie seule pour l’électrique, le gaz et l’hybride rechargeable', () => {
    expect(critair('B. 18/06/2021\nP.3 EL')).toMatchObject({ classe: 0, base: 'energie' });
    expect(critair('B. 10/02/2004\nP.3 GP')).toMatchObject({ classe: 1, base: 'energie' });
    expect(critair('B. 10/02/2020\nP.3 EE')).toMatchObject({ classe: 1 });
  });

  it('la norme Euro du champ V.9 prime sur la date de 1re immatriculation', () => {
    // Diesel immatriculé en 2010 (repère date : Crit'Air 3) mais homologué Euro 5.
    expect(critair('B. 15/09/2010\nP.3 GO\nV.9 715/2007*566/2011EURO5')).toMatchObject({ classe: 2, base: 'norme_euro' });
    expect(critair('B. 15/09/2010\nP.3 GO')).toMatchObject({ classe: 3, base: 'date_immatriculation' });
  });

  it('suit les paliers de date pour l’essence et le diesel', () => {
    expect(critair('B. 01/01/2011\nP.3 ES').classe).toBe(1);
    expect(critair('B. 31/12/2010\nP.3 ES').classe).toBe(2);
    expect(critair('B. 01/03/1999\nP.3 ES').classe).toBe(3);
    expect(critair('B. 01/03/2003\nP.3 GO').classe).toBe(4);
    expect(critair('B. 01/03/1998\nP.3 GO').classe).toBe(5);
    expect(critair('B. 01/03/1995\nP.3 GO')).toMatchObject({ classe: null, nonClasse: true });
  });

  it("s'abstient sans énergie ou avec un code inconnu, et rappelle que seule la vignette officielle fait foi", () => {
    const sans = critair('B. 01/03/2015');
    expect(sans).toMatchObject({ classe: null, nonClasse: false, base: null });
    expect(critair('B. 01/03/2015\nP.3 XX')).toMatchObject({ classe: null, nonClasse: false });
    expect(sans.avertissement).toMatch(/sans valeur officielle/);
  });
});

describe('rappels du garage', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-rappels-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('ne concerne que les véhicules possédés, dans l’horizon demandé, triés par date', () => {
    const r = app.rappels(3650);
    const etudes = new Set(app.vehicules().filter((v) => v.usage === 'etude').map((v) => v.id));
    expect(r.length).toBeGreaterThan(0);
    expect(r.some((x) => etudes.has(x.vehiculeId))).toBe(false);
    expect(r.map((x) => x.date)).toEqual([...r.map((x) => x.date)].sort());
    expect(app.rappels(-100000)).toEqual([]);
  });

  it("l'agenda du garage regroupe les échéances de tous les véhicules possédés", () => {
    const ics = app.agenda();
    const possedes = app.vehicules().filter((v) => v.usage === 'possede');
    const attendu = possedes.reduce((s, v) => s + app.tableauDeBord(v.id).echeances.filter((e) => e.joursRestants >= 0).length, 0); // seulement ce qui est à venir
    expect((ics.match(/BEGIN:VEVENT/g)?.length ?? 0) - (ics.match(/STATUS:CANCELLED/g)?.length ?? 0)).toBe(attendu);
    expect(ics).not.toMatch(/VF[0-9A-Z]{15}/);
  });

  it('la démo expose une classe pour chaque véhicule', () => {
    const g = app.garage();
    const parPlaque = Object.fromEntries(g.map((v) => [v.plaque, v.critair?.classe]));
    expect(parPlaque['FN-318-QR']).toBe(2);
    expect(parPlaque['GK-552-ZE']).toBe(0);
    expect(parPlaque['EX-904-TB']).toBe(1);
  });
});

describe("références Crit'Air relues", () => {
  it("cite sa source officielle et s'abstient pour le superéthanol, absent du tableau", async () => {
    const { readFileSync } = await import('node:fs');
    const R = JSON.parse(readFileSync(new URL('../packs/fr/pack.json', import.meta.url), 'utf8')).regles.critair;
    expect(R.lien).toContain('F33371');
    expect(R.verifieLe).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(R.energies.un).not.toContain('FE');
    expect(R.energies.un).toEqual(expect.arrayContaining(['EE', 'GL', 'GP', 'GN']));
  });
});
