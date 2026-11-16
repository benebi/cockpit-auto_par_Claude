import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Procès-verbaux en cases lus sur des photos de feuilles très froissées (scripts/photos-test/corpus-reel.mjs, scénario
 * froisse-fort) : une case d'en-tête sautée ou un libellé abîmé ne doit jamais faire affirmer la mauvaise date.
 * Chaque cas vérifie, dans le même test, que la valeur dangereuse n'est pas appliquée d'office (confiance sous 0,6).
 */
const fait = (faits: FaitExtrait[], predicat: string) => faits.find((f) => f.predicat === predicat);
const date = (faits: FaitExtrait[], predicat: string) => { const v = fait(faits, predicat)?.valeur; return v?.type === 'date' ? v.date : null; };

const CONTRE_VISITE_FROISSEE = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nSÉCURITÉ CONTRÔLE 35 - Agrément S035C221 - 4 rue de la Rigourdière - 35510 CESSON-SÉVIGNE\nImmatriculation  VOL KAGEN  Désignation commerciale  POLO  E\nCX-705-RA\nNuméro d'identification du véhicule  Numero d'identitication du véficule  1ére mise en circulation  Kilométra per\n12/07/2013  1187644\nType de contrôle  Date du controle  Date du conirdle  Résuiltat\nContrôle technique périodique  S - DÉFAvORABLE pour défaiflances majeures\nSuite à donner\nContre-visite à effectuer avant le 07i1zizo25. Passé ce délai, un contrôle technique complet sera nécessaire.\nDéfaillances majeures (contre-visite obligatoire)\n11.. Dq  iqe  AG\n4.5.2.a.2 Feux de brouillard arrière : source lumineuse défectueuse\nDéfaillances mineures\nMesures : C0 0,12 % - lambda 1,01 - efficacité de freinage 61 % - déséquilibre AR 22 %\nContrôleur n° 035C2217. Validité du visa en cas de contre-visite favorable : jusqu'au 07/10/2027. Montant de la prestation : 79,00 € TTC, contre-visite 15,00 €\nTTC.\n";
const FAVORABLE_FROISSE = "CONTRÔLE AUTO DU LITTORAL  PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre agréé n° S056T104  D'UN VÉHICULE LÉGER\nZA de Kerpont - 56850 CAUDAN\nTél. 02 00 00 56 85  N° du procès-verbal : 25168004127\nLimite de validite\nNature du contrôle  Date du contrôle  Résultat du contrôle\nVisite technique périodique  17/06/2025  A - FAVORABLE  16/06/2027\nImmatriculation et pays  Date de lere mise en clation  Date d'immatriculation  Kilométrage relevé\nFA-218-NV F  24/09/2018  24/09/2018  104 233 km\nN° dans la série du type (VIN)  Marque / Désignation commerciale  Catégorie / Énergie\nVF7SXHMZ6FT542187  CITROEN C4 CACTUS  M1//GO\nDocument présenté  Contrôleur agréé\nCertificat d'immatriculation  n056T1042Y.GUEGAN\nDÉFAILLANCES ET NIVEAUX DE GRAVITÉ\nDéfaillances mineures\n1.1.13.a.1 Garnitures ou plaquettes de freins : usure prononcée AV\n4.1.2.a.1 Orientation des feux de croisement : mauvaise orientation D\n5.2.3.e.1 Pneumatiques : usure irrégulière ARG, ARD\n6.1.9.b.1 Autres systèmes et composants : capot de protection manquant\nMESURES RELEVÉES\nFreinage - efficacité globale frein de service : 68 % - frein de stationnement : 27 %\nDéséquilibre essieu 1 : 6 % - essieu 2 : 11 %\nPollution: opacité des fumées 0,42 m-1 (limite 1,50)\nRipage essieu avant :2 m/km\nLes défailances mineures constatées n'obligent pas à une contre-visite mais doivent être réparées. Le contrôle technique ne dispense pas de\nl'entretien régulier du véhicule. Prochain contrôle technique à effectuer avant la date limite de validité indiquée ci-dessus.\nSignature du contrôieur  Facture n° 25-004127 : 78,00 € TTC\n";

describe('procès-verbal défavorable sur feuille froissée', () => {
  it('« validité du visa en cas de contre-visite favorable : jusqu’au … » n’est jamais la limite de la contre-visite', () => {
    const f = extraire('pv_ct', [CONTRE_VISITE_FROISSEE]);
    expect(date(f, 'ct.date_limite_contre_visite')).not.toBe('2027-10-07');
    expect(date(f, 'ct.date_validite')).toBeNull();
  });

  it('« 07i1zizo25 » (un 2 lu z) se lit 07/12/2025, proposée : sans date du contrôle, la fenêtre des deux mois n’est pas vérifiable', () => {
    const f = extraire('pv_ct', [CONTRE_VISITE_FROISSEE]);
    expect(date(f, 'ct.date_limite_contre_visite')).toBe('2025-12-07');
    expect(fait(f, 'ct.date_limite_contre_visite')!.confiance).toBeLessThan(0.6);
  });

  it('la phrase « Contre-visite à effectuer avant le … » sous l’en-tête n’est pas la date du contrôle', () => {
    const f = extraire('pv_ct', [CONTRE_VISITE_FROISSEE]);
    expect(date(f, 'ct.date')).not.toBe('2025-12-07');
  });
});

describe('procès-verbal favorable dont la case « Limite de validité » est lue sur la ligne du dessus', () => {
  it('la date du contrôle n’est pas la limite de validité ; proposée, car rien ne prouve plus quelle case est laquelle', () => {
    const f = extraire('pv_ct', [FAVORABLE_FROISSE]);
    expect(date(f, 'ct.date')).toBe('2025-06-17');
    expect(fait(f, 'ct.date')!.confiance).toBeLessThan(0.6);
    expect(date(f, 'ct.date_validite')).toBe('2027-06-16');
  });

  it('sans case de validité, la date la plus récente de la ligne reste celle du contrôle (mise en circulation avant)', () => {
    const f = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate de 1re mise en circulation  Date du contrôle\n12/03/2016  14/05/2025\n']);
    expect(date(f, 'ct.date')).toBe('2025-05-14');
  });
});

const TRES_FLOU = "972\nProcès-verbal de contrôle technique\npériodique\nDate de Ire mise en  Date du  Kilométrage inscrit au\nImmatriculation  circulation  controle  compteur\nXW-073-RR  03/10/2006  22/01/2022  27448\nN dans la série du type (VIN)  Marque  Energle\nVMX92879879224352  TOYOTA  ES\nRésultat du  Prochain contrôle à effectuer\nNature du contrôle\navant le\ncanmtYtaYelowb\nVisite technique\nFavorable (A)  21/07/2024\npériodique\nDéfaillances mineures\n11.11 Gariures o plaquette de frn usure pronce AVG\n5.2.3e.1 Pseumatique : prodondeur des sculptures proche de la limite ARD\nd\n";

describe('date du contrôle qui contredit l’échéance imprimée', () => {
  it('« 22/01/2022 » lu pour « 22/07/2022 » alors que le PV porte « 21/07/2024 » : la date est proposée, pas appliquée', () => {
    const f = extraire('pv_ct', [TRES_FLOU]);
    expect(date(f, 'ct.date')).toBe('2022-01-22');
    expect(fait(f, 'ct.date')!.confiance).toBeLessThan(0.6);
  });

  it('une date du contrôle cohérente avec sa validité reste affirmée', () => {
    const f = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nNature du contrôle  Date du contrôle  Résultat du contrôle  Limite de validité du contrôle\nVisite technique périodique  17/06/2025  A - FAVORABLE  16/06/2027\n']);
    expect(date(f, 'ct.date')).toBe('2025-06-17');
    expect(fait(f, 'ct.date')!.confiance).toBeGreaterThanOrEqual(0.9);
  });
});

describe('un résultat en toutes lettres ne dépend pas d’une date réparée voisine', () => {
  it('« S - DÉFAVORABLE » reste affirmé quand la limite « 07/1zi2o25 » est réparée (et proposée)', () => {
    const t = 'PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nType de contrôle  Date du contrôle  Résultat\nContrôle technique périodique  08/10/2025  S - DÉFAVORABLE pour défaillances majeures\nSuite à donner\nContre-visite à effectuer avant le 07/1zi2o25. Passé ce délai, un contrôle technique complet sera nécessaire.\n';
    const f = extraire('pv_ct', [t]);
    expect(fait(f, 'ct.resultat')!.confiance).toBeGreaterThanOrEqual(0.9);
    expect(date(f, 'ct.date_limite_contre_visite')).toBe('2025-12-07');
    expect(fait(f, 'ct.date_limite_contre_visite')!.confiance).toBeLessThan(0.6);
  });

  it('légende des codes imprimée (A, S, R) sans libellé de résultat lisible : aucun résultat affirmé', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const corps = 'PROCES-VERBAL DE CONTROLE TECHNIQUE\nImmatriculation GH-482-KT\nDate du contrôle : 12/03/2026\nKilométrage : 92000 km\n';
    const resultat = (t: string) => extraire('pv_ct', [t], '2026-11-12').find((x) => x.predicat === 'ct.resultat');
    expect(resultat(corps + 'A - FAVORABLE   S - DEFAVORABLE (défaillance majeure)   R - DEFAVORABLE (défaillance critique)\n')).toBeUndefined();
    expect(resultat(corps + 'Codes :\nA - FAVORABLE\nS - DÉFAVORABLE pour défaillance majeure\nR - DÉFAVORABLE pour défaillance critique\n')).toBeUndefined();
    expect(resultat(corps + 'S - DÉFAVORABLE pour défaillance majeure\n')?.valeur).toMatchObject({ texte: 'defavorable_majeure' });
  });
});

const FAVORABLE_A_ENTRE_PARENTHESES = "Dekra Brest (fictif) · N° d'agrément du centre S857Z508 · Contrôleur n° 972\nProcès-verbal de contrôle technique\npériodique\nDate de 1re mise en  Date du  Kilométrage inscrit au\nImmatriculation\ncirculation  contrôle  compteur\nXW-073-RR  03/10/2006  22/07/2022  27448\nN° dans la série du type (VIN)  Marque  Énergie\nVNK92EY98T9224352  TOYOTA  ES\nRésultat du  Prochain contrôle à effectuer\nNature du contrôle\ncontrôle  avant le\nVisite technique\nFavorable (A)  21/07/2024\npériodique\nDéfaillances mineures\n1.1.13.a.1 Garnitures ou plaquettes de frein : usure prononcée AVG\n5.2.3.e.1 Pneumatique : profondeur des sculptures proche de la limite ARD\nMesures : émissions CO 0.29 % · freinage efficacité globale 61 % · le prochain contrôle n'exonère pas de\nl'entretien du véhicule.\n";
const EN_TETE_SUR_TROIS_LIGNES = "Dekra Toulouse (fictif) · N° d'agrément du centre S336Z526 · Contrôleur n° 713\nPROCES-VERBAL DE CONTROLE TECHNIQUE\nD'UN VEHICULE\nDate de lre mise en  Date du\nImmatriculation  Kilométrage\ncirculation  contrôle\nQP-829-SD  06/10/2016  18/09/2024  221013\nN° dans la série du type (VIN)  Marque  Énergie\nVF16P0UWGLS468640  RENAULT  GO\nRésultat du contrôle  Validité du contrôle jusqu'au  Nature du contrôle\nA - Favorable  17/09/2026  Visite technique périodique\nDéfaillances mineures\n1.1.13.a.1 Garnitures ou plaquettes de frein : usure prononcée AV\n5.2.3.e.1 Pneumatiques : usure anormale ARD\nMesures : émissions C0 0.25 % · freinage efficacité globale 70 % · le prochain contrôle n'exonère pas de l'entretien\ndu véhicule.\n";

describe('procès-verbaux en cases très étroites', () => {
  it('« Favorable (A) » en début de ligne, quatre lignes sous son libellé : favorable, et l’échéance qui en dépend', () => {
    const f = extraire('pv_ct', [FAVORABLE_A_ENTRE_PARENTHESES]);
    expect(fait(f, 'ct.resultat')?.valeur).toEqual({ type: 'texte', texte: 'favorable' });
    expect(date(f, 'ct.date_validite')).toBe('2024-07-21');
    // « Défavorable (S) » de même ; « favorable » seul dans une phrase, non.
    const s = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 08/10/2025\nDéfavorable (S)  07/12/2025\n']);
    expect(fait(s, 'ct.resultat')?.valeur).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
    const phrase = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 08/10/2025\nUn avis favorable (A) ne dispense pas de l’entretien.\n']);
    expect(fait(phrase, 'ct.resultat')).toBeUndefined();
  });

  it('« Date du » puis « contrôle » deux lignes plus bas : la date du contrôle, pas la mise en circulation', () => {
    const f = extraire('pv_ct', [EN_TETE_SUR_TROIS_LIGNES]);
    expect(date(f, 'ct.date')).toBe('2024-09-18');
  });
});
