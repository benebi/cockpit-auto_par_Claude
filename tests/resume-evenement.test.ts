import { describe, expect, it } from 'vitest';
import { resumeEvenement, titreEvenement } from '../web/src/resume-evenement.js';

const f = (predicat: string, valeur: string, libelle = predicat) => ({ predicat, valeur, libelle });

describe("historique : une ligne se lit sans l'ouvrir", () => {
  it('facture : ce qui a été fait, puis le montant', () => {
    expect(resumeEvenement('facture', [f('odometre.releve', '61 870 km'), f('atelier.nom', 'Garage Exemple'), f('cout.facture', '189,90 €'), f('operation.realisee', 'Vidange huile moteur 5W30 et filtre à huile'), f('operation.realisee', 'Filtre à air')]))
      .toBe('Vidange huile moteur 5W30 et filtre à huile et 1 autre · 189,90 €');
  });
  it("facture sans opération lue : l'atelier, rien d'inventé", () => {
    expect(resumeEvenement('facture', [f('atelier.nom', 'Garage Exemple'), f('cout.facture', '80,00 €')])).toBe('Garage Exemple · 80,00 €');
  });
  it('devis : ce qui est proposé et son montant', () => {
    expect(resumeEvenement('devis', [f('atelier.nom', 'Garage Exemple'), f('cout.devis', '650,00 €'), f('recommandation.atelier', 'Remplacement kit de distribution et pompe à eau')]))
      .toBe('Remplacement kit de distribution et pompe à eau · 650,00 €');
  });
  it('contrôle technique : le résultat en premier', () => {
    expect(resumeEvenement('pv_ct', [f('odometre.releve', '76 940 km'), f('ct.defaut', 'a'), f('ct.defaut', 'b'), f('ct.resultat', 'Résultat : Défavorable (contre-visite)')]))
      .toBe('Défavorable (contre-visite) · 2 défaillances · 76 940 km');
  });
  it("assurance : jusqu'à quand elle vaut, pas deux dates nues", () => {
    expect(resumeEvenement('attestation_assurance', [f('assurance.debut', '08/01/2026'), f('assurance.fin', '07/01/2027'), f('assurance.assureur', 'MUTUELLE EXEMPLE')]))
      .toBe('MUTUELLE EXEMPLE · valable jusqu’au 07/01/2027');
  });
  it("amende : l'infraction et le montant indiqué, jamais « payée »", () => {
    const r = resumeEvenement('avis_contravention', [f('contravention.date_infraction', '31/10/2026'), f('contravention.infraction', 'excès de vitesse inférieur à 20 km/h'), f('contravention.montant_forfaitaire', '135,00 €')]);
    expect(r).toBe('Excès de vitesse inférieur à 20 km/h · amende indiquée de 135,00 €');
    expect(r).not.toMatch(/pay/i);
  });
  it('relevé de plusieurs pleins : leur nombre', () => {
    expect(resumeEvenement('releve_csv', [f('energie.plein', 'Plein 41 L'), f('odometre.releve', '86 300 km'), f('energie.plein', 'Plein 48 L')])).toBe('2 pleins ou recharges');
  });
  it('une valeur nue est toujours étiquetée', () => {
    expect(resumeEvenement('texte_libre', [f('revente.estimation', '11 500,00 €', 'Valeur de revente estimée')])).toBe('Valeur de revente estimée : 11 500,00 €');
    expect(resumeEvenement('texte_libre', [f('pneu.mesure', 'Pression avant : 2,4 bar'), f('odometre.releve', '90 000 km', 'Kilométrage')])).toBe('Pression avant : 2,4 bar · 90 000 km');
  });
  it('une valeur seulement proposée reste marquée « à vérifier »', () => {
    expect(resumeEvenement('facture', [{ ...f('operation.realisee', 'Vidange'), active: true }, { ...f('cout.facture', '89,00 €'), active: false }])).toBe('Vidange · 89,00 € (à vérifier)');
  });
  it('un long texte sans espace est coupé net, sans perdre de caractère avant la coupe', () => {
    const r = resumeEvenement('texte_libre', [f('observation.symptome', 'A'.repeat(80))]);
    expect(r).toBe(`${'A'.repeat(64)}…`);
  });
  it('pas de redite du titre', () => {
    expect(resumeEvenement('texte_libre', [f('paiement.confirme', '189,90 €', 'Paiement confirmé')], 'Paiement confirmé')).toBe('189,90 €');
  });
  it('achat : titre parlant, prix étiqueté', () => {
    const faits = [f('achat.prix', '14 500,00 €'), f('achat.date', '14/09/2022'), f('odometre.releve', '41 200 km')];
    expect(titreEvenement('Note', faits)).toBe('Achat du véhicule');
    expect(resumeEvenement('texte_libre', faits)).toBe('Prix d’achat : 14 500,00 € · 41 200 km');
    expect(titreEvenement('Note', [f('revente.estimation', '11 500,00 €')])).toBe('Valeur estimée');
    expect(titreEvenement('Facture', [f('cout.facture', '1 €')])).toBe('Facture');
  });
  it('une valeur déjà dans le titre n’est pas répétée', () => {
    expect(resumeEvenement('texte_libre', [f('odometre.releve', '97 244 km')], 'Kilométrage : 97 244 km')).toBe('');
  });
});
