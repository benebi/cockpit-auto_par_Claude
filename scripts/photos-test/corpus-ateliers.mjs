// Factures d'atelier d'autres enseignes et mises en page (carrosserie, distribution, pneus hiver, concession, climatisation,
// freins arrière), et deux papiers voisins qui ne sont pas des factures de travaux (avoir, commande de pièces en ligne).
// Garages, personnes et plaques inventés ; les totaux sont recalculés à la main.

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
    // Carrosserie : aucune opération d'entretien, mais une facture de travaux.
    id: 'at-carrosserie', type: 'facture',
    attendu: { plaque: 'FM-512-JC', date: '2026-04-09', montant: 87660, km: 74210, operations: '' },
    html: page('', `
      <table><tr><td><b style="font-size:24px">CARROSSERIE DES TROIS RIVIÈRES</b><br>8 rue de l'Industrie - 25200 MONTBÉLIARD<br><span class="p">SIRET 000 000 252 00017 - TVA FR00000000252</span></td>
      <td class="d"><b style="font-size:22px">FACTURE</b><br>N° CR-26-0318<br>du 09/04/2026</td></tr></table>
      <p style="margin-left:55%">M. PERRIN NICOLAS<br>3 allée des Saules<br>25200 MONTBÉLIARD</p>
      <p>Véhicule : PEUGEOT 3008 - Immatriculation FM-512-JC - Kilométrage 74 210 km<br>Sinistre n° 26-88412 (franchise à la charge du client)</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Qté</th><th class="d">P.U. HT</th><th class="d">Total HT</th></tr>
      <tr><td>Bouclier avant (pare-chocs) peint</td><td class="d">1</td><td class="d">312,00</td><td class="d">312,00</td></tr>
      <tr><td>Peinture et ingrédients</td><td class="d">1</td><td class="d">186,50</td><td class="d">186,50</td></tr>
      <tr><td>Main-d'œuvre carrosserie (T1)</td><td class="d">4,0 h</td><td class="d">58,00</td><td class="d">232,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">730,50 €</td></tr><tr><td>TVA 20 %</td><td class="d">146,10 €</td></tr><tr><td class="g">Total TTC</td><td class="d g">876,60 €</td></tr></table>`),
  },
  {
    // Distribution : kit et pompe à eau, plus un filtre à air. Les colonnes Réf. et Remise s'ajoutent.
    id: 'at-distribution', type: 'facture',
    attendu: { plaque: 'DV-883-NS', date: '2025-12-02', montant: 68556, km: 158940, operations: 'filtre_air' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <p><b style="font-size:26px">GARAGE MÉCA-SERVICES BRESSE</b><br>Route de Lyon - 01000 BOURG-EN-BRESSE - Tél. 04 00 00 01 01</p>
      <table class="b"><tr><td><b>FACTURE N° 2025-12-0087</b></td><td>Date : 02/12/2025</td><td>Client : SCHMITT LUCIE</td></tr>
      <tr><td>Immat. : DV-883-NS</td><td>Km : 158940</td><td>VOLKSWAGEN GOLF VII 1.6 TDI</td></tr></table>
      <table class="b" style="margin-top:14px"><tr><th>Réf.</th><th>Désignation</th><th class="d">Qté</th><th class="d">PU HT</th><th class="d">Remise</th><th class="d">Montant HT</th></tr>
      <tr><td>KD-4471</td><td>Kit de distribution avec pompe à eau</td><td class="d">1</td><td class="d">305,16</td><td class="d">5 %</td><td class="d">289,90</td></tr>
      <tr><td>FA-1120</td><td>Filtre à air</td><td class="d">1</td><td class="d">21,40</td><td class="d"></td><td class="d">21,40</td></tr>
      <tr><td>LR-G13</td><td>Liquide de refroidissement G13 (5 L)</td><td class="d">1</td><td class="d">32,50</td><td class="d"></td><td class="d">32,50</td></tr>
      <tr><td>MO</td><td>Main-d'œuvre remplacement distribution</td><td class="d">3,5</td><td class="d">65,00</td><td class="d"></td><td class="d">227,50</td></tr></table>
      <table class="tot"><tr><td>Total HT</td><td class="d">571,30</td></tr><tr><td>TVA (20 %)</td><td class="d">114,26</td></tr><tr><td class="g">NET À PAYER</td><td class="d g">685,56 €</td></tr></table>
      <p class="p">Prochain remplacement de la distribution conseillé à 158 940 + 120 000 km ou 6 ans.</p>`),
  },
  {
    // Pneus hiver et géométrie, prix TTC à la ligne.
    id: 'at-pneus-hiver', type: 'facture',
    attendu: { plaque: 'GA-071-TP', date: '2025-11-18', montant: 56360, km: 33105, operations: 'geometrie+pneus' },
    html: page('', `
      <table><tr><td><b style="font-size:24px">PNEUMATIQUES DU JURA</b><br>39300 CHAMPAGNOLE</td><td class="d">Facture n° PJ-251118-07<br>Le 18/11/2025</td></tr></table>
      <p>Véhicule GA-071-TP - SKODA OCTAVIA - compteur : 33 105 km</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">PU TTC</th><th class="d">Total TTC</th></tr>
      <tr><td>Pneu hiver 205/60 R16 96H</td><td class="d">4</td><td class="d">109,90</td><td class="d">439,60</td></tr>
      <tr><td>Montage, équilibrage, valve</td><td class="d">4</td><td class="d">15,00</td><td class="d">60,00</td></tr>
      <tr><td>Géométrie (parallélisme)</td><td class="d">1</td><td class="d">64,00</td><td class="d">64,00</td></tr></table>
      <table class="tot b"><tr><td class="g">Total TTC</td><td class="d g">563,60 €</td></tr><tr><td>dont TVA 20 %</td><td class="d">93,93 €</td></tr></table>
      <p class="p">Pneus été démontés et stockés (gardiennage saison n° G-2207).</p>`),
  },
  {
    // Concession : révision constructeur, contrôle des plaquettes sans remplacement, prochain entretien annoncé.
    id: 'at-concession', type: 'facture',
    attendu: { plaque: 'FW-230-LB', date: '2026-06-12', montant: 32064, km: 61234, operations: 'balais+filtre_habitacle+filtre_huile+vidange', prochain_km: 81234 },
    html: page('body{font-size:16px}', `
      <table><tr><td><b style="font-size:22px">AUTOMOBILES DU VAL DE LOIRE</b><br>Concessionnaire - 45000 ORLÉANS</td>
      <td class="d"><b>FACTURE ATELIER</b><br>OR n° 61-0045812<br>Date de facture : 12/06/2026</td></tr></table>
      <table class="b" style="margin-top:12px"><tr><td>Immatriculation<br><b>FW-230-LB</b></td><td>Modèle<br>CITROËN C5 AIRCROSS</td><td>Kilométrage<br>61 234</td><td>Mise en circulation<br>14/03/2022</td></tr></table>
      <p class="g">Révision selon préconisations constructeur</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Montant HT</th></tr>
      <tr><td>Huile moteur 0W30 (5 L)</td><td class="d">64,50</td></tr><tr><td>Filtre à huile</td><td class="d">18,90</td></tr>
      <tr><td>Filtre d'habitacle</td><td class="d">29,90</td></tr><tr><td>Balais d'essuie-glace avant</td><td class="d">34,90</td></tr>
      <tr><td>Forfait main-d'œuvre révision</td><td class="d">119,00</td></tr><tr><td>Contrôle de l'usure des plaquettes : bon état</td><td class="d">0,00</td></tr></table>
      <table class="tot"><tr><td>Total HT</td><td class="d">267,20</td></tr><tr><td>TVA 20 %</td><td class="d">53,44</td></tr><tr><td class="g">Total TTC</td><td class="d g">320,64</td></tr></table>
      <p class="p">Prochain entretien : 81 234 km ou 12/06/2027.</p>`),
  },
  {
    // Climatisation : facture de travaux sans opération d'entretien suivie.
    id: 'at-clim', type: 'facture',
    attendu: { plaque: 'EZ-419-WK', date: '2026-07-01', montant: 9800, km: 88012, operations: '' },
    html: page('', `
      <p><b style="font-size:24px">CLIM'AUTO PROVENCE</b> - 13090 AIX-EN-PROVENCE</p>
      <h3>Facture n° CA-2607-031</h3>
      <p>Date : 01/07/2026 &nbsp; · &nbsp; Véhicule : TOYOTA YARIS - EZ-419-WK &nbsp; · &nbsp; Km : 88 012</p>
      <table class="b"><tr><td>Recharge climatisation R1234yf</td><td class="d">79,00 €</td></tr><tr><td>Désinfection du circuit</td><td class="d">19,00 €</td></tr>
      <tr><td class="g">Total TTC</td><td class="d g">98,00 €</td></tr><tr><td>dont TVA 20 %</td><td class="d">16,33 €</td></tr></table>`),
  },
  {
    // Freins arrière et liquide de frein, en-tête « FACTURE » à droite du nom du garage sur la même ligne.
    id: 'at-freins-ar', type: 'facture',
    attendu: { plaque: 'CY-764-HD', date: '2026-02-20', montant: 27048, km: 132560, operations: 'disques+liquide_frein+plaquettes' },
    html: page('body{font-family:"DejaVu Serif",serif;font-size:16px}', `
      <table><tr><td><b style="font-size:22px">ATELIER MARCEAU &amp; FILS</b></td><td class="d"><b style="font-size:22px">FACTURE</b></td></tr>
      <tr><td>Mécanique générale - 87000 LIMOGES</td><td class="d">N° 2026/0219 - le 20/02/2026</td></tr></table>
      <p>Véhicule : RENAULT SCÉNIC III immatriculé CY-764-HD, 132 560 km au compteur.</p>
      <table class="b"><tr><th>Travaux et pièces</th><th class="d">HT</th></tr>
      <tr><td>Disques de frein arrière (paire)</td><td class="d">78,00</td></tr><tr><td>Plaquettes de frein arrière</td><td class="d">42,50</td></tr>
      <tr><td>Liquide de frein DOT 4 (1 L) et purge du circuit</td><td class="d">14,90</td></tr><tr><td>Main-d'œuvre 1,5 h</td><td class="d">90,00</td></tr></table>
      <table class="tot"><tr><td>Total HT</td><td class="d">225,40</td></tr><tr><td>TVA 20 %</td><td class="d">45,08</td></tr><tr><td class="g">Total TTC</td><td class="d g">270,48</td></tr></table>`),
  },
  {
    // Avoir : il annule une facture, ce n'est pas une dépense ni des travaux.
    id: 'at-avoir', type: 'inconnu',
    attendu: {},
    html: page('', `
      <p><b style="font-size:24px">GARAGE MÉCA-SERVICES BRESSE</b><br>Route de Lyon - 01000 BOURG-EN-BRESSE</p>
      <h2>AVOIR N° AV-2025-0014</h2>
      <p>Date : 09/12/2025 - Client : SCHMITT LUCIE - Véhicule DV-883-NS<br>Sur facture n° 2025-12-0087 du 02/12/2025</p>
      <table class="b"><tr><td>Remise commerciale sur kit de distribution</td><td class="d">-40,00</td></tr>
      <tr><td>TVA 20 %</td><td class="d">-8,00</td></tr><tr><td class="g">Total TTC à rembourser</td><td class="d g">-48,00 €</td></tr></table>`),
  },
  {
    // Commande de pièces en ligne : rien n'a été posé sur la voiture.
    id: 'at-commande-en-ligne', type: 'inconnu',
    attendu: {},
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:26px">pieces-auto-direct (fictif)</b></p>
      <h2>Confirmation de votre commande n° 7741-2026-55120</h2>
      <p>Bonjour Nicolas, merci pour votre commande du 14/05/2026. Compatible avec : PEUGEOT 3008 (FM-512-JC).</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">Prix</th></tr>
      <tr><td>Jeu de 4 plaquettes de frein avant</td><td class="d">1</td><td class="d">32,90 €</td></tr>
      <tr><td>Disques de frein avant (x2)</td><td class="d">1</td><td class="d">68,40 €</td></tr>
      <tr><td>Livraison en point relais</td><td class="d">1</td><td class="d">4,90 €</td></tr>
      <tr><td class="g">Total TTC</td><td></td><td class="d g">106,20 €</td></tr></table>
      <p class="p">Votre facture sera disponible dans votre espace client à l'expédition. Livraison estimée le 19/05/2026.</p>`),
  },
];

export function corpusAteliers() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, html: d.html }));
}
