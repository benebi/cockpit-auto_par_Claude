import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

// Textes lus sur des photos du banc des cartes grises (scripts/photos-test/corpus-cartes-grises.mjs).
const lire = (texte: string, aujourdhui = '2026-11-18') => {
  const { type } = classer([texte]);
  return { type, faits: extraire(type, [texte], aujourdhui) };
};
const lu = (faits: ReturnType<typeof extraire>, predicat: string) => {
  const f = faits.find((x) => x.predicat === predicat);
  return f && { texte: f.valeur.type === 'texte' ? f.valeur.texte : f.valeur.type === 'date' ? f.valeur.date : null, affirme: f.confiance >= 0.6 };
};

const LAND_ROVER = "RÉPUBLIQUE FRANÇAISE  CERTIFICAT D\'IMMATRICULATION\nSPÉCIMEN FICTIF\nA FH-843-NJ  8 14/09/2019  01/10/2023\nC.1 BONNET ERIC\nc.3 12 RUE DES LILAS\n44000 NANTES\nD.1 LAND ROVER  0.2 LVA1H7  D.3 RANGE ROVER EVOQUE\nE SALZA2AN5LH123456  M1\nJ.1 VP  P1 1499  23  GH\nS.1 5\nV 715/2007*2018/1832EUR06\n";
const RENAULT_LIBELLES = "CERTIFICAT D\'IMMATRICULATION\nSPÉCIMEN FICTIF\nEK-907-LB\nA  Numéro d\'immatriculation\n28/06/2016\nB  Date de première immatriculation\n11/01/2021\n1  Date d\'immatriculation\nDUBOIS ANNE\nC.1  Nom, prénoms ou raison sociale\nRENAULT\nD.1  Marque\nRJAB1R\nD.2  Type, variante, version\nCLIO\nD.3  Dénomination commerciale\nVF15RBJ0A56123456\nE  Numéro d\'identification du véhîcule\nVP\nJ.1  Genre national\nP.3  Type de carburant ou source d\'énergie  ES\nS.1  5\nNombre de places assises\n";
const SKODA = "CERTIFICAT D\'IMMATRICULATION\nAFW-294-VC B 18/12/2020  I 18/12/2020\nC.1 MULLER ELISE\nC.3 3 PLACE DE LA MAIRIE 21000 DIJON\nD.1 SKODA D.2NJAAEX  r\nD.3 FABIA\nE TMBEP6NJ3MZ123456 J.1 VP\nP.1 1598 P.3ES P.67\nX.1 17/12/2024\n";
const MERCEDES_NUIT = "CERTIFICAT D\'IMMATRICULATION\nACV-512-ER B06-07/2012 119.032018\nC.I GIRARD SOPHIE\nC.3 3 PLACE DE LA MAIRIE 21000 DIION\nD.1 MERCEDES-BENZ D.2 204KIA\nD.3CLASSEC\nEWDD2040021A123456  JIVP\nP.11598 P3GO P.67\nX.1 1803/2027\n";
const DACIA_LIBELLES = "CERTIFICAT D\'IMMATRICULATION\nPEOARCT\nA  Numero d\'mmaticikation  GB-025-XV\n8  Date de premère anvmatriculation  30/04/2021\n1  Date d\'emaincukation  30/04/2021\nC.1  Nom, prénoms ou raison sociale  FONTAINE LUCAS\nD.1  Marque  DACIA\nD.2  Type, variante, version  DJF3NH\n0.3  Dénonination comerciale  SANDERO\nE  Numero d\'identification du vetecule  UU1DJF00366123456\nJ1  Genre nabonal  VP\nP.3  Type de carburant ou source d\'énergle  EG\nS.1  Nombre de places asseses  5\nX.1  Date du prochain conerdle technsque  VISITE AVANT LE 29/04/2025\n";

describe('carte grise : ce que montre « C\'est bien votre voiture ? »', () => {
  it('la marque s\'arrête avant le code voisin mal lu (« LAND ROVER  0.2 LVA1H7 »)', () => {
    const { type, faits } = lire(LAND_ROVER);
    expect(type).toBe('carte_grise');
    expect(lu(faits, 'vehicule.marque')).toEqual({ texte: 'LAND ROVER', affirme: true });
    expect(lu(faits, 'vehicule.modele')).toEqual({ texte: 'RANGE ROVER EVOQUE', affirme: true });
  });

  it('un libellé seul n\'est jamais pris pour la valeur (« D.1  Marque », valeur lue sur la ligne d\'avant)', () => {
    const { faits } = lire(RENAULT_LIBELLES);
    expect(lu(faits, 'vehicule.marque')).toBeUndefined();
    expect(lu(faits, 'vehicule.modele')).toBeUndefined();
    expect(lu(faits, 'vehicule.energie')).toEqual({ texte: 'ES', affirme: true });
  });

  it('libellés mal lus devant la valeur (« 0.3  Dénonination comerciale  SANDERO ») : la valeur seule, proposée si le code est douteux', () => {
    const { faits } = lire(DACIA_LIBELLES);
    expect(lu(faits, 'vehicule.marque')).toEqual({ texte: 'DACIA', affirme: true });
    expect(lu(faits, 'vehicule.modele')).toEqual({ texte: 'SANDERO', affirme: false });
    expect(lu(faits, 'vehicule.energie')).toEqual({ texte: 'EG', affirme: true });
    // X.1 déjà passée : rien n'est dit de la prochaine visite.
    expect(lu(faits, 'ct.date_validite')).toBeUndefined();
  });

  it('codes collés à leur valeur (« AFW-294-VC », « D.2NJAAEX », « P.3ES »)', () => {
    const { faits } = lire(SKODA);
    expect(lu(faits, 'vehicule.plaque')).toEqual({ texte: 'FW-294-VC', affirme: true });
    expect(lu(faits, 'vehicule.marque')).toEqual({ texte: 'SKODA', affirme: true });
    expect(lu(faits, 'vehicule.energie')).toEqual({ texte: 'ES', affirme: true });
  });

  it('photo du soir : numéro de série collé à son code, et la date de X.1 n\'est pas prise pour la première immatriculation', () => {
    const { faits } = lire(MERCEDES_NUIT);
    expect(lu(faits, 'vehicule.vin')).toEqual({ texte: 'WDD2040021A123456', affirme: true });
    expect(lu(faits, 'vehicule.marque')).toEqual({ texte: 'MERCEDES-BENZ', affirme: true });
    expect(lu(faits, 'vehicule.energie')).toEqual({ texte: 'GO', affirme: true });
    expect(lu(faits, 'vehicule.date_premiere_immatriculation')).toBeUndefined();
  });

  it('une énergie inconnue n\'est pas reprise, une marque à une lettre près est proposée sous son vrai nom', () => {
    const { faits } = lire('CERTIFICAT D\'IMMATRICULATION\nA GH-482-KT  B 15/03/2017\nD.1 TOYO1A  D.3 YARIS\nP.3 GOP P.67\n');
    expect(lu(faits, 'vehicule.energie')).toBeUndefined();
    expect(lu(faits, 'vehicule.marque')).toEqual({ texte: 'TOYOTA', affirme: false });
  });
});

describe('dernier contrôle technique : l’échéance que suivent les rappels', () => {
  it('« Prochaine visite avant le … » est l’échéance, même quand la date du contrôle est illisible', () => {
    const faits = extraire('pv_ct', ['PROCESVERBAL DE COWTRGILETELHHIIIE\nKiilometrage  | 104 210\nImmatriculation  CX-214-MB  Résultat  A - Favorable\nProchaine visite avant le  18/02/2028\n'], '2026-11-18');
    expect(lu(faits, 'ct.date_validite')?.texte).toBe('2028-02-18');
  });

  it('libellé de contre-visite abîmé (« Conte-viste à efectuer avant le assé ») : limite proposée à deux mois du contrôle', () => {
    const { faits } = lire('PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nType de contrôle  Date du contrôle  Résultat\nContrôle technique périodique  08/10/2025  S - DÉFAVORABLE pour défaillances majeures\nSuite à donner\nConte-viste à efectuer avant le assé ce dél, un controle tecnique coplet sra nécess\n', '2025-10-20');
    expect(lu(faits, 'ct.date_limite_contre_visite')).toEqual({ texte: '2025-12-07', affirme: false });
  });
});

describe('modèle lu sans son espace', () => {
  it('« MODELY », « CLASSEC » : l’espace d’un modèle connu est remis, un modèle inconnu reste tel quel', () => {
    const modele = (d3: string) => lu(lire(`CERTIFICAT D'IMMATRICULATION\nA GT-318-PA  B 09/02/2024\nD.1 TESLA  D.2 00SYLRWD\nD.3 ${d3}\n`).faits, 'vehicule.modele')?.texte;
    expect(modele('MODELY')).toBe('MODEL Y');
    expect(modele('CLASSEC')).toBe('CLASSE C');
    expect(modele('SERIE1')).toBe('SERIE 1');
    expect(modele('ZOE')).toBe('ZOE');
    expect(modele('CLASSIC')).toBe('CLASSIC');
  });
});
