import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { definition } from '../src/core/catalogue.js';
import { composantsDe } from '../src/core/composants.js';

/** Étiquettes d'atelier collées dans la voiture (scripts/photos-test/corpus-etiquettes.mjs) : lues, jamais affirmées. */
const lire = (t: string) => { const { type } = classer([t]); return { type, faits: extraire(type, [t]) }; };

describe("étiquette d'entretien", () => {
  it('« PROCHAINE VIDANGE  Date : 03/2027  ou à : 113 450 km », et la vidange faite : tout proposé', () => {
    const { type, faits } = lire('PROCHAINE VIDANGE\nGARAGE DUPUIS (fictif) - 02 00 00 18 44\nDate : 03/2027\nou à : 113 450 km\nHuile : 5W30 C3\nVidange faite à 98 450 km le 14/03/2026');
    expect(type).toBe('etiquette_entretien');
    expect(faits.find((f) => f.predicat === 'entretien.prochain_annonce')?.valeur).toEqual({ type: 'echeance_entretien', composant: 'vidange', libelle: 'Prochaine vidange', km: 113450, date: '2027-03-01', precision: 'mois' });
    const op = faits.find((f) => f.predicat === 'operation.realisee');
    expect(op?.dateEffet).toBe('2026-03-14');
    expect(composantsDe(op!.valeur.type === 'operation' ? op!.valeur.libelle : '').map((c) => c.id)).toContain('vidange');
    expect(faits.find((f) => f.predicat === 'odometre.releve')?.valeur).toMatchObject({ nombre: 98450 });
    // Rien n'est appliqué d'office : confiance sous le seuil, et l'échéance annoncée jamais automatique.
    expect(faits.every((f) => f.confiance < 0.6)).toBe(true);
    expect(definition('entretien.prochain_annonce').jamaisAuto).toBe(true);
  });

  it('distribution remplacée : le passé et le prochain, l’année seule', () => {
    const { type, faits } = lire('KIT DE DISTRIBUTION REMPLACÉ\nLe : 12/05/2025\nÀ : 120 300 km\nProchain remplacement : 240 000 km ou 2031\nGarage des Tilleuls (fictif)');
    expect(type).toBe('etiquette_entretien');
    expect(faits.find((f) => f.predicat === 'entretien.prochain_annonce')?.valeur).toMatchObject({ composant: 'distribution', km: 240000, date: '2031-01-01', precision: 'annee' });
    expect(faits.find((f) => f.predicat === 'odometre.releve')?.valeur).toMatchObject({ nombre: 120300 });
  });

  it('titre coupé et barre lue « I » : « NEXT SERVICE I PROCHAIN ;\\nENTRETIEN  Date : 09 I 2027 »', () => {
    const { type, faits } = lire('NEXT  T  SERVICE I PROCHAIN  ;\nENTRETIEN\nCentre auto (fictif)\nKm : 87 200\nDate : 09 I 2027\nImmat : GA-604-XT');
    expect(type).toBe('etiquette_entretien');
    expect(faits.find((f) => f.predicat === 'entretien.prochain_annonce')?.valeur).toMatchObject({ km: 87200, date: '2027-09-01' });
  });

  it('prochain avant le fait : une des lectures est fausse, rien n’est proposé', () => {
    const { faits } = lire('PROCHAINE VIDANGE\nou à : 13 450 km\nVidange faite à 98 450 km le 14/03/2026');
    expect(faits.some((f) => f.predicat === 'entretien.prochain_annonce' || f.predicat === 'operation.realisee')).toBe(false);
  });

  it('ni une facture, ni un PV, ni une étiquette de pneus ne sont pris pour une étiquette', () => {
    expect(classer(['GARAGE\nFacture du 21/08/2026\nVidange  89,90\nTOTAL TTC  189,40 €\nProchaine vidange à\n75 115 km\nou le 21/08/2027']).type).not.toBe('etiquette_entretien');
    expect(classer(['PRESSION DES PNEUMATIQUES (bar)\n205/55 R16 91V  2,3  2,1']).type).toBe('inconnu');
    // Une page de carnet a son propre type (tests/carnet-entretien.test.ts) : jamais une étiquette.
    expect(classer(['CARNET D\'ENTRETIEN\nRévision des 60 000 km  Km : 59 870  Date : 22/04/2024']).type).toBe('carnet_entretien');
  });
});

describe('une lettre de relance n\'est pas une étiquette', () => {
  it('« Cher client, votre prochaine révision… » reste à classer', () => {
    expect(classer(['Cher client,\nVotre prochaine révision est à prévoir avant le 15/03/2027.\nPrenez rendez-vous au 01 23 45 67 89.\nGarage du Centre']).type).toBe('inconnu');
  });
});

describe('« Votre prochaine vidange » en titre d’étiquette', () => {
  it('reste une étiquette ; la même phrase dans une lettre reste à classer', () => {
    expect(classer(['VOTRE PROCHAINE VIDANGE\nKm : 113 450\nDate : 03/2027\nGARAGE DE L\'EST (fictif)']).type).toBe('etiquette_entretien');
    expect(classer(['Votre prochaine vidange est à prévoir avant le 15/03/2027 ou à 113 450 km.\nGarage du Centre']).type).toBe('inconnu');
  });
});
