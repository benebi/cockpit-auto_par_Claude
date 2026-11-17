import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/** Papiers de scripts/photos-test/corpus-etrangers.mjs (étrangers ou rares) : textes lus sur les photos. */
const valeur = (f: FaitExtrait[], p: string) => { const v = f.find((x) => x.predicat === p)?.valeur; return v?.type === 'montant' ? v.centimes : v?.type === 'texte' ? v.texte : v?.type === 'date' ? v.date : null; };

const FACTURE_BELGE = "GARAGE DU BRABANT WALLON SRL  FACTURE\nChaussée de Bruxelles 210 - 1300 WAVRE  N° 26/0388\nTVA BE 0000.000.130  Date : 21/03/2026\nClient : JANSSENS PIETER - Véhicule BMW 318D - plaque 1-KBW-482 - kilométrage 112 480 km\nDescription  Montant HTVA\nVidange huile moteur 5W30 (5,2 L)  82,00\nFiltre à huile  19,00\nMain-d'œuvre entretien 1,5 h  111,00\nRecyclage huile usagée  50,00\nTotal HTVA  262,00\nTVA 21 %  55,02\nTotal TVAC  317,02 €\n";
const CERTIFICAT_BELGE = "ROYAUME DE BELGIQUE - KONINKRIJK BELGIË\nCERTIFICAT D'IMMATRICULATION - INSCHRIJVINGSBEWIJS\nspécimen fictif\nA 1-KBW-482  B 02/09/2016  17/01/2023\nC.1.1 JANSSENS c.1.2 PIETER c.1.3 RUE DE LA STATION 12, 1300 WAVRE\nD.1 BMW  D.3 318D  E WBA8E9C50GK123459\nP.1 1995  P.3 DIESEL  v.9 EURO 6\n";
const RECHNUNG = "AUTOHAUS AM RHEIN GMBH\nRheinstraße 5 - 79539 LÖRRACH\nRECHNUNG Nr. 2026-04417\nDatum: 14.05.2026 - Kennzeichen: LÖ-AR 228 - Kilometerstand: 64 210\nÖlwechsel inkl. Motoröl 5W-30  89,00\nÖlfilter  16,50\nNettobetrag  105,50\nMwSt. 19 %  20,05\nGesamtbetrag  125,55 EUR\n";
const PERMIS_SUISSE = "CONFÉDÉRATION SUISSE\nPERMIS DE CIRCULATION\nspécimen fictif\nPlaques de contrôle  GE 412 088\nDétenteur  MULLER ANNE, Rue du Rhône 8, 1204 Genève\nMarque et type  TOYOTA RAV4\nNuméro de châssis  JTMW43FV40D123456\n1re mise en circulation  05.04.2021\nLieu et date  Genève, 12.06.2024\n";
const FACTURE_FNI = "ATELIER DES ANCIENNES\n14 rue des Artisans - 78000 VERSAILLES\nFACTURE N° AA-2510-021\nDate  04/10/2025\nVéhicule  PEUGEOT 504 COUPÉ\nImmatriculation  782 KZ 75\nKilométrage  98 300 km\nVidange huile 20W50 minérale (4 L)  48,00\nFiltre à huile  16,00\nMain-d'œuvre 1 h  60,00\nTotal HT  124,00\nTVA 20 %  24,80\nTotal TTC  148,80 €\n";

describe('papiers étrangers ou rares', () => {
  it('facture belge : « Total TVAC » et TVA à 21 % donnent le total, la plaque belge n’est pas lue', () => {
    expect(classer([FACTURE_BELGE]).type).toBe('facture');
    const f = extraire('facture', [FACTURE_BELGE]);
    expect(valeur(f, 'cout.facture')).toBe(31702);
    expect(valeur(f, 'vehicule.plaque')).toBeNull();
  });

  it('certificat belge : VIN et première immatriculation lus, aucune plaque française inventée', () => {
    const f = extraire('carte_grise', [CERTIFICAT_BELGE]);
    expect(valeur(f, 'vehicule.vin')).toBe('WBA8E9C50GK123459');
    expect(valeur(f, 'vehicule.date_premiere_immatriculation')).toBe('2016-09-02');
    expect(valeur(f, 'vehicule.plaque')).toBeNull();
  });

  it('facture allemande lue en mots français, tout seulement proposé ; permis de circulation suisse non reconnu', () => {
    // Depuis le 17/11 (frontaliers) : « Rechnung », « MwSt », « Ölwechsel » sont lus comme « Facture », « TVA », « Vidange ».
    expect(classer([RECHNUNG]).type).toBe('facture');
    const faits = extraire('facture', [RECHNUNG]);
    expect(faits.find((f) => f.predicat === 'cout.entretien' || f.predicat.startsWith('cout.'))?.valeur).toMatchObject({ centimes: 12555 });
    expect(faits.every((f) => f.confiance < 0.6)).toBe(true);
    expect(classer([PERMIS_SUISSE]).type).toBe('inconnu');
  });

  it('facture d’un véhicule en plaque FNI : la plaque est lue après son libellé', () => {
    expect(valeur(extraire('facture', [FACTURE_FNI]), 'vehicule.plaque')).toBe('782 KZ 75');
  });
});

describe('plaque FNI : jamais une motorisation', () => {
  it('« 1.4 HDI 70 » après « Véhicule : » n’est pas une ancienne plaque', () => {
    const t = 'GARAGE MARTINEAU  FACTURE\nVéhicule : CITROEN C3 1.4 HDI 70  IMMAT. : D5-84O-LK\nTOTAL TTC  314,16 €';
    expect(valeur(extraire('facture', [t]), 'vehicule.plaque')).not.toBe('4 HDI 70');
    const u = 'GARAGE MARTINEAU  FACTURE\nVéhicule : PEUGEOT 206 2.0 HDI 90\nTOTAL TTC  314,16 €';
    expect(valeur(extraire('facture', [u]), 'vehicule.plaque')).toBeNull();
  });
});

describe('plaque FNI : une puissance n’écarte pas une vraie plaque', () => {
  it('« Immatriculation 1234 CV 75 » est lue, « Véhicule : RENAULT CLIO 90 CV 16 » ne l’est pas', () => {
    const t = 'ATELIER DES ANCIENNES  FACTURE\nImmatriculation  1234 CV 75\nTOTAL TTC  148,80 €';
    expect(valeur(extraire('facture', [t]), 'vehicule.plaque')).toBe('1234 CV 75');
    const u = 'ATELIER DES ANCIENNES  FACTURE\nVéhicule : RENAULT CLIO 90 CV 16\nTOTAL TTC  148,80 €';
    expect(valeur(extraire('facture', [u]), 'vehicule.plaque')).toBeNull();
  });
});

describe('plaque FNI sous l’en-tête de sa case', () => {
  it('« Iemmatriculation » en tête de colonne, « 4512 RT 29 » en début de ligne dessous : lue ; sans en-tête, rien', async () => {
    const { detecterVehicule } = await import('../src/extraction/reperage.js');
    const t = 'PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nIemmatriculation  Marque Modte  Lére mise en circulation\n4512 RT 29  RENAULT 4L  11/04/1979\n';
    expect(detecterVehicule([t])[0]?.valeur).toEqual({ type: 'texte', texte: '4512 RT 29' });
    expect(detecterVehicule([t.replace('Iemmatriculation', 'Margie/ Mode')])).toEqual([]);
  });
});
