import { sha256Hex } from '../plateforme/empreinte.js';
import { extension } from '../plateforme/depot.js';
import type { ApplicationCommune } from './application.js';

/**
 * Données de démonstration entièrement fictives : deux véhicules, leurs documents
 * et leurs pleins. Les dates sont décalées pour rester « récentes » à la date du jour.
 */
const REFERENCE = Date.parse('2026-11-12T00:00:00Z');

export function chargerDemo(app: ApplicationCommune) {
  const decalage = Date.parse(`${app.cockpit.aujourdhui()}T00:00:00Z`) - REFERENCE;
  const iso = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + decalage).toISOString().slice(0, 10);
  const fr = (d: string) => iso(d).split('-').reverse().join('/');

  const importer = (nom: string, texte: string, vehiculeId?: string) => {
    const octets = new TextEncoder().encode(texte);
    const r = app.cockpit.importerDocument({ nom, typeMime: nom.endsWith('.csv') ? 'text/csv' : 'text/plain', octets, pages: [texte], methode: 'texte_pdf', ...(vehiculeId ? { vehiculeId } : {}) });
    app.coffre.ecrire(`${sha256Hex(octets)}${extension(nom)}`, octets);
    return r;
  };

  // --- Véhicule 1 : Peugeot 308 diesel -------------------------------------------------
  const cg = importer('carte-grise-308.txt', `RÉPUBLIQUE FRANÇAISE (document fictif de démonstration)
CERTIFICAT D'IMMATRICULATION
A. FN-318-QR
B. ${fr('2019-04-10')}
C.1 PROPRIETAIRE EXEMPLE
D.1 PEUGEOT
D.2 LBYHZ
D.3 308
E. VF3LBYHZ8KS512345
I. ${fr('2022-09-14')}
P.3 GO
V.9 715/2007*2018/1832EURO6`);
  const v1 = cg.vehiculeId!;
  app.cockpit.confirmerVehicule(v1);

  importer('pv-ct-2023.txt', `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE
Centre : Contrôle Auto Exemple
Date du contrôle : ${fr('2023-04-02')}
Immatriculation : FN-318-QR
Kilométrage relevé : 52 310 km
Résultat : Favorable`);

  const vidange = importer('facture-vidange-2024.txt', `Garage Exemple Mécanique
FACTURE n° 24-0311 du ${fr('2024-03-15')}
Immatriculation : FN-318-QR
Kilométrage : 61 870 km
Vidange huile moteur 5W30 et filtre à huile      119,90 €
Filtre à air                                      34,00 €
Main-d'œuvre                                       36,00 €
Total TTC : 189,90 €
Facture acquittée`);

  importer('facture-pneus-2024.txt', `Centre Auto Exemple Pneus
FACTURE n° P-8841 du ${fr('2024-11-05')}
Immatriculation : FN-318-QR
Kilométrage : 69 400 km
2 pneus avant 205/55 R16 91V                      248,00 €
Montage, équilibrage, valves                       42,00 €
Géométrie parallélisme                             22,00 €
Total TTC : 312,00 €`);

  importer('devis-distribution-2025.txt', `Garage Exemple Mécanique
DEVIS n° D-25-019 du ${fr('2025-03-01')}
Immatriculation : FN-318-QR
Remplacement kit de distribution et pompe à eau   612,00 €
Liquide de refroidissement                          38,00 €
Valable jusqu'au ${fr('2025-04-30')}
Total TTC : 650,00 €`);

  importer('pv-ct-2025.txt', `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE
Centre : Contrôle Auto Exemple
Date du contrôle : ${fr('2025-03-28')}
Immatriculation : FN-318-QR
Kilométrage relevé : 76 940 km
Résultat : Défavorable pour défaillances majeures (contre-visite)
Défaillances majeures
1.2.1.b.2 Disque de frein avant droit usé
Défaillances mineures
6.1.6.a.1 Batterie, fixation insuffisante
Date limite de contre-visite : ${fr('2025-05-28')}`);

  importer('facture-freins-2025.txt', `Garage Exemple Mécanique
FACTURE n° 25-0412 du ${fr('2025-04-12')}
Immatriculation : FN-318-QR
Kilométrage : 77 210 km
Remplacement disques et plaquettes avant          246,40 €
Main-d'œuvre freinage                              72,00 €
Total TTC : 318,40 €
Facture acquittée`);

  importer('pv-contre-visite-2025.txt', `PROCÈS-VERBAL DE CONTRE-VISITE
Centre : Contrôle Auto Exemple
Date du contrôle : ${fr('2025-04-16')}
Immatriculation : FN-318-QR
Kilométrage relevé : 77 290 km
Résultat : Favorable`);

  importer('facture-revision-2026.txt', `Garage Exemple Mécanique
FACTURE n° 26-0520 du ${fr('2026-05-20')}
Immatriculation : FN-318-QR
Kilométrage : 86 120 km
Révision constructeur : vidange, filtres huile, air, habitacle et gazole   249,00 €
Remplacement balais d'essuie-glace avant          40,00 €
Recommandation : remplacer le kit de distribution avant 120 000 km ou 6 ans
Total TTC : 289,00 €`);

  // Pleins (export CSV d'un tableur) : 14 pleins complets de gazole.
  const pleins: string[] = ['date;km;litres;montant;complet;carburant'];
  let km = 86_300;
  const debut = Date.parse('2026-05-26T00:00:00Z');
  for (let i = 0; i < 14; i++) {
    const date = new Date(debut + i * 11.5 * 86_400_000).toISOString().slice(0, 10);
    const litres = 41 + ((i * 7) % 9) + (i % 3) * 0.6;
    // Un plein d'été plus gourmand (trajets chargés) : la page Énergie le signale comme inhabituel, sans en tirer de cause.
    const surplus = i === 7 ? 11 : 0;
    const prix = 1.66 + ((i * 3) % 7) / 100;
    pleins.push(`${fr(date)};${km};${(litres + surplus).toFixed(2).replace('.', ',')};${((litres + surplus) * prix).toFixed(2).replace('.', ',')};oui;gazole`);
    km += 690 + ((i * 53) % 140);
  }
  importer('pleins-308.csv', pleins.join('\n'), v1);

  app.cockpit.declarerAchat(v1, 1_450_000, '2022-09-14', 41_200);
  app.cockpit.declarerRevente(v1, 1_150_000);
  app.cockpit.noter(`assurance annuelle 486 € le ${fr('2026-01-05')}`, v1);
  importer('attestation-assurance-308.txt', `ATTESTATION D'ASSURANCE (document fictif de démonstration)
Assureur : MUTUELLE EXEMPLE
N° de contrat : AUTO 4471 2093 18
Souscripteur : PROPRIETAIRE EXEMPLE
Véhicule assuré : PEUGEOT 308
Immatriculation : FN-318-QR
Période de validité : du ${fr('2026-01-05')} au ${fr('2027-01-04')}
Cotisation annuelle TTC : 486,00 €`);
  importer('avis-contravention-308.txt', `AVIS DE CONTRAVENTION (document fictif de démonstration)
Agence nationale de traitement automatisé des infractions (ANTAI)
N° de l'avis : 1234567890
Date d'envoi de l'avis : ${fr('2026-11-04')}
Infraction constatée le ${fr('2026-10-28')} à 14 h 12
Nature de l'infraction : excès de vitesse inférieur à 20 km/h (limite 50 km/h)
Immatriculation : FN-318-QR
Montant de l'amende forfaitaire minorée : 90,00 €
Montant de l'amende forfaitaire : 135,00 €
Montant de l'amende forfaitaire majorée : 375,00 €
Retrait de 1 point du permis de conduire`);
  app.cockpit.noter(`péage A6 23,40 € le ${fr('2026-08-02')}`, v1);
  app.cockpit.noter(`pneus hiver montés le ${fr('2026-11-02')}`, v1);
  app.cockpit.noter(`profondeur pneus AVG 3,2 mm AVD 3,4 mm ARG 2,6 mm ARD 2,8 mm le ${fr('2026-11-05')}`, v1);
  app.cockpit.noter(`pression avant 2,4 arrière 2,2 bar le ${fr('2026-11-05')}`, v1);
  app.cockpit.noter(`contrôle freins : plaquettes avant 6 mm arrière 2,8 mm, disques avant 24,5 mm mini 22 mm le ${fr('2026-11-05')}`, v1);
  app.cockpit.noter(`liquide de frein 2 % d'eau le ${fr('2026-11-05')}`, v1);
  app.cockpit.noter(`bruit de roulement à l'avant droit au-delà de 90 km/h, depuis ${fr('2026-10-20')}`, v1);
  // Un paiement confirmé par relevé, l'autre facture reste « acquittée » déclarée seulement.
  const etat = app.cockpit.etat();
  const montantVidange = [...etat.assertions.values()].find((a) => a.lotId === vidange.lotId && a.predicat === 'cout.facture');
  if (montantVidange?.valeur.type === 'montant') {
    app.cockpit.confirmerPaiement(v1, montantVidange.valeur.centimes, iso('2024-03-15'), 'Relevé bancaire de mars 2024 (exemple)');
  }

  // --- Véhicule 2 : Renault Zoé électrique ---------------------------------------------
  const cg2 = importer('carte-grise-zoe.txt', `RÉPUBLIQUE FRANÇAISE (document fictif de démonstration)
CERTIFICAT D'IMMATRICULATION
A. GK-552-ZE
B. ${fr('2021-06-18')}
C.1 PROPRIETAIRE EXEMPLE
D.1 RENAULT
D.3 ZOE
E. VF1AG000565432198
P.3 EL`);
  const v2 = cg2.vehiculeId!;
  app.cockpit.confirmerVehicule(v2);

  importer('pv-ct-zoe-2025.txt', `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE
Centre : Contrôle Auto Exemple
Date du contrôle : ${fr('2025-06-10')}
Immatriculation : GK-552-ZE
Kilométrage relevé : 41 200 km
Résultat : Favorable
Défaillances mineures
4.1.1.a.1 Feu de position arrière gauche, fonctionnement intermittent`);

  importer('facture-zoe-2025.txt', `Garage Exemple Électrique
FACTURE n° E-7781 du ${fr('2025-06-20')}
Immatriculation : GK-552-ZE
Kilométrage : 41 380 km
Contrôle batterie 12 V et remplacement filtre habitacle    89,00 €
Ampoule feu arrière gauche                                  12,00 €
Main-d'œuvre                                                28,00 €
Total TTC : 129,00 €`);

  const recharges: string[] = ['date;km;kwh;montant;complet'];
  let kmZ = 47_900;
  const debutZ = Date.parse('2026-08-01T00:00:00Z');
  for (let i = 0; i < 16; i++) {
    const date = new Date(debutZ + i * 6 * 86_400_000).toISOString().slice(0, 10);
    const domicile = i % 4 !== 3;
    const kwh = domicile ? 24 + (i % 5) : 31;
    const prix = domicile ? 0.2068 : 0.49;
    recharges.push(`${fr(date)};${kmZ};${kwh.toFixed(1).replace('.', ',')};${(kwh * prix).toFixed(2).replace('.', ',')};${domicile ? 'oui' : 'non'}`);
    kmZ += 150 + ((i * 37) % 60);
  }
  importer('recharges-zoe.csv', recharges.join('\n'), v2);
  importer('attestation-assurance-zoe.txt', `ATTESTATION D'ASSURANCE (document fictif de démonstration)
Assureur : ASSURANCE EXEMPLE
N° de contrat : ZE-552-7781
Immatriculation : GK-552-ZE
Période de validité : du ${fr('2025-11-01')} au ${fr('2026-10-31')}`);
  app.cockpit.noter(`recharge 18 kWh 8,82 € borne rapide à ${kmZ + 40} km`, v2);

  // --- Véhicule 3 : Citroën C3 à l'étude avant achat ------------------------------------
  const cg3 = importer('carte-grise-c3-vendeur.txt', `RÉPUBLIQUE FRANÇAISE (document fictif de démonstration)
CERTIFICAT D'IMMATRICULATION
A. EX-904-TB
B. ${fr('2018-05-22')}
C.1 VENDEUR EXEMPLE
D.1 CITROEN
D.3 C3
E. VF7SXHMZ6JT123456
P.3 ES`);
  const v3 = cg3.vehiculeId!;
  app.cockpit.confirmerVehicule(v3);
  app.definirUsage(v3, 'etude');
  importer('facture-c3-2021.txt', `Garage Exemple Centre
FACTURE n° 21-1188 du ${fr('2021-06-14')}
Immatriculation : EX-904-TB
Kilométrage : 48 200 km
Vidange huile moteur et filtre à huile             98,00 €
Total TTC : 98,00 €`);
  importer('pv-ct-c3-2022.txt', `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE
Centre : Contrôle Auto Exemple
Date du contrôle : ${fr('2022-05-10')}
Immatriculation : EX-904-TB
Kilométrage relevé : 55 100 km
Résultat : Favorable`);
  importer('pv-ct-c3-2024.txt', `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE
Centre : Contrôle Auto Exemple
Date du contrôle : ${fr('2024-05-06')}
Immatriculation : EX-904-TB
Kilométrage relevé : 81 900 km
Résultat : Favorable
Défaillances mineures
5.3.1.a.1 Amortisseur avant gauche, fuite légère`);
  importer('facture-c3-2024.txt', `Garage Exemple Centre
FACTURE n° 24-2210 du ${fr('2024-09-18')}
Immatriculation : EX-904-TB
Kilométrage : 88 400 km
Remplacement plaquettes avant                      126,00 €
Recommandation : remplacer les amortisseurs avant
Total TTC : 126,00 €`);
  importer('devis-c3-amortisseurs.txt', `Garage Exemple Centre
DEVIS n° D-24-077 du ${fr('2024-09-18')}
Immatriculation : EX-904-TB
Remplacement amortisseurs avant                    420,00 €
Total TTC : 420,00 €`);
  app.annonce(v3, '9800', '84500', 'annonce en ligne (exemple)');
  // Ce qui précède vient de la démo ; tout ce qui sera ajouté ensuite est à l'utilisateur et ne sera jamais effacé en « quittant la démo ».
  app.marquerDemo();
}
