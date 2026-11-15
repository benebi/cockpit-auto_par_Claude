import { describe, expect, it } from 'vitest';
import { estRemplacementPneus } from '../src/core/pneus.js';

/** Une facture qui vend des pneus compte comme un remplacement, même sans « avant » ni « arrière ». */
describe('pneus sur une facture', () => {
  it.each([
    '4 pneus Michelin Primacy 4 205/55 R16',
    '2 x pneu été Continental 195/65 R15',
    '2 PNEUS 225/45 R17 94W',
    'Montage de 2 pneus',
    'Remplacement des pneus avant',
    'Montage et équilibrage 2 pneus',
    '2 pneus Michelin 205/55 R16 équilibrage compris',
  ])('« %s » : remplacement', (l) => expect(estRemplacementPneus(l)).toBe(true));

  it.each([
    'Contrôle de la pression des 4 pneus',
    'Permutation des 4 pneus',
    'Réparation crevaison 1 pneu',
    'Gardiennage 4 pneus hiver',
    'Pneu : usure à surveiller',
    'Écotaxe pneus',
    'Référence 205 pneus',
    'Equilibrage 2 pneus',
    'Équilibrage des 4 pneus',
  ])('« %s » : pas un remplacement', (l) => expect(estRemplacementPneus(l)).toBe(false));
});
