import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

const lire = (texte: string) => {
  const { type } = classer([texte]);
  const faits = extraire(type, [texte]);
  const op = faits.find((f) => f.predicat === 'operation.realisee');
  const km = faits.find((f) => f.predicat === 'odometre.releve');
  return { type, op, km, faits };
};

describe('page de carnet d’entretien : la dernière révision ou vidange lisible, seulement proposée', () => {
  it('grille constructeur : le kilométrage préconisé (« Révision 60 000 km ou 4 ans ») n’est pas le relevé', () => {
    const r = lire(`ENTRETIEN PÉRIODIQUE\nOpération  Kilométrage  Date  Cachet du réparateur\nRévision 30 000 km ou 2  29 640  12/03/2022\nans  GARAGE BELLEVUE\n35000 RENNES\nRévision 60 000 km ou 4  58 912  02/04/2024  AUTO SERVICE DU LAC\nans\n74000 ANNECY\nRévision 90 000 km ou 6\nans`);
    expect(r.type).toBe('carnet_entretien');
    expect(r.op?.valeur).toEqual({ type: 'operation', libelle: 'Révision (carnet)' });
    expect(r.op?.dateEffet).toBe('2024-04-02');
    expect(r.op?.confiance).toBeLessThan(0.6);
    expect(r.km?.valeur).toMatchObject({ nombre: 58912 });
    expect(r.km?.confiance).toBeLessThan(0.6);
  });

  it('suivi écrit à la main : la dernière vidange, pas les pneus ni les plaquettes d’après', () => {
    const r = lire(`SUIVI D'ENTRETIEN\n15/01/2023 — 102 300 km — vidange + filtres\n11/10/2024 — 126 900 km — vidange\n20/02/2025 — 131 400 km — plaquettes + disques AV\nGARAGE DU CENTRE`);
    expect(r.op?.valeur).toEqual({ type: 'operation', libelle: 'Vidange (carnet)' });
    expect(r.op?.dateEffet).toBe('2024-10-11');
    expect(r.km?.valeur).toMatchObject({ nombre: 126900 });
  });

  it('opération, kilométrage et date sur trois lignes ; la prochaine visite annoncée ne compte pas', () => {
    const r = lire(`CARNET DE SERVICE\nVisite n° 3 — Vidange + filtre à huile\nKm au compteur : 74 205\nDate : 18 / 09 / 2025  CENTRE AUTO DES PINS\n40000 MONT-DE-MARSAN\nProchaine visite à 94 000 km ou le 12/12/2026`);
    expect(r.op?.dateEffet).toBe('2025-09-18');
    expect(r.km?.valeur).toMatchObject({ nombre: 74205 });
  });

  it('un bout de tampon lu sur sa propre ligne (« AN ») ne coupe pas l’entrée de son opération', () => {
    const r = lire(`CARNET DE SERVICE\nVisite n° 3— Vidange + filtre à huile + filtre à air\nKm au compteur : 74 205\nAN\nDate : 18 / 09 / 2025  CENTRE\nProchaine visite à 94 000 km ou le 09/2026`);
    expect(r.op?.valeur).toMatchObject({ libelle: 'Vidange (carnet)' });
    expect(r.op?.confiance).toBeLessThan(0.6);
    expect(r.km?.valeur).toMatchObject({ nombre: 74205 });
  });
  it('historique d’une appli : date et kilométrage d’abord, l’opération dessous ; « Rendez-vous » du menu n’en fait pas une lettre', () => {
    const r = lire(`20:11  5G 55 %\nMon véhicule\nRenault Captur\nHistorique d'entretien\n08/09/2026  61 204 km\nVidange + filtre à huile\n14/03/2026  54 870 km\nPneus avant\n02/09/2025  45 112 km\nRévision constructeur\nProchain entretien conseillé : 09/2027 ou 76 000 km\nAccueil  Rendez-vous  Véhicule  Compte`);
    expect(r.type).toBe('carnet_entretien');
    expect(r.op?.valeur).toMatchObject({ libelle: 'Vidange (carnet)' });
    expect(r.op?.dateEffet).toBe('2026-09-08');
    // Pas le kilométrage des pneus, rattaché par erreur à la vidange du dessus.
    expect(r.km?.valeur).toMatchObject({ nombre: 61204 });
    expect(r.km?.confiance).toBeLessThan(0.6);
  });

  it('« Km  89410  Date » : un mot après le nombre n’en fait pas un code postal ; « 35000 RENNES » en est un', () => {
    const r = lire(`CARNET D'ENTRETIEN\nRévision des 90 000 km  Km  89410  Date  17/04/2025\nGARAGE\n35000 RENNES`);
    expect(r.km?.valeur).toMatchObject({ nombre: 89410 });
    const s = lire(`CARNET D'ENTRETIEN\nRévision  17/04/2025  35000 RENNES`);
    expect(s.km).toBeUndefined();
  });

  it('une entrée plus ancienne à un kilométrage plus haut : le kilométrage n’est pas proposé', () => {
    const r = lire(`CARNET D'ENTRETIEN\nRévision  98 000  10/01/2023\nRévision  58 912  02/04/2024`);
    expect(r.op?.dateEffet).toBe('2024-04-02');
    expect(r.km).toBeUndefined();
  });

  it('restent à classer : page sans date, lettre de relance, facture qui cite un entretien périodique', () => {
    expect(lire(`ENTRETIEN PÉRIODIQUE\nRévision 120 000 km ou 8 ans\nRévision 150 000 km ou 10 ans`).type).toBe('inconnu');
    expect(lire(`Madame, Monsieur,\nVotre carnet d'entretien indique une révision le 12/03/2026.\nCordialement`).type).not.toBe('carnet_entretien');
    expect(lire(`FACTURE N° 1234 du 12/03/2026\nForfait entretien périodique  189,00\nTotal TTC 226,80 €`).type).not.toBe('carnet_entretien');
  });

  it('la date de mise en circulation et le titre « carnet d’entretien » ne font pas une révision', () => {
    const r = lire(`CARNET DE GARANTIE ET D'ENTRETIEN\nVéhicule : Immatriculation EK-702-SV - Mise en circulation 14/03/2017\nRévision des 120 000 km\nEffectuée le ... à ... km`);
    expect(r.op).toBeUndefined();
  });

  it('« Visite » ou « inspection » seule : « Visite (carnet) », qui ne remet pas le rappel de vidange à zéro ; la révision d’avant reste la dernière révision', () => {
    const seule = lire(`CARNET D'ENTRETIEN\nVisite de contrôle  Km : 74 205  Date : 18/09/2025`);
    expect(seule.op?.valeur).toEqual({ type: 'operation', libelle: 'Visite (carnet)' });
    const r = lire(`CARNET D'ENTRETIEN\nRévision  58 912  02/04/2024\nInspection  64 100  10/01/2025`);
    expect(r.op?.valeur).toEqual({ type: 'operation', libelle: 'Révision (carnet)' });
    expect(r.op?.dateEffet).toBe('2024-04-02');
  });
});
