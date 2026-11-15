import { describe, expect, it } from 'vitest';
import { composantsDe } from '../src/core/composants.js';

const ids = (libelle: string) => composantsDe(libelle).map((c) => c.id);

describe('libellés de facture et organes entretenus', () => {
  it('une vraie vidange du moteur repousse le rappel de vidange', () => {
    for (const l of ['Forfait vidange 5W30', 'FORFAIT REVISION 60 000 KM', 'Huile moteur 5W30 5L', 'Vidange moteur et remplacement du filtre à huile', 'Filtre à huile', 'Huile 5W30 RN17 4,5 L', 'Huile 0W-20 5L', 'Forfait entretien Renault 2 ans']) expect(ids(l), l).toContain('vidange');
  });

  it('boîte de vitesses, liquide de refroidissement, appoint ou niveau d’huile : pas une vidange du moteur', () => {
    for (const l of ['Vidange boîte de vitesses', 'Vidange de la boîte automatique', 'Vidange BVA', 'Vidange liquide de refroidissement', 'Vidange du circuit de freinage', 'Appoint huile moteur 1L', 'Appoint huile 5W30 1L', 'Huile de boîte 75W80', 'Contrôle niveau huile moteur', 'Mise à niveau huile moteur']) expect(ids(l), l).not.toContain('vidange');
  });

  it('« AV » et « AR » désignent l’essieu des freins', () => {
    expect(ids('REMPLACEMENT PLAQUETTES AV')).toEqual(['freins_avant']);
    expect(ids('Jeu de plaquettes AR')).toEqual(['freins_arriere']);
    expect(ids('Disques et plaquettes AV + AR')).toEqual(['freins_avant', 'freins_arriere']);
    expect(ids('Plaquettes de frein avant')).toEqual(['freins_avant']);
  });
});
