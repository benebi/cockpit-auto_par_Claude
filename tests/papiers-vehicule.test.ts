import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import { SEUIL_LECTURE_ACCEPTEE } from '../src/core/cockpit.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Papiers de scripts/photos-test/corpus-papiers.mjs (attestations d'autres assureurs, papiers voisins) : textes lus sur les photos.
 */
const trouve = (f: FaitExtrait[], p: string) => f.find((x) => x.predicat === p);
const val = (f: FaitExtrait[], p: string) => { const v = trouve(f, p)?.valeur; return v?.type === 'date' ? v.date : null; };
const sur = (f: FaitExtrait[], p: string) => (trouve(f, p)?.confiance ?? 0) >= SEUIL_LECTURE_ACCEPTEE;

const PROVISOIRE = "ASSURANCES DU BEFFROI\nEntreprise régie par le Code des assurances - 59000 LILLE - SIREN 000 000 591\nATTESTATION PROVISOIRE D'ASSURANCE\nNous soussignés, Assurances du Beffroi, attestons que le véhicule désigné ci-dessous est garanti en responsabilité civile\n(article L. 211-1 du Code des assurances).\nSouscripteur  Mme LEFEBVRE CAMILLE\nVéhicule  RENAULT CLIO V - immatriculation GH-207-KL\nContrat  AU-26-0047312\nValidité  Valable du 03/02/2026 au 02/03/2026 inclus\nCette attestation provisoire sera remplacée par le mémo véhicule assuré à réception du premier règlement.\nFait à Lille, le 03/02/2026\n";
const SCOOTER = "MOTARDS ASSURÉS DU SUD-OUEST  MÉMO VÉHICULE ASSURÉ\n33000 BORDEAUX - courtier ORIAS 00 000 333  Deux-roues motorisé\nAssuréM. DUBOS JULIEN  N° de contrat 2RM-0912-55841\nVéhicule YAMAHA XMAX 125 (sCooter)  Immatriculation FZ-338-RD\nDate d'effet 15/09/2025  Date d'échéance 14/09/2026\nGaranties : responsabilité civile, protection du conducteur, vol et incendie. Équipement du pilote couvert jusqu'à 1 500 €.\n";
const SCOOTER_ABIME = "MOTARDS ASSURÉS DU SUD-OUEST  MÉMO VÉHICULE ASSURÉ\nDeux-roues motorisé\n33000 BORDEAUX - COurtier ORIAS 00 000 333\nAS M. DUBOS JULIEN  d2RM-0912-55841\nvehicule YAMAHA XMAX 125 (SCooter)  immatriculation FZ-338-RD\nDase d'eter 15/09/2025  Date d'echéance 14/09/2026\nGaranties : responsabilité civile, protection du conducteur, vol et incendie. Equipement du pilote couvert jusqu'à 1 500 €.\n";
const CESSION = "DÉCLARATION DE CESSION D'UN VÉHICULE\ncerfa n° 15776 (spécimen fictif)\nNuméro d'immatriculation  DX-604-GA\nDate de première immatriculation  11/03/2015\nNuméro d'identification du véhicule  WVWZZZAUZFW123456\nMarque / Dénomination commerciale  VOLKSWAGEN GOLF\nKilométrage inscrit au compteur  142 300 km\nL'ancien propriétaire : M. GARNIER THOMAS, cède le véhicule le 18/10/2026 à 14 h 30.\nLe nouveau propriétaire : Mme BLANC SOPHIE, 3 rue Neuve, 35000 RENNES.\nCertificat d'immatriculation remis barré, avec la mention « vendu le » ou « cédé le » et l'heure de la cession.\n";
const ECHEANCE = "ASSURANCES DU BEFFROI\nMme LEFEBVRE CAMILLE\n9 rue Solférino\n59000 LILLE\nAVIS D'ÉCHÉANCE\nContrat automobile AU-26-0047312 - véhicule GH-207-KL. Échéance principale du 03/02/2027.\nCotisation annuelle TTC  684,20 €\nDont taxes  173,10 €\nPrélèvement le  05/02/2027\nVotre attestation (mémo véhicule assuré) pour la nouvelle période vous sera adressée après paiement.\n";
const RESILIATION = "MOTARDS ASSURÉS DU SUD-OUEST\nM. DUBOS JULIEN\n12 cours Victor-Hugo\n33000 BORDEAUX\nBordeaux, le 20/08/2026\nObjet : confirmation de résiliation\ncscnacoraanvc\ncompter du 14/09/2026 à 24 h. Aucune attestation ne pourra être délivrée au-delà de cette date.\n";
const FLOTTE = "CAISSE MUTUELLE DES ARTISANS - 69003 LYON\nAttestation d'assurance - contrat flotte\nEntreprise assurée : SARL BÂTI-RHÔNE, 14 rue Garibaldi, 69006 LYON. Contrat flotte n° FL-2026-00813.\nPériode de garantie : du 01/01/2026 au 31/12/2026.\nImmatriculation  Véhicule  Usage\nEK-410-VB  RENAULT TRAFIC  Professionnel\nFP-922-CN  CITROEN BERLINGO  Professionnel\nGD-057-HT  PEUGEOT PARTNER  Professionnel\n";
const CARTE_FLOUE = "RÉPUBLIQUE FRANÇAISE  CERTIFICAT D'IMMATRICULATION\nPECMEN RICTS\nA EB-SI3PZ  F2 1052\n8  21/06/2016  G 1251\nROUXALEXANDRE  112092019\nC.J S IMAPASSE DES LILAS 44300 NANTES  J ML\nRENAULT\nD.2  RIAGXS  P1 1461\n0.3  CAPTUR  P3\nE VF1RJA00K6L234578  PS  5\n718/2007-1362  2014W\nX1\n";

describe('papiers du véhicule, autres présentations', () => {
  it('une attestation provisoire d’assurance est reconnue et datée', () => {
    expect(classer([PROVISOIRE]).type).toBe('attestation_assurance');
    const f = extraire('attestation_assurance', [PROVISOIRE]);
    expect(val(f, 'assurance.debut')).toBe('2026-02-03');
    expect(val(f, 'assurance.fin')).toBe('2026-03-02');
  });

  it('mémo en colonnes : « Date d’effet » et « Date d’échéance » donnent la période', () => {
    expect(classer([SCOOTER]).type).toBe('attestation_assurance');
    const f = extraire('attestation_assurance', [SCOOTER]);
    expect(val(f, 'assurance.debut')).toBe('2025-09-15');
    expect(val(f, 'assurance.fin')).toBe('2026-09-14');
    expect(sur(f, 'assurance.debut')).toBe(true);
  });

  it('libellé de la date d’effet abîmé : la période est seulement proposée', () => {
    const f = extraire('attestation_assurance', [SCOOTER_ABIME]);
    expect(val(f, 'assurance.debut')).toBe('2025-09-15');
    expect(sur(f, 'assurance.debut')).toBe(false);
  });

  it('flotte : la période est lue', () => {
    expect(classer([FLOTTE]).type).toBe('attestation_assurance');
    expect(val(extraire('attestation_assurance', [FLOTTE]), 'assurance.debut')).toBe('2026-01-01');
  });

  it('une déclaration de cession n’est pas une carte grise, même si elle en recopie les champs', () => {
    expect(classer([CESSION]).type).toBe('inconnu');
  });

  it('avis d’échéance et courrier de résiliation ne sont pas des attestations', () => {
    expect(classer([ECHEANCE]).type).toBe('inconnu');
    expect(classer([RESILIATION]).type).toBe('inconnu');
  });

  it('carte grise floue, « B » lu « 8 » sans ponctuation : la date est proposée, pas affirmée', () => {
    const f = extraire('carte_grise', [CARTE_FLOUE]);
    expect(val(f, 'vehicule.date_premiere_immatriculation')).toBe('2016-06-21');
    expect(sur(f, 'vehicule.date_premiere_immatriculation')).toBe(false);
  });
});
