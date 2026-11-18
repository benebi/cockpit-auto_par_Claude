import { describe, expect, it } from 'vitest';
import { echeanceDansLaNote } from '../web/src/echeanceNote.js';

/** Essai à froid du 18/11 : « Liquide de refroidissement en mars » restait sans date, donc sans notification. */
describe('« Autres rappels » : l’échéance dite dans le texte', () => {
  const auj = '2026-11-18';
  it.each([
    ['Liquide de refroidissement en mars', { date: '2027-03-01' }],
    ['Changer le liquide de refroidissement en mars 2028', { date: '2028-03-01' }],
    ['liquide de refroidissement le 15 mars', { date: '2027-03-15' }],
    ['pneus hiver le 1er décembre', { date: '2026-12-01' }],
    ['rappel assurance 05/01/2027', { date: '2027-01-05' }],
    ['courroie à 120 000 km', { km: 120000 }],
    ['courroie dans 2 ans', { date: '2028-11-18' }],
    ['pneus hiver en novembre', { date: '2026-11-18' }],
  ])('%s', (texte, attendu) => expect(echeanceDansLaNote(texte, auj)).toEqual(attendu));
  it('rien d’inventé', () => {
    expect(echeanceDansLaNote('bruit à l’avant en freinant', auj)).toBeNull();
    expect(echeanceDansLaNote('Liquide de refroidissement', auj)).toBeNull();
  });
});
