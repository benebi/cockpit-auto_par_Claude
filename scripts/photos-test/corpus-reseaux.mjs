// Procès-verbaux de réseaux encore jamais vus (moto, date en toutes lettres, précédent contrôle cité, compteur illisible,
// résultat en trois cases à cocher), carte grise d'avant 2009 en Corse, et pièges de factures multipages : sous-total « à
// reporter » en bas de la première page, acompte et reste à payer, kilométrage du prochain entretien.
// Centres, garages, personnes et plaques inventés ; les totaux sont recalculés à la main.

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
    // Moto (catégorie L, contrôle obligatoire depuis 2024) : prochain contrôle dans trois ans.
    id: 'rs-ct-moto', type: 'pv_ct',
    attendu: { plaque: 'FK-381-TN', date: '2026-04-14', km: 28417, resultat: 'favorable', echeance: '2029-04-13' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:24px">MOTO CONTRÔLE DU LITTORAL</b> (fictif) — Agrément L085M012 — 85100 LES SABLES-D'OLONNE</p>
      <h2 class="c">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE — VÉHICULE DE CATÉGORIE L</h2>
      <table class="b"><tr><td>Catégorie</td><td>L3e - motocyclette</td><td>Immatriculation</td><td><b>FK-381-TN</b></td></tr>
      <tr><td>Marque / modèle</td><td>YAMAHA MT-07</td><td>Date du contrôle</td><td>14/04/2026</td></tr>
      <tr><td>Kilométrage relevé</td><td>28 417 km</td><td>Résultat</td><td><b>A - Favorable</b></td></tr>
      <tr><td colspan="2">Date limite du prochain contrôle</td><td colspan="2"><b>13/04/2029</b></td></tr></table>
      <p>Défaillances mineures : 5.3.1.a Pneumatique arrière : usure irrégulière.</p>
      <p class="p">Mesure de bruit à l'arrêt : 89 dB(A) pour 92 dB(A) autorisés. Prestation 55,00 € TTC.</p>`),
  },
  {
    // Date du contrôle écrite en toutes lettres, seulement dans la phrase de conclusion.
    id: 'rs-ct-date-lettres', type: 'pv_ct',
    attendu: { plaque: 'GE-905-RC', date: '2026-03-04', km: 92360, resultat: 'favorable', echeance: '2028-03-03' },
    html: page('body{font-family:"DejaVu Serif",serif}', `
      <p class="c"><b style="font-size:22px">CENTRE DE CONTRÔLE TECHNIQUE DES TERRASSES</b> (fictif)<br>Agrément S034T009 — 34000 MONTPELLIER</p>
      <h2 class="c">Procès-verbal de contrôle technique périodique</h2>
      <p>Véhicule immatriculé <b>GE-905-RC</b>, RENAULT CLIO V, compteur : 92 360 km.</p>
      <p>Le véhicule a été contrôlé le 4 mars 2026 par le contrôleur n° 034T0911. <b>Résultat : favorable.</b></p>
      <p>Aucune défaillance constatée. Prochain contrôle à effectuer au plus tard le 3 mars 2028.</p>
      <p class="p">Fait à Montpellier. Document à conserver avec le certificat d'immatriculation.</p>`),
  },
  {
    // Le procès-verbal rappelle la date et le kilométrage du contrôle précédent : jamais pris pour ceux du jour.
    id: 'rs-ct-precedent', type: 'pv_ct',
    attendu: { plaque: 'CX-214-MB', date: '2026-02-19', km: 187044, resultat: 'favorable', echeance: '2028-02-18' },
    html: page('', `
      <p><b style="font-size:24px">AUTO BILAN DES CAUSSES</b> (fictif) - Agrément S012C033 - 12000 RODEZ</p>
      <h2>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h2>
      <table class="b"><tr><th></th><th>Contrôle précédent</th><th>Ce contrôle</th></tr>
      <tr><td>Date</td><td>11/02/2024</td><td><b>19/02/2026</b></td></tr>
      <tr><td>Kilométrage</td><td>164 210</td><td><b>187 044</b></td></tr></table>
      <table class="b" style="margin-top:14px"><tr><td>Immatriculation</td><td>CX-214-MB</td><td>Résultat</td><td><b>A - Favorable</b></td></tr>
      <tr><td>Prochaine visite avant le</td><td colspan="3"><b>18/02/2028</b></td></tr></table>
      <p>Défaillances mineures : 4.1.1.a.1 Feux de croisement : réglage légèrement incorrect.</p>`),
  },
  {
    // Compteur illisible (écran en panne) : le kilométrage est remplacé par une mention ; aucun nombre ne doit le remplacer.
    id: 'rs-ct-compteur-illisible', type: 'pv_ct',
    attendu: { plaque: 'BT-640-ZK', date: '2026-05-27', resultat: 'defavorable_majeure' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:24px">SÉCURITÉ ROUTIÈRE CONTRÔLE DU VEXIN</b> (fictif) - Agrément S095V021 - 95300 PONTOISE</p>
      <h2>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE PÉRIODIQUE</h2>
      <table class="b"><tr><td>Immatriculation</td><td>BT-640-ZK</td><td>Date du contrôle</td><td>27/05/2026</td></tr>
      <tr><td>Kilométrage</td><td>non lisible (afficheur hors service)</td><td>Résultat</td><td><b>S - Défavorable</b> pour défaillance(s) majeure(s)</td></tr></table>
      <p>Contre-visite à effectuer avant le 27/07/2026.</p>
      <p>Défaillances majeures : 7.11.1.a Compteur kilométrique : ne fonctionne pas.<br>Défaillances mineures : 6.2.3.a Rétroviseur extérieur droit : légèrement endommagé.</p>`),
  },
  {
    // Résultat en trois cases à cocher : seule la case cochée compte, les deux autres libellés restent imprimés.
    id: 'rs-ct-cases', type: 'pv_ct',
    attendu: { plaque: 'EQ-358-DF', date: '2026-06-09', km: 71205, resultat: 'defavorable_majeure' },
    html: page('', `
      <p><b style="font-size:24px">CONTRÔLE AUTO DE LA PLAINE</b> (fictif) - Agrément S051P004 - 51100 REIMS</p>
      <h2>PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</h2>
      <table class="b"><tr><td>Immatriculation</td><td>EQ-358-DF</td><td>Date de la visite</td><td>09/06/2026</td></tr>
      <tr><td>Kilométrage au compteur</td><td>71 205</td><td>Catégorie</td><td>M1</td></tr></table>
      <p style="font-size:19px"><b>Résultat :</b> &nbsp; ☐ A Favorable &nbsp;&nbsp; ☒ S Défavorable, défaillance majeure &nbsp;&nbsp; ☐ R Défavorable, défaillance critique</p>
      <p>Contre-visite obligatoire avant le 09/08/2026.</p>
      <p>Défaillances majeures : 1.4.1.a Frein de stationnement : efficacité inférieure au minimum.</p>`),
  },
  {
    // Carte grise d'avant 2009 en Corse : numéro « 512 BCD 2A », département en lettres et chiffres.
    id: 'rs-cg-corse', type: 'carte_grise',
    attendu: { plaque: '512 BCD 2A', date: '1998-07-22' },
    html: page('body{font-family:"Liberation Serif",serif;font-size:18px}.page{background:#eef3e6}', `
      <p class="c"><b>RÉPUBLIQUE FRANÇAISE</b> — PRÉFECTURE DE LA CORSE-DU-SUD (spécimen fictif)</p>
      <h2 class="c">CERTIFICAT D'IMMATRICULATION</h2>
      <table class="b"><tr><td>N° d'immatriculation</td><td><b>512 BCD 2A</b></td><td>Date de 1re mise en circulation</td><td>22/07/1998</td></tr>
      <tr><td>Nom</td><td colspan="3">CASANOVA PAUL, route des Sanguinaires, 20000 AJACCIO</td></tr>
      <tr><td>Marque</td><td>PEUGEOT</td><td>Type</td><td>9CKFX</td></tr>
      <tr><td>Genre</td><td>VP</td><td>Énergie</td><td>ES</td></tr>
      <tr><td>Puissance</td><td>5 CV</td><td>Date</td><td>03/10/2005</td></tr></table>`),
  },
  {
    // Première page d'une facture : le bas de page porte un sous-total « à reporter », pas le total à payer.
    id: 'rs-facture-a-reporter', type: 'facture',
    attendu: { plaque: 'FP-772-HW', date: '2026-04-28', km: 104330 },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <table><tr><td><b style="font-size:26px">GARAGE DU PORT SEC</b> (fictif)<br>Toutes marques - 26000 VALENCE</td>
      <td class="d"><b style="font-size:22px">FACTURE N° 26-04-0311</b><br>du 28/04/2026<br>Page 1/2</td></tr></table>
      <p>Véhicule : FORD TRANSIT CUSTOM - FP-772-HW - 104 330 km</p>
      <table class="b"><tr><th>Désignation</th><th class="d">Qté</th><th class="d">Montant HT</th></tr>
      <tr><td>Embrayage complet avec volant moteur bimasse</td><td class="d">1</td><td class="d">812,00</td></tr>
      <tr><td>Butée hydraulique</td><td class="d">1</td><td class="d">146,50</td></tr>
      <tr><td>Main-d'œuvre embrayage 6 h</td><td class="d">6</td><td class="d">390,00</td></tr></table>
      <table class="tot b"><tr><td class="g">Sous-total HT à reporter</td><td class="d g">1 348,50 €</td></tr></table>
      <p class="p">Suite au verso.</p>`),
  },
  {
    // Acompte versé à la commande : le total TTC est la dépense, le « reste à payer » n'en est qu'une partie.
    id: 'rs-facture-acompte', type: 'facture',
    attendu: { plaque: 'HA-109-QS', date: '2026-07-06', montant: 74280, km: 15820, operations: 'pneus' },
    html: page('', `
      <p><b style="font-size:26px">PNEUS ET SERVICES DU GRÉSIVAUDAN</b> (fictif) - 38330 MONTBONNOT</p>
      <p style="font-size:21px"><b>FACTURE FA-38-26-01544</b> du 06/07/2026</p>
      <p>Véhicule HA-109-QS - TESLA MODEL 3 - kilométrage 15 820</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">PU TTC</th><th class="d">Total TTC</th></tr>
      <tr><td>Pneu 235/45 R18 98W été</td><td class="d">4</td><td class="d">168,20</td><td class="d">672,80</td></tr>
      <tr><td>Montage, équilibrage, valves TPMS</td><td class="d">4</td><td class="d">17,50</td><td class="d">70,00</td></tr></table>
      <table class="tot b"><tr><td class="g">Total TTC</td><td class="d g">742,80 €</td></tr><tr><td>dont TVA 20 %</td><td class="d">123,80 €</td></tr>
      <tr><td>Acompte versé le 28/06/2026</td><td class="d">-300,00 €</td></tr><tr><td class="g">Reste à payer</td><td class="d g">442,80 €</td></tr></table>`),
  },
  {
    // Le kilométrage du prochain entretien est imprimé en gros ; celui du jour en petit dans l'en-tête.
    id: 'rs-facture-prochain-km', type: 'facture',
    attendu: { plaque: 'GW-447-NA', date: '2026-08-21', montant: 18940, km: 60115, operations: 'filtre_huile+vidange' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <p><b style="font-size:26px">VIDANGE EXPRESS DE L'ESTUAIRE</b> (fictif) - 44600 SAINT-NAZAIRE</p>
      <p>Facture n° VE-260821-17 &nbsp; le 21/08/2026 &nbsp; Immat. GW-447-NA &nbsp; Km : 60 115</p>
      <table class="b"><tr><td>Vidange huile 5W30 4,5 L</td><td class="d">89,90</td></tr><tr><td>Filtre à huile</td><td class="d">19,50</td></tr>
      <tr><td>Forfait main-d'œuvre vidange</td><td class="d">80,00</td></tr></table>
      <table class="tot b"><tr><td class="g">TOTAL TTC</td><td class="d g">189,40 €</td></tr></table>
      <div style="border:3px solid #000;margin-top:30px;padding:16px;text-align:center"><span style="font-size:20px">Prochaine vidange à</span><br><b style="font-size:46px">75 115 km</b><br>ou le 21/08/2027</div>`),
  },
  {
    // Avoir d'un centre auto (remboursement d'une pièce rendue) : ce n'est pas une dépense, ne doit pas être pris pour une facture.
    id: 'rs-avoir', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:26px">CENTRE AUTO DES TROIS RIVIÈRES</b> (fictif) - 37000 TOURS</p>
      <p style="font-size:21px"><b>AVOIR N° AV-3709-260512-003</b> du 12/05/2026</p>
      <p>Sur facture 3709-260509-0042 - véhicule GH-216-PV</p>
      <table class="b"><tr><th>Article</th><th class="d">Qté</th><th class="d">Total TTC</th></tr>
      <tr><td>Retour balais d'essuie-glace 650/400 (non montés)</td><td class="d">-1</td><td class="d">-32,90</td></tr></table>
      <table class="tot b"><tr><td class="g">Montant de l'avoir TTC</td><td class="d g">-32,90 €</td></tr></table>
      <p class="p">Somme recréditée sur la carte bancaire ayant servi au paiement.</p>`),
  },
];

export function corpusReseaux() { return DOCS; }
