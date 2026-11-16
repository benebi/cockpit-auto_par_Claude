import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/** Une valeur réparée reste sous le seuil d'acceptation d'office (0,6) : elle est proposée, à confirmer. */
const CONFIANCE_REPAREE = 0.55;

/**
 * Textes lus sur les photos nettes des documents de scripts/photos-test/corpus-reel.mjs : des papiers d'atelier composés
 * à la main sur le modèle des vrais (en-têtes chargés, tableaux en cases, plusieurs dates et plusieurs totaux), indépendants
 * du générateur du banc. Chaque cas vérifie la bonne valeur et, dans le même test, que la mauvaise n'est pas affirmée.
 */
const CT_FAVORABLE = "CONTRÔLE AUTO DU LITTORAL  PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre agréé n° S056T104\nZA de Kerpont - 56850 CAUDAN  D'UN VÉHICULE LÉGER\nTél. 02 00 00 56 85  N° du procès-verbal : 25168004127\nNature du contrôle  Date du contrôle  Résultat du contrôle  Limite de validité du contrôle\nVisite technique périodique  17/06/2025  A - FAVORABLE  16/06/2027\nImmatriculation et pays  Date de lère mise en circulation  Date d'immatriculation  Kilométrage relevé\nFA-218-NV F  24/09/2018  24/09/2018  104 233 km\nN° dans la série du type (VIN)  Marque / Désignation commerciale  Catégorie / Énergie\nVF7SXHMZ6FT542187  CITROEN C4 CACTUS  M1 / GO\nDocument présenté  Contrôleur agréé\nCertificat d'immatriculation  n° 056T1042 - Y. GUÉGAN\nDÉFAILLANCES ET NIVEAUX DE GRAVITÉ\nDéfaillances mineures\n1.1.13.a.1 Garnitures ou plaquettes de freins : usure prononcée AV\n4.1.2.a.1 Orientation des feux de croisement : mauvaise orientation D\n5.2.3.e.1 Pneumatiques : usure irrégulière ARG, ARD\n6.1.9.b.1 Autres systèmes et composants : capot de protection manquant\nMESURES RELEVÉES\nFra-acié oale fn scftmen\nDéséquilibre essieu 1 : 6 % - essieu 2 : 11 %\nPollution : opacité des fumées 0,42 m-1 (limite 1,50)\nRipage essieu avant : 2 m/km\nLes défaillances mineures constatées n'obligent pas à une contre-visite mais doivent être réparées. Le contrôle technique ne dispense pas de\nl'entretien régulier du véhicule. Prochain contrôle technique à effectuer avant la date limite de validité indiquée ci-dessus.\nSignature du contrôleur  Facture n° 25-004127 : 78,00 € TTC\n";
const CT_CONTRE_VISITE = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nSÉCURITÉ CONTRÔLE 35 - Agrément S035C221 - 4 rue de la Rigourdière - 35510 CESSON-SÉVIGNÉ\nImmatriculation  Marque  Désignation commerciale  Énergie\nency\nCX-705-RA  VOLKSWAGEN  POLO\nNuméro d'identification du véhicule  1ère mise en circulation  Kilométrage inscrit au compteur\nRnoneaage\nWVWZZZ6RZDY118340  12/07/2013\nType de contrôle  Date du contrôle  Résultat\nContrôle technique périodique  08/10/2025  S - DÉFAVORABLE pour défaillances majeures\nSuite à donner\nContre-visite à effectuer avant le 07l12i2o25. Passé ce délai, un contrôle technique complet sera nécessaire.\nDéfaillances majeures (contre-visite obligatoire)\n1.1.14.a.2 Disques de freins : disque usé AVD, AVG\n5.2.3.e.2 Pneumatiques : profondeur des sculptures non conforme ARD\n4.5.2.a.2 Feux de brouillard arrière : source lumineuse défectueuse\nDéfaillances mineures\n6.2.2.a.1 État de la cabine et de la carrosserie : panneau ou élément endommagé AV\n8.2.1.2.a.1 Émissions gazeuses : contrôle impossible du dispositif de diagnostic embarqué\nMesures : CO 0,12 % - lambda 1,01 - efficacité de freinage 61 % - déséquilibre AR 22 %\nContrôleur n° 035C2217. Validité du visa en cas de contre-visite favorable : jusqu'au 07/10/2027. Montant de la prestation : 79,00 € TTC, contre-visite 15,00 €\nTTC.\n";
const FACTURE_ACOMPTE = "CARROSSERIE MÉCANIQUE DU VAL  Facture n° F-2512-077\nZI Nord - 3 rue Gutenberg - 49300 CHOLET  Cholet, le 18 décembre 2025\n02 00 00 49 30 - SIREN 000 000 321  Réf. dossier : D-2511-164\nSCI LES TILLEULS\nÀ l'attention de M. GIRAUD\n2 place de la Mairie\n49280 LA SÉGUINIÈRE\nObjet : embrayage et volant moteur - PEUGEOT EXPERT 2.0 BLUEHDI - immatriculé FQ-072-JX - 163 900 km au compteur\nVéhicule déposé le 15/12/2025, restitué le 18/12/2025. Devis accepté n° DV-2511-090 du 28/11/2025.\nDésignation  Quantité  Prix HT  Montant HT\nKit embrayage complet avec butée hydraulique  1  312,00  312,00\nVolant moteur bi-masse  1  468,00  468,00\nHuile de boîte 75W80 (2 L)  2  14,50  29,00\nMain d'œuvre dépose-repose boîte de vitesses  6,5  65,00  422,50\nRemise fidélité 3 %  -36,95\nFournitures d'atelier  1  12,53  12,53\nMontant total HT  1 207,08 €\nTVA à 20 %  241,42 €\nMontant total TTC  1 448,50 €\nAcompte reçu le 28/11/2025  -556,00 €\nNet à payer  892,50 €\nPaiement à réception par virement. Date limite de paiement : 17/01/2026. Pénalités de retard : 3 fois le taux d'intérêt légal.\n";
const FACTURE_LETTRE = "Garage Le Goff & Fils\nRéparateur indépendant depuis 1987\n2 rue de la Forge - 29800 LANDERNEAU - 02 00 00 29 80\nLanderneau, le 29 juillet 2025\nFACTURE n° 25-0731\nDoit : M. KERBRAT YVES, 11 hameau de Kerlaouen, 29800 PLOUÉDERN\nVéhicule : RENAULT KANGOO 1.5 DCI, immatriculé BV-455-SE le 03/02/2011\nKilométrage au compteur : 211 480 km\nTravaux effectués  Montant TTC\nVidange moteur, huile 5W40 (5 litres)  62,00 €\nRemplacement du filtre à huile  13,00 €\nMise à niveau lave-glace et liquide de refroidissement  6,00 €\nMain d'œuvre  18,00 €\nTotal TTC (dont TVA 16,50 €)  99,00 €\nPayé en espèces le 29/07/2025.\nProchaine vidange à 226000 km ou en juillet 2026.\nContrôle technique à passer avant le 14/10/2025.\nCourroie de distribution remplacée à 180 000 km (facture du 12/03/2023).\nEURL Le Goff - SIRET 000 000 987 00012 - TVA non récupérable sur véhicule de tourisme\n";
const FACTURE_CONCESSION = "GARAGE DE L'ESTUAIRE SAS  M. ET MME BERTHIER\nConcessionnaire - Réparateur agréé  8 IMPASSE DES LILAS\n12 avenue des Chantiers - 44600 SAINT-NAZAIRE  44500 LA BAULE\nTél. 02 00 00 12 12 - atelier@estuaire.example\nSAS au capital de 250 000 € - RCS Saint-Nazaire 000 000 123 - TVA FR00  Compte client : 0045871\n000000123\nFACTURE ATELIER\nN° facture  Date facture  N° OR  Date d'entrée  Réceptionnaire\nFA250902-0318  02/09/2025  OR118764  01/09/2025  S. MOREL\nImmatriculation  Modèle  N° de série  Kilométrage\nGT-517-MZ  CLIO V TCE 90  VF1RJA00568214739  45 120\nDate 1ère mise en circulation  Travaux demandés : révision des 45 000 km ou 2 ans\n18/11/2021\nRéférence  Désignation  Qté  P.U. HT  Rem. %  Montant HT\nMO-T1  RÉVISION CONSTRUCTEUR - MAIN D'EUVRE  1,20  89,00  106,80\n7711943687  HUILE MOTEUR 5W30 RN17  4,60  17,90  10  74,11\n152089599R  FILTRE À HUILE  1  14,20  14,20\n165467674R  FILTRE À AIR  1  28,40  28,40\n272775374R  FILTRE D'HABITACLE  1  36,90  36,90\n110265505R  JOINT DE BOUCHON  1  2,10  2,10\nMO-T1  CONTRÔLE GÉOMÉTRIE (non effectué, à prévoir)  0  79,00  0,00\nDIV  PRODUITS D'ATELIER ET RECYCLAGE  1  60,52  60,52\nTotal HT  323,03\nTVA 20 %  64,61\nNET À PAYER TTC  387,64 €\nAcompte versé  0,00\nRèglement : carte bancaire le 02/09/2025. Échéance : 02/09/2025.\nProchain entretien : 60 000 km ou le 02/09/2027, au premier des deux termes.\nPièces de rechange garanties 1 an. Les pièces remplacées sont tenues à disposition 8 jours. IBAN FR76 0000 0000 0000 0000 0000 000.\n";

const valeur = (faits: FaitExtrait[], predicat: string) => {
  const v = faits.find((f) => f.predicat === predicat)?.valeur;
  return v?.type === 'date' ? v.date : v?.type === 'texte' ? v.texte : v?.type === 'montant' ? v.centimes : v?.type === 'nombre' ? v.nombre : null;
};
const confiance = (faits: FaitExtrait[], predicat: string) => faits.find((f) => f.predicat === predicat)?.confiance ?? 0;

describe('procès-verbal de contrôle technique en cases', () => {
  it('intitulé dans la colonne de droite, à côté de l’adresse du centre : reconnu malgré le numéro de facture en bas de page', () => {
    expect(classer([CT_FAVORABLE]).type).toBe('pv_ct');
    // Le même intitulé cité dans une phrase ne fait pas un procès-verbal.
    expect(classer(['GARAGE DU PORT\nFACTURE N° 12\nSuite à votre procès-verbal de contrôle technique du 02/03/2025\nTotal TTC 120,00 €\nTVA 20 %']).type).toBe('facture');
  });

  it('chaque date est lue dans sa colonne : le contrôle le 17/06/2025, sa validité jusqu’au 16/06/2027', () => {
    const f = extraire('pv_ct', [CT_FAVORABLE]);
    expect(valeur(f, 'ct.date')).toBe('2025-06-17');
    expect(valeur(f, 'ct.date_validite')).toBe('2027-06-16');
    expect(valeur(f, 'ct.resultat')).toBe('favorable');
    expect(valeur(f, 'odometre.releve')).toBe(104233);
  });

  it('« 2 m/km » est une mesure, « Facture n° 25-004127 » un numéro : ni l’un ni l’autre ne donne un kilométrage', () => {
    const f = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 17/06/2025\nRésultat du contrôle : A - FAVORABLE\nRipage essieu avant : 2 m/km\nSignature du contrôleur  Facture n° 25-004127 : 78,00 € TTC\n']);
    expect(valeur(f, 'odometre.releve')).toBeNull();
  });

  it('contrôle défavorable : l’échéance est la contre-visite, jamais « la validité en cas de contre-visite favorable »', () => {
    const f = extraire('pv_ct', [CT_CONTRE_VISITE]);
    expect(valeur(f, 'ct.resultat')).toBe('defavorable_majeure');
    expect(valeur(f, 'ct.date')).toBe('2025-10-08');
    expect(valeur(f, 'ct.date_validite')).toBeNull();
    // « 07l12i2o25 » : barres obliques et zéro lus en lettres. Date réparée, donc proposée et non affirmée.
    expect(valeur(f, 'ct.date_limite_contre_visite')).toBe('2025-12-07');
    expect(confiance(f, 'ct.date_limite_contre_visite')).toBeLessThanOrEqual(CONFIANCE_REPAREE);
  });

  it('barre oblique lue deux fois : « 08/10//2025 » reste le 8 octobre, à confirmer', () => {
    const f = extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 08/10//2025\nRésultat du contrôle : A - FAVORABLE\n']);
    expect(valeur(f, 'ct.date')).toBe('2025-10-08');
    expect(confiance(f, 'ct.date')).toBeLessThanOrEqual(CONFIANCE_REPAREE);
    // Un numéro de dossier bâti de la même façon mais sans barre n'est pas une date.
    expect(valeur(extraire('pv_ct', ['PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDossier 08l10l2025A\nRésultat du contrôle : A - FAVORABLE\n']), 'ct.date')).toBeNull();
  });
});

describe('facture : la bonne date parmi plusieurs', () => {
  it('« Cholet, le 18 décembre 2025 » date la facture ; le devis, l’acompte, le dépôt et la restitution non', () => {
    const f = extraire('facture', [FACTURE_ACOMPTE]);
    expect(valeur(f, 'document.date')).toBe('2025-12-18');
    // Le coût de la réparation est le total TTC, pas le reste à payer après acompte.
    expect(valeur(f, 'cout.facture')).toBe(144850);
    expect(valeur(f, 'odometre.releve')).toBe(163900);
  });

  it('« (facture du 12/03/2023) » rappelle une autre facture ; le total suit sa parenthèse « (dont TVA 16,50 €) »', () => {
    const f = extraire('facture', [FACTURE_LETTRE]);
    expect(valeur(f, 'document.date')).toBe('2025-07-29');
    expect(valeur(f, 'cout.facture')).toBe(9900);
    // « Facture du 12/03/2023 » en tête d'une facture reste bien sa date.
    expect(valeur(extraire('facture', ['GARAGE DU PORT\nFacture du 12/03/2023\nVidange 80,00 €\nTotal TTC 80,00 €']), 'document.date')).toBe('2023-03-12');
  });

  it('tableau en cases : la date de facture, pas la date d’entrée de la voiture, même au libellé abîmé', () => {
    expect(valeur(extraire('facture', [FACTURE_CONCESSION]), 'document.date')).toBe('2025-09-02');
    const abime = FACTURE_CONCESSION.replace('Date facture', 'Date').replace("Date d'entrée", "Date d'entde").replace('02/09/2025  OR118764', '62/09/2025  OR118764');
    // La date de facture est illisible : la date d'entrée ne la remplace pas.
    expect(valeur(extraire('facture', [abime]), 'document.date')).not.toBe('2025-09-01');
  });

  it('une date que rien ne désigne est proposée, à confirmer, quand une date étiquetée est affirmée', () => {
    const nue = extraire('facture', ['GARAGE DU PORT\nFACTURE N° 12\n14/03/2025\nVidange 80,00 €\nTotal TTC 80,00 €']);
    expect(valeur(nue, 'document.date')).toBe('2025-03-14');
    expect(confiance(nue, 'document.date')).toBeLessThanOrEqual(CONFIANCE_REPAREE);
    expect(confiance(extraire('facture', ['GARAGE DU PORT\nFACTURE N° 12\nDate : 14/03/2025\nTotal TTC 80,00 €']), 'document.date')).toBeGreaterThanOrEqual(0.9);
  });
});
