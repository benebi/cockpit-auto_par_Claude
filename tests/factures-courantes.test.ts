import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { estRemplacementPneus } from '../src/core/pneus.js';

/**
 * Factures imitant les mises en page les plus courantes en France (centres auto, concession) : abréviations
 * (« PLAQ. », « PN »), pneu désigné par sa seule dimension, total suivi d'un acompte, plusieurs dates.
 * Documents fictifs.
 */
const docs: Record<string, string> = {
norauto: `NORAUTO
Centre de Villeneuve d'Ascq - Tél. 03 00 00 00 00
FACTURE N° 0412-558741 du 12/03/2025
Client : M. DUPONT JEAN
Véhicule : PEUGEOT 308 II 1.6 BLUEHDI 120
Immat : EK-209-PD   Kms : 84512   1ère MEC : 15/06/2016
Code article  Désignation  Qté  PU TTC  Remise  Montant TTC
2204518  FORFAIT VIDANGE SERENITE 5W30  1  89,95  89,95
7741125  FILTRE A HUILE NORAUTO  1  0,00  0,00
1102547  PLAQ. FREIN AV BOSCH  1  54,90  54,90
9900012  MO REMPLACEMENT PLAQUETTES AV  1  45,00  45,00
Total HT  158,21
TVA 20%  31,64
TOTAL TTC  189,85
Réglé par CB  189,85
Prochain entretien conseillé : 104 500 km ou 03/2026
Contrôle technique à prévoir avant le 15/06/2026
`,
feuvert: `FEU VERT
FV LYON VAISE
Facture FA 2025 004512
Date : 05/02/25          Page 1/1
DUPONT JEAN
AB-123-CD  RENAULT CLIO IV   Km compteur : 61 240
Réf  Libellé  Qté  Prix unit.  Total TTC
PN MICHELIN PRIMACY 4 205/55 R16 91V  2  98,00  196,00
MONTAGE EQUILIBRAGE TOURISME  2  14,90  29,80
VALVE  2  2,50  5,00
ECO PARTICIPATION  2  1,45  2,90
GEOMETRIE TRAIN AV  1  59,00  59,00
Total TTC  292,70
dont TVA  48,78
NET A PAYER  292,70 EUR
`,
concession: `RENAULT RETAIL GROUP
FACTURE ATELIER  N° 458712  Date facture : 18.11.2024
OR n° 225478  Date d'entrée : 15.11.2024  Réception : MARTIN
Immatriculation GH-482-KT  N° série VF1RJA00268123457  Kilométrage 45 870
Date 1ère MEC 12.04.2021   Modèle CAPTUR II
Opération  Désignation  Qté  Prix  Montant HT
REVISION CONSTRUCTEUR 60 000 KM / 4 ANS
8660004112  HUILE CASTROL 5W30 RN17  4,5  14,20  63,90
152089599R  FILTRE HUILE  1  12,40  12,40
MO  MAIN D'OEUVRE MECANIQUE T2  1,20  92,00  110,40
LIQUIDE DE FREIN - PURGE  1  65,00  65,00
TOTAL H.T.  251,70
T.V.A. 20,00 %  50,34
TOTAL T.T.C.  302,04
Acompte versé  100,00
RESTE A PAYER  202,04 €
`,
garage: `GARAGE MARTIN SARL
12 rue de la Gare 38000 GRENOBLE - SIRET 123 456 789 00012
FACTURE
Numéro : F2503-118
Le 27 mars 2025
Mme LEROY Sophie
Véhicule DACIA SANDERO  Immat FT-615-ZB  Kilométrage 45 870
N° série UU15SDA3552148796
Travaux effectués :
- Révision annuelle avec vidange moteur et remplacement filtre à huile
- Remplacement filtre d'habitacle
- Remplacement des 2 pneus avant 185/65 R15 88T
- Géométrie
Pièces 214,60   Main d'oeuvre 138,00
Net à payer TTC : 423,12 €
Prochaine révision à 60 000 km ou mars 2026
`,
midas: `MIDAS
FACTURE - TICKET N° 004587        15/01/2025 14:32
M BERNARD   TEL 06 00 00 00 00
VW GOLF VII 2.0 TDI    GD-044-LS    KM: 112540
FORFAIT REVISION CONSTRUCTEUR             199,00
HUILE 5W30 LONGLIFE 5L                     incl.
FILTRE HUILE / AIR / GASOIL                incl.
LIQ. FREIN - PURGE                         59,00
BALAIS ESSUIE-GLACE AV X2                  29,90
TOTAL TTC EUR                             287,90
DONT TVA 20%                               47,98
CB                                        287,90
PROCHAIN CT : 08/2025
`,
};

const lire = (nom: string) => {
  const texte = docs[nom]!;
  const faits = extraire(classer([texte]).type, [texte]);
  const un = (p: string) => { const v = faits.find((f) => f.predicat === p)?.valeur; return v?.type === 'texte' ? v.texte : v?.type === 'date' ? v.date : v?.type === 'nombre' ? v.nombre : v?.type === 'montant' ? v.centimes : null; };
  const operations = faits.filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
  return { type: classer([texte]).type, un, operations };
};

describe('factures aux mises en page courantes', () => {
  it('centre auto : date, kilométrage, total, plaquettes abrégées', () => {
    const f = lire('norauto');
    expect(f.type).toBe('facture');
    expect(f.un('document.date')).toBe('2025-03-12');
    expect(f.un('odometre.releve')).toBe(84512);
    expect(f.un('cout.facture')).toBe(18985);
    expect(f.un('vehicule.plaque')).toBe('EK-209-PD');
    expect(f.operations.some((o) => /vidange/i.test(o))).toBe(true);
    expect(f.operations).toContain('Plaquettes FREIN AV BOSCH');
  });

  it('contrôle technique à prévoir : gardé comme recommandation, sans toucher à la date de la facture', () => {
    const t = docs.norauto!;
    const faits = extraire(classer([t]).type, [t]);
    const reco = faits.filter((f) => f.predicat === 'recommandation.atelier').map((f) => (f.valeur as { libelle: string }).libelle);
    expect(reco.some((l) => /contr.le technique . pr.voir avant le 15\/06\/2026/i.test(l))).toBe(true);
  });

  it('pneus désignés par leur dimension : reconnus comme pneus neufs', () => {
    const f = lire('feuvert');
    expect(f.type).toBe('facture');
    expect(f.un('document.date')).toBe('2025-02-05');
    expect(f.un('odometre.releve')).toBe(61240);
    expect(f.un('cout.facture')).toBe(29270);
    const pneus = f.operations.find((o) => /pneu/i.test(o))!;
    expect(pneus).toBe('Pneus neufs MICHELIN PRIMACY 4 205/55 R16 91V');
    expect(estRemplacementPneus(pneus)).toBe(true);
  });

  it('concession : date de facture et non d’entrée, total TTC et non reste à payer, numéro de série étiqueté', () => {
    const f = lire('concession');
    expect(f.type).toBe('facture');
    expect(f.un('document.date')).toBe('2024-11-18');
    expect(f.un('odometre.releve')).toBe(45870);
    expect(f.un('cout.facture')).toBe(30204);
    expect(f.un('vehicule.vin')).toBe('VF1RJA00268123457');
    expect(f.operations.some((o) => /r[ée]vision/i.test(o))).toBe(true);
    expect(f.operations.some((o) => /liquide de frein/i.test(o))).toBe(true);
  });

  it('garage indépendant : plaque après « Immat » sans deux-points, total « net à payer »', () => {
    const t = docs.garage!;
    const faits = extraire(classer([t]).type, [t]);
    const un = (p: string) => faits.find((f) => f.predicat === p);
    expect(classer([t]).type).toBe('facture');
    expect(un('vehicule.plaque')?.valeur).toMatchObject({ texte: 'FT-615-ZB' });
    expect(un('vehicule.vin')?.valeur).toMatchObject({ texte: 'UU15SDA3552148796' });
    expect(un('document.date')?.valeur).toMatchObject({ date: '2025-03-27' });
    expect(un('odometre.releve')?.valeur).toMatchObject({ nombre: 45870 });
    expect(un('cout.facture')?.valeur).toMatchObject({ centimes: 42312 });
  });

  it('ticket de centre auto : enseigne, « TOTAL TTC EUR », prochain contrôle technique', () => {
    const t = docs.midas!;
    const faits = extraire(classer([t]).type, [t]);
    const un = (p: string) => faits.find((f) => f.predicat === p);
    expect(un('atelier.nom')?.valeur).toMatchObject({ texte: 'MIDAS' });
    expect(un('document.date')?.valeur).toMatchObject({ date: '2025-01-15' });
    expect(un('cout.facture')?.valeur).toMatchObject({ centimes: 28790 });
    expect(un('odometre.releve')?.valeur).toMatchObject({ nombre: 112540 });
    const reco = faits.filter((f) => f.predicat === 'recommandation.atelier').map((f) => (f.valeur as { libelle: string }).libelle);
    expect(reco).toContain('PROCHAIN CT : 08/2025');
  });

  it('un point de contrôle « à surveiller » n’est pas un travail fait', () => {
    const facture = ['FEU VERT - CENTRE AUTO DE BRON\nFACTURE N° 2025/118834  du 24/05/2025\nRENAULT MEGANE IV - GB-771-ZD - 102 455 kms\nForfait freinage AR : disques + plaquettes arrière   249,00\nContrôle gratuit 35 points : plaquettes AV à 40 %, à surveiller\nBalais essuie-glace AV   32,90\nTOTAL TTC   341,80 EUR\n'];
    const libelles = (p: string) => extraire('facture', facture).filter((f) => f.predicat === p).map((f) => (f.valeur as { libelle: string }).libelle);
    expect(libelles('operation.realisee')).toEqual(['Forfait freinage AR : disques + plaquettes arrière', 'Balais essuie-glace AV']);
    expect(libelles('recommandation.atelier')).toEqual(['Contrôle gratuit 35 points : plaquettes AV à 40 %, à surveiller']);
  });

  it('usure relevée par le garage : profondeur des pneus et épaisseur des plaquettes deviennent des mesures', () => {
    const facture = ['GARAGE MARTIN\nFACTURE N° 250418 du 18/04/2026\nImmat. : GH-482-KT Kms : 88 214\nForfait vidange 5W30 89,00\nObservations : pneus arrière à 3 mm, à remplacer prochainement.\nPlaquettes AV : 4 mm restants\nBalais essuie-glace 205/55 32,90\nTOTAL TTC 89,00 EUR\n'];
    const mesures = extraire('facture', facture).filter((f) => f.predicat === 'pneu.mesure' || f.predicat === 'frein.mesure').map((f) => f.valeur);
    expect(mesures).toEqual([
      expect.objectContaining({ type: 'pneu', mesure: 'profondeur', position: 'arriere', valeur: 3 }),
      expect.objectContaining({ type: 'frein', element: 'plaquettes', essieu: 'avant', valeur: 4 }),
    ]);
  });

  it('plaquettes mesurées puis remplacées sur la même facture : la mesure des pièces déposées n’est pas gardée', () => {
    const facture = ['GARAGE MARTIN\nFACTURE N° 9 du 18/04/2026\nImmat. : GH-482-KT Kms : 88 214\nPlaquettes AV usées : 2 mm\nRemplacement plaquettes de frein avant 129,00\nTOTAL TTC 129,00 EUR\n'];
    expect(extraire('facture', facture).some((f) => f.predicat === 'frein.mesure')).toBe(false);
  });
});
