// Factures de centres auto pour les pneus et les freins, et les pièges voisins : permutation, montage des pneus hiver du
// client (gardiennage), réparation de crevaison, devis, ticket de caisse, carnet d'entretien tamponné.
// Centres, personnes et plaques inventés ; les totaux sont recalculés à la main.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'Liberation Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; }
  .p { font-size: 14px; } .tot { width: 45%; margin-left: 55%; margin-top: 14px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;
const entete = (centre, ville, titre, numero, date) => `
  <table><tr><td><b style="font-size:26px">${centre}</b><br>Centre auto (fictif) - ${ville}</td>
  <td class="d"><b style="font-size:22px">${titre} N° ${numero}</b><br>Date : ${date}</td></tr></table>`;
const vehicule = (plaque, km, modele) => `
  <table class="b" style="margin-top:14px"><tr><th>Immatriculation</th><th>Véhicule</th><th>Kilométrage</th></tr>
  <tr><td>${plaque}</td><td>${modele}</td><td>${km} km</td></tr></table>`;
const lignes = (l) => `<table class="b" style="margin-top:14px"><tr><th>Désignation</th><th class="d">Qté</th><th class="d">P.U. TTC</th><th class="d">Montant TTC</th></tr>
  ${l.map(([d, q, pu, m]) => `<tr><td>${d}</td><td class="d">${q}</td><td class="d">${pu}</td><td class="d">${m}</td></tr>`).join('')}</table>`;
const totaux = (ht, tva, ttc) => `<table class="b tot"><tr><td>Total HT</td><td class="d">${ht}</td></tr><tr><td>TVA 20 %</td><td class="d">${tva}</td></tr><tr><td><b>Total TTC</b></td><td class="d"><b>${ttc} €</b></td></tr></table>`;

const DOCS = [
  {
    id: 'pf-quatre-pneus', type: 'facture',
    attendu: { plaque: 'GB-318-LT', date: '2026-10-07', montant: 52680, km: 61240, operations: 'geometrie+pneus' },
    html: page('', `${entete('PNEUS ET SERVICES DU LITTORAL', '17000 LA ROCHELLE', 'FACTURE', 'PS-2610-0441', '07/10/2026')}${vehicule('GB-318-LT', '61 240', 'PEUGEOT 308 1.2 PURETECH')}
      ${lignes([['Pneu MICHELIN PRIMACY 4 205/55 R16 91V', '4', '112,90', '451,60'], ['Montage, équilibrage, valve', '4', '9,90', '39,60'], ['Contrôle et réglage du parallélisme', '1', '29,90', '29,90'], ['Éco-participation recyclage', '4', '1,52', '6,08'], ['Remise carte fidélité', '', '', '-0,38']])}
      ${totaux('439,00', '87,80', '526,80')}<p class="p">Pneus garantis 2 ans. Prochaine vérification de la pression conseillée tous les mois.</p>`),
  },
  {
    id: 'pf-deux-pneus-ar', type: 'facture',
    attendu: { plaque: 'EK-604-RD', date: '2026-09-18', montant: 24998, km: 98410, operations: 'pneus' },
    html: page('', `${entete('AUTO CENTRE DES VOSGES', '88000 ÉPINAL', 'FACTURE', '88-260918-07', '18/09/2026')}${vehicule('EK-604-RD', '98 410', 'RENAULT MÉGANE IV DCI 115')}
      ${lignes([['Pneu CONTINENTAL ECOCONTACT 6 225/45 R17 94W (arrière)', '2', '109,90', '219,80'], ['Montage équilibrage', '2', '12,50', '25,00'], ['Valve caoutchouc', '2', '2,59', '5,18']])}
      ${totaux('208,32', '41,66', '249,98')}<p><b>Observations :</b> pneus avant à 3 mm, à remplacer prochainement.</p>`),
  },
  {
    id: 'pf-plaquettes-disques-av', type: 'facture',
    attendu: { plaque: 'FH-227-BN', date: '2026-08-04', montant: 38470, km: 74560, operations: 'disques+plaquettes' },
    html: page('', `${entete('FREINS EXPRESS MÉDITERRANÉE', '34000 MONTPELLIER', 'FACTURE', 'FE-34-118274', '04/08/2026')}${vehicule('FH-227-BN', '74 560', 'TOYOTA YARIS HYBRIDE')}
      ${lignes([['Jeu de plaquettes de frein avant', '1', '64,90', '64,90'], ['Disques de frein avant ventilés (la paire)', '1', '139,90', '139,90'], ['Main-d\'œuvre remplacement disques et plaquettes AV', '1', '179,90', '179,90']])}
      ${totaux('320,58', '64,12', '384,70')}<p><b>Remarques :</b> disques arrière à surveiller. Liquide de frein contrôlé : conforme.</p>`),
  },
  {
    id: 'pf-plaquettes-ar-purge', type: 'facture',
    attendu: { plaque: 'DX-951-PC', date: '2026-06-23', montant: 21880, km: 132870, operations: 'liquide_frein+plaquettes' },
    html: page('', `${entete('CENTRE AUTO DU BÉARN', '64000 PAU', 'FACTURE', 'CB-0623-219', '23/06/2026')}${vehicule('DX-951-PC', '132 870', 'CITROËN C4 PICASSO')}
      ${lignes([['Plaquettes de frein arrière', '1', '54,90', '54,90'], ['Remplacement plaquettes AR (main-d\'œuvre)', '1', '69,90', '69,90'], ['Purge et remplacement du liquide de frein DOT 4', '1', '94,00', '94,00']])}
      ${totaux('182,33', '36,47', '218,80')}`),
  },
  {
    // Permutation et gonflage : aucun pneu changé, le rappel des pneus ne doit pas repartir de zéro.
    id: 'pf-permutation', type: 'facture',
    attendu: { plaque: 'GR-772-HE', date: '2026-05-12', montant: 3990, km: 41120, operations: '' },
    html: page('', `${entete('PNEUS ET SERVICES DU LITTORAL', '17000 LA ROCHELLE', 'FACTURE', 'PS-2605-0118', '12/05/2026')}${vehicule('GR-772-HE', '41 120', 'DACIA SANDERO')}
      ${lignes([['Permutation des pneus avant / arrière', '1', '29,90', '29,90'], ['Gonflage à l\'azote (4 roues)', '1', '10,00', '10,00']])}
      ${totaux('33,25', '6,65', '39,90')}`),
  },
  {
    // Pneus hiver du client remontés et pneus été gardés au centre : pas de pneus neufs.
    id: 'pf-gardiennage', type: 'facture',
    attendu: { plaque: 'FN-148-ZA', date: '2026-11-03', montant: 8900, km: 55310, operations: '' },
    html: page('', `${entete('AUTO CENTRE DES VOSGES', '88000 ÉPINAL', 'FACTURE', '88-261103-02', '03/11/2026')}${vehicule('FN-148-ZA', '55 310', 'SKODA OCTAVIA')}
      ${lignes([['Changement de monte saisonnière (vos pneus hiver sur jantes)', '1', '49,00', '49,00'], ['Gardiennage des pneus été, saison 2026-2027', '1', '40,00', '40,00']])}
      ${totaux('74,17', '14,83', '89,00')}`),
  },
  {
    // Crevaison réparée : le pneu reste, rien n'est remplacé.
    id: 'pf-crevaison', type: 'facture',
    attendu: { plaque: 'EZ-503-KT', date: '2026-07-29', montant: 2500, km: 87650, operations: '' },
    html: page('', `${entete('FREINS EXPRESS MÉDITERRANÉE', '34000 MONTPELLIER', 'FACTURE', 'FE-34-117902', '29/07/2026')}${vehicule('EZ-503-KT', '87 650', 'FORD FIESTA')}
      ${lignes([['Réparation crevaison pneu avant gauche (mèche intérieure)', '1', '25,00', '25,00']])}
      ${totaux('20,83', '4,17', '25,00')}`),
  },
  {
    id: 'pf-devis-pneus', type: 'devis',
    attendu: { plaque: 'GB-318-LT', date: '2026-09-30', montant: 51900 },
    html: page('', `${entete('PNEUS ET SERVICES DU LITTORAL', '17000 LA ROCHELLE', 'DEVIS', 'D-2609-0877', '30/09/2026')}${vehicule('GB-318-LT', '60 980', 'PEUGEOT 308 1.2 PURETECH')}
      ${lignes([['Pneu MICHELIN PRIMACY 4 205/55 R16 91V', '4', '119,90', '479,60'], ['Montage, équilibrage, valve', '4', '9,85', '39,40']])}
      ${totaux('432,50', '86,50', '519,00')}<p>Devis valable 30 jours.</p>`),
  },
  {
    // Ticket de caisse au comptoir : pas de véhicule ni de kilométrage, des balais d'essuie-glace achetés.
    id: 'pf-ticket-comptoir', type: 'facture',
    attendu: { date: '2026-10-21', montant: 3297, operations: 'balais' },
    html: page('body{font-family:"DejaVu Sans Mono",monospace;font-size:20px}.page{width:700px}', `
      <p class="c"><b>AUTO CENTRE DES VOSGES</b><br>88000 ÉPINAL (fictif)<br>TICKET DE CAISSE</p>
      <p>21/10/2026 15:42  Caisse 2</p>
      <p>BALAIS ESSUIE-GLACE AV 600/400 ...... 24,99<br>LAVE-GLACE -20°C 5 L ................. 7,98</p>
      <p><b>TOTAL TTC ......................... 32,97</b><br>CB SANS CONTACT ...................... 32,97<br>dont TVA 20 % ........................ 5,50</p>`),
  },
  {
    // Carnet d'entretien tamponné : un historique, pas un document du jour ; seule la dernière révision est proposée.
    id: 'pf-carnet', type: 'carnet_entretien', attendu: { km: 61020, operations: 'vidange' },
    html: page('.page{background:#fbf6ea}', `<h2 class="c">CARNET D'ENTRETIEN ET DE GARANTIE</h2>
      <table class="b"><tr><th>Opération</th><th>Kilométrage</th><th>Date</th><th>Cachet de l'atelier</th></tr>
      <tr><td>Révision 1 an / 20 000 km</td><td>19 870</td><td>14/03/2023</td><td>GARAGE MOREAU (fictif)</td></tr>
      <tr><td>Révision 2 ans / 40 000 km</td><td>40 310</td><td>02/04/2024</td><td>GARAGE MOREAU (fictif)</td></tr>
      <tr><td>Révision 3 ans / 60 000 km</td><td>61 020</td><td>27/03/2025</td><td>AUTO CENTRE DES VOSGES (fictif)</td></tr>
      <tr><td>Révision 4 ans / 80 000 km</td><td></td><td></td><td></td></tr></table>`),
  },
];

export function corpusPneusFreins() { return DOCS; }
export function corpusPneusFreinsOutils() { return { page, entete, vehicule, lignes, totaux }; }
