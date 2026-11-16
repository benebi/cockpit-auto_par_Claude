// Amendes, forfaits de post-stationnement et devis d'autres mises en page, et quatre papiers voisins qui doivent rester
// « non reconnus » (bon de commande, ordre de réparation, formulaire de désignation seul, relance d'un garage).
// Administrations, personnes et plaques inventées ; les montants suivent les barèmes (classe 4 : 90 / 135 / 375 €).

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; } .g { font-weight: bold; }
  .p { font-size: 14px; } .n { background: #000; color: #fff; padding: 2px 8px; font-weight: bold; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Feu rouge franchi, radar de feu : classe 4, la date de l'infraction n'est pas celle de l'avis.
    id: 'am-feu-rouge', type: 'avis_contravention',
    attendu: { plaque: 'GK-318-VA', date: '2026-03-14', montant: 13500 },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <table><tr><td style="width:55%"><b>RÉPUBLIQUE FRANÇAISE</b><br>Centre automatisé de constatation des infractions routières (spécimen fictif)<br>CS 00000 - 35000 RENNES</td>
      <td><b style="font-size:24px">AVIS DE CONTRAVENTION</b><br>Date d'envoi : 19/03/2026<br>N° de l'avis : 7 311 204 558</td></tr></table>
      <p style="margin-left:55%">M. LEROY KEVIN<br>12 RUE DES ORMES<br>59000 LILLE</p>
      <p><span class="n">1</span> <b>L'INFRACTION</b></p>
      <table class="b"><tr><td>Date et heure : le <b>14/03/2026</b> à 08 h 12</td><td>Lieu : carrefour rue Nationale / bd Vauban - 59000 LILLE</td></tr>
      <tr><td colspan="2">INOBSERVATION DE L'ARRÊT IMPOSÉ PAR UN FEU ROUGE FIXE OU CLIGNOTANT. Art. R. 412-30 du Code de la route.</td></tr>
      <tr><td>Véhicule : immatriculation <b>GK-318-VA</b> - Marque : TOYOTA</td><td>Appareil : feu rouge n° 5912 - Retrait de 4 points</td></tr></table>
      <p><span class="n">2</span> <b>MONTANT À PAYER</b></p>
      <table class="b"><tr><td>Amende forfaitaire minorée<br><b>90 €</b> dans les 15 jours</td><td>Amende forfaitaire<br><b>135 €</b> dans les 45 jours</td><td>Amende forfaitaire majorée<br><b>375 €</b> au-delà</td></tr></table>
      <p class="p">Vous pouvez contester dans les 45 jours. Télépaiement : numéro 73112045580027.</p>`),
  },
  {
    // Stationnement gênant, classe 2 : 35 €, pas de montant minoré.
    id: 'am-stationnement-genant', type: 'avis_contravention',
    attendu: { plaque: 'FE-940-RT', date: '2026-01-22', montant: 3500 },
    html: page('', `
      <p><b style="font-size:22px">AVIS DE CONTRAVENTION</b> &nbsp; <span class="p">(spécimen fictif)</span><br>Police municipale de Tours - Procès-verbal électronique</p>
      <table class="b"><tr><td>N° de l'avis</td><td>5 882 017 430</td></tr>
      <tr><td>Constatée le</td><td>22/01/2026 à 17 h 40</td></tr>
      <tr><td>Lieu</td><td>place Jean Jaurès, sur passage piéton - 37000 TOURS</td></tr>
      <tr><td>Nature</td><td>Arrêt ou stationnement très gênant sur un passage réservé aux piétons</td></tr>
      <tr><td>Immatriculation</td><td>FE-940-RT (FRANCE) - RENAULT</td></tr>
      <tr><td>Amende forfaitaire</td><td>35 € (majorée : 75 €)</td></tr></table>
      <p>Le paiement éteint l'action publique. Aucun point n'est retiré pour cette infraction.</p>`),
  },
  {
    // Petit excès hors agglomération, classe 3 : minorée 45 €, forfaitaire 68 €, majorée 180 €.
    id: 'am-vitesse-classe3', type: 'avis_contravention',
    attendu: { plaque: 'EM-265-LD', date: '2025-12-30', montant: 6800 },
    html: page('body{font-size:16px}', `
      <table><tr><td><b>AGENCE NATIONALE DE TRAITEMENT AUTOMATISÉ DES INFRACTIONS</b><br><span class="p">ANTAI - document fictif</span></td><td class="d"><b style="font-size:22px">AVIS DE CONTRAVENTION</b></td></tr></table>
      <p>Infraction relevée le 30/12/2025 à 22 h 05 - RN 165 - 56000 VANNES - sens Lorient vers Nantes<br>Excès de vitesse inférieur à 20 km/h - vitesse maximale autorisée supérieure à 50 km/h (vitesse retenue 86 km/h pour 80 km/h)</p>
      <p>Véhicule : immatriculation EM-265-LD - PEUGEOT</p>
      <table class="b"><tr><th>Amende forfaitaire minorée</th><th>Amende forfaitaire</th><th>Amende forfaitaire majorée</th></tr><tr><td>45 €</td><td>68 €</td><td>180 €</td></tr></table>
      <p class="p">Retrait de 1 point. Date de l'avis : 05/01/2026.</p>`),
  },
  {
    // Avis d'amende majorée (Trésor public) : le montant demandé est la majoration, pas l'amende forfaitaire.
    id: 'am-majoree', type: 'avis_contravention',
    attendu: { plaque: 'DZ-471-KP', date: '2025-09-03' },
    html: page('', `
      <p><b style="font-size:22px">AVIS D'AMENDE FORFAITAIRE MAJORÉE</b><br>Direction générale des finances publiques - Centre d'encaissement (spécimen fictif)</p>
      <p style="margin-left:55%">MME FAURE CHLOÉ<br>4 IMPASSE DES VIGNES<br>33000 BORDEAUX</p>
      <table class="b"><tr><td>Infraction du</td><td>03/09/2025</td></tr><tr><td>Véhicule</td><td>DZ-471-KP</td></tr>
      <tr><td>Nature</td><td>Usage d'un téléphone tenu en main par le conducteur</td></tr>
      <tr><td>Titre exécutoire émis le</td><td>12/12/2025</td></tr><tr><td class="g">Montant à payer</td><td class="g">375,00 €</td></tr></table>
      <p>Montant réduit à 300 € (20 %) en cas de paiement dans les 30 jours.</p>`),
  },
  {
    // FPS d'une autre ville : « FPS » en abrégé, 50 € moins l'horodateur.
    id: 'am-fps-lyon', type: 'avis_fps',
    attendu: { plaque: 'GT-602-HN', date: '2026-02-07', montant: 4600 },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:22px">MÉTROPOLE DE LYON - VILLE DE LYON</b><br><span class="p">Document fictif</span></p>
      <h2>AVIS DE PAIEMENT - FPS N° 69123 26 0 207 551 908</h2>
      <table class="b"><tr><td>Véhicule</td><td>GT-602-HN - VOLKSWAGEN</td></tr>
      <tr><td>Date et heure du constat</td><td>07/02/2026 à 15 h 31</td></tr>
      <tr><td>Lieu</td><td>rue de la République - zone centre</td></tr>
      <tr><td>Forfait de post-stationnement</td><td>50,00 €</td></tr>
      <tr><td>Déduction (paiement immédiat)</td><td>- 4,00 €</td></tr>
      <tr><td class="g">Montant dû</td><td class="g">46,00 €</td></tr></table>
      <p class="p">Recours administratif préalable obligatoire dans un délai d'un mois. Avis notifié le 10/02/2026.</p>`),
  },
  {
    // Devis de carrosserie, « devis estimatif » avec franchise.
    id: 'am-devis-carrosserie', type: 'devis',
    attendu: { plaque: 'FJ-128-WS', date: '2026-04-02', montant: 124560 },
    html: page('', `
      <table><tr><td><b style="font-size:24px">CARROSSERIE DU VAL</b><br>ZA des Prés - 76000 ROUEN</td><td class="d"><b style="font-size:22px">DEVIS ESTIMATIF</b><br>N° D-26-0144 du 02/04/2026<br>Valable 30 jours</td></tr></table>
      <p>Véhicule : CITROËN C4 - FJ-128-WS - 61 300 km</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Montant HT</th></tr>
      <tr><td>Porte arrière droite (fourniture)</td><td class="d">488,00</td></tr><tr><td>Peinture</td><td class="d">235,00</td></tr>
      <tr><td>Main-d'œuvre tôlerie 5 h</td><td class="d">315,00</td></tr></table>
      <table class="b" style="width:45%;margin-left:55%;margin-top:12px"><tr><td>Total HT</td><td class="d">1 038,00</td></tr><tr><td>TVA 20 %</td><td class="d">207,60</td></tr><tr><td class="g">Total TTC</td><td class="d g">1 245,60 €</td></tr></table>`),
  },
  {
    // Devis de pneus, quatre pneus et parallélisme.
    id: 'am-devis-pneus', type: 'devis',
    attendu: { plaque: 'HA-553-CB', date: '2026-05-18', montant: 51600 },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:18px}', `
      <p><b style="font-size:26px">PNEUS EXPRESS 44</b> - 2 rue de Rennes - 44000 NANTES</p>
      <h2 class="c" style="border:2px solid #000;padding:6px">DEVIS N° PX-5531</h2>
      <p>Date : 18/05/2026 &nbsp; Immatriculation : HA-553-CB &nbsp; Dimensions : 205/55 R16 91V</p>
      <table class="b"><tr><td>4 pneus été 205/55 R16</td><td class="d">380,00</td></tr><tr><td>Montage, valves, équilibrage x4</td><td class="d">40,00</td></tr><tr><td>Géométrie / parallélisme</td><td class="d">10,00</td></tr></table>
      <p class="d">Total HT 430,00 € &nbsp; TVA 86,00 € &nbsp; <b>Total TTC 516,00 €</b></p>
      <p class="p">Offre valable jusqu'au 31/05/2026, sous réserve de stock.</p>`),
  },
  {
    // Bon de commande de pièces : ni devis ni facture.
    id: 'am-bon-commande', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:24px">BON DE COMMANDE N° BC-88120</b></p>
      <p>Pièces Auto Discount - 18/03/2026 - Client : M. ROGER LUC</p>
      <table class="b"><tr><th>Référence</th><th>Article</th><th class="d">Prix TTC</th></tr><tr><td>PL-2231</td><td>Jeu de plaquettes avant</td><td class="d">42,90</td></tr><tr><td>DS-7710</td><td>Disques avant (paire)</td><td class="d">78,00</td></tr></table>
      <p class="d">Montant de la commande : 120,90 €</p>
      <p>Livraison en magasin sous 48 h. Le paiement se fait au retrait.</p>`),
  },
  {
    // Ordre de réparation signé à l'accueil, avant les travaux.
    id: 'am-ordre-reparation', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:24px">ORDRE DE RÉPARATION N° OR-4471</b></p>
      <p>Garage des Tilleuls - Réception du 06/02/2026 à 08 h 30 - Véhicule DK-207-MF - Kilométrage 99 840</p>
      <table class="b"><tr><td>Travaux demandés</td><td>Vidange et filtre à huile ; contrôle du bruit en freinage</td></tr><tr><td>Estimation donnée au client</td><td>environ 180 € TTC</td></tr><tr><td>Restitution prévue</td><td>06/02/2026 à 18 h</td></tr></table>
      <p>J'autorise le garage à effectuer les travaux ci-dessus et les essais nécessaires. Signature du client :</p>`),
  },
  {
    // Formulaire de désignation du conducteur, seul : aucune amende n'y est dite.
    id: 'am-designation', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:22px">FORMULAIRE DE REQUÊTE EN EXONÉRATION</b><br>à joindre à l'avis n° 7 311 204 558 (spécimen fictif)</p>
      <p>Cas n° 3 : je désigne la personne qui conduisait le véhicule au moment des faits.</p>
      <table class="b"><tr><td>Nom</td><td></td></tr><tr><td>Prénom</td><td></td></tr><tr><td>Adresse</td><td></td></tr><tr><td>N° de permis</td><td></td></tr></table>
      <p>Date et signature :</p>`),
  },
  {
    // Relance d'un garage pour une facture impayée : pas une nouvelle facture.
    id: 'am-relance-garage', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b>GARAGE DU PORT</b> - 1 quai Duguay-Trouin - 35400 SAINT-MALO</p>
      <p style="margin-left:55%">Saint-Malo, le 15/04/2026</p>
      <p><b>RELANCE</b> - Facture n° 2026-0311 du 12/03/2026</p>
      <p>Sauf erreur de notre part, la facture citée en référence, d'un montant de 412,80 € TTC pour le véhicule FB-664-EQ, reste impayée à ce jour. Nous vous remercions de bien vouloir procéder à son règlement.</p>`),
  },
];

export function corpusAmendes() { return DOCS; }
