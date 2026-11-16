import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import { SEUIL_LECTURE_ACCEPTEE } from '../src/core/cockpit.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Papiers remplis à la main (scripts/photos-test/corpus-manuscrit.mjs) : textes lus sur les photos.
 * Chaque cas vérifie la bonne valeur et, dans le même test, que la mauvaise n'est pas affirmée.
 */
const trouve = (f: FaitExtrait[], p: string) => f.find((x) => x.predicat === p);
const valeur = (f: FaitExtrait[], p: string) => { const v = trouve(f, p)?.valeur; return v?.type === 'montant' ? v.centimes : v?.type === 'nombre' ? v.nombre : null; };

const LIQUIDE_FREIN = 'ATELIER DES DEUX ROUTES\nRN 7 - 26200 MONTÉLIMAR\nFACTURE\n15/10/2025 - Ford Fiesta GK-128-ZT - 33 870 km\nPurge et remplacement liquide de frein DOT 4\nTotal : 65,00 € (soixante-cinq euros)\n';
const BATTERIE = 'AUTO DÉPANNAGE 24\nRoute de Bergerac - 24100 CREYSSE\nFACTURE\n19/12/2025\nKango0 DN-207-HC 20315o km\nBatterie 7o Ah posée\n+ recyclage ancienne\nTotal 149 €\nMerci de votre confiance\n';

describe('papiers remplis à la main', () => {
  it('« Total : 65,00 € (soixante-cinq euros) » : le montant en lettres ne cache pas le total', () => {
    expect(classer([LIQUIDE_FREIN]).type).toBe('facture');
    const f = extraire('facture', [LIQUIDE_FREIN]);
    expect(valeur(f, 'cout.facture')).toBe(6500);
    // Une parenthèse qui n'est pas le montant en lettres (remise, acompte) laisse le total de côté.
    const remise = extraire('facture', [LIQUIDE_FREIN.replace('(soixante-cinq euros)', '(dont acompte versé)')]);
    expect(trouve(remise, 'cout.facture')).toBeUndefined();
  });

  it('« 20315o km » : le zéro écrit comme un « o » est rendu, proposé seulement', () => {
    const f = extraire('facture', [BATTERIE]);
    expect(valeur(f, 'odometre.releve')).toBe(203150);
    expect(trouve(f, 'odometre.releve')!.confiance).toBeLessThan(SEUIL_LECTURE_ACCEPTEE);
    // Deux lettres dans le nombre : trop incertain, rien n'est proposé.
    expect(trouve(extraire('facture', [BATTERIE.replace('20315o', '2O315o')]), 'odometre.releve')).toBeUndefined();
  });
});
