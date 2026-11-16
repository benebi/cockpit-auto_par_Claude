import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';

/** Photos mal cadrées (scripts/photos-test : compositions de corpus-ateliers et corpus-papiers) : textes lus. */
const DEUX_FACTURES = "CARROSSERIE DES TROIS RIVIÈRES  FACTURE\nCLIM'AUTO PROVENCE - 13090 AIX-EN-PROVENCE  8 rue de l'Industrie - 25200 MONTBÉLIARD  N° CR-26-0318\nSIRET 000 000 252 00017 - TVA FR00000000252  du 09/04/2026\nFacture n° CA-2607-031\nM. PERRIN NICOLAS\nDate : 01/07/2026 · Véhicule : TOYOTA YARIS - EZ-419-WK · Km : 88 012  3 allée des Saules\n25200 MONTBÉLIARD\nRecharge climatisation R1234yf  79,00 €\nDésinfection du circuit  19,00 €  Véhicule : PEUGEOT 3008 - Immatriculation FM-512-JC - Kilométrage 74 210 km\nSinistre n° 26-88412 (franchise à la charge du client)\nTotal TTC  98,00 €\ndont TVA 20 %  16,33 €  Désignation  Qté  P.U. HT  Total HT\nBouclier avant (pare-chocs) peint  1  312,00  312,00\nPeinture et ingrédients  1  186,50  186,50\nMain-d'œuvre carrosserie (T1)  4,0 h  58,00  232,00\nTotal HT  730,50 €\nTVA 20 %  146,10 €\nTotal TTC  876,60 €\n";
const DEUX_FACTURES_BIAIS = "FA\nN° CR-26  du 09/04/202\nCARROSSERIE DES TROIS RIVIERES  CARROSSERIEBES TRUTS\nCLIM'AUTO PROVENCE - 1309O AIX-EN-PROVENCE  25200 MONTBELIARD\nFacture n° CA-2607-031\nM.PERN COUAS  25200 MONTBELIARD\nDate : 01/07/2026  .  VéhiCule : TOYOTA YARIS - EZ-419-WK * Km : 88 012\nRecharge climatisation R1234yf  79,00 €\nVéhicule : PEUGEOT 3008 - Immatriculation FM-512-1C - Kilométrage 74 210 km\nDésinfection du circuit  19,00 €  Sinistre n° 26-88412 (franchise à la charge du client)\nTotal TTC  98,00 €  P.U.HT\nDésignation  Qté\ndont TVA 20 %  16,33€\nBouclier avant (pare-chocs) peint  1  312.001\nPeinture et ingrêdients  1  186.50\nMain-d'œuvre carrosserie (T1)  4.0h  58.0\nTotal HT\nTVA20%\nTotal TTC\n";
const FACTURE_ET_ATTESTATION = "ATELIER MARCEAU & FILS  FACTURE  ASSURANCES DU BEFFROI\nMécampe pleeale-E7aos LeocEs  N° 28269219- le 2002/2926  Exteprie régie par le Code des  -S9000 LLLESEN 000 000 591\nWhee - RENALCT SCENOC II1 natrice CY 764-HD, 132 560 ken a0 Coglest\nATTESTATION PROVISOIRE D'ASSURANCE\nTravaan et pinces  HY\nDius de fen arites (pae  78.00  al s lzp loas Mestons qe  wefecue oege o-dessous esr garant en responsabte chne  (articie L. 211-1 du Code des assurances).\n42.50\nLagide de frein Dort e 03 Li et perpe de circut  14.90]  Souscripteur  Mme LEFEBVRE CAMILLE\nMalere 158  90.00  Wehicule  RENALLT CLIO V - Immatriculation GH-207-KL\nContrat  AU-26-0047312\nTheel HIT  225.40  Validité  Valable du 03/02/2026 au 02/03/2026 inclus\nTA 20%  45.08\nTatal TTC  270.48  Cette attestation provisoire sera remplacée par le eemo véhicule assuré à réception du premier réglement.\nFait à Lille, le 03/02/2026\n";
const CARTE_ET_FACTURE = "CERTIFICAT D'IMMATRICULATION  PNEUMATIQUES DU JURA  Facture w P9 251118-07\nspelcimen fictif  39300 CHAMPAGNOLE  Le 18/11/2025\n+ DX-604-GA  * 11/03/2015  02/07/2020\nVéhiCUle GA-G71-TP - SKODA OCTAVIA - COmptee : 33 105 km\nCL GARNIER THOMAS\nBI VOLISWAGEN  GOUF  WWWZZZAUZPW123456  Article  Qte  PU TTC  Total TTC\nES  *6  EURO 68  Pneu hiver 205/80 816 96H  4  109.90  49.60\nMontage, équlibrage, valve  4  15.00  60.00\nGéométrie (paralelisme)  3  64.90  84.00\nTotal TTC  563.40€\nV06 14 0  dont TW 20 %  93.93€\nhas es demodes et ssces igans  G10\n";
const PAGE_COUPEE = "ATELIER MARCEAU & FILS  FACTURE\nMécanique générale - 87000 LIMOGES  N° 2026/0219 - le 20/02/2026\nVéhicule : RENAULT SCÉNIC III immatriculé CY-764-HD, 132 560 km au compteur.\nTravaux et pièces  HT\nDisques de frein arrière (paire)  78,00\nPlaquettes de frein arrière  42,50\nLiquide de frein DOT 4 (1 L) et purge du circuit  14,90\nMain-d'œuvre 1,5 h  90,00\nTotal HT  225,40\nTVA 20 %  45,08\nTotal TTC  270,48\n";

describe('deux papiers sur une même photo', () => {
  it('deux factures, une facture et une attestation, une carte grise et une facture : non reconnus', () => {
    for (const t of [DEUX_FACTURES, DEUX_FACTURES_BIAIS, FACTURE_ET_ATTESTATION, CARTE_ET_FACTURE]) expect(classer([t]).type).toBe('inconnu');
  });

  it('une page coupée en bas reste une facture', () => {
    expect(classer([PAGE_COUPEE]).type).toBe('facture');
  });

  it('la même plaque lue deux fois, avec une lettre confondue, ne fait pas deux véhicules', () => {
    const t = 'GARAGE DU PONT\nFACTURE N° 2026-0412 du 03/03/2026\nVéhicule FM-512-JC  Km 98 450\nVidange huile 5W30  64,90\nTotal TTC  64,90 €\nRappel : véhicule FM-512-1C, prochaine vidange à 113 450 km';
    expect(classer([t]).type).toBe('facture');
  });

  it('une attestation de flotte liste plusieurs plaques et reste une attestation', () => {
    const t = "CAISSE MUTUELLE DES ARTISANS - 69003 LYON\nAttestation d'assurance - contrat flotte\nPériode de garantie : du 01/01/2026 au 31/12/2026.\nEK-410-VB  RENAULT TRAFIC\nFP-922-CN  CITROEN BERLINGO";
    expect(classer([t]).type).toBe('attestation_assurance');
  });
});

describe('véhicule de prêt', () => {
  it('la plaque du véhicule de courtoisie ne fait pas de la facture deux papiers', () => {
    const t = 'GARAGE DU PONT\nFACTURE N° 2026-0412 du 03/03/2026\nVéhicule FM-512-JC  Km 98 450\nVéhicule de courtoisie prêté : GB-301-KT (2 jours)\nVidange huile 5W30  64,90\nTotal TTC  64,90 €';
    expect(classer([t]).type).toBe('facture');
  });
});
