// Cartes grises anciennes et étrangères, factures de concession de grande marque, de centre auto et de garage indépendant,
// procès-verbaux d'autres réseaux, deuxième page d'une facture, devis de concession, et deux papiers voisins qui doivent rester
// « non reconnus » (permis de circulation espagnol, courrier de rappel de révision).
// Concessions, centres, personnes et plaques inventés ; les totaux sont recalculés à la main.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; } .g { font-weight: bold; }
  .p { font-size: 14px; } .tot { width: 45%; margin-left: 55%; margin-top: 14px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Carte grise d'avant 2009 : numéro « 8231 TV 33 », rubriques en toutes lettres, pas de lettres A, B, E.
    id: 'mq-cg-ancienne', type: 'carte_grise',
    attendu: { plaque: '8231 TV 33', vin: 'VF7N1RFNF73215508', date: '2004-05-17' },
    html: page('body{font-family:"Liberation Serif",serif;font-size:18px}.page{background:#eef3e6}', `
      <p class="c"><b>RÉPUBLIQUE FRANÇAISE</b> — PRÉFECTURE DE LA GIRONDE (spécimen fictif)</p>
      <h2 class="c">CERTIFICAT D'IMMATRICULATION</h2>
      <table class="b"><tr><td>N° d'immatriculation</td><td><b>8231 TV 33</b></td><td>Date de 1re mise en circulation</td><td>17/05/2004</td></tr>
      <tr><td>Nom</td><td colspan="3">DUPRAT MICHEL, 4 allée des Pins, 33600 PESSAC</td></tr>
      <tr><td>Marque</td><td>CITROËN</td><td>Type</td><td>N1RFNF</td></tr>
      <tr><td>N° dans la série du type</td><td>VF7N1RFNF73215508</td><td>Genre</td><td>VP</td></tr>
      <tr><td>Énergie</td><td>GO</td><td>Puissance</td><td>6 CV</td></tr>
      <tr><td>Places assises</td><td>5</td><td>Date</td><td>02/06/2011</td></tr></table>`),
  },
  {
    // Concession de grande marque : ordre de réparation et facture sur la même page, service « B », beaucoup de références.
    id: 'mq-concession-service', type: 'facture',
    attendu: { plaque: 'FS-739-KA', date: '2026-03-12', montant: 61236, km: 48120, operations: 'filtre_habitacle+filtre_huile+vidange' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <table><tr><td><b style="font-size:26px">ÉTOILE DU RHIN AUTOMOBILES</b><br>Distributeur agréé (fictif) - 67000 STRASBOURG</td>
      <td class="d"><b style="font-size:22px">FACTURE N° 2026-FA-031277</b><br>Date de facture : 12/03/2026<br>OR n° 2026-OR-018845 du 11/03/2026</td></tr></table>
      <table class="b" style="margin-top:14px"><tr><th>Immatriculation</th><th>N° de châssis</th><th>Km entrée</th><th>1re mise en circulation</th></tr>
      <tr><td>FS-739-KA</td><td>WDD2050041F512378</td><td>48 120</td><td>28/02/2022</td></tr></table>
      <table class="b" style="margin-top:14px"><tr><th>Référence</th><th>Désignation</th><th class="d">Qté</th><th class="d">Montant HT</th></tr>
      <tr><td>SRV-B</td><td>Service B selon assistant de maintenance</td><td class="d">1</td><td class="d">245,00</td></tr>
      <tr><td>A0001802609</td><td>Filtre à huile</td><td class="d">1</td><td class="d">28,40</td></tr>
      <tr><td>000989700</td><td>Huile moteur 5W30 MB 229.52 (vidange) 6,5 L</td><td class="d">6,5</td><td class="d">117,00</td></tr>
      <tr><td>A2058350300</td><td>Filtre d'habitacle à charbon actif</td><td class="d">1</td><td class="d">64,90</td></tr>
      <tr><td>DIAG</td><td>Mise à jour logicielle de l'unité de commande</td><td class="d">1</td><td class="d">55,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">510,30 €</td></tr><tr><td>TVA 20 %</td><td class="d">102,06 €</td></tr><tr><td class="g">Montant total TTC</td><td class="d g">612,36 €</td></tr></table>
      <p class="p">Prochain service : dans 25 000 km ou 1 an.</p>`),
  },
  {
    // Centre auto : quatre pneus et géométrie, avec remise fidélité.
    id: 'mq-centre-pneus-geometrie', type: 'facture',
    attendu: { plaque: 'GH-216-PV', date: '2026-05-09', montant: 49960, km: 37940, operations: 'geometrie+pneus' },
    html: page('', `
      <p><b style="font-size:26px">CENTRE AUTO DES TROIS RIVIÈRES</b> (fictif) - 37000 TOURS</p>
      <p style="font-size:21px"><b>FACTURE 3709-260509-0042</b> du 09/05/2026</p>
      <p>Véhicule GH-216-PV - DACIA DUSTER - kilométrage 37 940</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">PU TTC</th><th class="d">Total TTC</th></tr>
      <tr><td>Pneu 215/65 R16 98H 4 saisons</td><td class="d">4</td><td class="d">104,90</td><td class="d">419,60</td></tr>
      <tr><td>Forfait montage équilibrage valves</td><td class="d">4</td><td class="d">15,00</td><td class="d">60,00</td></tr>
      <tr><td>Contrôle et réglage de la géométrie</td><td class="d">1</td><td class="d">69,90</td><td class="d">69,90</td></tr>
      <tr><td>Remise carte fidélité</td><td class="d">1</td><td class="d">-49,90</td><td class="d">-49,90</td></tr></table>
      <table class="tot b"><tr><td class="g">TOTAL TTC</td><td class="d g">499,60 €</td></tr><tr><td>dont TVA 20 %</td><td class="d">83,27 €</td></tr></table>`),
  },
  {
    // Garage indépendant : kilométrage avec un point des milliers, plaquettes arrière et purge.
    id: 'mq-independant-freins', type: 'facture',
    attendu: { plaque: 'CY-508-LT', date: '2026-02-03', montant: 26820, km: 211450, operations: 'liquide_frein+plaquettes' },
    html: page('body{font-family:"DejaVu Serif",serif}', `
      <p><b style="font-size:24px">GARAGE ROUSSEL</b> — Mécanique toutes marques — 12 route de Caen — 14400 BAYEUX</p>
      <p>Facture n° 0203/26 &nbsp; Bayeux, le 03/02/2026</p>
      <p>Véhicule : RENAULT SCÉNIC III &nbsp; Immat. CY-508-LT &nbsp; Kms : 211.450</p>
      <table class="b"><tr><td>Plaquettes de frein arrière</td><td class="d">48,50</td></tr><tr><td>Liquide de frein DOT 4 1 L, purge du circuit</td><td class="d">22,00</td></tr>
      <tr><td>Main-d'œuvre 2,5 h à 60,00</td><td class="d">150,00</td></tr><tr><td>Petites fournitures</td><td class="d">3,00</td></tr></table>
      <p class="d">Total HT 223,50 &nbsp; TVA 20 % 44,70 &nbsp; <b>TOTAL TTC 268,20 €</b></p>
      <p class="p">Règlement par chèque à réception. Pas d'escompte pour paiement anticipé.</p>`),
  },
  {
    // Deuxième page d'une facture photographiée seule : la suite des lignes et le total, sans plaque ni kilométrage.
    id: 'mq-facture-page-2', type: 'facture',
    attendu: { date: '2026-04-28', montant: 145872 },
    html: page('', `
      <table><tr><td><b>GARAGE DE LA VALLÉE</b> (fictif) - 88000 ÉPINAL</td><td class="d">Facture n° FV-2604-118 du 28/04/2026 — page 2/2</td></tr></table>
      <table class="b" style="margin-top:14px"><tr><th>Désignation</th><th class="d">Montant HT</th></tr>
      <tr><td>Suite : main-d'œuvre embrayage 6,5 h</td><td class="d">422,50</td></tr><tr><td>Volant moteur bimasse</td><td class="d">498,00</td></tr>
      <tr><td>Liquide d'embrayage</td><td class="d">12,10</td></tr></table>
      <table class="tot b"><tr><td>Report page 1</td><td class="d">283,00 €</td></tr><tr><td>Total HT</td><td class="d">1 215,60 €</td></tr><tr><td>TVA 20 %</td><td class="d">243,12 €</td></tr>
      <tr><td class="g">Total TTC</td><td class="d g">1 458,72 €</td></tr></table>
      <p class="p">Garantie pièces et main-d'œuvre : 12 mois.</p>`),
  },
  {
    // Autre réseau de contrôle : résultat « S », contre-visite « à présenter avant le ».
    id: 'mq-ct-contre-visite-s', type: 'pv_ct',
    attendu: { plaque: 'EB-662-JR', vin: 'VF1BZ0A0645822190', date: '2026-01-27', km: 164812, resultat: 'defavorable_majeure', echeance: '2026-03-26' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <p><b style="font-size:22px">VÉRIF'AUTO DES MARAIS</b> - réseau fictif - Agrément S079P441 - 79000 NIORT</p>
      <h2>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE PÉRIODIQUE</h2>
      <table class="b"><tr><td>Immatriculation</td><td>EB-662-JR</td><td>Date</td><td>27/01/2026</td></tr>
      <tr><td>N° VIN</td><td>VF1BZ0A0645822190</td><td>Km au compteur</td><td>164 812</td></tr></table>
      <p style="font-size:20px"><b>Résultat : S</b> (défaillance(s) majeure(s), contre-visite)</p>
      <p>Véhicule à présenter en contre-visite avant le 26/03/2026.</p>
      <p>Défaillances majeures : 1.2.1.b.2 Frein de stationnement : efficacité insuffisante.<br>Défaillances mineures : 8.2.1.a Fumée : légère.</p>`),
  },
  {
    // Camping-car (VASP) : contrôle favorable, prochain dans deux ans.
    id: 'mq-ct-camping-car', type: 'pv_ct',
    attendu: { plaque: 'FN-404-WE', date: '2026-06-02', km: 61230, resultat: 'favorable', echeance: '2028-06-01' },
    html: page('', `
      <p><b>CONTRÔLE TECHNIQUE DES VOLCANS</b> (fictif) - Agrément S063R027 - 63000 CLERMONT-FERRAND</p>
      <h2>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h2>
      <table class="b"><tr><td>Catégorie</td><td>M1 - carrosserie VASP autocaravane</td></tr><tr><td>Immatriculation</td><td>FN-404-WE</td></tr>
      <tr><td>Date du contrôle</td><td>02/06/2026</td></tr><tr><td>Kilométrage</td><td>61 230 km</td></tr>
      <tr><td>Résultat</td><td>A - Favorable</td></tr><tr><td>Prochain contrôle avant le</td><td>01/06/2028</td></tr></table>
      <p>Défaillances mineures : 6.1.6 Cellule : fixation d'un marchepied à revoir.</p>`),
  },
  {
    // Devis de concession : distribution à prévoir, jamais une dépense.
    id: 'mq-devis-distribution', type: 'devis',
    attendu: { plaque: 'DW-358-FE', date: '2026-05-20', montant: 98520 },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:24px">LION DE L'OUEST AUTOMOBILES</b> - Concessionnaire (fictif) - 49000 ANGERS</p>
      <h2>DEVIS N° DV-260520-07</h2>
      <p>Établi le 20/05/2026 - valable 30 jours<br>Véhicule : PEUGEOT 308 - DW-358-FE - 119 870 km</p>
      <table class="b"><tr><td>Kit de distribution avec pompe à eau</td><td class="d">389,00</td></tr><tr><td>Liquide de refroidissement 5 L</td><td class="d">32,00</td></tr>
      <tr><td>Main-d'œuvre 4,5 h</td><td class="d">400,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">821,00 €</td></tr><tr><td>TVA 20 %</td><td class="d">164,20 €</td></tr><tr><td class="g">Total TTC</td><td class="d g">985,20 €</td></tr></table>
      <p>Bon pour accord, date et signature :</p>`),
  },
  {
    // Permis de circulation espagnol : plaque « 4821 KLM », date de première immatriculation ; ce n'est pas une carte grise française.
    id: 'mq-permiso-espagnol', type: 'inconnu', attendu: {},
    html: page('', `
      <p class="c"><b>REINO DE ESPAÑA</b> — DIRECCIÓN GENERAL DE TRÁFICO (spécimen fictif)</p>
      <h2 class="c">PERMISO DE CIRCULACIÓN</h2>
      <table class="b"><tr><td>Matrícula</td><td>4821 KLM</td><td>Fecha de primera matriculación</td><td>14/03/2019</td></tr>
      <tr><td>Titular</td><td colspan="3">GARCÍA LÓPEZ, ANA - Calle Mayor 12, 28013 MADRID</td></tr>
      <tr><td>Marca</td><td>SEAT</td><td>Modelo</td><td>IBIZA</td></tr><tr><td>Número de bastidor</td><td>VSSZZZKJZKR012345</td><td>Servicio</td><td>Particular</td></tr></table>`),
  },
  {
    // Courrier de rappel de révision : plaque, kilométrage estimé, offre chiffrée ; rien n'a été fait.
    id: 'mq-rappel-revision', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:24px">ÉTOILE DU RHIN AUTOMOBILES</b> (fictif) - Service après-vente</p>
      <p>Strasbourg, le 02/09/2026</p>
      <p>Madame, Monsieur,</p>
      <p>Selon nos estimations, votre véhicule immatriculé FS-739-KA approche de son prochain service (environ 73 000 km).
      Pour toute prise de rendez-vous avant le 31/10/2026, nous vous offrons 15 % sur la main-d'œuvre, soit un forfait service A à partir de 289,00 € TTC.</p>
      <p>Prenez rendez-vous au 03 00 00 67 00 ou sur notre site.</p><p>Le service après-vente</p>`),
  },
];

export function corpusMarques() { return DOCS; }
