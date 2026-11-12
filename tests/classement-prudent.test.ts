import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

const FPS = `RÉPUBLIQUE FRANÇAISE
AVIS DE PAIEMENT DU FORFAIT DE POST-STATIONNEMENT
Ville de Rennes - Stationnement payant sur voirie
N° de l'avis : 2034 5678 9012 3456
Date et heure du constat : 14/10/2025 à 15h42
Lieu : 12 rue de la Monnaie, zone rouge
Immatriculation : GH-482-KT  Marque : RENAULT
Montant du forfait de post-stationnement : 35,00 €
Montant minoré si paiement sous 72 h : 25,00 €
Vous êtes le titulaire du certificat d'immatriculation du véhicule : vous devez régler ce forfait.
Un recours administratif préalable obligatoire est possible dans un délai d'un mois.`;

describe('classement prudent', () => {
  it("un avis de paiement de stationnement n'est pas une carte grise", () => {
    expect(classer([FPS]).type).toBe('avis_fps');
  });

  it("une simple mention du certificat d'immatriculation ne fait pas une carte grise", () => {
    const courrier = `Banque Populaire\nObjet : votre crédit auto\nMadame, Monsieur,\nMerci de nous transmettre une copie du certificat d'immatriculation de votre véhicule GH-482-KT.\nCordialement`;
    expect(classer([courrier]).type).toBe('inconnu');
  });

  it("hésiter entre deux types donne « non reconnu »", () => {
    const melange = `AVIS DE CONTRAVENTION\nATTESTATION D'ASSURANCE\nImmatriculation : GH-482-KT`;
    expect(classer([melange]).type).toBe('inconnu');
  });

  it('une vraie carte grise reste une carte grise', () => {
    expect(classer(["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT B. 15/03/2017\nC.1 MARTIN\nD.1 RENAULT\nE. VF1RJA00268123457"]).type).toBe('carte_grise');
  });

  it("lit l'avis de stationnement avec son propre vocabulaire, jamais celui d'une amende", () => {
    const f = extraire('avis_fps', [FPS.replace('Lieu :', "Date de l'avis : 16/10/2025\nÀ payer avant le : 16/01/2026\nLieu :")]);
    const v = (p: string) => f.find((x) => x.predicat === p)?.valeur;
    expect(v('vehicule.plaque')).toEqual({ type: 'texte', texte: 'GH-482-KT' });
    expect(v('stationnement.date_constat')).toEqual({ type: 'date', date: '2025-10-14' });
    expect(v('stationnement.date_avis')).toEqual({ type: 'date', date: '2025-10-16' });
    expect(v('stationnement.date_limite')).toEqual({ type: 'date', date: '2026-01-16' });
    expect(v('stationnement.montant')).toMatchObject({ centimes: 3500 });
    expect(v('stationnement.montant_minore')).toMatchObject({ centimes: 2500 });
    expect(f.some((x) => x.predicat.startsWith('contravention.'))).toBe(false);
  });
});
