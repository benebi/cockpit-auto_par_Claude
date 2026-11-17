import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import { SEUIL_LECTURE_ACCEPTEE } from '../src/core/cockpit.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Procès-verbaux de scripts/photos-test/corpus-ct.mjs (autres mises en page) : textes lus sur les photos.
 * Chaque cas vérifie la bonne valeur et, dans le même test, que la mauvaise n'est pas affirmée.
 */
const trouve = (f: FaitExtrait[], p: string) => f.find((x) => x.predicat === p);
const val = (f: FaitExtrait[], p: string) => { const v = trouve(f, p)?.valeur; return v?.type === 'date' ? v.date : v?.type === 'texte' ? v.texte : v?.type === 'nombre' ? v.nombre : null; };
const sur = (f: FaitExtrait[], p: string) => (trouve(f, p)?.confiance ?? 0) >= SEUIL_LECTURE_ACCEPTEE;

const UTILITAIRE = 'CENTRE DE CONTRÔLE DES VOLCANS - Agrément S063V112 - 63100 CLERMONT-FERRAND\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE UTILITAIRE LÉGER\nImmat.  Genre  Catégorie  Compteur\nFK-950-AE  VASP / AUTOCARAVANE  N1  98204 km\nN° de série  Marque / Type\nVF7YD3MAU12K90451  CITROEN JUMPER\nContrôle du  Résultat  Prochain contrôle avant le\n22.07.2025  A - FAVORABLE  21.07.2026\nDéfaillances mineures\n6.1.6.a.1 Réservoir de carburant : fixation défectueuse\n';
const PIED = 'SÉCURITEST DU GRAND LARGE (fiCtif) Agrément S017G090 - 17000 LA ROCHELLE\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE PÉRIODIQUE\nVéhicule  VIN  Kilométrage\nFIAT PUNTO - CS-271-WM  ZFA19900001234567  132 045 km\nRésultat du contrôle  À présenter au prochain contrôle avant le\nA - FAvoRABLE (défaillances mineures à réparer)  08/09/2027\nDéfaillances mineures\n1.1.13.a.1 Plaquettes de freins : usure prononcée AV\nFait à La Rochelle, le 09/09/2025 - contrôleur 017G0903 - prestation 79,90 € TTC\n';
const CONTRE_VISITE = "PROCÈS-VERBAL DE CONTRE-VISITE\nCONTRÔLE TECHNIQUE DU BOCAGE - Agrément S061B045 - Route d'Argentan - 61000 ALENÇON\nImmatriculation  Marque / Modèle  VIN\nDM-117-HS  PEUGEOT 208  VF3LCYHZPHS029114\nDate de la contre-visite  Visite initiale du  Kilométrage  Résultat\n26/11/2025  30/10/2025  A - FAVORABLE\nDate limite du pro\n29/10/2027\nDéfaillances corrigées\n";
const COLLECTION = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nVéhicule de collection (carte grise « collection »)\nCONTRÔLE AUTO DE L'ÉLORN - Agrément S029E201 - 29800 LANDERNEAU\nImmatriculation  Marque / Modèle  1ère mise en circulation\n4512 RT 29  RENAULT 4L  11/04/1979\nDate du contrôle  Kilométrage relevé (non garanti  Résultat\n14105/2025  87 650 km  A - FAVORABLE\nDate limite de vaidité\n13/05/2030\n";
const COLLECTION_BASSE_DEF = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nVéhicule de collection (carte grise « collection »)\nCONTRÔLE AUTO DE L'ÉLORN - Agrément S029E201 - 29800 LANDERNEAU\nImatriculation  Marque/ Modile  Lése mise en circalaion\n4512 RT 29  RENAULT 4L  11/04/1979\nDate de contile  Ke ree ()  Rofaluat\n14/05/2025  87 650 km  A- FAVORABLE\nDate lieise de validaé\n13/05/2030\nDéfaillances mineures\n8.2.1.1.a.1 Émissions gazeuses : non mesurables (véhicule antérieur à 1980)\n";
const COLLECTION_THERMIQUE = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nVéhicule de collection (carte grise « collection »)\nCONTRÔLE AUTO DE L'ÉLORN - Agrément S029E201 - 29800 LANDERNEAU\nImmaticolation  Marque / Modele  Lére mie cn cieculation\n4512 RT 29  RENAULT 4L  11/04/1979\nDate du contrle  Kiloménage velevé (non garani)\n14/05/2025  87 650 km  A - FAVORABLE\nDate limite de validite\n13/05/2030\nDéfaillances mineures\n8.2.1.1.a.1 Émissions gazeuses : non mesurables (véhicule antérieur à 1980)\n";

describe('procès-verbaux de contrôle technique, autres mises en page', () => {
  it('« Contrôle du » en tête de case, et « Fait à …, le … » en pied de page, datent le contrôle', () => {
    const u = extraire('pv_ct', [UTILITAIRE]);
    expect(val(u, 'ct.date')).toBe('2025-07-22');
    expect(val(u, 'ct.date_validite')).toBe('2026-07-21');
    const p = extraire('pv_ct', [PIED]);
    expect(val(p, 'ct.date')).toBe('2025-09-09');
    expect(val(p, 'ct.date_validite')).toBe('2027-09-08');
  });

  it('contre-visite dont une case du dessous est perdue : sa date et l’échéance au libellé coupé sont lues', () => {
    expect(classer([CONTRE_VISITE]).type).toBe('pv_ct');
    const f = extraire('pv_ct', [CONTRE_VISITE]);
    expect(val(f, 'ct.date')).toBe('2025-11-26');
    expect(val(f, 'ct.date_validite')).toBe('2027-10-29');
    // Le kilométrage illisible n'est pas pris dans la date d'à côté.
    expect(trouve(extraire('pv_ct', [CONTRE_VISITE.replace('26/11/2025', '6/11/20025')]), 'odometre.releve')).toBeUndefined();
  });

  it('ancienne plaque (FNI) sous « Immatriculation » ; la date de validité n’est jamais prise pour celle du contrôle', () => {
    const f = extraire('pv_ct', [COLLECTION]);
    expect(val(f, 'vehicule.plaque')).toBe('4512 RT 29');
    expect(val(f, 'ct.date')).not.toBe('2030-05-13');
    const net = extraire('pv_ct', [COLLECTION.replace('14105/2025', '14/05/2025').replace('vaidité', 'validité')]);
    expect(val(net, 'ct.date')).toBe('2025-05-14');
    expect(val(net, 'ct.date_validite')).toBe('2030-05-13');
  });

  it('un kilométrage de moins de 1 000 km (nombre coupé à la lecture) n’est que proposé', () => {
    const f = extraire('pv_ct', [UTILITAIRE.replace('98204 km', 'C 204 km')]);
    expect(val(f, 'odometre.releve')).toBe(204);
    expect(sur(f, 'odometre.releve')).toBe(false);
    expect(sur(extraire('pv_ct', [UTILITAIRE]), 'odometre.releve')).toBe(true);
  });
});

describe('libellés de cases abîmés par la lecture', () => {
  const ABIME = COLLECTION.replace('Date du contrôle  Kilométrage relevé (non garanti  Résultat', 'Date do contrle  Kiloménage velevé (non garani  Résula').replace('14105/2025', '14/05/2025');
  it('« Date do contrle » date encore le contrôle ; « A - FAVORABLE » en tête de case donne le résultat', () => {
    const f = extraire('pv_ct', [ABIME]);
    expect(val(f, 'ct.date')).toBe('2025-05-14');
    expect(val(f, 'ct.resultat')).toBe('favorable');
  });
  it('une légende des trois codes sur une ligne ne donne aucun résultat', () => {
    const legende = ABIME.replace('A - FAVORABLE', '').replace('Défaillances mineures', 'Codes :  A - FAVORABLE  S - DÉFAVORABLE majeure  R - DÉFAVORABLE critique\nDéfaillances mineures');
    expect(trouve(extraire('pv_ct', [legende]), 'ct.resultat')).toBeUndefined();
  });
});

describe('assurance du moteur sur chaque morceau de ligne', () => {
  it('un kilométrage lu dans un morceau peu sûr n’est que proposé ; sûr, il reste appliqué', async () => {
    const { selonLesMots } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('pv_ct', [UTILITAIRE]);
    const km = trouve(faits, 'odometre.releve')!;
    const debut = km.preuve!.debut, fin = km.preuve!.fin;
    const mot = (score: number) => [{ debut: debut - 2, fin: fin + 1, x0: 0, y0: 0, x1: 1, y1: 1, score }];
    expect(sur(selonLesMots(faits, [mot(0.7)]), 'odometre.releve')).toBe(false);
    expect(sur(selonLesMots(faits, [mot(0.97)]), 'odometre.releve')).toBe(true);
    // Sans assurance (tesseract) ou sans positions : rien ne change.
    expect(sur(selonLesMots(faits, [[{ debut, fin, x0: 0, y0: 0, x1: 1, y1: 1 }]]), 'odometre.releve')).toBe(true);
    expect(sur(selonLesMots(faits, undefined), 'odometre.releve')).toBe(true);
    // Les autres valeurs, lues ailleurs sur la page, ne sont pas touchées.
    expect(sur(selonLesMots(faits, [mot(0.7)]), 'ct.date')).toBe(true);
  });

  it('un seul chiffre douteux dans un morceau sûr (« 3 410 » pour « 8 410 ») : la valeur n’est que proposée', async () => {
    const { selonLesMots } = await import('../src/extraction/extracteurs.js');
    const page = 'FACTURE N° 62-26-04418 du 02/10/2026\nImmatriculation HC-207-PB - Kilométrage 3 410\nTotal TTC à payer  226,80 €';
    const faits = extraire('facture', [page]);
    const ligne = page.indexOf('Immatriculation'), fin = page.indexOf('\n', ligne);
    const chiffre = page.indexOf('3 410') - ligne;
    const morceau = (doutes?: number[]) => [[{ debut: ligne, fin, x0: 0, y0: 0, x1: 1, y1: 1, score: 0.97, ...(doutes ? { doutes } : {}) }]];
    expect(sur(selonLesMots(faits, morceau([chiffre]), undefined, [page]), 'odometre.releve')).toBe(false);
    // Sans doute, ou un doute sur une lettre ou sur un autre nombre de la ligne (la plaque) : le kilométrage reste appliqué.
    expect(sur(selonLesMots(faits, morceau(), undefined, [page]), 'odometre.releve')).toBe(true);
    expect(sur(selonLesMots(faits, morceau([1, page.indexOf('207') - ligne]), undefined, [page]), 'odometre.releve')).toBe(true);
    // Sans le texte de la page, rien ne change.
    expect(sur(selonLesMots(faits, morceau([chiffre])), 'odometre.releve')).toBe(true);
  });

  it('libellés abîmés (« Imatriculation », « Date de contile ») et case « Résultat » perdue : plaque et date du contrôle lues', () => {
    const b = extraire('pv_ct', [COLLECTION_BASSE_DEF]);
    expect(val(b, 'vehicule.plaque')).toBe('4512 RT 29');
    expect(val(b, 'ct.date')).toBe('2025-05-14');
    const t = extraire('pv_ct', [COLLECTION_THERMIQUE]);
    expect(val(t, 'ct.date')).toBe('2025-05-14');
    expect(val(t, 'ct.date')).not.toBe('1979-04-11');
  });
});
