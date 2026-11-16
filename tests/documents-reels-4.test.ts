import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import { SEUIL_LECTURE_ACCEPTEE } from '../src/core/cockpit.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Quatrième série de scripts/photos-test/corpus-reel.mjs (carte verte, amende de stationnement, procès-verbal de moto…).
 * Textes lus sur les photos. Chaque cas vérifie la bonne valeur et, dans le même test, que la mauvaise n'est pas affirmée.
 */
const trouve = (f: FaitExtrait[], p: string) => f.find((x) => x.predicat === p);
const date = (f: FaitExtrait[], p: string) => { const v = trouve(f, p)?.valeur; return v?.type === 'date' ? v.date : null; };

const CARTE_VERTE = "CARTE INTERNATIONALE D'ASSURANCE AUTOMOBILE\nINTERNATIONAL MOTOR INSURANCE CARD\n1. Valable du / Valid from  au / to (inclus)  Code pays / Code de l'assureur /Numéro\n01/01/2026  31/12/2026  F / 412 / 88 015 774\n-__ation / Registration n°  4. Catégorie du véhicule  5. Marque du véhicule\nGF-903-LM  A  KIA\n6. Validité territoriale\nA B BG CY CZ D DK E EST F FIN GB GR H HR I IRL IS L LT LV M N NL P PL RO S SK SLO CH AND SRB\n8. Nom et adresse du souscripteur  9. Délivrée par\nM. FAURE THOMAS  ALPES ASSURANCES MUTUELLES\n12 AVENUE JEAN JAURÈS - 38000 GRENOBLE  Bureau central français\nCette carte doit être présentée en cas de contrôle à l'étranger. Contrat n° 88 015 774, renouvelé le 15/12/2025.\n";
const CARTE_VERTE_FROISSEE = "CARTE INTERNATIONALE D'ASSURANCE AUTOMOBILE\nINTERNATIONAL MOTOR INSURANCE CARD\n1.Valable du/Vad from  au /to (inclus)  2.Code pays / Code de l'assureur/ Numéro\n01/01/2026  31/12/2026  F/412/88 015774\nCatégorie du véhicule  5.MAruu d veficule\nLaeo3-M  GF-903-LM  A\n6. Validité territoriale\nA B BG CY CZ D DK E EST F FIN GB GR H HR I IRL IS L LT LV M N NL P PL RO S SK SLO CH AND SRB\n8Nom et adresse du souscripteur  9. Délivrée par\nM. FAURE THOMAS  ALPES ASSURANCES MUTUELLES\nFAENUE JEAN JAURES- GRENOBLE  Bureau central français\nCette carte doit être présentée en cas de contrôle à l'étranger. Contrat n° 88 015 774, renouvelé le 15/12/2025.\n";
const STATIONNEMENT = "RÉPUBLIQUE FRANÇAISE  AVIS DE CONTRAVENTION\nCentre national de traitement (spécimen fictif)  N° 7 104 662 908 - édité le 15/02/2026\nM. ROUSSELANTOINE\n3 PLACE DU MARCHE\n59000 LILLE\nDate et heure de linfraction  11/02/2026 à 08 h 12\nNature  ARRÉT OU STATIONNEMENT GÉNANT D'UN VÉHICULE SUR UN TROTTOIR (Art. R. 417-10 du COde de la rOUTe)\nLieu  RUE NATIONALE - 59000 LILLE\nVéhicule  PEUGEOT - HB-217-KC - FRANCE\nClasse  Contravention de e classe- sans retrait de points\nMontant de l'amende forfaitaire : 135 € (amende minorée : 90 € si paiement dans les 15 jours)\nÀ défaut de paiement ou de requête en exonération dans le délai de 45 jours, l'amende sera majorée à 375 €.\n";
const CT_MOTO_FROISSE = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE DE CATÉGORIE L\nMOTO CONTRÔLE GIRONDE - Agrément S033M011 - 33600 PESSAC\nImmatriculation  Catégorie  Marque / Modèle\nF59.ZD  Le-MT2  YAMAHA MT-07\nN° d'identification  Kilométrage  Énergie\nYARN23EOKA012345  2 870 km\nDate du contrôle  Résultat  limte du proa contrle\nA - FAVORABLE  19/05/2028\nDéfaillances mineures\n4.1.2.a.1 Feu de croisement : orientation incorrecte\n5.2.3.e.1 Pneumatique AR : usure proche de la limite\nPrestation : 55,00 € TTC. Prochain contrôle dans 3 ans.\n";
const CT_MOTO = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE DE CATÉGORIE L\nMOTO CONTRÔLE GIRONDE - Agrément S033M011 - 33600 PESSAC\nImmatriculation  Catégorie  Marque / Modèle\nFR-559-ZD  L3e - MTT2  YAMAHA MT-07\nN° d'identification  Kilométrage  Énergie\nJYARN23E0KA012345  23 870 km  ES\nDate du contrôle  Résultat  Date limite du prochain contrôle\n20/05/2025  A - FAVORABLE  19/05/2028\nDéfaillances mineures\n4.1.2.a.1 Feu de croisement : orientation incorrecte\n5.2.3.e.1 Pneumatique AR : usure proche de la limite\nPrestation : 55,00 € TTC. Prochain contrôle dans 3 ans.\n";

describe('carte internationale d’assurance (carte verte)', () => {
  it('est reconnue comme attestation, et sa période lue dans les cases du dessous', () => {
    for (const texte of [CARTE_VERTE, CARTE_VERTE_FROISSEE]) {
      expect(classer([texte]).type).toBe('attestation_assurance');
      const f = extraire('attestation_assurance', [texte]);
      expect(date(f, 'assurance.debut')).toBe('2026-01-01');
      expect(date(f, 'assurance.fin')).toBe('2026-12-31');
      // « renouvelé le 15/12/2025 » n'est pas le début de la garantie.
      expect(date(f, 'assurance.debut')).not.toBe('2025-12-15');
    }
  });
});

describe('avis de contravention en cases', () => {
  it('« Date et heure de l’infraction   11/02/2026 à 08 h 12 » : la date de l’infraction, pas celle de l’édition', () => {
    const f = extraire('avis_contravention', [STATIONNEMENT]);
    expect(date(f, 'contravention.date_infraction')).toBe('2026-02-11');
    expect(date(f, 'contravention.date_envoi')).toBe('2026-02-15');
  });
});

describe('procès-verbal de moto froissé', () => {
  it('la case « Date du contrôle » est illisible : la date de droite (limite) n’est que proposée', () => {
    const ct = trouve(extraire('pv_ct', [CT_MOTO_FROISSE]), 'ct.date');
    if (ct) expect(ct.confiance).toBeLessThan(SEUIL_LECTURE_ACCEPTEE);
  });
  it('le compteur lu sur une ligne amputée (VIN de 16 caractères) n’est que proposé', () => {
    const km = trouve(extraire('pv_ct', [CT_MOTO_FROISSE]), 'odometre.releve');
    if (km) expect(km.confiance).toBeLessThan(SEUIL_LECTURE_ACCEPTEE);
  });
  it('lu net, la date et le compteur restent affirmés', () => {
    const f = extraire('pv_ct', [CT_MOTO]);
    expect(date(f, 'ct.date')).toBe('2025-05-20');
    expect(trouve(f, 'ct.date')!.confiance).toBeGreaterThanOrEqual(SEUIL_LECTURE_ACCEPTEE);
    const km = trouve(f, 'odometre.releve')!;
    expect(km.valeur).toMatchObject({ nombre: 23870 });
    expect(km.confiance).toBeGreaterThanOrEqual(SEUIL_LECTURE_ACCEPTEE);
  });
});

describe('code constructeur du VIN mal lu', () => {
  it('« WWW… » pour « WVW… » est corrigé, mais seulement proposé ; un code connu n’est jamais touché', async () => {
    const { repererVins } = await import('../src/extraction/reperage.js');
    const lu = repererVins(['N° de châssis : WWWZZZ1KZ8W123456'])[0]!;
    expect(lu.valeur).toBe('WVWZZZ1KZ8W123456');
    expect(lu.confiance).toBeLessThanOrEqual(0.6);
    // VS5 (Renault en Espagne) n'est pas « corrigé » en VSS.
    expect(repererVins(['N° de châssis : VS5RFB1KZ8W123456'])[0]!.valeur).toBe('VS5RFB1KZ8W123456');
    expect(repererVins(['N° de châssis : WVWZZZ1KZ8W123456'])[0]!.confiance).toBeGreaterThan(0.9);
  });
});
