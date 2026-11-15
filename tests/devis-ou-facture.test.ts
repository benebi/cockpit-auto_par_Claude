import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

/**
 * Devis à ne pas prendre pour des factures (pro forma, estimation), facture qui cite un devis, kilométrage noté
 * à la main à l'écart de son étiquette, carte grise à l'ancien format. Documents fictifs.
 */
const docs: Record<string, string> = {
devisfacture: `GARAGE DU CENTRE
FACTURE N° 2025-0412
Suite à votre devis n° D-118 du 02/03/2025 accepté
Date de facture : 10/03/2025
Immat : AB-123-CD   km 88 120
Remplacement courroie de distribution et pompe à eau
Total TTC : 689,00 €
`,
proforma: `AUTO SERVICE PLUS
FACTURE PRO FORMA
Date : 10/03/2025
Immatriculation : AB-123-CD
Embrayage complet   1   890,00
Total TTC   1 068,00 €
Ce document n'est pas une facture
`,
estimation: `CARROSSERIE DUVAL
ESTIMATION DES TRAVAUX
Le 04/05/2025
Véhicule : AB-123-CD
Remplacement pare-chocs avant
Peinture
Montant estimé TTC : 1 240,00 €
Devis gratuit valable 1 mois
`,
manuscrit: `GARAGE MARTIN
FACTURE N° 558
Date : 12/06/2025
Immatriculation : FT-615-ZB
Kilométrage :
Vidange moteur + filtre à huile
Total TTC : 129,00 €
84 250 km
Prochaine vidange : 99 000
`,
cgancien: `CERTIFICAT D'IMMATRICULATION
Numéro d'immatriculation : 3456 RS 29
Date de 1ère mise en circulation : 12/05/2004
Nom, Prénom : LE GALL YVES
Genre : VP  Marque : RENAULT  Type : BM0F06
N° dans la série du type : VF1BM0F0631234567
Carrosserie : CI  Energie : ES  Puissance : 7
Date du certificat : 03/09/2006
`,
};

function lire(nom: string) {
  const t = docs[nom]!;
  const type = classer([t]).type;
  const faits = extraire(type, [t]);
  return { type, faits, un: (p: string) => faits.find((f) => f.predicat === p) };
}

describe('devis, pro forma et factures', () => {
  it('une facture pro forma est un devis : aucun travail n’est déclaré fait', () => {
    const { type, faits, un } = lire('proforma');
    expect(type).toBe('devis');
    expect(faits.some((f) => f.predicat === 'operation.realisee' || f.predicat === 'cout.facture')).toBe(false);
    expect(un('cout.devis')?.valeur).toMatchObject({ centimes: 106800 });
  });

  it('une estimation des travaux est un devis, avec son montant estimé', () => {
    const { type, faits, un } = lire('estimation');
    expect(type).toBe('devis');
    expect(faits.some((f) => f.predicat === 'operation.realisee')).toBe(false);
    expect(un('cout.devis')?.valeur).toMatchObject({ centimes: 124000 });
  });

  it('une facture qui cite le devis accepté reste une facture, à sa propre date', () => {
    const { type, un } = lire('devisfacture');
    expect(type).toBe('facture');
    expect(un('document.date')?.valeur).toMatchObject({ date: '2025-03-10' });
    expect(un('cout.facture')?.valeur).toMatchObject({ centimes: 68900 });
  });

  it('kilométrage noté à la main plus bas que son étiquette : lu, sans le confondre avec la prochaine vidange', () => {
    const { un } = lire('manuscrit');
    expect(un('odometre.releve')?.valeur).toMatchObject({ nombre: 84250 });
    expect(un('odometre.releve')!.confiance).toBeLessThan(0.9);
  });

  it('carte grise à l’ancien format : ancienne plaque et numéro dans la série du type', () => {
    const { type, un } = lire('cgancien');
    expect(type).toBe('carte_grise');
    expect(un('vehicule.plaque')?.valeur).toMatchObject({ texte: '3456 RS 29' });
    expect(un('vehicule.vin')?.valeur).toMatchObject({ texte: 'VF1BM0F0631234567' });
    expect(un('vehicule.vin')!.confiance).toBeGreaterThanOrEqual(0.95);
    expect(un('vehicule.date_premiere_immatriculation')?.valeur).toMatchObject({ date: '2004-05-12' });
  });
});

describe('prochaine révision mal lue', () => {
  const facture = (prochaine: string) => `GARAGE MARTIN\nFACTURE N° 12\nDate : 02/01/2021\nImmatriculation : EW-467-TE\nKilométrage : 185 462 km\nVidange moteur\nTotal TTC : 262,56 €\n${prochaine}\n`;
  const recos = (t: string) => extraire('facture', [t]).filter((f) => f.predicat === 'recommandation.atelier');

  it('un prochain kilométrage inférieur au compteur n’est pas proposé', () => {
    expect(recos(facture('Prochaine révision2150 km ou 0/01/222'))).toHaveLength(0);
  });

  it('un prochain kilométrage plausible est gardé', () => {
    expect(recos(facture('Prochaine révision : 215 500 km ou 02/01/2022'))).toHaveLength(1);
  });
});

describe('avoir et facture de concession', () => {
  const avoir = `GARAGE DU CENTRE
FACTURE D'AVOIR N° AV-2025-014
Date : 20/03/2025
Annule et remplace la facture F-2025-0412 du 10/03/2025
Immatriculation : AB-123-CD
Remplacement plaquettes de frein avant   -89,00
Total TTC : -106,80 €
`;
  const concession = `RENAULT RETAIL GROUP
FACTURE ATELIER N° 0458712        Page 1/2
Date facture : 18/06/2025     Date OR : 16/06/2025     N° OR : 118452
Client : M. PETIT ALAIN     Compte : 004512
Véhicule : CLIO V TCE 90    Immat. : GH-482-KT   VIN : VF1RJA00268123457
Date 1ère MEC : 12/04/2021    Km : 62 418
Conseiller : D. MARTIN
Code   Libellé   Tps   Qté   PU HT   Remise   Montant HT
MO01   REVISION 60000 KM / 4 ANS   1,20   1   95,00      114,00
7711   HUILE CASTROL 5W30 RN17   4,5   12,80      57,60
8201   FILTRE A HUILE   1   11,20      11,20
8660   FILTRE HABITACLE   1   24,50      24,50
MO02   REMPLACEMENT LIQUIDE DE FREIN   0,60   1   95,00      57,00
Total HT : 264,30    TVA 20,00 % : 52,86
NET A PAYER TTC : 317,16 EUR
Prochain entretien : 80 000 km ou 06/2026
Prochain contrôle technique avant le 12/04/2027
`;

  it('une facture d’avoir annule des travaux : elle n’est pas lue comme une facture', () => {
    expect(classer([avoir]).type).toBe('inconnu');
  });

  it('concession : codes article retirés des libellés, le conseiller n’est pas un conseil', () => {
    expect(classer([concession]).type).toBe('facture');
    const faits = extraire('facture', [concession]);
    const libelles = (p: string) => faits.filter((f) => f.predicat === p).map((f) => (f.valeur as { libelle: string }).libelle);
    expect(libelles('operation.realisee')).toEqual(['REVISION 60000 KM / 4 ANS', 'HUILE CASTROL 5W30 RN17', 'FILTRE A HUILE', 'FILTRE HABITACLE', 'REMPLACEMENT LIQUIDE DE FREIN']);
    expect(libelles('recommandation.atelier')).toEqual(['Prochain entretien : 80 000 km ou 06/2026', 'Prochain contrôle technique avant le 12/04/2027']);
    const un = (p: string) => faits.find((f) => f.predicat === p)?.valeur;
    expect(un('document.date')).toMatchObject({ date: '2025-06-18' });
    expect(un('odometre.releve')).toMatchObject({ nombre: 62418 });
    expect(un('cout.facture')).toMatchObject({ centimes: 31716 });
  });
});
