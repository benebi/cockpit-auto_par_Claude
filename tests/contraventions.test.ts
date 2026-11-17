import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';

const avis = `AVIS DE CONTRAVENTION
Agence nationale de traitement automatisé des infractions (ANTAI)
N° de l'avis : 1234567890
Date d'envoi de l'avis : 04/11/2026
Infraction constatée le 28/10/2026 à 14 h 12
Immatriculation : FN-318-QR
Montant de l'amende forfaitaire minorée : 90,00 €
Montant de l'amende forfaitaire : 135,00 €
Retrait de 1 point du permis de conduire`;

// Les contraventions ne sont plus suivies (Ben, 17/11/2026) : un avis d'amende est un document non reconnu,
// jamais une facture à cause de son montant.
describe('avis de contravention', () => {
  it('n’est pas suivi : document non reconnu, jamais une facture', () => {
    expect(classer([avis])).toEqual({ type: 'inconnu', confiance: 0 });
  });
});
