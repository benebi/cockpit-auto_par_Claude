import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

const cpi = [`RÉPUBLIQUE FRANÇAISE
CERTIFICAT PROVISOIRE D'IMMATRICULATION
Ce document permet de circuler pendant un mois à compter du 14/05/2025
A  Numéro d'immatriculation  GT-481-HN
B  Date de 1ère immatriculation  22/09/2020
C.1  Nom, prénom  DURAND MARIE
D.1  Marque  TOYOTA
D.3  Dénomination commerciale  YARIS
E  Numéro d'identification du véhicule  VNKKBAC3X0A123456
P.3  Type de carburant ou source d'énergie  EH
`];

describe('certificat provisoire d’immatriculation', () => {
  it('le libellé écrit entre le code et la valeur ne fait pas partie de la valeur', () => {
    expect(classer(cpi).type).toBe('carte_grise');
    const un = (p: string) => extraire('carte_grise', cpi).find((f) => f.predicat === p)?.valeur;
    expect(un('vehicule.plaque')).toMatchObject({ texte: 'GT-481-HN' });
    expect(un('vehicule.marque')).toMatchObject({ texte: 'TOYOTA' });
    expect(un('vehicule.modele')).toMatchObject({ texte: 'YARIS' });
    expect(un('vehicule.energie')).toMatchObject({ texte: 'EH' });
    expect(un('titulaire.nom')).toMatchObject({ texte: 'DURAND MARIE' });
    expect(un('vehicule.date_premiere_immatriculation')).toMatchObject({ date: '2020-09-22' });
  });

  it('certificat de cession, certificat de situation administrative : non reconnus plutôt que pris pour une carte grise', () => {
    expect(classer(['CERTIFICAT DE CESSION D\'UN VÉHICULE D\'OCCASION\nNuméro d\'immatriculation : GT-481-HN\nKilométrage inscrit au compteur du véhicule : 61 250\n']).type).toBe('inconnu');
    expect(classer(['CERTIFICAT DE SITUATION ADMINISTRATIVE DÉTAILLÉ\nNuméro d\'immatriculation du véhicule : GT-481-HN\nDate de première immatriculation : 22/09/2020\nGage : aucun  Opposition : aucune\n']).type).toBe('inconnu');
  });
});

describe('procès-verbal de contrôle technique : autres tournures', () => {
  it('« Date de visite », défavorable avec contre-visite, rappel sur la vente', () => {
    const pv = ['NORISKO\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate de visite : 01/09/2025   Nature : VTP\nN° immatriculation : GD-044-LS  Km compteur : 120 310\nRESULTAT : S - DEFAVORABLE POUR DEFAILLANCES MAJEURES\nContre-visite au plus tard le : 01/11/2025\nRappel : en cas de vente, ce procès-verbal doit dater de moins de 6 mois\n'];
    const un = (p: string) => extraire('pv_ct', pv).find((f) => f.predicat === p)?.valeur;
    expect(un('ct.date')).toMatchObject({ date: '2025-09-01' });
    expect(un('ct.resultat')).toMatchObject({ texte: 'defavorable_majeure' });
    expect(un('ct.date_limite_contre_visite')).toMatchObject({ date: '2025-11-01' });
    expect(un('ct.date_validite')).toBeUndefined();
  });

  it('utilitaire : la visite complémentaire pollution n’est pas la limite de validité', () => {
    const pv = ['AUTOVISION\nPROCES VERBAL DE CONTROLE TECHNIQUE\nVisite technique périodique du 10/02/2024\nImmatriculation FD-118-KP Genre CTTE Kilométrage 128 900\nRésultat : A FAVORABLE\nVisite complémentaire pollution à effectuer avant le : 09/04/2025\nLimite de validité de la visite : 09/02/2026\n'];
    const un = (p: string) => extraire('pv_ct', pv).find((f) => f.predicat === p)?.valeur;
    expect(un('ct.date')).toMatchObject({ date: '2024-02-10' });
    expect(un('ct.date_validite')).toMatchObject({ date: '2026-02-09' });
  });
});
