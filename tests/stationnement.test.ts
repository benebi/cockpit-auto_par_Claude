import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';
import { ajouterMois } from '../src/core/stationnement.js';

function application(texte: string) {
  const horloge = () => new Date('2025-10-20T10:00:00Z');
  const app = new ApplicationCommune({
    journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => { throw new Error('pas de PDF'); }, ocr: async () => ({ texte, mots: [], confiance: 0.95, largeur: 1, hauteur: 1 }) },
    horloge,
  });
  return app;
}

const FPS = `AVIS DE PAIEMENT DU FORFAIT DE POST-STATIONNEMENT
Ville de Rennes
N° de l'avis : 2034 5678 9012 3456
Date et heure du constat : 14/10/2025 à 15h42
Date de l'avis : 16/10/2025
Lieu : 12 rue de la Monnaie
Immatriculation : GH-482-KT
Montant du forfait de post-stationnement : 35,00 €
Montant minoré si paiement sous 72 h : 25,00 €`;

describe('avis de paiement de stationnement (FPS)', () => {
  it('a sa propre carte, ses délais et son recours, sans vocabulaire d’amende', async () => {
    const app = application(FPS);
    const r = await app.importer('fps.jpg', new TextEncoder().encode('fps'));
    expect(r.type).toBe('avis_fps');
    app.identifierVehicule(r.vehiculeId!, 'GH-482-KT');
    expect(app.contraventions(r.vehiculeId!)).toEqual([]);
    const [s] = app.stationnement(r.vehiculeId!);
    expect(s).toMatchObject({ dateConstat: '2025-10-14', dateAvis: '2025-10-16', montantCentimes: 3500, minoreCentimes: 2500, lieu: '12 rue de la Monnaie' });
    // Sans date limite imprimée, repères au plus tôt : 3 mois pour payer, 1 mois pour le recours.
    expect(s!.reperes).toEqual({ paiement: '2026-01-16', rapo: '2025-11-16' });
    expect(s!.numero).toBe('••• 456');
    const tdb = app.tableauDeBord(r.vehiculeId!);
    const action = [tdb.prioritaire, ...tdb.suivantes, ...tdb.autres].filter((a) => a !== null).find((a) => a.id === `stationnement-${s!.id}`)!;
    expect(action.titre).toBe('Payer ou contester le forfait de stationnement du 14/10/2025 (35 €)');
    expect(action.pourquoi).toMatch(/ce n'est pas une amende/);
    expect(action.pourquoi).toMatch(/RAPO/);
    expect(action.pourquoi).not.toMatch(/contravention|amende forfaitaire|désign/i);
    // Payé : le montant choisi va dans « Péages et stationnement », pas dans les amendes.
    app.suiteStationnement(r.vehiculeId!, s!.id, 'paye', 2500);
    const [apres] = app.stationnement(r.vehiculeId!);
    expect(apres!.suite).toMatchObject({ type: 'paye', centimesPayes: 2500 });
    expect(apres!.prochaineLimite).toBeNull();
    expect(() => app.suiteStationnement(r.vehiculeId!, s!.id, 'conducteur_designe')).toThrow();
  });

  it('ajoute des mois sans déborder sur le mois suivant', () => {
    expect(ajouterMois('2025-11-30', 3)).toBe('2026-02-28');
    expect(ajouterMois('2025-10-16', 1)).toBe('2025-11-16');
  });
});
