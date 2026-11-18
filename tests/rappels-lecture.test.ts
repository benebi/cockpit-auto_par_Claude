import { describe, expect, it } from 'vitest';
import { composantsDe } from '../src/core/composants.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { lireDate } from '../src/extraction/outils.js';

const facture = (ligne: string) => `GARAGE DU CENTRE\nFACTURE N° 2026-0412  Date : 12/03/2026\nImmatriculation GH-482-KT  Kilométrage : 84 215 km\nDésignation  Qté  P.U.  Total\n${ligne}\nTotal TTC  210,00 €\n`;
const organes = (ligne: string) => extraire('facture', [facture(ligne)]).filter((f) => f.predicat === 'operation.realisee').flatMap((f) => composantsDe(f.valeur.type === 'operation' ? f.valeur.libelle : '').map((c) => c.id));

describe('liquide de refroidissement lu sur une facture', () => {
  it('un remplacement, une purge ou un bidon posé par l’atelier comptent', () => {
    expect(organes('Remplacement liquide de refroidissement  1  89,00  89,00')).toEqual(['liquide_refroidissement']);
    expect(organes('Liquide de refroidissement G13 (5 L)  1  32,50  32,50')).toEqual(['liquide_refroidissement']);
    expect(organes('Vidange circuit de refroidissement  1  60,00  60,00')).toEqual(['liquide_refroidissement']);
  });

  it('une purge du refroidissement n’est pas une purge des freins, et une mise à niveau ne compte pas', () => {
    expect(organes('Purge circuit de refroidissement  1  45,00  45,00')).toEqual(['liquide_refroidissement']);
    expect(organes('Purge liquide de frein DOT4  1  45,00  45,00')).toEqual(['liquide_frein']);
    expect(organes('Mise à niveau lave-glace et liquide de refroidissement  1  6,00  6,00')).toEqual([]);
    expect(organes('Remplacement durite de refroidissement  1  48,00  48,00')).toEqual([]);
    expect(composantsDe('Remplacement radiateur de refroidissement').map((c) => c.id)).not.toContain('liquide_refroidissement');
    expect(composantsDe('Vidange moteur 5W30 + appoint liquide de refroidissement').map((c) => c.id)).not.toContain('liquide_refroidissement');
  });
});

describe('date de facture en lettres collée au jour', () => {
  it('« Landerneau, le 29juillet 2025 »', () => {
    expect(lireDate('29juillet 2025')).toBe('2025-07-29');
    const f = extraire('facture', ['Garage Le Goff\nLanderneau, le 29juillet 2025\nFACTURE n° 25-0731\nVéhicule immatriculé BV-455-SE le 03/02/2011\nKilométrage au compteur : 211 480 km\nVidange moteur, huile 5W40  62,00 €\nTotal TTC  99,00 €\n']);
    expect(f.find((x) => x.predicat === 'document.date')?.valeur).toEqual({ type: 'date', date: '2025-07-29' });
  });
});

describe('vidange et appoint sur la même ligne', () => {
  const ids = (l: string) => composantsDe(l).map((c) => c.id);
  it('l’appoint d’un autre liquide n’empêche pas la vidange de compter', () => {
    expect(ids('Vidange + appoint lave-glace')).toContain('vidange');
    expect(ids('vidange huile, appoint liquide de refroidissement')).toContain('vidange');
  });
  it('un appoint ou une mise à niveau d’huile n’est pas une vidange', () => {
    expect(ids('Appoint huile 5W30 0,5 L')).not.toContain('vidange');
    expect(ids('Mise à niveau huile 5W40')).not.toContain('vidange');
    expect(ids('Contrôle des niveaux, huile 5W30')).not.toContain('vidange');
    expect(ids('Vidange boîte de vitesses + appoint lave-glace')).not.toContain('vidange');
  });
});

describe('vidange : un appoint d’huile ou une vidange annoncée ne comptent pas', () => {
  it('même quand le mot vidange est sur la ligne', () => {
    for (const l of ['Appoint 1 L huile 5W30 avant vidange', 'Contrôle niveaux, vidange à prévoir', 'Contrôle des niveaux - prochaine vidange 120 000 km', 'Vidange conseillée sous 1 000 km'])
      expect(composantsDe(l).map((c) => c.id), l).not.toContain('vidange');
    expect(composantsDe('Vidange + appoint lave-glace').map((c) => c.id)).toContain('vidange');
  });
});

