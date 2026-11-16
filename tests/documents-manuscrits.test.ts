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

/** Tickets de caisse thermiques (scripts/photos-test/corpus-tickets.mjs). */
const GEOMETRIE = "ALIGN' PNEUS 62\nRue de l'Industrie - 62300 LENS\nFACT 62-2508-00377  11/08/2025\nDZ-955-FC  143 870 KM\nGEOMETRIE TRAIN AV  69,00\nCONTROLE TRAIN AR  20,00\nTOTAL TTC  89,00\nAVANT : PARALLELISME +2,4 mm\nAPRES : +0,3 mm\n";
const PLAQUETTES = "FREIN EXPRESS 31\n142 route d'Espagne\n31100 TOULOUSE\nTEL 05 00 00 31 42\nTICKET FACTURE 0031-118204\nDATE 30/09/2025 HEURE 17:41\nVEH. EM-610-RD RENAULT MEGANE III\nKILOMETRAGE 121300\nREMPL. PLAQUETTES AV  89,90\nCONTROLE DISQUES AV  0,00\nCONTROLE NIVEAU LIQ. FREIN  0,00\nFORFAIT POSE  35,00\nTOTAL TTC  124,90\nDISQUES AV A PREVOIR SOUS 10 000 KM\nCONSERVEZ CE TICKET\n";
const COMPTOIR = 'MAXI PIECES AUTO\nMagasin de VANNES - 56000\nTICKET DE CAISSE\nCAISSE 03  TICKET 004118\nLE 05/10/2025 A 16:20\nBALAIS ESSUIE-GLACE 600+450  24,90\nLAVE-GLACE -20°C 5L  6,50\nAMPOULE H7 X2  9,90\nTOTAL  41,30 EUR\nESPECES  50,00\nRENDU  8,70\n';

describe('tickets de caisse d’atelier', () => {
  it('« FACT 62-2508-00377 » et « TICKET FACTURE » sont des factures ; un ticket de caisse de magasin ne l’est pas', () => {
    expect(classer([GEOMETRIE]).type).toBe('facture');
    expect(classer([PLAQUETTES]).type).toBe('facture');
    expect(classer([COMPTOIR]).type).toBe('inconnu');
    // « FACT » sans numéro derrière n'est pas un intitulé.
    expect(classer([GEOMETRIE.replace('FACT 62-2508-00377', 'FACT')]).type).toBe('inconnu');
  });

  it('« CONTROLE DISQUES AV  0,00 » n’est pas un remplacement de disques', () => {
    const libelles = extraire('facture', [PLAQUETTES]).filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
    expect(libelles.some((l) => /plaquettes/i.test(l))).toBe(true);
    expect(libelles.some((l) => /disques/i.test(l))).toBe(false);
    // Un remplacement écrit après le contrôle reste une opération faite.
    const faits = extraire('facture', [PLAQUETTES.replace('CONTROLE DISQUES AV  0,00', 'CONTROLE ET REMPLACEMENT DISQUES AV  98,00')]);
    expect(faits.some((f) => f.predicat === 'operation.realisee' && f.valeur.type === 'operation' && /disques/i.test(f.valeur.libelle))).toBe(true);
  });
});

describe('contrôle offert ou pièce remplacée', () => {
  it('une pièce nommée après le contrôle reste un remplacement ; le contrôle seul ne l’est pas', () => {
    const ops = (l: string) => extraire('facture', [`FACTURE\nDate : 05/02/2025\n${l}\nTotal TTC  145,00\n`]).filter((x) => x.predicat === 'operation.realisee');
    for (const l of ['Contrôle freins, plaquettes AV   65,00 €', 'Vérification freins + plaquettes avant   89,00 €', 'Contrôle freins et kit plaquettes AV   72,00 €', 'Contrôle batterie, batterie 70Ah   129,00 €']) {
      expect(ops(l).length, l).toBeGreaterThan(0);
    }
    expect(ops('CONTROLE DISQUES AV   0,00')).toHaveLength(0);
  });
});
