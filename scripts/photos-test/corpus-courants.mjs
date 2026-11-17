// Les papiers les plus courants chez un particulier, dans des mises en page encore jamais vues (carte grise photographiée en
// partie, facture de centre auto, révision constructeur, CT d'un autre réseau, ticket de supermarché, attestation de banque),
// et trois papiers voisins qui doivent rester « non reconnus » (contrat de location, bon de livraison du véhicule neuf,
// ordre de réparation sans total). Pensé pour être photographié de travers, à l'ombre, avec un doigt ou un reflet.
// Ateliers, centres, personnes et plaques inventés ; les totaux sont recalculés à la main.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; } .g { font-weight: bold; }
  .p { font-size: 14px; } .tot { width: 45%; margin-left: 55%; margin-top: 14px; }
  .ticket { width: 560px; margin: 0 auto; font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace; font-size: 22px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Carte grise : seule la partie haute est cadrée, les rubriques sur deux colonnes serrées, fond tramé.
    id: 'co-carte-grise-haut', type: 'carte_grise',
    attendu: { plaque: 'GK-318-RA', vin: 'VF1RJB00X68817342', date: '2023-02-14' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:19px}.page{background:repeating-linear-gradient(45deg,#f4f1ea 0 6px,#ece7dc 6px 12px)}', `
      <table><tr><td><b>RÉPUBLIQUE FRANÇAISE</b> <span class="p">(spécimen fictif)</span></td><td class="d"><b style="font-size:24px">CERTIFICAT D'IMMATRICULATION</b></td></tr></table>
      <table style="margin-top:20px"><tr><td style="width:52%"><b>A</b> GK-318-RA</td><td><b>B</b> 14/02/2023</td></tr>
      <tr><td><b>C.1</b> LEFEBVRE CAMILLE</td><td><b>I</b> 14/02/2023</td></tr>
      <tr><td><b>C.3</b> 18 RUE DU PRESSOIR 21000 DIJON</td><td><b>J</b> M1 &nbsp; <b>J.1</b> VP</td></tr>
      <tr><td><b>D.1</b> RENAULT &nbsp; <b>D.3</b> CLIO</td><td><b>P.1</b> 999 &nbsp; <b>P.3</b> ES &nbsp; <b>P.6</b> 5</td></tr>
      <tr><td><b>E</b> VF1RJB00X68817342</td><td><b>F.2</b> 1630 &nbsp; <b>G</b> 1164</td></tr></table>`),
  },
  {
    // Facture de centre auto, présentée comme un long ticket : vidange et filtre, kilométrage en capitales.
    id: 'co-centre-auto-vidange', type: 'facture',
    attendu: { plaque: 'FB-726-LN', date: '2026-06-03', montant: 12990, km: 84512, operations: 'filtre_huile+vidange' },
    html: page('.page{padding:60px 0}', `<div class="ticket">
      <div class="c g">AUTO CENTRE DES QUATRE ROUTES</div><div class="c">ZA du Moulin - 72000 LE MANS</div><div class="c">FACTURE N° 7204-118833</div><br>
      <div>Date : 03/06/2026 10:47</div><div>IMMAT : FB-726-LN</div><div>KILOMETRAGE : 84 512</div><br>
      <div>VIDANGE HUILE 5W30 5 L&nbsp;&nbsp;&nbsp;&nbsp;64,95</div><div>FILTRE A HUILE&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;14,95</div>
      <div>MAIN D'OEUVRE FORFAIT&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;39,00</div><div>RECYCLAGE HUILE&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;11,00</div><br>
      <div>TOTAL HT&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;108,25</div><div>TVA 20%&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;21,65</div>
      <div class="g">TOTAL TTC&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;129,90 EUR</div><br><div>CB SANS CONTACT - MERCI</div></div>`),
  },
  {
    // Freins : disques et plaquettes avant dans un tableau à colonnes, total en bas à droite.
    id: 'co-freins-avant', type: 'facture',
    attendu: { plaque: 'EV-093-HC', date: '2026-02-17', montant: 38724, km: 102860, operations: 'disques+plaquettes' },
    html: page('', `
      <table><tr><td><b style="font-size:24px">GARAGE MARCHAND & FILS</b><br>12 avenue de la Gare - 59300 VALENCIENNES<br>Tél. 03 00 00 59 30</td>
      <td class="d"><b style="font-size:22px">FACTURE N° F26-0217</b><br>Valenciennes, le 17/02/2026</td></tr></table>
      <table class="b" style="margin-top:16px"><tr><th>Immatriculation</th><th>Véhicule</th><th>Kilométrage</th></tr><tr><td>EV-093-HC</td><td>CITROËN C4 1.5 BlueHDi</td><td>102 860 km</td></tr></table>
      <table class="b" style="margin-top:16px"><tr><th>Référence</th><th>Désignation</th><th class="d">Qté</th><th class="d">Montant HT</th></tr>
      <tr><td>DF7731</td><td>Disque de frein avant ventilé</td><td class="d">2</td><td class="d">118,00</td></tr>
      <tr><td>PL2214</td><td>Jeu de plaquettes de frein avant</td><td class="d">1</td><td class="d">54,70</td></tr>
      <tr><td>MO</td><td>Main-d'œuvre remplacement disques et plaquettes AV 1,5 h</td><td class="d">1</td><td class="d">90,00</td></tr>
      <tr><td>NET</td><td>Nettoyant freins</td><td class="d">1</td><td class="d">60,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">322,70 €</td></tr><tr><td>TVA 20 %</td><td class="d">64,54 €</td></tr><tr><td class="g">TOTAL TTC</td><td class="d g">387,24 €</td></tr></table>`),
  },
  {
    // Révision constructeur avec le prochain entretien annoncé : le kilométrage du jour n'est pas celui de la prochaine révision.
    id: 'co-revision-constructeur', type: 'facture',
    attendu: { plaque: 'GA-604-XT', date: '2026-04-22', montant: 31488, km: 59870, operations: 'filtre_air+filtre_habitacle+filtre_huile+vidange', prochain_km: 89870 },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:26px">CONCESSION DU VAL D'ALLIER</b> - Agent agréé (fictif) - 03100 MONTLUÇON</p>
      <p style="font-size:22px"><b>Facture atelier 2026/04/0388</b> &nbsp; du 22/04/2026</p>
      <p>Client : Mme ROLLAND ÉLISE &nbsp;—&nbsp; Véhicule : PEUGEOT 2008 PureTech 130 &nbsp;—&nbsp; GA-604-XT &nbsp;—&nbsp; 59 870 km</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Montant HT</th></tr>
      <tr><td>Révision selon plan d'entretien constructeur</td><td class="d">130,20</td></tr>
      <tr><td>Huile moteur 0W20 4,25 L (vidange)</td><td class="d">63,75</td></tr><tr><td>Filtre à huile</td><td class="d">16,90</td></tr>
      <tr><td>Filtre à air</td><td class="d">27,40</td></tr><tr><td>Filtre d'habitacle</td><td class="d">24,15</td></tr>
      <tr><td>Contrôle des plaquettes et des disques : bon état</td><td class="d">0,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">262,40 €</td></tr><tr><td>TVA 20 %</td><td class="d">52,48 €</td></tr><tr><td class="g">Total TTC</td><td class="d g">314,88 €</td></tr></table>
      <p>Prochain entretien : à 89 870 km ou le 22/04/2027.</p>`),
  },
  {
    // CT d'un autre réseau : en-tête en bandeau, résultat par lettre, date limite écrite en toutes lettres du mois.
    id: 'co-ct-bandeau', type: 'pv_ct',
    attendu: { plaque: 'FH-552-DM', vin: 'VF7SXHMZ6HT512089', date: '2026-04-09', km: 118205, resultat: 'favorable', echeance: '2028-04-08' },
    html: page('', `
      <div style="background:#1f3a5a;color:#fff;padding:14px 20px"><b style="font-size:24px">CONTRÔLE TECHNIQUE DU BOCAGE</b> &nbsp; réseau fictif - Agrément S061K118 - 61000 ALENÇON</div>
      <h2 class="c">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h2>
      <table class="b"><tr><td>Immatriculation</td><td>FH-552-DM</td><td>N° d'identification</td><td>VF7SXHMZ6HT512089</td></tr>
      <tr><td>Date du contrôle</td><td>09/04/2026</td><td>Kilométrage lu</td><td>118 205</td></tr></table>
      <p style="font-size:22px"><b>Résultat : A - FAVORABLE</b></p>
      <p>Date limite du prochain contrôle : 08/04/2028</p>
      <p>Défaillances mineures : 5.3.1.a Amortisseur : légère fuite AVD ; 4.1.1.a.1 Feu de croisement : réglage.</p>`),
  },
  {
    // Ticket de carburant de supermarché : beaucoup d'autres chiffres (fidélité, cagnotte, ticket précédent).
    id: 'co-ticket-supermarche', type: 'ticket_energie',
    attendu: { date: '2026-05-30', montant: 7548 },
    html: page('.page{padding:60px 0}', `<div class="ticket">
      <div class="c g">STATION HYPER DU BOCAGE</div><div class="c">Station-service 24/24 - 50000 SAINT-LÔ</div><br>
      <div>30/05/2026 18:12&nbsp;&nbsp;Caisse 2</div><div>Pompe 7 - SP95-E10</div><div>42,17 L&nbsp;&nbsp;x 1,790 EUR/L</div><br>
      <div class="g">TOTAL A PAYER 75,48 EUR</div><div>dont TVA 20,00 % 12,58</div><br>
      <div>CARTE FIDELITE **** 0912</div><div>Cagnotte gagnée : 0,75 EUR</div><div>Solde cagnotte : 14,20 EUR</div><br><div>A BIENTOT</div></div>`),
  },
  {
    // Attestation d'assurance émise par une banque : la période d'assurance est écrite « Période : … - … ».
    id: 'co-attestation-banque', type: 'attestation_assurance',
    attendu: { plaque: 'HB-140-QE', date: '2026-01-01' },
    html: page('', `
      <p><b style="font-size:24px">BANQUE DU PLATEAU ASSURANCES</b><br><span class="p">Filiale d'assurance (spécimen fictif) - Siège : 25000 BESANÇON</span></p>
      <h2>ATTESTATION D'ASSURANCE</h2>
      <p>Nous soussignés attestons que le contrat d'assurance automobile n° 0047 118 520 souscrit par M. MOREL THÉO garantit le véhicule ci-dessous.</p>
      <table class="b"><tr><td>Marque et modèle</td><td>TOYOTA YARIS HYBRIDE</td></tr><tr><td>Immatriculation</td><td>HB-140-QE</td></tr>
      <tr><td>Période</td><td>01/01/2026 - 31/12/2026</td></tr><tr><td>Garanties</td><td>Responsabilité civile, assistance 0 km, bris de glace</td></tr></table>
      <p>Fait à Besançon, le 18/12/2025.</p>`),
  },
  {
    // Contrat de location courte durée : plaque, kilométrage de départ, montant, mais ni facture d'entretien ni carte grise.
    id: 'co-location', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:24px">LOC'AUTO DU SUD-OUEST</b> (fictif) - Agence de Bayonne</p>
      <h2>CONTRAT DE LOCATION N° 64-260611-07</h2>
      <table class="b"><tr><td>Locataire</td><td>M. ETCHEVERRY JON</td></tr><tr><td>Véhicule</td><td>RENAULT CLIO - GJ-207-PB</td></tr>
      <tr><td>Départ</td><td>11/06/2026 09:00 - 12 418 km - réservoir plein</td></tr><tr><td>Retour prévu</td><td>14/06/2026 18:00</td></tr>
      <tr><td>Tarif</td><td>3 jours - kilométrage illimité : 147,00 €</td></tr><tr><td>Dépôt de garantie</td><td>800,00 €</td></tr></table>
      <p class="p">État des lieux au départ : rayure pare-choc AR, jante AVD frottée.</p>`),
  },
  {
    // Bon de livraison d'un véhicule neuf : VIN, plaque, date et kilométrage, sans être une carte grise.
    id: 'co-livraison-neuf', type: 'inconnu', attendu: {},
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:24px">AUTOMOBILES DE L'ESTUAIRE</b> (fictif) - 44600 SAINT-NAZAIRE</p>
      <h2>PROCÈS-VERBAL DE LIVRAISON DU VÉHICULE</h2>
      <table class="b"><tr><td>Acquéreur</td><td>Mme PERRIN LÉA</td></tr><tr><td>Véhicule</td><td>KIA NIRO EV - blanc nacré</td></tr>
      <tr><td>Numéro de série</td><td>KNACC81GXR5123456</td></tr><tr><td>Immatriculation</td><td>GZ-881-TN</td></tr>
      <tr><td>Date de livraison</td><td>27/03/2026</td></tr><tr><td>Kilométrage à la livraison</td><td>12 km</td></tr></table>
      <p>L'acquéreur reconnaît avoir reçu le véhicule, deux clés, le carnet de garantie et le certificat d'immatriculation provisoire.</p>`),
  },
  {
    // Ordre de réparation signé à l'arrivée : travaux demandés, aucun total, rien n'est encore fait.
    id: 'co-ordre-reparation', type: 'inconnu', attendu: {},
    html: page('', `
      <table><tr><td><b style="font-size:24px">GARAGE DU PONT NEUF</b><br>31000 TOULOUSE</td><td class="d"><b style="font-size:22px">ORDRE DE RÉPARATION</b><br>OR n° 5512 - 09/06/2026 08:15</td></tr></table>
      <p>Véhicule : FT-664-AJ - VOLKSWAGEN GOLF - 131 006 km - restitution souhaitée le 10/06/2026</p>
      <table class="b"><tr><th>Travaux demandés par le client</th></tr><tr><td>Bruit au freinage à l'avant, vérifier plaquettes</td></tr>
      <tr><td>Faire la vidange si nécessaire</td></tr><tr><td>Voyant moteur allumé : diagnostic</td></tr></table>
      <p>Signature du client, valant accord pour un montant maximal de 300 € sans nouvel accord.</p>`),
  },
];

export function corpusCourants() { return DOCS; }
