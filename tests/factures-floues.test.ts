import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

const type = (texte: string) => classer([texte]).type;

describe('facture photographiée floue ou de travers : reconnue sans rien affirmer de deviné', () => {
  it('intitulé abîmé : « Factare » (une lettre floue), « ACTURE N° » (le F coupé au bord)', () => {
    expect(type('PNEUS OCÉAN\nFactare FC-24-11873 du 21/11/2024\nImmatriculation: EB-903-QH\nPNEU ETE 205/55 R16  4  89.90  359.60\nTVA 20 %  77,13€\n')).toBe('facture');
    expect(type('PNEUS ET SERVICES DU LITTORAL\nACTURE N° 853-26-004412\nIMMAT : FB-224-QM  KM : 98 450\n2 X PNEU 205/55 R16 91V  178,00\nNET A PAYER  238,00 EUR\nDONT TVA 20%  39,67\n')).toBe('facture');
  });

  it('le même total relu deux fois, avec un point puis une virgule, ne fait pas deux factures', () => {
    expect(type('PNEUMATIQUES DU JURA  Facture n° PJ-251118-07\nGA-071-TP\nGéométrie  1  64,00  64,00\nTotal TTC  563.60 €\n[Geometrie (parallelisme)\nTotal TTC  563,60 €\ndont TVA 20 %  93,93 €\n')).toBe('facture');
  });

  it('la même plaque relue avec deux caractères faux (photo froissée) reste un seul véhicule ; deux vraies plaques, non', () => {
    const facture = (seconde: string) => `AUTO CENTRE DES DUNES\nFacture 172-25-11804 - le 02/12/2025\nImmatriculation GL-085-WT - Compteur 12 480 km\n${seconde}\nBatterie 70 Ah  169,90\nTotal TTC  169,90 €\nDont TVA 20 % : 28,32 €.\n`;
    expect(type(facture('iVIT UL-083-WT  compteu'))).toBe('facture');
    expect(type(facture('Véhicule de la cliente FM-512-JC'))).toBe('inconnu');
  });

  it('« TealT.TC. 462,80€ » : le total au libellé abîmé est proposé, pas retenu d’office', () => {
    const faits = extraire('facture', ['PNEUS OCÉAN\nFactare FC-24-11873 du 21/11/2024\nPNEU ETE 205/55 R16  4  89.90  359.60\nTad H.T.  W147€\nTealT.TC.  462,80€\n']);
    const cout = faits.find((f) => f.predicat === 'cout.facture')!;
    expect(cout.valeur).toMatchObject({ centimes: 46280 });
    expect(cout.confiance).toBeLessThan(0.6);
  });
});
