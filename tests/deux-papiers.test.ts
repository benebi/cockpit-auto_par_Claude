import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

const type = (texte: string) => classer([texte]).type;

describe('deux papiers sur la même photo : rien n’est classé, leurs valeurs se mélangeraient', () => {
  it('une attestation d’assurance sous un procès-verbal, son intitulé coupé par le papier du dessus', () => {
    expect(type("ASSURANCES DU BEFFROI\nATTESTATION PROVISOIRE D'ASSURAN\nSouscripteur  Mme LEFEBVRE\nContrat  AU-26-0047312  CONTRÔLE AUTO DU PILAT  PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nValidité  Valable du 03/02/2026 au 02/0:  Agrément S042P077\nDate du contrôle  Immatriculation  Kilométrage relevé\n05/03/2026  BR-338-QK  243 918 km\nRésultat du contrôle\nR - DÉFAVORABLE pour défaillances critiques\nDéfaillances majeures\n")).toBe('inconnu');
  });

  it('un ticket de carburant posé sur une facture d’atelier', () => {
    expect(type("AUTOMOBILES DU VAL DE LOIRE  FACTURE ATELIER\nDate de facture : 12/06/2026\nFW-230-LB  CITROEN C5 AIRCROSS  61 234\nFiltre à huile  18,90\nTotal HT  267,20\nTVA 20 %  53,44\nTotal TTC 320,64\nSTATION DU PLATEAU\nGAZOLE B7  03/02/2026 07:58  POMPE 3\nVOLUME 37,21 L\nPRIX/L 1,704 EUR\nTOTAL 63,40 EUR\n")).toBe('inconnu');
  });

  it('deux tickets d’atelier côte à côte : deux numéros de facture', () => {
    expect(type("OK GARAGE RAPIDE\nFact. 7710-26-00091 Date 08.01.2026  FREIN EXPRESS 31\nImmat. GH-381-XA Km 45120\nA  DAVER  TICKET FACTURE_0031-118204\nREMPL. PLAQUETTES AV  89,90\nTOTAL TTC  124,90\n")).toBe('inconnu');
  });

  it('une carte grise sous une facture, la seconde plaque mal lue (« S » pour « 5 »)', () => {
    expect(type("CERTIFICAT D'IMMATRICULATION\nA EB-913-PZ\nB 21/06/2016\nD.1 RENAULT\nE VF1RJA00X51234578\nCARROSSERIE DES TROIS RIVIÈRES\nVéhicule : PEUGEOT 3008 - Immatriculation FM-S12-JC - Kilométrage 74 210 km\nMain-d'œuvre carrosserie  4,0 h  58,00\nTotal HT\nTVA 20 %\nTotal TTC\n")).toBe('inconnu');
  });

  it('un ticket de station seul, qui porte « Ticket facture » et « Total TTC », reste un ticket de carburant', () => {
    expect(type('TOTAL ENERGIES\nTICKET FACTURE 0031-118204\n12/10/2026 14:22\nGAZOLE 38,40 L\nPrix/L 1,749\nStation de gonflage pneus gratuite\nTotal TTC 67,16\n')).toBe('ticket_energie');
    expect(type('TOTAL ENERGIES\nTICKET FACTURE 0031-118204\n12/10/2026 14:22\nSP95-E10 42,10 L\nPrix/L 1,859\nMontant 78,26 €\nTotal TTC 78,26\n')).toBe('ticket_energie');
  });

  it('une facture qui cite une autre facture (suite, avoir, rappel, remplacement) reste une facture', () => {
    for (const citee of ['Suite à notre facture n° 2025-0945 du 03/03/2025', 'Avoir sur facture n° 2025-0945', 'Rappel de la facture n° 2025-0945', 'Annule et remplace la facture n° 2025-0945', 'Votre facture n° 2025-0945 reste due']) {
      expect(type(`GARAGE DU PONT\nFacture n° 2026-1187 du 04/04/2026\n${citee}\nVidange  100,00\nTotal TTC 120,00 €\n`), citee).toBe('facture');
    }
  });

  it('un papier seul reste reconnu : une facture qui cite son devis, un procès-verbal et les cases de la carte grise', () => {
    expect(type('GARAGE DU PONT\nFACTURE N° 2026-0412 du 03/10/2026\nSelon devis n° D-2026-118 accepté le 28/09/2026\nVidange  89,00\nTotal TTC 89,00 €\nRappel : facture n° 2026-0412\n')).toBe('facture');
    expect(type('CONTRÔLE AUTO DU LAC\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle 11/02/2026\nA GE-604-TB  D.1 RENAULT  E VF1RFB00X56781234\nRésultat : favorable\nAucune défaillance\n')).toBe('pv_ct');
  });
});

describe('date d’une facture : « Ville, le … » au milieu d’une ligne ne l’emporte pas sur « Date : »', () => {
  it('la lettre posée à côté de la facture ne la date pas', () => {
    const texte = "GARAGE MÉCA-SERVICES BRESSE\nFACTURE N° 2025-12-0087  Date : 02/12/2025\nImmat. : DV-883-NS  Km : 158940\nKit de distribution  1  289,90\nTotal HT  571,30  Bordeaux, le 20/08/2026\nTVA (20 %)  114,26\nNET À PAYER  685,56 €\n";
    const date = extraire('facture', [texte]).find((f) => f.predicat === 'document.date');
    expect(date?.valeur).toMatchObject({ date: '2025-12-02' });
  });

  it('en tête de ligne, « Cholet, le … » date toujours le document', () => {
    const texte = 'GARAGE DU CENTRE\nCholet, le 18/12/2025\nFACTURE N° 4471\nVidange  89,00\nTotal TTC 89,00 €\n';
    expect(extraire('facture', [texte]).find((f) => f.predicat === 'document.date')?.valeur).toMatchObject({ date: '2025-12-18' });
  });
});
