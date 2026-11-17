import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { composantsDe } from '../src/core/composants.js';
import { CONFIANCE_PHOTO_PAS_NETTE } from '../src/extraction/lectureOptique.js';
import { SEUIL_LECTURE_ACCEPTEE } from '../src/core/cockpit.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Troisième série de scripts/photos-test/corpus-reel.mjs (garage indépendant, mécanicien à domicile, voiture électrique,
 * ancien procès-verbal, utilitaire, concession, devis et ticket de chaîne, bon de livraison). Textes lus sur les photos.
 * Chaque cas vérifie la bonne valeur et, dans le même test, que la mauvaise n'est pas affirmée.
 */
const date = (f: FaitExtrait[], p: string) => { const v = f.find((x) => x.predicat === p)?.valeur; return v?.type === 'date' ? v.date : null; };
const operations = (f: FaitExtrait[]) => f.filter((x) => x.predicat === 'operation.realisee').map((x) => (x.valeur.type === 'operation' ? x.valeur.libelle : ''));

const UTILITAIRE_FROISSE = "CT POIDS ET UTILITAIRES  PROCÉS-VERBAL DE CONTRÔLE TECHNIQUE\nParc d'activités-3700 MÉRIGNAC  Agrément S033U219  VÉHICULE DE CATÉGORIE N1\nImmatriculation  Genre / Carrosserie  Kilométrage\nED-447-WB  CTTE / FOURGON  218 900 km\nN° d'identification  Marque / Modèle  Énergie\nVF7YCBMFC12345678  CITROEN JUMPY\nDate du contrôle  Résultat  Prochain contrôle périodique avant le\n1104/2025  A - FAVORABLE  14/04/2026\nContrôle complémentaire (pollution) : prochain contrôle complémentaire à effectuer avant le 14/10/2025.\nDéfaillances mineures\n6.1.6.a.1 Portes : charnière usée AR\n1.4.1.a.1 Frein de stationnement : efficacité insuffisante d'un côté\nContrôleur 033U2190 - Prestation 92,00 € TTC\n";
const REVISION_ELECTRIQUE = "ÉLECTRO GARAGE LYON SUD  Atelier véhicules électriques et hybrides\n45 boulevard de l'Industrie - 69200 VÉNISSIEUX - SIRET 000 000 692 00027 - Agrément IRVE\nFacture n°  FE-26-00118  Date de facture  22/01/2026\nImmatriculation  GE-245-NA  VIN  VF1AG000X67452318\nModèle  RENAULT ZOE R135  Kilométrage  41 870 km\nRévision constructeur 2 ans / 30 000 km\nRemplacement filtre d'habitacle à charbon actif  42,00\nRemplacement liquide de frein DOT 4 (purge complète)  68,00\nContrôle batterie de traction (état de santé : 92 %)  45,00\nMise à jour logiciel  0,00\nTotal HT  158,08\nTVA 20 %  31,62\nTotal TTC  189,70 €\nAucune vidange : moteur électrique. Prochaine révision dans 2 ans ou à 71 870 km.\n";
const GARAGE_INDEPENDANT = "Garage Moreau & Fils\nMécanique - Carrosserie - Toutes marques  FACTURE N° 2025-0087\n12 route de Saumur - 49400 DISTRÉ  Le 05/02/2025\nTél. 02 00 00 49 40\nSIRET 000 000 412 00011 - TVA FR 00 000000412\nClient : M. et Mme BRUNET - 3 impasse des Vignes - 49400 SAUMUR\nVéhicule  Immatriculation  Kms  Mise en circulation\nRENAULT CLIO III 1.5 DCI  CL-552-EK  132.450  18/04/2012\nDésignation  Qté  P.U. HT  Montant HT\nHuile moteur 5W40 (bidon 5 L)  1  38,50  38,50\nFiltre à huile  1  11,20  11,20\nFiltre à air  1  17,40  17,40\nMain d'œuvre vidange + filtres  1,5 h  62,00  93,00\nContrôle niveaux et pression des pneus  1  0,00  0,00\nRecherche bruit train avant (essai routier)  0,5 h  62,00  31,00\nIngrédients et déchets  1  27,00  27,00\nTotal HT  218,10\nTVA 20 %  43,62\nNET A PAYER  261,72 €\nObservations : rotule de direction avant gauche avec jeu léger, à surveiller. Plaquettes avant à 40 %.\nRèglement à réception. Pénalités de retard : 3 fois le taux d'intérêt légal. Indemnité forfaitaire de recouvrement : 40 €.\n";

describe('procès-verbal d’utilitaire dont la case du contrôle est illisible (« 1104/2025 »)', () => {
  it('la date de la colonne « Prochain contrôle … avant le » n’est jamais prise pour celle du contrôle', () => {
    const f = extraire('pv_ct', [UTILITAIRE_FROISSE]);
    expect(date(f, 'ct.date')).not.toBe('2026-04-14');
    expect(date(f, 'ct.date_validite')).toBe('2026-04-14');
  });
});

describe('ce qui est écrit sur la facture sans avoir été fait', () => {
  it('« Aucune vidange : moteur électrique » n’est pas une vidange ; le filtre d’habitacle et le liquide de frein, si', () => {
    const ops = operations(extraire('facture', [REVISION_ELECTRIQUE]));
    // « Révision constructeur … (sans vidange) » : la révision reste, sans remettre à zéro le rappel de vidange.
    expect(ops.some((o) => composantsDe(o).some((c) => c.id === 'vidange'))).toBe(false);
    expect(ops.some((o) => /vidange/i.test(o) && !/sans vidange/i.test(o))).toBe(false);
    expect(ops.some((o) => /habitacle/i.test(o))).toBe(true);
    expect(ops.some((o) => /liquide de frein/i.test(o))).toBe(true);
  });

  it('« Contrôle niveaux et pression des pneus » n’est pas un changement de pneus ; la vidange et les filtres, si', () => {
    const ops = operations(extraire('facture', [GARAGE_INDEPENDANT]));
    expect(ops.some((o) => /pneu/i.test(o))).toBe(false);
    expect(ops.some((o) => /huile moteur|vidange/i.test(o))).toBe(true);
    // Un vrai remplacement reste compté, même avec le mot « pression ».
    const vrai = operations(extraire('facture', ['FACTURE\nDate : 05/02/2025\nRemplacement 2 pneus AV et contrôle pression  180,00\nTotal TTC  180,00\n']));
    expect(vrai.some((o) => /pneu/i.test(o))).toBe(true);
    // Une vidange ou des plaquettes facturées avec un contrôle des niveaux sur la même ligne restent faites.
    for (const l of ['Vidange moteur + contrôle des niveaux   89,00 €', 'Forfait vidange avec vérification niveaux et pression pneus   119,00 €',
      'Vidange huile 5W30, filtre à huile, contrôle niveaux   129,90 €', 'Plaquettes avant, contrôle pression pneus   145,00 €']) {
      expect(operations(extraire('facture', [`FACTURE\nDate : 05/02/2025\n${l}\nTotal TTC  145,00\n`])).length, l).toBeGreaterThan(0);
    }
  });
});

describe('photo pas nette avant lecture', () => {
  it('le plafond de confiance de page fait proposer même une valeur sûre à 0,95', () => {
    const facteur = Math.min(1, CONFIANCE_PHOTO_PAS_NETTE / 0.95) * 0.97;
    expect(0.95 * facteur).toBeLessThan(SEUIL_LECTURE_ACCEPTEE);
  });
});

const TICKET_DE_CHAINE = "MIDI AUTO RAPIDE\nMagasin 212 - Avenue de Grasse\n06400 CANNES\nSIRET 000 000 212 00212\nFACTURE 212-0057731\nVEHICULE DQ-871-ZN\nCITROEN C3 1.4 HDI\nKm compteur  156700\nOFFRE VIDANGE ECO 5W30  69,90\n..\nFILTRE HUILE  15,00\n.  -.\nRECYCLAGE HUILE  5,00\nTOTAL TTC  89,90\nDONT TVA 20%  14,98\n.\nCB SANS CONTACT  89,90\nPROCHAINE VIDANGE : 171700 KM\n03/05/2025 11:08 CAISSE 2\nMERCI ET A BIENTOT\n";

describe('facture de chaîne rapide sur ticket', () => {
  it('l’horodatage « 03/05/2025 11:08 CAISSE 2 » date la facture, même sous « Prochaine vidange » ; une date d’entrée horodatée, non', () => {
    expect(date(extraire('facture', [TICKET_DE_CHAINE]), 'document.date')).toBe('2025-05-03');
    const entree = extraire('facture', ['FACTURE\nEntrée atelier 21/10/2025 08:15\nVidange  45,00\nTotal TTC  45,00\n']);
    expect(date(entree, 'document.date')).toBeNull();
  });
});
