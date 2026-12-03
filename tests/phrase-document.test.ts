import { describe, expect, it } from 'vitest';
import { phraseDocument } from '../web/src/phrase-document.js';

const v = (predicat: string, valeur: string) => ({ predicat, valeur });

describe('fin de scan : une seule phrase à confirmer', () => {
  it('facture : opération, date et kilométrage lus', () => {
    expect(phraseDocument('facture', [v('document.date', '20/03/2026'), v('odometre.releve', '88 120 km'), v('cout.facture', '89,90 €'), v('operation.realisee', 'Vidange huile moteur et filtre à huile')]))
      .toBe('Vidange huile moteur et filtre à huile, le 20/03/2026 à 88 120 km.');
  });
  it('facture à plusieurs opérations : la première, et le nombre des autres', () => {
    expect(phraseDocument('facture', [v('document.date', '03/02/2025'), v('operation.realisee', 'Remplacement disques et plaquettes avant'), v('operation.realisee', 'Purge du liquide de frein'), v('operation.realisee', 'Géométrie')]))
      .toBe('Remplacement disques et plaquettes avant et 2 autres opérations, le 03/02/2025.');
  });
  it("l'opération n'est jamais devinée : sans opération lue, la phrase parle de la facture", () => {
    expect(phraseDocument('facture', [v('document.date', '20/03/2026'), v('odometre.releve', '88 120 km'), v('cout.facture', '89,90 €')])).toBe('Facture du 20/03/2026 à 88 120 km : 89,90 €.');
  });
  it('trop peu de valeurs lues : pas de phrase', () => {
    expect(phraseDocument('facture', [v('atelier.nom', 'Garage du Centre')])).toBeNull();
    expect(phraseDocument('pv_ct', [v('odometre.releve', '78 310 km')])).toBeNull();
    expect(phraseDocument('inconnu', [v('document.date', '20/03/2026')])).toBeNull();
  });
  it('contrôle technique : date, kilométrage et résultat', () => {
    expect(phraseDocument('pv_ct', [v('ct.date', '14/01/2025'), v('odometre.releve', '78 310 km'), v('ct.resultat', 'Résultat : Défavorable (contre-visite)')]))
      .toBe('Contrôle technique du 14/01/2025 à 78 310 km : défavorable (contre-visite).');
  });
  it('carte grise et assurance', () => {
    expect(phraseDocument('carte_grise', [v('vehicule.plaque', 'GH-482-KT'), v('vehicule.marque', 'RENAULT'), v('vehicule.modele', 'CLIO'), v('vehicule.date_premiere_immatriculation', '15/03/2017')]))
      .toBe('RENAULT CLIO · GH-482-KT, mise en circulation le 15/03/2017.');
    expect(phraseDocument('attestation_assurance', [v('assurance.assureur', 'Mutuelle Exemple'), v('assurance.fin', '31/12/2026')])).toBe('Assurance Mutuelle Exemple, valable jusqu’au 31/12/2026.');
  });
  it("une amende ou un avis de stationnement n'est jamais dit payé ni dû", () => {
    for (const p of [
      phraseDocument('avis_contravention', [v('contravention.date_infraction', '03/10/2026'), v('contravention.montant_forfaitaire', '135,00 €')]),
      phraseDocument('avis_fps', [v('stationnement.montant', '35,00 €'), v('stationnement.date_limite', '12/01/2027')]),
    ]) {
      expect(p).toMatch(/indiqu/);
      expect(p).not.toMatch(/pay|réglé|acquitt/i);
    }
  });
});

describe('étiquette d’entretien collée par l’atelier', () => {
  it('ce qu’elle annonce, puis la vidange faite qu’elle rappelle', () => {
    expect(phraseDocument('etiquette_entretien', [v('entretien.prochain_annonce', 'Prochaine vidange à 103 120 km ou en mars 2027'), { predicat: 'operation.realisee', valeur: 'Vidange (étiquette)', dateEffet: '2026-03-20' }, v('odometre.releve', '88 120 km')]))
      .toBe('Prochaine vidange à 103 120 km ou en mars 2027. Vidange faite le 20/03/2026 à 88 120 km.');
  });
  it('sans échéance lue : pas de phrase', () => {
    expect(phraseDocument('etiquette_entretien', [v('odometre.releve', '88 120 km')])).toBeNull();
  });
});

describe('délais du moteur dits en clair', () => {
  it('« il y a 242 jours » devient « il y a 8 mois », un court délai reste en jours', async () => {
    const { joursEnClair } = await import('../web/src/delai.js');
    expect(joursEnClair('Dernier relevé : 88 120 km il y a 242 jours.')).toBe('Dernier relevé : 88 120 km il y a 8 mois.');
    expect(joursEnClair('il y a 12 jours')).toBe('il y a 12 jours');
    expect(joursEnClair('il y a 800 jours')).toBe('il y a 2 ans');
  });
});
