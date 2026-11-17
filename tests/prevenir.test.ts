import { describe, expect, it } from 'vitest';
import { filtrerAlertes, lirePrevenir } from '../web/src/prevenir.js';

describe('« Me prévenir » : réglage du téléphone (planche du 17/11)', () => {
  const alertes = [30, 7, 0].map((j) => ({ id: `a-${j}`, joursAvant: j }));
  it('par défaut : un mois avant et une semaine avant, pas le jour même', () => {
    expect(lirePrevenir()).toEqual({ unMois: true, uneSemaine: true, jourMeme: false });
    expect(filtrerAlertes(alertes).map((a) => a.joursAvant)).toEqual([30, 7]);
  });
  it('chaque case retire ou ajoute son rappel', () => {
    expect(filtrerAlertes(alertes, { unMois: false, uneSemaine: true, jourMeme: true }).map((a) => a.joursAvant)).toEqual([7, 0]);
  });
});
