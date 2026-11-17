// Factures de pneus et de pare-brise, procès-verbaux de contrôle technique d'autres réseaux (inventés), et papiers voisins qui
// doivent rester « non reconnus » : pages de carnet d'entretien tamponnées, certificat de garantie de pneus.
// Ateliers, centres, personnes et plaques inventés ; les totaux sont recalculés à la main.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; } .g { font-weight: bold; }
  .p { font-size: 14px; } .tot { width: 45%; margin-left: 55%; margin-top: 14px; }
  .tampon { display: inline-block; border: 3px solid #1d3f8f; color: #1d3f8f; padding: 6px 12px; transform: rotate(-6deg); font-weight: bold; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Deux pneus avant et équilibrage, dimension en tête de ligne.
    id: 'en-pneus-avant', type: 'facture',
    attendu: { plaque: 'FR-207-KD', date: '2026-03-21', montant: 31560, km: 58210, operations: 'pneus' },
    html: page('', `
      <table><tr><td><b style="font-size:24px">PNEUS ET SERVICES DU VEXIN</b><br>4 rue des Artisans - 95300 PONTOISE</td><td class="d"><b style="font-size:22px">FACTURE</b><br>N° PV-26-1187<br>Date : 21/03/2026</td></tr></table>
      <p>Véhicule : RENAULT CAPTUR - Immat. FR-207-KD - Km : 58 210</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">P.U. HT</th><th class="d">Total HT</th></tr>
      <tr><td>Pneumatique 215/60 R17 96H été</td><td class="d">2</td><td class="d">112,00</td><td class="d">224,00</td></tr>
      <tr><td>Montage, valve et équilibrage</td><td class="d">2</td><td class="d">14,50</td><td class="d">29,00</td></tr>
      <tr><td>Écotaxe pneus usagés</td><td class="d">2</td><td class="d">1,50</td><td class="d">3,00</td></tr>
      <tr><td>Contrôle de pression des 4 roues</td><td class="d">1</td><td class="d">7,00</td><td class="d">7,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">263,00 €</td></tr><tr><td>TVA 20 %</td><td class="d">52,60 €</td></tr><tr><td class="g">Total TTC</td><td class="d g">315,60 €</td></tr></table>`),
  },
  {
    // Passage aux pneus hiver avec gardiennage des pneus été : les pneus du client sont remontés, aucun pneu neuf
    // (le rappel des pneus ne repart pas de zéro, vérité revue le 17/11/2026).
    id: 'en-pneus-hiver', type: 'facture',
    attendu: { plaque: 'GD-551-TM', date: '2025-11-08', montant: 13800, km: 41670, operations: '' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:26px">GARAGE DES CIMES</b> - 73200 ALBERTVILLE - 04 00 00 73 20</p>
      <table class="b"><tr><td><b>FACTURE 2025-1108-04</b></td><td>08/11/2025</td><td>GD-551-TM</td><td>41 670 km</td></tr></table>
      <table class="b" style="margin-top:12px"><tr><td>Permutation été / hiver : démontage, montage et équilibrage 4 roues</td><td class="d">60,00</td></tr>
      <tr><td>Gardiennage d'un jeu de 4 pneus (saison)</td><td class="d">50,00</td></tr>
      <tr><td>Nettoyage des jantes</td><td class="d">5,00</td></tr></table>
      <p class="d">Total HT 115,00 € &nbsp; TVA 20 % 23,00 € &nbsp; <b>Net à payer 138,00 €</b></p>
      <p class="p">Vos pneus été sont conservés jusqu'au printemps. Pression contrôlée à froid.</p>`),
  },
  {
    // Remplacement de pare-brise pris en charge par l'assurance : la facture garde son total.
    id: 'en-pare-brise', type: 'facture',
    attendu: { plaque: 'EH-830-PF', date: '2026-01-14', montant: 68940, km: 97400, operations: '' },
    html: page('', `
      <table><tr><td><b style="font-size:24px">VITRAGE EXPRESS DU RHÔNE</b><br>Spécialiste du vitrage automobile - 69100 VILLEURBANNE</td><td class="d"><b style="font-size:22px">FACTURE</b><br>N° VX-0114-26<br>du 14/01/2026</td></tr></table>
      <p>Véhicule : PEUGEOT 308 SW - EH-830-PF - 97 400 km<br>Sinistre bris de glace n° BG-2026-0417 - Assureur : Mutuelle des Routes de l'Ouest</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Montant HT</th></tr>
      <tr><td>Pare-brise athermique avec capteur de pluie</td><td class="d">418,00</td></tr><tr><td>Kit de collage et joint</td><td class="d">36,50</td></tr>
      <tr><td>Main-d'œuvre pose 2 h</td><td class="d">110,00</td></tr><tr><td>Recalibrage de la caméra d'aide à la conduite</td><td class="d">10,00</td></tr></table>
      <table class="tot b"><tr><td>Total HT</td><td class="d">574,50 €</td></tr><tr><td>TVA 20 %</td><td class="d">114,90 €</td></tr><tr><td class="g">Total TTC</td><td class="d g">689,40 €</td></tr>
      <tr><td>Pris en charge par l'assureur</td><td class="d">689,40 €</td></tr><tr><td>Reste à payer par le client</td><td class="d">0,00 €</td></tr></table>`),
  },
  {
    // Réparation d'un impact : petite facture, aucune opération d'entretien.
    id: 'en-impact', type: 'facture',
    attendu: { plaque: 'FY-114-BC', date: '2026-05-06', montant: 7900, operations: '' },
    html: page('', `
      <p><b style="font-size:24px">ATELIER DU VITRAGE</b> - 31000 TOULOUSE</p>
      <p><b>FACTURE N° AV-5512</b> - Toulouse, le 06/05/2026 - Véhicule FY-114-BC</p>
      <table class="b"><tr><td>Réparation d'un impact sur pare-brise (résine)</td><td class="d">65,83</td></tr></table>
      <p class="d">TVA 20 % : 13,17 € &nbsp; <b>Total TTC : 79,00 €</b></p>`),
  },
  {
    // Réseau de contrôle inventé : « Date de la visite », « Prochaine visite avant le ».
    id: 'en-ct-reseau-a', type: 'pv_ct',
    attendu: { plaque: 'GH-602-ZE', date: '2026-02-17', km: 84102, resultat: 'favorable', echeance: '2028-02-16' },
    html: page('', `
      <p><b style="font-size:22px">CONTRÔLE TECHNIQUE DES QUATRE VENTS</b> (réseau fictif) - Agrément S072C118 - 72000 LE MANS</p>
      <h2 class="c">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h2>
      <table class="b"><tr><td>Immatriculation</td><td>GH-602-ZE</td><td>Date de la visite</td><td>17/02/2026</td></tr>
      <tr><td>Marque / modèle</td><td>KIA CEED</td><td>Kilométrage relevé</td><td>84 102 km</td></tr>
      <tr><td>Résultat</td><td>A - Favorable</td><td>Prochaine visite avant le</td><td>16/02/2028</td></tr></table>
      <p>Défaillances mineures</p><p>5.2.3.e.1 Pneumatique : usure irrégulière AVD</p>`),
  },
  {
    // Autre réseau : défaillance majeure, contre-visite à faire avant une date.
    id: 'en-ct-reseau-b', type: 'pv_ct',
    attendu: { plaque: 'DT-418-NV', date: '2026-04-08', km: 172340, resultat: 'defavorable_majeure', echeance: '2026-06-07' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <table><tr><td><b style="font-size:22px">AUTO-CONTRÔLE DES COLLINES</b><br>réseau fictif - Agrément S034H209 - 34000 MONTPELLIER</td><td class="d"><b>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</b><br>N° 2604-00871</td></tr></table>
      <table class="b"><tr><th>Date du contrôle</th><th>Immatriculation</th><th>Kilométrage au compteur</th></tr><tr><td>08/04/2026</td><td>DT-418-NV</td><td>172 340</td></tr></table>
      <p><b>Résultat du contrôle : S - Défavorable pour défaillances majeures</b><br>Contre-visite obligatoire avant le 07/06/2026.</p>
      <p>Défaillances majeures</p><p>1.1.14.a.2 Disques de frein : usure prononcée AVG</p><p>6.2.6.a.1 Rétroviseur : manquant côté droit</p>`),
  },
  {
    // Contrôle technique d'une moto (catégorie L3e).
    id: 'en-ct-moto', type: 'pv_ct',
    attendu: { plaque: 'FM-226-QT', date: '2026-05-29', km: 23480, resultat: 'favorable', echeance: '2029-05-28' },
    html: page('', `
      <p><b>CENTRE DEUX-ROUES DU LITTORAL</b> (fictif) - Agrément L017M004 - 17000 LA ROCHELLE</p>
      <h2>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - DEUX-ROUES ET QUADRICYCLES</h2>
      <table class="b"><tr><td>Catégorie</td><td>L3e - motocyclette</td></tr><tr><td>Immatriculation</td><td>FM-226-QT</td></tr><tr><td>Date du contrôle</td><td>29/05/2026</td></tr>
      <tr><td>Kilométrage relevé</td><td>23 480 km</td></tr><tr><td>Résultat</td><td>A - FAVORABLE</td></tr><tr><td>Limite de validité</td><td>28/05/2029</td></tr></table>
      <p>Aucune défaillance constatée.</p>`),
  },
  {
    // Page de carnet d'entretien : plusieurs révisions tamponnées ; la dernière est proposée (date, kilométrage).
    id: 'en-carnet-page', type: 'carnet_entretien', attendu: { km: 61300, operations: 'vidange' },
    html: page('', `
      <p><b style="font-size:22px">CARNET D'ENTRETIEN ET DE GARANTIE</b> - page 7</p>
      <table class="b"><tr><th>Date</th><th>Kilométrage</th><th>Opérations effectuées</th><th>Cachet et signature</th></tr>
      <tr><td>14/03/2023</td><td>30 120 km</td><td>Révision : vidange, filtre à huile, filtre habitacle</td><td><span class="tampon">GARAGE DU PONT<br>58000 NEVERS</span></td></tr>
      <tr><td>02/04/2024</td><td>45 870 km</td><td>Révision : vidange, filtre à huile, filtre à air</td><td><span class="tampon">GARAGE DU PONT<br>58000 NEVERS</span></td></tr>
      <tr><td>21/03/2025</td><td>61 300 km</td><td>Révision : vidange, filtre à huile, liquide de frein</td><td><span class="tampon">AUTO SERVICE 58</span></td></tr></table>`),
  },
  {
    // Tampon seul sur une case du carnet : une révision proposée, pas une facture.
    id: 'en-carnet-tampon', type: 'carnet_entretien', attendu: { km: 60410, operations: 'vidange' },
    html: page('body{font-size:20px}', `
      <p><b>ENTRETIEN PÉRIODIQUE</b> - Révision des 60 000 km</p>
      <p>Effectuée le : 12/03/2026 &nbsp;&nbsp; Kilométrage : 60 410 km</p>
      <p>Points contrôlés selon le plan d'entretien du constructeur.</p>
      <p><span class="tampon" style="font-size:24px">GARAGE MOREAU<br>Agent de marque - 18000 BOURGES</span></p>`),
  },
  {
    // Certificat de garantie de pneus : il cite l'achat sans être la facture.
    id: 'en-garantie-pneus', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:22px">CERTIFICAT DE GARANTIE CREVAISON</b><br>Pneus et Services du Vexin (spécimen fictif)</p>
      <p>Ce certificat couvre les 2 pneumatiques 215/60 R17 montés le 21/03/2026 sur le véhicule FR-207-KD, pour une durée de 24 mois.</p>
      <p>En cas de crevaison non réparable, le pneu est remplacé au prorata de l'usure. Présentez ce certificat et la facture d'achat.</p>`),
  },
];

export function corpusEntretien() { return DOCS; }
