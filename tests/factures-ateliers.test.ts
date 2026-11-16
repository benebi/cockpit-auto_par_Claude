import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/** Factures de scripts/photos-test/corpus-ateliers.mjs (autres enseignes) et papiers voisins : textes lus sur les photos. */
const operations = (f: FaitExtrait[]) => f.filter((x) => x.predicat === 'operation.realisee').map((x) => (x.valeur.type === 'operation' ? x.valeur.libelle : ''));
const montant = (f: FaitExtrait[]) => { const v = f.find((x) => x.predicat === 'cout.facture')?.valeur; return v?.type === 'montant' ? v.centimes : null; };

const AVOIR_FLOU = "GARAGE MECA-SERVICES BRESSE\nRoute de LyOn - O1OOO BOURG-EN-BRESSE\nAVOIR N* AV-2025-0014\nDate : 09/12/2025 - Client: SCHMITT LUCIE - VeNiCule DV-883-NS\nSur facture 8° 2025-12-0087 du 02/12/2025\nRemise comm  erciale sur kit de distribution  40.00\nTVA 20 %  8.00\nTotal TTC à rembourser  -48,00€\n";
const FREINS_FROISSE = "ATELIER MARCEAU & FILS  FACTURE\nMécanique générale - 87000 LIMOGES  N° 2026/0219 - le 20/02/2026\nVéhicule : RENAULT SCÉNIC I1I immatriculé CY-764-HD, 132 560 km au compteur.\nTravaux et pièces  HT\nDisques de frein arrière (paire)  78,00\nPiaquettes de frein arrière  42,50\nLiquide de frein DOT 4 (1 L) et purge du circuit  14,90\nMain-d'œuvre 1,5 h  90,00\nTotal HT  225,40\nTVA 20 %  45,08\nTotal TTC  270,48\n";
const CONCESSION = "AUTOMOBILES DU VAL DE LOIRE  FACTURE ATELIER\nConcessionnaire - 45000 ORLÉANS  OR n° 61-0045812\nDate de facture : 12/06/2026\nImmatriculation  Modèle  Kilométrage  Mise en circulation\nFW-230-LB  CITROËN C5 AIRCROSS  61 234  14/03/2022\nRévision selon préconisations constructeur\nDésignation  Montant HT\nHuile moteur 0W30 (5 L)  64,50\nFiltre à huile  18,90\nFiltre d'habitacle  29,90\nBalais d'essuie-glace avant  34,90\nForfait main-d'œuvre révision  119,00\nContrôle de l'usure des plaquettes : bon état  0,00\nTotal HT  267,20\nTVA 20 %  53,44\nTotal TTC  320,64\nProchain entretien : 81 234 km ou 12/06/2027.\n";
const COMMANDE = "pieces-auto-direct (fictif)\nConfirmation de votre commande n° 7741-2026-55120\nBonjour Nicolas, merci pour votre commande du 14/05/2026. Compatible avec : PEUGEOT 3008 (FM-512-JC).\nArticle  Qté  Prix\nJeu de 4 plaquettes de frein avant  1  32,90 €\nDisques de frein avant (x2)  1  68,40 €\nLivraison en point relais  1  4,90 €\nTotal TTC  106,20 €\nVotre facture sera disponible dans votre espace client à l'expédition. Livraison estimée le 19/05/2026.\n";
const CARROSSERIE = "CARROSSERIE DES TROIS RIVIÈRES  FACTURE\n8 rue de l'Industrie - 25200 MONTBÉLIARD  N° CR-26-0318\nSIRET 000 000 252 00017 - TVA FR00000000252  du 09/04/2026\nM. PERRIN NICOLAS\n3 allée des Saules\n25200 MONTBÉLIARD\nVéhicule : PEUGEOT 3008 - Immatriculation FM-512-JC - Kilométrage 74 210 km\nSinistre n° 26-88412 (franchise à la charge du client)\nDésignation  Qté  P.U. HT  Total HT\nBouclier avant (pare-chocs) peint  1  312,00  312,00\nPeinture et ingrédients  1  186,50  186,50\nMain-d'œuvre carrosserie (T1)  4,0 h  58,00  232,00\nTotal HT  730,50 €\nTVA 20 %  146,10 €\nTotal TTC  876,60 €\n";

describe('factures d’autres ateliers', () => {
  it('un avoir lu flou (« AVOIR N* », « à rembourser ») n’est pas une facture', () => {
    expect(classer([AVOIR_FLOU]).type).toBe('inconnu');
  });

  it('« Piaquettes » lu sur une photo froissée reste un remplacement de plaquettes', () => {
    const libelles = operations(extraire('facture', [FREINS_FROISSE]));
    expect(libelles.some((l) => /^Plaquettes de frein arri/.test(l))).toBe(true);
    expect(montant(extraire('facture', [FREINS_FROISSE]))).toBe(27048);
  });

  it('révision en concession : le contrôle des plaquettes en bon état n’est pas un remplacement', () => {
    const f = extraire('facture', [CONCESSION]);
    const libelles = operations(f);
    expect(libelles.some((l) => /plaquette/i.test(l))).toBe(false);
    expect(libelles.some((l) => /filtre d.habitacle/i.test(l))).toBe(true);
    expect(montant(f)).toBe(32064);
  });

  it('carrosserie : facture reconnue, aucune opération d’entretien inventée', () => {
    expect(classer([CARROSSERIE]).type).toBe('facture');
    expect(operations(extraire('facture', [CARROSSERIE]))).toEqual([]);
  });

  it('une commande de pièces en ligne n’est pas une facture de travaux', () => {
    expect(classer([COMMANDE]).type).toBe('inconnu');
  });
});

describe('avoir : seulement le titre suivi de son numéro', () => {
  it('« nous avoir notifié », « avoir noté » en pied de page n’écartent pas une vraie facture', () => {
    const t = 'GARAGE DU PONT\nFACTURE N° 2026-0412\nDate : 03/03/2026  Immat. FB-224-QM  Km 98 450\nVidange huile 5W30  64,90\nFiltre à huile  14,50\nTotal TTC  79,40 €\nMerci de nous avoir notifié tout changement d’adresse. Nous espérons avoir noté vos remarques.';
    expect(classer([t]).type).toBe('facture');
    expect(classer(['GARAGE DU PONT\nAVOIR N° AV-2026-0007\nTotal TTC à rembourser  -20,00 €']).type).toBe('inconnu');
  });
});
