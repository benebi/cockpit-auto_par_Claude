import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

describe('mises en page des PDF', () => {
  it('facture suivie d’une page de conditions générales qui parle de devis : elle reste une facture', () => {
    const pages = [
      'NORAUTO LYON\nFACTURE N° 884512\nDate : 02/05/2025 Immatriculation : FT-615-ZB Km : 97 020\nForfait vidange 5W30 79,95\nTotal TTC : 315,95 €\n',
      'Conditions générales\nTout devis signé vaut bon de commande. Le devis est valable un mois. Une estimation des travaux est remise au\nclient avant toute intervention. En cas de pro forma, aucune garantie n’est due.\n',
    ];
    expect(classer(pages).type).toBe('facture');
  });

  it('une facture pro forma reste un devis, même courte', () => {
    expect(classer(['GARAGE DU PARC\nFACTURE PRO FORMA N° 118\nVidange 89,00\nTotal TTC : 89,00 €\n']).type).toBe('devis');
  });

  it('procès-verbal en deux colonnes : la validité n’est pas la date du contrôle, le centre s’arrête à sa colonne', () => {
    const pv = ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre : AUTO BILAN LYON  N° PV : 25104567\nAgrément : S069C123  Contrôleur : 069C0456\nDate du contrôle  12/03/2025\nNature du contrôle  Visite technique périodique\nRésultat  A - FAVORABLE\nLimite de validité  11/03/2027\nImmatriculation  FT-615-ZB\nKilométrage relevé  96 480 km\n'];
    expect(classer(pv).type).toBe('pv_ct');
    const un = (p: string) => extraire('pv_ct', pv).find((f) => f.predicat === p)?.valeur;
    expect(un('ct.date')).toMatchObject({ date: '2025-03-12' });
    expect(un('ct.date_validite')).toMatchObject({ date: '2027-03-11' });
    expect(un('ct.resultat')).toMatchObject({ texte: 'favorable' });
    expect(un('ct.centre')).toMatchObject({ texte: 'AUTO BILAN LYON' });
  });

  it('facture de logiciel de concession : remise en %, code de main-d’œuvre, observation à venir, pavé de totaux voisin', () => {
    const facture = ['PEUGEOT - GARAGE MARTIN  Madame Claire BERNARD\nFACTURE N° 250418 du 18/04/2025  Modèle : 308 II 1.5 BlueHDi 1re MEC : 12/02/2021\nImmat. : GA-204-RT Kms : 58 214\nCode Libellé Qté  Remise\nFORFAIT REVISION 60 000 KM\n1609428180 PLAQUETTES DE FREIN AVANT 1,00 62,40 10 % 56,16\nMO2 REMPLACEMENT PLAQUETTES AV 0,80 78,00 62,40\nObservations : pneus arrière à 3 mm, à remplacer prochainement.\nProchain entretien : 78 000 km ou 04/2026.  Total HT 307,56\nGarantie pièces et main d\'oeuvre 1 an.  TVA 20,00 % 61,51\nNET A PAYER TTC 369,07 €\n'];
    expect(classer(facture).type).toBe('facture');
    const faits = extraire('facture', facture);
    const libelles = (p: string) => faits.filter((f) => f.predicat === p).map((f) => (f.valeur as { libelle: string }).libelle);
    expect(libelles('operation.realisee')).toEqual(['FORFAIT REVISION 60 000 KM', 'PLAQUETTES DE FREIN AVANT', 'REMPLACEMENT PLAQUETTES AV']);
    expect(libelles('recommandation.atelier')).toEqual(['Observations : pneus arrière à 3 mm, à remplacer prochainement.', 'Prochain entretien : 78 000 km ou 04/2026.']);
    expect(faits.find((f) => f.predicat === 'cout.facture')?.valeur).toMatchObject({ centimes: 36907 });
    expect(faits.find((f) => f.predicat === 'document.date')?.valeur).toMatchObject({ date: '2025-04-18' });
  });
});
