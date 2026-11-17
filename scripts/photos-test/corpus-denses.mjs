// Factures denses et papiers voisins : tableau à colonne de remise et deux taux de TVA, garantie constructeur à 0 €,
// sinistre avec franchise, dates de livraison et d'échéance autour de la date de facture, historique d'entretien imprimé
// sous la facture, facture pro forma (pas une dépense), ordre de réparation signé au dépôt (rien n'est encore fait), et
// deuxième page d'un procès-verbal (défaillances seules, sans résultat).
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
    // Tableau dense : référence, désignation, quantité, prix unitaire, remise, montant ; pièces à 20 %, une ligne à 5,5 %.
    id: 'dn-concession-remises', type: 'facture',
    attendu: { plaque: 'GT-583-LM', date: '2026-09-15', montant: 41062, km: 30215, operations: 'filtre_air+filtre_huile+vidange' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:15px}', `
      <table><tr><td><b style="font-size:24px">COMPTOIR AUTOMOBILE DU LÉMAN</b><br>Concessionnaire (fictif) - 74200 THONON-LES-BAINS</td>
      <td class="d"><b style="font-size:21px">FACTURE 74-2026-009871</b><br>Date de facture : 15/09/2026<br>Client 0044127</td></tr></table>
      <p>Véhicule GT-583-LM &nbsp; VIN VR3UHZKXZPT104455 &nbsp; Km 30 215 &nbsp; 1re MEC 06/04/2023</p>
      <table class="b"><tr><th>Réf.</th><th>Désignation</th><th class="d">Qté</th><th class="d">PU HT</th><th class="d">Rem. %</th><th class="d">Montant HT</th><th>TVA</th></tr>
      <tr><td>1609400880</td><td>Huile Total Quartz 0W20 (vidange)</td><td class="d">4,25</td><td class="d">16,80</td><td class="d">10</td><td class="d">64,26</td><td>1</td></tr>
      <tr><td>9818914980</td><td>Filtre à huile</td><td class="d">1</td><td class="d">18,90</td><td class="d">10</td><td class="d">17,01</td><td>1</td></tr>
      <tr><td>9821432680</td><td>Filtre à air</td><td class="d">1</td><td class="d">27,50</td><td class="d">10</td><td class="d">24,75</td><td>1</td></tr>
      <tr><td>MO-ENT</td><td>Main-d'œuvre entretien 1,6 h</td><td class="d">1,6</td><td class="d">145,00</td><td class="d">0</td><td class="d">232,00</td><td>1</td></tr>
      <tr><td>LIV-ACC</td><td>Livret « Mon entretien » (livre)</td><td class="d">1</td><td class="d">4,74</td><td class="d">0</td><td class="d">4,74</td><td>2</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">342,76</td></tr><tr><td>TVA 1 : 20 % sur 338,02</td><td class="d">67,60</td></tr>
      <tr><td>TVA 2 : 5,5 % sur 4,74</td><td class="d">0,26</td></tr><tr><td class="g">Net à payer TTC</td><td class="d g">410,62 €</td></tr></table>`),
  },
  {
    // Garantie constructeur : tout est pris en charge, le client ne paie rien.
    id: 'dn-garantie', type: 'facture',
    attendu: { plaque: 'HC-207-PB', date: '2026-10-02', montant: 0, km: 8410 },
    html: page('', `
      <p><b style="font-size:24px">AUTOMOBILES DE LA CÔTE D'OPALE</b> (fictif) - 62200 BOULOGNE-SUR-MER</p>
      <p style="font-size:20px"><b>FACTURE N° 62-26-04418</b> du 02/10/2026</p>
      <p>Immatriculation HC-207-PB - Kilométrage 8 410</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Montant HT</th></tr>
      <tr><td>Remplacement du module de commande des lève-vitres (campagne constructeur)</td><td class="d">286,40</td></tr>
      <tr><td>Prise en charge constructeur 100 %</td><td class="d">-286,40</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">0,00 €</td></tr><tr><td>TVA 20 %</td><td class="d">0,00 €</td></tr><tr><td class="g">Total TTC à payer</td><td class="d g">0,00 €</td></tr></table>`),
  },
  {
    // Carrosserie après sinistre : total TTC, franchise payée par le client, solde réglé par l'assurance.
    id: 'dn-sinistre-franchise', type: 'facture',
    attendu: { plaque: 'EV-916-SA', date: '2026-06-18', km: 77950 },
    html: page('body{font-family:"DejaVu Serif",serif}', `
      <p><b style="font-size:24px">CARROSSERIE DU BOCAGE NORMAND</b> (fictif) — 50000 SAINT-LÔ</p>
      <p>Facture n° C-2026-0187 &nbsp; Saint-Lô, le 18/06/2026 &nbsp; Sinistre n° 26-118842 (assureur fictif)</p>
      <p>Véhicule EV-916-SA - VOLKSWAGEN GOLF VII - 77 950 km</p>
      <table class="b"><tr><td>Bouclier avant, peinture et pose</td><td class="d">812,00</td></tr><tr><td>Optique avant gauche</td><td class="d">394,00</td></tr>
      <tr><td>Main-d'œuvre tôlerie et peinture 9 h</td><td class="d">621,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">1 827,00</td></tr><tr><td>TVA 20 %</td><td class="d">365,40</td></tr><tr><td class="g">Total TTC</td><td class="d g">2 192,40 €</td></tr>
      <tr><td>Franchise à la charge de l'assuré</td><td class="d">300,00 €</td></tr><tr><td>Réglé directement par l'assureur</td><td class="d">1 892,40 €</td></tr></table>`),
  },
  {
    // Trois dates autour de la facture : livraison du véhicule la veille, facture, échéance de paiement un mois plus tard.
    id: 'dn-trois-dates', type: 'facture',
    attendu: { plaque: 'FB-640-TK', date: '2026-03-16', montant: 32760, km: 142880, operations: 'disques+plaquettes' },
    html: page('', `
      <p><b style="font-size:24px">GARAGE DES ARCADES</b> (fictif) - 46000 CAHORS</p>
      <table class="b"><tr><td>Facture n°</td><td>2026-0316-02</td><td>Date de livraison</td><td>15/03/2026</td></tr>
      <tr><td>Date de facture</td><td>16/03/2026</td><td>Échéance de paiement</td><td>16/04/2026</td></tr>
      <tr><td>Immatriculation</td><td>FB-640-TK</td><td>Kilométrage</td><td>142 880</td></tr></table>
      <table class="b" style="margin-top:14px"><tr><td>Disques de frein avant (paire)</td><td class="d">96,00</td></tr><tr><td>Plaquettes de frein avant</td><td class="d">42,00</td></tr>
      <tr><td>Main-d'œuvre 2 h</td><td class="d">135,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">273,00</td></tr><tr><td>TVA 20 %</td><td class="d">54,60</td></tr><tr><td class="g">Total TTC</td><td class="d g">327,60 €</td></tr></table>`),
  },
  {
    // Historique d'entretien imprimé sous la facture : les anciennes dates, kilométrages et opérations ne sont pas celles du jour.
    id: 'dn-historique', type: 'facture',
    attendu: { plaque: 'DZ-118-RE', date: '2026-07-22', montant: 15480, km: 98760, operations: 'filtre_huile+vidange' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:24px">GARAGE MARTIN ET FILS</b> (fictif) - 87000 LIMOGES</p>
      <p style="font-size:20px"><b>FACTURE 26/0722-05</b> du 22/07/2026 &nbsp; DZ-118-RE &nbsp; Km : 98 760</p>
      <table class="b"><tr><td>Vidange huile 5W40 5 L</td><td class="d">64,80</td></tr><tr><td>Filtre à huile</td><td class="d">17,40</td></tr><tr><td>Main-d'œuvre</td><td class="d">72,60</td></tr></table>
      <table class="tot b"><tr><td class="g">TOTAL TTC</td><td class="d g">154,80 €</td></tr></table>
      <p style="margin-top:30px"><b>Historique de votre véhicule</b></p>
      <table class="b p"><tr><th>Date</th><th>Km</th><th>Travaux</th></tr>
      <tr><td>14/06/2025</td><td>84 300</td><td>Plaquettes de frein avant, liquide de frein</td></tr>
      <tr><td>02/07/2024</td><td>71 920</td><td>Distribution, pompe à eau</td></tr>
      <tr><td>20/06/2023</td><td>58 410</td><td>Pneus avant (2)</td></tr></table>`),
  },
  {
    // Facture pro forma : document préalable à un paiement, pas une dépense réalisée. Rien ne doit en être compté.
    id: 'dn-pro-forma', type: 'devis',
    attendu: { plaque: 'GL-302-WC', date: '2026-08-04', montant: 128400 },
    html: page('', `
      <p><b style="font-size:24px">ATELIER MÉCANIQUE DU VELAY</b> (fictif) - 43000 LE PUY-EN-VELAY</p>
      <h2>FACTURE PRO FORMA N° PF-26-0804</h2>
      <p>Établie le 04/08/2026 - à régler avant intervention<br>Véhicule GL-302-WC - 156 300 km</p>
      <table class="b"><tr><td>Embrayage complet</td><td class="d">640,00</td></tr><tr><td>Main-d'œuvre 5,5 h</td><td class="d">430,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">1 070,00 €</td></tr><tr><td>TVA 20 %</td><td class="d">214,00 €</td></tr><tr><td class="g">Total TTC</td><td class="d g">1 284,00 €</td></tr></table>
      <p class="p">Document sans valeur de facture définitive.</p>`),
  },
  {
    // Ordre de réparation signé au dépôt du véhicule : travaux demandés et estimation, rien n'est encore fait.
    id: 'dn-ordre-reparation', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:24px">GARAGE DES ARCADES</b> (fictif) - 46000 CAHORS</p>
      <h2>ORDRE DE RÉPARATION N° OR-26-0912</h2>
      <p>Dépôt du véhicule le 12/09/2026 à 8 h 15 - restitution prévue le 12/09/2026 à 18 h</p>
      <table class="b"><tr><td>Immatriculation</td><td>FB-640-TK</td><td>Kilométrage au dépôt</td><td>149 020</td></tr></table>
      <p><b>Travaux demandés :</b> vidange et filtre à huile, contrôle des plaquettes, bruit au freinage à l'avant.</p>
      <p>Estimation : 180,00 € TTC environ. Tout dépassement sera soumis à l'accord du client.</p>
      <p>Bon pour accord, signature du client :</p>`),
  },
  {
    // Deuxième page d'un procès-verbal photographiée seule : liste des défaillances, plaque en en-tête, ni résultat ni date.
    id: 'dn-ct-page-2', type: 'pv_ct',
    attendu: { plaque: 'CK-774-JN' },
    html: page('', `
      <p class="d">Procès-verbal n° 26-03-58114 - véhicule CK-774-JN - page 2/2</p>
      <h3>Défaillances constatées</h3>
      <p><b>Défaillances majeures</b></p>
      <p>1.1.14.a.2 Disques de frein : usure excessive AVG<br>5.3.1.b.1 Amortisseur : fuite ARD</p>
      <p><b>Défaillances mineures</b></p>
      <p>4.5.1.a.1 Feux de brouillard : fonctionnement intermittent<br>6.1.1.a Châssis : corrosion légère</p>
      <p class="p">Le présent procès-verbal comporte deux pages. Seul le procès-verbal complet fait foi.</p>`),
  },
  {
    // Facture d'un centre auto : plusieurs lignes, une ligne « offerte », total exprimé « Montant TTC ».
    id: 'dn-centre-offert', type: 'facture',
    attendu: { plaque: 'HD-551-GA', date: '2026-11-03', montant: 9780, km: 22140, operations: 'balais+liquide_frein' },
    html: page('', `
      <p><b style="font-size:24px">CENTRE AUTO DE LA VALLÉE DU LOT</b> (fictif) - 47300 VILLENEUVE-SUR-LOT</p>
      <p>Facture 4730-261103-0019 &nbsp; le 03/11/2026 &nbsp; HD-551-GA &nbsp; 22 140 km</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">Montant TTC</th></tr>
      <tr><td>Balais d'essuie-glace avant (paire)</td><td class="d">1</td><td class="d">29,90</td></tr>
      <tr><td>Purge liquide de frein DOT 4</td><td class="d">1</td><td class="d">67,90</td></tr>
      <tr><td>Contrôle de la batterie</td><td class="d">1</td><td class="d">offert</td></tr></table>
      <table class="tot b"><tr><td class="g">Montant TTC</td><td class="d g">97,80 €</td></tr><tr><td>dont TVA 20 %</td><td class="d">16,30 €</td></tr></table>`),
  },
  {
    // Facture d'un mécanicien à domicile : sans en-tête de tableau, montant en toutes lettres et en chiffres.
    id: 'dn-domicile-lettres', type: 'facture',
    attendu: { plaque: 'FA-209-KD', date: '2026-05-30', montant: 21000, km: 118400, operations: 'filtre_huile+vidange' },
    html: page('body{font-family:"DejaVu Serif",serif}', `
      <p><b style="font-size:22px">Julien Morel</b> - mécanique à domicile (fictif) - 16000 ANGOULÊME - SIRET 000 000 000 00000</p>
      <p style="font-size:20px"><b>Facture n° 2026-041</b> du 30/05/2026</p>
      <p>Intervention au domicile du client sur le véhicule FA-209-KD, compteur 118 400 km.</p>
      <p>Vidange moteur avec huile 5W30 fournie, remplacement du filtre à huile, déplacement.</p>
      <p>Montant : deux cent dix euros (210,00 €), TVA non applicable, article 293 B du CGI.</p>
      <p>Payé en espèces le 30/05/2026.</p>`),
  },
];

export function corpusDenses() { return DOCS; }
