import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { detecterVehicule } from '../src/extraction/reperage.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Seconde série de scripts/photos-test/corpus-reel.mjs : les autres papiers de la boîte à gants (assurance, amende,
 * stationnement, ticket de carburant, contre-visite) et une facture en deux colonnes. Les textes sont ceux lus sur les
 * photos. Chaque cas vérifie la bonne valeur et, dans le même test, que la mauvaise n'est pas affirmée.
 */
const valeur = (faits: FaitExtrait[], predicat: string) => {
  const v = faits.find((f) => f.predicat === predicat)?.valeur;
  return v?.type === 'date' ? v.date : v?.type === 'texte' ? v.texte : v?.type === 'montant' ? v.centimes : v?.type === 'nombre' ? v.nombre : null;
};
const operations = (faits: FaitExtrait[]) => faits.filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));

const CONTRE_VISITE = "AUTO BILAN DES MAUGES  PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nAgrément S049D087  CONTRE-VISITE\nRue de l'Industrie - 49600 BEAUPRÉAU  PV n° 25126000874\n02 00 00 49 60\nImmatriculation  Date de 1re mise en circulation  Marque  Dénomination commerciale\nCM-294-XS  19/09/2012  FIAT  500\nN° d'identification  Énergie  Kilométrage relevé\nZFA31200000684152  ES  142 018\nNature du contrôle  Date de la contre-visite  Date du contrôle initial  PV du contrôle initial\nContre-visite  06/05/2025  11/04/2025  25101000655\nRésultat de la contre-visite  Prochain contrôle à effectuer avant le\nA - FAVORABLE  10/04/2027\nPoints vérifiés en contre-visite\n1.1.14.a.2 Disques de freins : défaut corrigé\nDéfaillances mineures subsistantes\n6.1.1.c.1 Châssis : corrosion superficielle\nLe délai de contre-visite expirait le 10/06/2025. Contrôleur n° 049D0871. Prestation : 18,00 € TTC.\n";

const DEUX_COLONNES = "FACTURE\nAUTO BOCAGEréseau multimarque  FAC 25 10 0147\nSARL au capital de 15 000 € - 41 route de Fougères - 53100 MAYENNE  Éditée le 22/10/2025\nTél. 02 00 00 53 41 - contact@auto-bocage.example - SIRET 000 000 258 00019  Page 1 sur 1\nVÉHICULE  CLIENT n° C004417\nFORD FIESTA VII1.0 ECOBOOST 100  MME LEBLANC AURÉLIE\nImmatriculation ... FX-340-HC  5 RÉSIDENCE DU VERGER\nN° de châssis ....  WF0JXXGAHJKA52318  53100 MAYENNE\n1re mise en circ. ... 27/02/2019  06 00 00 00 47\nKilomeétrage. ..  87.412\nEntrée atelier  21/10/2025 08:15\n.…..  Ordre de réparation n° 25-1482 du 14/10/2025\nSortie atelier .. 22/10/2025 17:30\nRéf.  Désignation  Qté  PU HT  Remise  Total HT\nFORF-V2  Vidange moteur et remplacement du filtre à huile  1  45,00  45,00\n2 384 106  Jeu de plaquettes de frein arrière  1  54,30  54,30\nPRE-CT  Pré-contrôle technique (contrôle technique à passer avant le 27/02/2026)  1  39,00  39,00\nTotal HT  343,65\nObservations du technicien  TVA 20,00 % sur 343,65  68,73\nDisques arrière à 9,1 mm (mini 8,0). Pneus avant 4 mm.  TOTAL TTC en euros  412,38\nBatterie testée : 71 % - à surveiller cet hiver.\nProchaine révision à 102 000 km ou en octobre 2026.  Réglé par CB le 22/10/2025  412,38\nSolde  0,00\n";

describe('procès-verbal de contre-visite favorable', () => {
  it('favorable, daté de la contre-visite, valable jusqu’au prochain contrôle : rien de la contre-visite passée n’est affirmé', () => {
    const f = extraire('pv_ct', [CONTRE_VISITE]);
    expect(valeur(f, 'ct.resultat')).toBe('favorable');
    expect(valeur(f, 'ct.date')).toBe('2025-05-06');
    expect(valeur(f, 'ct.date_validite')).toBe('2027-04-10');
    // « Le délai de contre-visite expirait le 10/06/2025 » : plus une échéance, le contrôle est favorable.
    expect(valeur(f, 'ct.date_limite_contre_visite')).toBeNull();
    expect(valeur(f, 'odometre.releve')).toBe(142018);
  });

  it('libellé de la case non lu : « A - FAVORABLE » en début de ligne suffit, « S - DÉFAVORABLE » aussi', () => {
    const sans = CONTRE_VISITE.replace('Résultat de la contre-visite  Prochain contrôle à effectuer avant le\n', '');
    const f = extraire('pv_ct', [sans]);
    expect(valeur(f, 'ct.resultat')).toBe('favorable');
    expect(valeur(f, 'ct.date_validite')).toBe('2027-04-10');
    const d = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 08/10/2025\nS - DÉFAVORABLE pour défaillances majeures\n']);
    expect(valeur(d, 'ct.resultat')).toBe('defavorable_majeure');
    // Le mot dans une phrase, sans la lettre du code, ne dit pas le résultat.
    const phrase = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 08/10/2025\nUn avis favorable ne dispense pas de l’entretien.\n']);
    expect(valeur(phrase, 'ct.resultat')).toBeNull();
  });
});

describe('facture en deux colonnes', () => {
  const f = extraire('facture', [DEUX_COLONNES]);

  it('« Éditée le » date la facture ; l’ordre de réparation, l’entrée à l’atelier et la mise en circulation non', () => {
    expect(valeur(f, 'document.date')).toBe('2025-10-22');
  });

  it('points de conduite et libellé abîmé : « Kilomeétrage. ..  87.412 » donne 87 412 km', () => {
    expect(valeur(f, 'odometre.releve')).toBe(87412);
    // « Prochaine révision à 102 000 km » n'est pas le compteur.
    expect(valeur(extraire('facture', ['GARAGE\nFACTURE\nProchaine révision ...... 102.000 km\nTotal TTC 10,00 €\n']), 'odometre.releve')).toBeNull();
  });

  it('les observations du technicien à côté du total ne sont pas des travaux faits', () => {
    const ops = operations(f).join(' | ');
    expect(ops).toMatch(/vidange/i);
    expect(ops).toMatch(/plaquettes/i);
    expect(ops).not.toMatch(/disque|pneu|batterie/i);
    expect(valeur(f, 'cout.facture')).toBe(41238);
  });

  it('une ligne facturée reste une opération même sous un titre « Observations »', () => {
    const g = extraire('facture', ['GARAGE DU PORT\nFACTURE du 02/03/2025\nObservations\nDisques avant usés\nRemplacement disques avant  2  52,50  105,00\nTotal TTC 126,00 €\n']);
    expect(operations(g).join(' | ')).toMatch(/Remplacement disques/);
    expect(operations(g)).toHaveLength(1);
  });

  it('« Total à régler 318,40 € » est le total', () => {
    const g = extraire('facture', ['Le Comptoir du Pneu\nFacture n° 25/11/0092  le 05.11.25\nTotal hors taxTstal à régler 318 40 €  Total à régler 318,40 €\n']);
    expect(valeur(g, 'cout.facture')).toBe(31840);
  });
});

describe('repérage sur feuille froissée', () => {
  it('numéro de série collé à son libellé, O lu pour zéro', () => {
    const v = detecterVehicule(['N° de châssisWFOJXXGAHJKA52318  53100 MAYENNE']);
    expect(valeur(v, 'vehicule.vin')).toBe('WF0JXXGAHJKA52318');
    // Dix-sept majuscules à la suite d'un mot, sans chiffre : pas un numéro de série.
    expect(valeur(detecterVehicule(['référenceABCDEFGHJKLMNPRST']), 'vehicule.vin')).toBeNull();
  });

  it('plaque collée au nombre qui la suit : proposée, jamais affirmée', () => {
    const v = detecterVehicule(['SKODA KAMIQ 1.0 TS.GK-771-VN316 m']);
    expect(valeur(v, 'vehicule.plaque')).toBe('GK-771-VN');
    expect(v.find((x) => x.predicat === 'vehicule.plaque')!.confiance).toBeLessThan(0.95);
    // Une référence de pièce qui ressemble de loin à une plaque n'en est pas une.
    expect(valeur(detecterVehicule(['Réf. 12-GK-771-VN316']), 'vehicule.plaque')).toBeNull();
  });
});

describe('assurance, amende, stationnement, ticket', () => {
  it('attestation : « du 01/04/2025 à 0 h 00 au 31/03/2026 à 24 h 00 », pas la date du courrier ni celle du fichier', () => {
    const f = extraire('attestation_assurance', ["Poitiers, le 24 mars 2025\nMÉMO VÉHICULE ASSURÉ\nVéhicule  DACIA SANDERO STEPWAY  Immatriculation  FN-136-GY\nPériode de garantie  du 01/04/2025 à 0 h 00 au 31/03/2026 à 24 h 00\nvéhicules assurés depuis le 02/04/2022, date d'effet initiale du contrat.\n"]);
    expect(valeur(f, 'assurance.debut')).toBe('2025-04-01');
    expect(valeur(f, 'assurance.fin')).toBe('2026-03-31');
  });

  it('avis de contravention en rubriques : le jour de l’infraction, pas la date de l’avis ni la vérification du radar', () => {
    const texte = "RÉPUBLIQUE FRANÇAISE  AVIS DE CONTRAVENTION\nDate de l'avis : 29/08/2025\n1DESCRIPTION DE L'INFRACTION\nLe 23/08/2025 à 16 h 47  Agent verbalisateur : 448127 - Service : CSI 72\nImmatriculation : EJ-829-DM Pays : FRANCE  Marque : RENAULT Appareil : MESTA 210C n° 1187 vérifié le 14/01/2025\nAmende forfaitaire minorée : 90 €  Amende torfaitaire : 135 €  Amende forfaitaire majorée : 375 €\navant le 13/09/2025 (30 jours par télépaiement)  soit avant le 13/10/2025\n";
    const f = extraire('avis_contravention', [texte]);
    expect(valeur(f, 'contravention.date_infraction')).toBe('2025-08-23');
    expect(valeur(f, 'contravention.date_envoi')).toBe('2025-08-29');
    // « torfaitaire » : un f lu t.
    expect(valeur(f, 'contravention.montant_forfaitaire')).toBe(13500);
    // Un jour et une heure sous le titre, mais postérieurs à l'avis : incohérent, on s'abstient.
    const apres = extraire('avis_contravention', [texte.replace('Le 23/08/2025', 'Le 30/08/2025')]);
    expect(valeur(apres, 'contravention.date_infraction')).toBeNull();
  });

  it('forfait de post-stationnement : « Constat d’absence ou d’insuffisance de paiement  le 04/11/2025 »', () => {
    const f = extraire('avis_fps', ["VILLE D'ANGERS  Avis émis le 06/11/2025\nAVIS DE PAIEMENT DU FORFAIT DE POST-STATIONNEMENT\nConstat d'absence ou d'insuffisance de paiement  le 04/11/2025 à 10 h 22, par l'agent n° 0317\nMontant du forfait de post-stationnement  35,00 €\nMontant minoré si paiement avant le 10/11/2025  25,00 €\nDate limite de paiement  04/02/2026\n"]);
    expect(valeur(f, 'stationnement.date_constat')).toBe('2025-11-04');
    expect(valeur(f, 'stationnement.montant')).toBe(3500);
  });

  it('ticket de carburant : année sur deux chiffres, total décalé par un pli retrouvé par le calcul', () => {
    const f = extraire('ticket_energie', ['RELAIS DES ONZE ÉCLUSES\nLE 27/12/25 A 18:04:51\nPOMPE 06\nSP95-E10\n42,38 L x 1,749 EUR/L\nMONTANT\nDONT TVA 20,00 %  12,15 EUR  74,12 EUR\nTOTAL HT  61,53 EUR\nJUSQU\'AU 31/01/26\n']);
    const plein = f.find((x) => x.predicat === 'energie.plein')!;
    expect(plein.dateEffet).toBe('2025-12-27');
    expect(plein.valeur.type === 'plein' && plein.valeur.centimes).toBe(7412);
    // Aucun montant ne tombe juste : pas de total inventé.
    const sans = extraire('ticket_energie', ['STATION\n27/12/2025\n42,38 L x 1,749 EUR/L\nMONTANT\nDONT TVA  12,15 EUR\n']);
    const p2 = sans.find((x) => x.predicat === 'energie.plein')!;
    expect(p2.valeur.type === 'plein' && p2.valeur.centimes).toBeNull();
  });
});
