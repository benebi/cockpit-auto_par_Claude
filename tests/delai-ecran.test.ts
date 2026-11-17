import { describe, expect, it } from 'vitest';
import { dateEcheance, delaiFr, nomEcheance, insecable } from '../web/src/delai.js';

/** Garage, agenda et notes disent un délai comme le cockpit (essais à froid des 15 et 16/11/2026). */
describe('délai dit à l’écran', () => {
  it('jamais « dans 106 j » ni « dépassé de 77 j »', () => {
    expect(delaiFr({ joursRestants: 106 })).toBe('dans 3 mois');
    expect(delaiFr({ joursRestants: -77 })).toMatch(/^en retard de (plus de )?2 mois$/);
    expect(delaiFr({ joursRestants: 12 })).toBe('dans 12 jours');
    expect(delaiFr({ joursRestants: 1 })).toBe('demain');
    expect(delaiFr({ joursRestants: 0 })).toBe('aujourd’hui');
    for (const j of [-400, -77, -3, 5, 45, 106, 900]) expect(delaiFr({ joursRestants: j })).not.toMatch(/\d j\b/);
  });

  it('une date estimée ou donnée à peu près ne se dit jamais au jour près', () => {
    expect(delaiFr({ joursRestants: 123, estimee: true })).toBe('dans environ 4 mois');
    expect(delaiFr({ joursRestants: -40, auMois: true })).toBe('en retard d’environ 1 mois');
    expect(delaiFr({ joursRestants: 9, auMois: true })).toBe('ce mois-ci');
    expect(delaiFr({ joursRestants: 12, estimee: true })).not.toMatch(/jour/);
    expect(dateEcheance({ date: '2027-03-01', auMois: true })).toBe('vers mars 2027');
    expect(dateEcheance({ date: '2027-03-01', estimee: true })).toBe('vers le 1er mars 2027');
    expect(dateEcheance({ date: '2027-04-12' })).toBe('le 12 avril 2027');
  });

  it('le nom d’une échéance ne garde pas les mentions de réglage', () => {
    expect(nomEcheance('Vidange (repère courant)')).toBe('Vidange');
    expect(nomEcheance('Vidange (votre rappel)')).toBe('Vidange');
    expect(nomEcheance('Note : rdv garage')).toBe('rdv garage');
    expect(nomEcheance('Amende minorée (90 €)')).toBe('Amende minorée (90\u00a0€)');
    expect(nomEcheance('Courroie à 120 000 km')).toBe('Courroie à 120\u202f000\u00a0km');
    expect(insecable('plein à 88 500 km')).toBe('plein à 88\u202f500\u00a0km');
    expect(insecable('Valeur : 11 500,00 € · Plaquettes : 6 mm · 2,4 bar')).toBe('Valeur : 11\u202f500,00\u00a0€ · Plaquettes : 6\u00a0mm · 2,4\u00a0bar');
  });
});
