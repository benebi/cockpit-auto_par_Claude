import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateCsv, lireCsv, lireExportAppli, nombreCsv } from '../src/extraction/exportsApplis.js';

const fichier = (nom: string) => readFileSync(new URL(`./fixtures/exports/${nom}`, import.meta.url), 'utf8');

/**
 * Formats reconstitués d'après la documentation de chaque appli (Simply Auto : guide d'import ; Fuelio : sauvegarde CSV à sections ;
 * Drivvo : export à sections). Les trois fichiers décrivent le même historique : la reprise doit donner la même chose.
 */
describe('reprise de l’historique d’une autre appli', () => {
  for (const [nom, appli] of [['fuelio.csv', 'Fuelio'], ['drivvo.csv', 'Drivvo'], ['simplyauto.csv', 'Simply Auto']] as const) {
    it(`${appli} : trois pleins (dont un partiel), une vidange, une assurance`, () => {
      const r = lireExportAppli(fichier(nom))!;
      expect(r.appli).toBe(appli);
      expect(r.pleins.map((p) => [p.date, p.km, p.litres, p.centimes, p.complet])).toEqual([
        ['2025-01-12', 88210, 41.23, 7421, true],
        ['2025-02-03', 88905, 38.5, 6853, true],
        ['2025-02-20', 89350, 20, 3560, false],
      ]);
      expect(r.entretiens).toHaveLength(1);
      expect(r.entretiens[0]).toMatchObject({ date: '2025-01-20', km: 88400, centimes: 8990, categorie: 'entretien' });
      expect(r.entretiens[0]!.libelle).toMatch(/vidange|oil/i);
      expect(r.depenses.find((d) => d.categorie === 'assurance')).toMatchObject({ date: '2025-01-05', centimes: 41200 });
    });
  }

  it('Fuelio et Drivvo : la voiture du fichier', () => {
    expect(lireExportAppli(fichier('fuelio.csv'))!.vehicule).toEqual({ marque: 'Renault', modele: 'Clio', plaque: 'AB-123-CD', vin: 'VF1RFB00X12345678' });
    expect(lireExportAppli(fichier('drivvo.csv'))!.vehicule).toMatchObject({ marque: 'Renault', modele: 'Clio', plaque: 'AB-123-CD' });
  });

  it('Simply Auto avec deux voitures : celle qui a le plus de lignes, l’autre comptée', () => {
    const r = lireExportAppli(fichier('simplyauto.csv'))!;
    expect(r.autresVoitures).toBe(1);
    expect(r.pleins.some((p) => p.km === 12000)).toBe(false);
  });

  it('un CSV quelconque n’est pas pris pour un export', () => {
    expect(lireExportAppli('date;litres;km;montant\n2025-01-12;41,2;88210;74,21\n')).toBeNull();
    expect(lireExportAppli('Date,Libellé,Débit\n12/01/2025,CB TOTAL,74.21\n')).toBeNull();
  });

  it('nombres, dates et guillemets', () => {
    expect(nombreCsv('1 234,56')).toBe(1234.56);
    expect(nombreCsv('1,234.56')).toBe(1234.56);
    expect(nombreCsv('74,50 €')).toBe(74.5);
    expect(dateCsv('12/01/2025')).toBe('2025-01-12');
    expect(dateCsv('01/12/2025', 'mj')).toBe('2025-01-12');
    expect(dateCsv('2025-01-12 08:15')).toBe('2025-01-12');
    expect(lireCsv('a,"b, c","d ""e"""\n')).toEqual([['a', 'b, c', 'd "e"']]);
  });
});

describe('reprise dans l’appli', async () => {
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { Application } = await import('../src/serveur/application.js');
  const neuve = () => new Application(mkdtempSync(join(tmpdir(), 'cockpit-reprise-')), () => new Date('2025-03-01T10:00:00Z'));

  it('aperçu sans rien enregistrer, puis reprise : la voiture du fichier est créée, la vidange compte', () => {
    const app = neuve();
    const a = app.apercuReprise(fichier('fuelio.csv'));
    expect(a).toMatchObject({ appli: 'Fuelio', voitureDuFichier: 'Renault Clio · AB-123-CD', cible: null, pleins: 3, nbEntretiens: 1, depenses: 2, dejaLa: 0 });
    expect(a.periode).toEqual({ debut: '2025-01-05', fin: '2025-02-20' });
    expect(a.dernierKm).toEqual({ date: '2025-02-20', km: 89350 });
    expect(app.vehicules()).toHaveLength(0);
    const r = app.reprendreHistorique(fichier('fuelio.csv'));
    expect(r.explication).toBe('Historique de Fuelio repris : 3 pleins, 1 entretien, 2 dépenses.');
    const ent = app.entretien(r.vehiculeId!).composants.find((c) => c.id === 'vidange')!;
    expect(ent.derniere).toMatchObject({ date: '2025-01-20', km: 88400 });
    expect(app.tableauDeBord(r.vehiculeId!).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).not.toBe('inconnu');
  });

  it('ce qui est repris reste la déclaration de la personne, pas un relevé de document', () => {
    const app = neuve();
    const r = app.reprendreHistorique(fichier('fuelio.csv'));
    const natures = new Set([...app.cockpit.etat().assertions.values()].filter((a) => r.lots!.includes(a.lotId)).map((a) => a.nature));
    expect([...natures]).toEqual(['declaration_utilisateur']);
  });

  it('le même fichier deux fois : rien n’est ajouté en double', () => {
    const app = neuve();
    const r = app.reprendreHistorique(fichier('drivvo.csv'));
    expect(app.apercuReprise(fichier('drivvo.csv'), r.vehiculeId!)).toMatchObject({ pleins: 0, nbEntretiens: 0, depenses: 0, dejaLa: 6 });
    expect(app.reprendreHistorique(fichier('drivvo.csv'), r.vehiculeId!).explication).toBe('Tout l’historique de ce fichier est déjà dans l’appli.');
  });

  it('annuler d’un geste : tous les lots, voiture comprise', () => {
    const app = neuve();
    const r = app.reprendreHistorique(fichier('simplyauto.csv'));
    for (const l of r.lots!) app.cockpit.annulerLot(l);
    expect(app.apercuReprise(fichier('simplyauto.csv')).cible).toBeNull();
    expect(() => app.tableauDeBord(r.vehiculeId!)).toThrow();
  });

  it('un fichier qui n’est pas un export : un message clair', () => {
    expect(() => neuve().apercuReprise('Date,Libellé,Débit\n12/01/2025,CB,7\n')).toThrow(/pas un export reconnu de Drivvo, Fuelio ou Simply Auto/);
  });
});
