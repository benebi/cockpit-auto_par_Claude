import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import { nettoyerLecture, repererPlaques, repererVins } from '../src/extraction/reperage.js';
import { fusionnerLectures, type PageOcr } from '../src/extraction/ocrCommun.js';
import { lireDate, type FaitExtrait } from '../src/extraction/outils.js';

const texteDe = (faits: FaitExtrait[], predicat: string) => {
  const v = faits.find((f) => f.predicat === predicat)?.valeur;
  return v?.type === 'texte' ? v.texte : v?.type === 'date' ? v.date : v?.type === 'nombre' ? v.nombre : v?.type === 'montant' ? v.centimes : null;
};
const libelles = (faits: FaitExtrait[], predicat: string) => faits.filter((f) => f.predicat === predicat).map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));

/** Facture en tableau telle que la lecture optique la rend : libellés d'un côté, colonne des montants de l'autre. */
const FACTURE_EN_COLONNES = `Speed Services
54 rue Jean Jaurès, 88000 Vannes - SIRET 000 000 000 00000 (fictif) - Tél. 02 00 00 00 00
FACTURE ATELIER N° FC2136652
Date de facture 04/10/21
Véhicule : RENAULT CLIO
Date de 1ère mise en circulation : 17/10/2020
Réf. Désignation
885409 Vidange moteur + remplacement filtre
424774 Huile moteur 0W20 (litre)
265047 CARTOUCHE FILTRE HUILE
TOTAL H.T.
TVA 20,00 %
Net à payer TTC
Règlement avant le : 03/11/2021 - Mode de règlement : carte bancaire
PROCHAINE VIDANGE A 268000 KM OU LE 04/10/2022
À prévoir : plaquettes arrière à 50 %
Immatriculation du véhicule : QR-100-EJ
Km : 237907 Km
PU.HT Montant HT
29,00 29,00
14,90 59,60
12,90 12,90
1,80 180
103,30 €
20,66 €
123,96 €`;

const FACTURE_EN_CASES = `PNEUS Services
81 rue Pasteur, 78000 Rennes - SIRET 000 000 000 00000 (fictif)
FACTURE ATELIER N° F2601738
Date Immatriculation | Kms | 1ère mise en circ. |
6 octobre 2026 PW-329-ET | 178 605 kms | 24/10/2013 |
Véhicule : TOYOTA YARIS
238405 VIDANGE MOTEUR | 1| 29,00 | 29,00 |
443394 | Filtre à huile | 1 12,90 | 12,90
Montant HT 118,20 €
TVA 20,00 % 23,64 €
TOTAL T.T.C. 141,84 €
Date d'échéance : 05/11/2026 - Mode de règlement : carte bancaire
Prochaine révision : 208 500 km ou 06/10/2027`;

describe("facture d'entretien", () => {
  it('lit la date de la facture, pas la mise en circulation ni la date de règlement', () => {
    const f = extraire('facture', [FACTURE_EN_COLONNES]);
    expect(texteDe(f, 'document.date')).toBe('2021-10-04');
    expect(texteDe(extraire('facture', [FACTURE_EN_CASES]), 'document.date')).toBe('2026-10-06');
  });

  it('retrouve le total par le calcul quand les montants sont lus dans une colonne à part', () => {
    const f = extraire('facture', [FACTURE_EN_COLONNES]);
    expect(texteDe(f, 'cout.facture')).toBe(12396);
    expect(f.find((x) => x.predicat === 'cout.facture')?.confiance).toBeGreaterThan(0.9);
    expect(texteDe(extraire('facture', [FACTURE_EN_CASES]), 'cout.facture')).toBe(14184);
  });

  it('lit le kilométrage sous toutes ses étiquettes, y compris dans un tableau', () => {
    expect(texteDe(extraire('facture', [FACTURE_EN_COLONNES]), 'odometre.releve')).toBe(237907);
    expect(texteDe(extraire('facture', [FACTURE_EN_CASES]), 'odometre.releve')).toBe(178605);
    expect(texteDe(extraire('facture', ['Facture\nDate : 02/03/2025\nKm relevé : 211.692 km\nÀ prévoir : courroie de distribution à 120 000 km']), 'odometre.releve')).toBe(211692);
  });

  it("ne prend pas la raison sociale ni le prochain entretien pour une opération faite", () => {
    const colonnes = extraire('facture', [FACTURE_EN_COLONNES]);
    expect(libelles(colonnes, 'operation.realisee')).toEqual(['Vidange moteur + remplacement filtre', 'Huile moteur 0W20 (litre)', 'CARTOUCHE FILTRE HUILE']);
    const cases = extraire('facture', [FACTURE_EN_CASES]);
    expect(libelles(cases, 'operation.realisee')).toEqual(['VIDANGE MOTEUR', 'Filtre à huile']);
  });

  it('garde le prochain entretien annoncé par le garage comme recommandation', () => {
    const r = libelles(extraire('facture', [FACTURE_EN_COLONNES]), 'recommandation.atelier');
    expect(r.some((l) => /PROCHAINE VIDANGE A 268000 KM/.test(l))).toBe(true);
    expect(r.some((l) => /plaquettes arrière/.test(l))).toBe(true);
    expect(libelles(extraire('facture', [FACTURE_EN_CASES]), 'recommandation.atelier')[0]).toMatch(/208 500 km/);
  });
});

describe('dates écrites comme sur une facture', () => {
  it('lit les mois en lettres et les années sur deux chiffres', () => {
    expect(lireDate('6 octobre 2026')).toBe('2026-10-06');
    expect(lireDate('1er août 2024')).toBe('2024-08-01');
    expect(lireDate('04/10/21')).toBe('2021-10-04');
    expect(lireDate('04.10.98')).toBe('1998-10-04');
    expect(lireDate('31/02/2024')).toBeNull();
    expect(lireDate('12 brumaire 2024')).toBeNull();
  });
});

const PV_EN_CASES = `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE
Immatriculation Date de 1re mise en Date du | Kilométrage inscrit au
circulation contrôle compteur
CL-214-BR | 03/08/2008 | 09/03/2025 130 735
N° dans la série du type (VIN) Marque Énergie
VF3ME7CFNE5425661 PEUGEOT GO
Résultat du contrôle | Prochain contrôle à effectuer avant le Nature du contrôle
FAVORABLE 08/03/2027 Visite technique périodique
Défaillances mineures
5.2.3.e.1 Pneumatique : profondeur des sculptures proche de la limite ARD
Mesures : émissions CO 0.02 % - le prochain contrôle n'exonère pas de l'entretien du véhicule.`;

const PV_DEFAVORABLE = `PROCES-VERBAL DE CONTROLE TECHNIQUE
Date du contrôle : 26/09/2022 Nature du contrôle : visite technique périodique
Immatriculation : TW-585-SB Kilométrage relevé : 140100
Date de 1re mise en circulation : 14/09/2007 Marque : VOLKSWAGEN
Résultat du contrôle : DÉFAVORABLE POUR Contre-visite jusqu’au :
DÉFAILLANCES MAJEURES 26/11/2022
Défaillances majeures
1.1.13.a.2 Disque de frein avant gauche usé AV`;

describe('procès-verbal de contrôle technique', () => {
  it('lit un procès-verbal en cases : date, kilométrage, résultat et prochaine échéance', () => {
    const f = extraire('pv_ct', [PV_EN_CASES]);
    expect(texteDe(f, 'ct.date')).toBe('2025-03-09');
    expect(texteDe(f, 'odometre.releve')).toBe(130735);
    expect(texteDe(f, 'ct.resultat')).toBe('favorable');
    expect(texteDe(f, 'ct.date_validite')).toBe('2027-03-08');
    expect(texteDe(f, 'ct.date_limite_contre_visite')).toBeNull();
  });

  it('lit la date limite de contre-visite passée à la ligne', () => {
    const f = extraire('pv_ct', [PV_DEFAVORABLE]);
    expect(texteDe(f, 'ct.date')).toBe('2022-09-26');
    expect(texteDe(f, 'odometre.releve')).toBe(140100);
    expect(texteDe(f, 'ct.resultat')).toBe('defavorable_majeure');
    expect(texteDe(f, 'ct.date_limite_contre_visite')).toBe('2022-11-26');
    expect(texteDe(f, 'ct.date_validite')).toBeNull();
  });

  it('comprend le résultat donné par son seul code, même accentué par la lecture', () => {
    const pv = (resultat: string) => `Date du contrôle : 13/07/2026\nKm au compteur : 77 094\nRésultat du cor vre : ${resultat} Date limite de validité : 12/07/2028`;
    expect(texteDe(extraire('pv_ct', [pv('A')]), 'ct.resultat')).toBe('favorable');
    expect(texteDe(extraire('pv_ct', [pv('À')]), 'ct.resultat')).toBe('favorable');
    expect(texteDe(extraire('pv_ct', [pv('A')]), 'ct.date_validite')).toBe('2028-07-12');
    expect(texteDe(extraire('pv_ct', [pv('A')]), 'odometre.releve')).toBe(77094);
  });

  it("s'abstient quand l'échéance lue est impossible (erreur de lecture)", () => {
    const f = extraire('pv_ct', ['Date du contrôle : 13/07/2026\nRésultat du contrôle : Favorable\nLimite de validité du contrôle : 12/07/2020']);
    expect(texteDe(f, 'ct.date_validite')).toBeNull();
    const g = extraire('pv_ct', ['Date du contrôle : 13/07/2026\nRésultat : Défavorable\nContre-visite à effectuer avant le 12/09/2028']);
    expect(texteDe(g, 'ct.date_limite_contre_visite')).toBeNull();
  });

  it('limite de contre-visite illisible (« avant le 0/os/z026 ») : proposée à deux mois du contrôle, la veille', () => {
    const f = extraire('pv_ct', ['Date du contrôle  Immatriculation\n05/03/2026  BR-338-QK\nRésultat du contrôle\nR - DÉFAVORABLE pour défaillances critiques\nValidité limitée au jour du contrôle. Contre-visite à effectuer avant le 0/os/z026.']);
    const limite = f.find((x) => x.predicat === 'ct.date_limite_contre_visite');
    expect(limite?.valeur).toEqual({ type: 'date', date: '2026-05-04' });
    expect(limite?.confiance).toBeLessThan(0.6);
    // Favorable : rien à déduire.
    expect(extraire('pv_ct', ['Date du contrôle : 05/03/2026\nRésultat : Favorable\nProchain contrôle avant le 0/os/z026']).find((x) => x.predicat === 'ct.date_limite_contre_visite')).toBeUndefined();
    // Défavorable lu en toutes lettres, ligne de suite à donner illisible : la loi fixe la limite à deux mois, proposée et dite calculée.
    const sansLigne = extraire('pv_ct', ['Date du contrôle : 05/03/2026\nRésultat : Défavorable']).find((x) => x.predicat === 'ct.date_limite_contre_visite');
    expect(sansLigne).toMatchObject({ valeur: { type: 'date', date: '2026-05-04' }, nature: 'calcul' });
    expect(sansLigne!.confiance).toBeLessThan(0.6);
  });

  it("propose seulement l'échéance quand son libellé est illisible", () => {
    const f = extraire('pv_ct', ['Date du contrôle : 18/11/2025\nRésultat du contrôle : Défavorable pour défaillances majeures\nCoRR visite x effectuer\n18/01/2026 | périodique']);
    const limite = f.find((x) => x.predicat === 'ct.date_limite_contre_visite');
    expect(limite?.valeur).toEqual({ type: 'date', date: '2026-01-18' });
    expect(limite?.confiance).toBeLessThan(0.9);
  });
});

describe('fusion des deux lectures : libellé et valeur', () => {
  const lecture = (texte: string): PageOcr => ({ texte, mots: [], confiance: 0.9, largeur: 1, hauteur: 1 });

  it("reprend la ligne « libellé + montant » que la lecture principale a séparée en colonnes", () => {
    const f = fusionnerLectures(lecture('Total HT\nTVA 20,00 %\nTotal TTC\n294,56 €\n58,91 €\n353,47 €\n'), lecture('Total HT 294,56 €\nTVA 20,00 % 58,91 €\nTotal TTC 353,47 €\n'));
    expect(f.texte).toContain('Total TTC 353,47 €');
  });

  it('ne double pas une ligne déjà lue entière', () => {
    const f = fusionnerLectures(lecture('Total TTC 353,47 €\nKm : 84 512 km\n'), lecture('Total TTC 353,47 €\nKm : 84 512 km\n'));
    expect(f.texte.match(/353,47/g)).toHaveLength(1);
    expect(f.texte.match(/84 512/g)).toHaveLength(1);
  });
});

describe('lectures abîmées par une photo floue ou froissée', () => {
  it('reconnaît une facture dont le « N° » est collé au titre, et garde la purge du liquide de frein', () => {
    const texte = `Centre Auto DU PORT
FACTUREN F-2828-8618
Date de facture : 09/04/2020  Client : LAURENT
Kilometrage : 37 418 km
365889  Purge et remplacement lquide de frein  1  39.00  39.00
Tosul HT  179€
TVA20%
Totad à payer : 225,48 €
`;
    expect(classer([texte]).type).toBe('facture');
    expect(libelles(extraire('facture', [texte]), 'operation.realisee').some((l) => /purge/i.test(l))).toBe(true);
  });

  it("lit le montant d'un forfait post-stationnement dont le libellé est mal lu, sans le confondre avec le montant minoré", () => {
    const texte = `AVIS DE PAIEMENT DU FORFAIT DE POST-STATIONNEMENT
Date et heure du constat : 21/07/2024 à 8h28
Montant à régler
Montant du foait d post-stationnemen: 35,00 €
Montant minoré si paiement sous 72 h : 25,00 €
`;
    const faits = extraire('avis_fps', [texte]);
    expect(texteDe(faits, 'stationnement.montant')).toBe(3500);
    expect(texteDe(faits, 'stationnement.montant_minore')).toBe(2500);
  });

  it('repère une plaque collée à son étiquette mal lue, mais pas un mot qui lui ressemble', () => {
    expect(repererPlaques(['Imarclation  vécAD-643-JR\n'])[0]?.valeur).toBe('AD-643-JR');
    expect(repererPlaques(['modèleAB 123 CD\n'])).toHaveLength(0);
    expect(repererPlaques(['refXAD-643-JR\n'])).toHaveLength(0);
  });

  it('remet les accents que le français n’emploie pas, et lit alors la date et le résultat du contrôle', () => {
    const texte = nettoyerLecture(`PROCÉS-VERBAL DE CONTRÓLE TECHNIQUE
Date du contróle : 14/01/2022  Nature du contrôle : visite technique périodique
Immatriculation : SN-769-HK
Résuitat du contróle : Favorable (A)  Date limite de validité : 13/01/2024
`);
    expect(texte).toContain('Date du contrôle');
    const faits = extraire('pv_ct', [texte]);
    expect(texteDe(faits, 'ct.date')).toBe('2022-01-14');
    expect(texteDe(faits, 'ct.resultat')).toBe('favorable');
  });

  it('corrige une année 28xx (un 0 lu 8), mais pas un mois impossible', () => {
    expect(lireDate('04/01/2826')).toBe('2026-01-04');
    expect(lireDate('23/91/2825')).toBeNull();
  });

  it('détache la lettre du champ du certificat collée à la plaque ou au numéro de série', () => {
    expect(repererPlaques(['CERTIFICAT D\'IMMATRICULATION\nART-925-XV\nB. 22/01/2023\n'])[0]?.valeur).toBe('RT-925-XV');
    expect(repererVins(['E VF1VY81HB4D183172\n'])[0]?.valeur).toBe('VF1VY81HB4D183172');
  });

  it('« E » sans son point, en début de ligne, reste le libellé du numéro de série : le 1 lu I est réparé sans perdre le numéro', () => {
    const lu = repererVins(['D.3 ZOE\nE VFIVY81HB4D183172\n1. 12/03/2026\n'])[0];
    expect(lu).toMatchObject({ valeur: 'VF1VY81HB4D183172', etiquete: true });
    expect(lu!.confiance).toBeGreaterThanOrEqual(0.8);
    // Au milieu d'une phrase, le même « E » n'étiquette rien.
    expect(repererVins(['Pièce E VFIVY81HB4D183172\n'])[0]?.etiquete ?? false).toBe(false);
  });
});

describe('limite de contre-visite calculée', () => {
  const limite = (l: string) => extraire('pv_ct', [`PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 14/03/2026\nRésultat : S - Défavorable\n${l}`], '2026-11-17').filter((f) => f.predicat === 'ct.date_limite_contre_visite');
  it('illisible : proposée, et dite calculée', () => {
    const f = limite('Contre-visite à effectuer avant le 0/os/z026');
    expect(f).toHaveLength(1);
    expect(f[0]!.nature).toBe('calcul');
    expect(f[0]!.confiance).toBeLessThan(0.6);
  });
  it('une date entière lue mais impossible : on s\'abstient', () => {
    expect(limite('Contre-visite à effectuer avant le 32/13/2026')).toHaveLength(0);
  });
});
