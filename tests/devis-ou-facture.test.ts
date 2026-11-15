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
