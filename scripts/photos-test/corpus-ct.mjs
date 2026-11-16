// Procès-verbaux de contrôle technique composés à la main, sur d'autres mises en page que corpus-reel.mjs : deux colonnes,
// contre-visite, défaillance critique, utilitaire aménagé, ancienne plaque, dates à points, et une facture de centre de
// contrôle (pas un procès-verbal : le résultat n'y figure pas). Centres, plaques et numéros inventés.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td { border: 1px solid #000; padding: 6px 8px; vertical-align: top; }
  .t { font-size: 12px; color: #333; display: block; } .c { text-align: center; } .g { font-weight: bold; } .p { font-size: 14px; }
  .sans td { border: 0; padding: 3px 0; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Deux colonnes : véhicule à gauche, résultat à droite ; « Date de la visite », « Valable jusqu'au ».
    id: 'ct-deux-colonnes', type: 'pv_ct',
    attendu: { plaque: 'GE-604-TB', vin: 'VF1RFB00X56781234', date: '2026-02-11', km: 68412, resultat: 'favorable', echeance: '2028-02-10' },
    html: page('', `
      <table class="sans"><tr><td><b style="font-size:24px">AUTO BILAN DES COTEAUX</b><br>Agrément S069A318 - 12 chemin des Vignes - 69480 ANSE</td><td style="text-align:right"><b style="font-size:20px">PROCÈS-VERBAL<br>DE CONTRÔLE TECHNIQUE</b><br>N° 26042011873</td></tr></table>
      <table style="margin-top:14px"><tr><td style="width:55%">
        <span class="t">Véhicule</span>RENAULT MEGANE IV - M1 - Gazole<br>
        <span class="t">Immatriculation</span><b>GE-604-TB</b><br>
        <span class="t">N° d'identification (E)</span>VF1RFB00X56781234<br>
        <span class="t">Date de première immatriculation (B)</span>03/05/2021<br>
        <span class="t">Kilométrage au compteur</span>68 412 km</td>
      <td><span class="t">Date de la visite</span><b>11/02/2026</b><br>
        <span class="t">Nature</span>Visite technique périodique<br>
        <span class="t">Résultat</span><b style="font-size:20px">A - FAVORABLE</b><br>
        <span class="t">Valable jusqu'au</span><b>10/02/2028</b></td></tr></table>
      <p class="g">Aucune défaillance constatée.</p>
      <p class="p">Mesures : efficacité frein de service 74 % - stationnement 31 % - opacité 0,18 m-1.<br>Contrôleur 069A3184 - prestation 82,00 € TTC.</p>`),
  },
  {
    // Contre-visite favorable : la validité court depuis la visite initiale, pas depuis la contre-visite.
    id: 'ct-contre-visite-ok', type: 'pv_ct',
    attendu: { plaque: 'DM-117-HS', vin: 'VF3LCYHZPHS029114', date: '2025-11-26', km: 151377, resultat: 'favorable', echeance: '2027-10-29' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <div class="c g" style="font-size:23px;border:2px solid #000;padding:8px">PROCÈS-VERBAL DE CONTRE-VISITE</div>
      <p>CONTRÔLE TECHNIQUE DU BOCAGE - Agrément S061B045 - Route d'Argentan - 61000 ALENÇON</p>
      <table><tr><td><span class="t">Immatriculation</span>DM-117-HS</td><td><span class="t">Marque / Modèle</span>PEUGEOT 208</td><td colspan="2"><span class="t">VIN</span>VF3LCYHZPHS029114</td></tr>
      <tr><td><span class="t">Date de la contre-visite</span>26/11/2025</td><td><span class="t">Visite initiale du</span>30/10/2025</td><td><span class="t">Kilométrage</span>151 377</td><td><span class="t">Résultat</span><b>A - FAVORABLE</b></td></tr>
      <tr><td colspan="4"><span class="t">Date limite du prochain contrôle</span><b>29/10/2027</b></td></tr></table>
      <p class="g">Défaillances corrigées</p>
      <table><tr><td>1.1.14.a.2 Disques de freins : disque usé AVD - corrigé<br>5.2.3.e.2 Pneumatiques : profondeur non conforme ARG - corrigé</td></tr></table>
      <p class="p">Contre-visite : 15,00 € TTC. Contrôleur 061B0452.</p>`),
  },
  {
    // Défaillance critique : le véhicule ne doit plus circuler après le jour du contrôle ; contre-visite sous deux mois.
    id: 'ct-critique', type: 'pv_ct',
    attendu: { plaque: 'BR-338-QK', vin: 'WF0DXXGAKDBR40512', date: '2026-03-05', km: 243918, resultat: 'defavorable_critique', echeance: '2026-05-04' },
    html: page('', `
      <table><tr><td style="width:40%"><b>MOTO AUTO CONTRÔLE DU PILAT</b><br>Agrément S042P077<br>42400 SAINT-CHAMOND</td><td class="c"><b style="font-size:22px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</b><br>Véhicule léger - N° 26064000918</td></tr></table>
      <table style="margin-top:10px"><tr><td><span class="t">Date du contrôle</span>05/03/2026</td><td><span class="t">Immatriculation</span>BR-338-QK</td><td><span class="t">Kilométrage relevé</span>243 918 km</td></tr>
      <tr><td colspan="2"><span class="t">Numéro d'identification</span>WF0DXXGAKDBR40512 - FORD FOCUS</td><td><span class="t">Énergie</span>GO</td></tr>
      <tr><td colspan="3"><span class="t">Résultat du contrôle</span><b style="font-size:20px">R - DÉFAVORABLE pour défaillances critiques</b><br>Validité limitée au jour du contrôle. Contre-visite à effectuer avant le <b>04/05/2026</b>.</td></tr></table>
      <p class="g">Défaillances critiques</p>
      <table><tr><td>1.2.1.a.3 Frein de service : efficacité insuffisante (38 %)<br>5.3.1.b.3 Suspension : ressort cassé AVG</td></tr></table>
      <p class="g">Défaillances majeures</p>
      <table><tr><td>4.1.1.a.2 Feux de croisement : défectueux AVD</td></tr></table>
      <p class="p">Prestation 78,00 € TTC.</p>`),
  },
  {
    // Utilitaire aménagé (VASP) : catégorie N1, dates écrites avec des points.
    id: 'ct-utilitaire-points', type: 'pv_ct',
    attendu: { plaque: 'FK-950-AE', vin: 'VF7YD3MAU12K90451', date: '2025-07-22', km: 98204, resultat: 'favorable', echeance: '2026-07-21' },
    html: page('body{font-size:16px}', `
      <p><b style="font-size:22px">CENTRE DE CONTRÔLE DES VOLCANS</b> - Agrément S063V112 - 63100 CLERMONT-FERRAND</p>
      <div class="c g" style="font-size:21px;margin:12px 0">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE UTILITAIRE LÉGER</div>
      <table><tr><td><span class="t">Immat.</span>FK-950-AE</td><td><span class="t">Genre</span>VASP / AUTOCARAVANE</td><td><span class="t">Catégorie</span>N1</td><td><span class="t">Compteur</span>98204 km</td></tr>
      <tr><td colspan="2"><span class="t">N° de série</span>VF7YD3MAU12K90451</td><td colspan="2"><span class="t">Marque / Type</span>CITROEN JUMPER</td></tr>
      <tr><td><span class="t">Contrôle du</span>22.07.2025</td><td><span class="t">Résultat</span><b>A - FAVORABLE</b></td><td colspan="2"><span class="t">Prochain contrôle avant le</span><b>21.07.2026</b></td></tr></table>
      <p class="g">Défaillances mineures</p>
      <table><tr><td>6.1.6.a.1 Réservoir de carburant : fixation défectueuse<br>7.6.a.1 Avertisseur sonore : fonctionnement intermittent</td></tr></table>
      <p class="p">Autocaravane de plus de 4 ans : contrôle annuel (art. R. 323-23). Prestation 95,00 € TTC.</p>`),
  },
  {
    // Ancienne plaque (FNI) d'une voiture de collection : contrôle tous les cinq ans.
    id: 'ct-collection-fni', type: 'pv_ct',
    attendu: { plaque: '4512 RT 29', date: '2025-05-14', km: 87650, resultat: 'favorable', echeance: '2030-05-13' },
    html: page('body{font-family:"Liberation Serif",serif;font-size:18px}', `
      <div class="c"><b style="font-size:24px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</b><br>Véhicule de collection (carte grise « collection »)</div>
      <p>CONTRÔLE AUTO DE L'ÉLORN - Agrément S029E201 - 29800 LANDERNEAU</p>
      <table><tr><td><span class="t">Immatriculation</span>4512 RT 29</td><td><span class="t">Marque / Modèle</span>RENAULT 4L</td><td><span class="t">1ère mise en circulation</span>11/04/1979</td></tr>
      <tr><td><span class="t">Date du contrôle</span>14/05/2025</td><td><span class="t">Kilométrage relevé (non garanti)</span>87 650 km</td><td><span class="t">Résultat</span><b>A - FAVORABLE</b></td></tr>
      <tr><td colspan="3"><span class="t">Date limite de validité</span><b>13/05/2030</b></td></tr></table>
      <p class="g">Défaillances mineures</p>
      <table><tr><td>8.2.1.1.a.1 Émissions gazeuses : non mesurables (véhicule antérieur à 1980)</td></tr></table>`),
  },
  {
    // Facture du centre : prouve qu'un contrôle a eu lieu, mais sans son résultat. Facture, pas procès-verbal.
    id: 'ct-facture-centre', type: 'facture',
    attendu: { plaque: 'EV-482-PL', date: '2026-01-19', montant: 8400 },
    html: page('', `
      <table class="sans"><tr><td><b style="font-size:22px">CONTRÔLE TECHNIQUE DES TROIS RIVIÈRES</b><br>SARL au capital de 10 000 € - 14 av. de la Libération - 37000 TOURS<br>SIRET 000 000 370 00028 - TVA FR00000000370</td><td style="text-align:right"><b style="font-size:24px">FACTURE</b><br>N° F26-00412<br>Date : 19/01/2026</td></tr></table>
      <table style="margin-top:20px"><tr><td class="g">Désignation</td><td class="g" style="width:20%">Montant TTC</td></tr>
      <tr><td>Contrôle technique périodique - véhicule EV-482-PL (TOYOTA YARIS)</td><td>84,00 €</td></tr></table>
      <table class="sans" style="margin-top:12px;width:40%;margin-left:auto"><tr><td>Total HT</td><td style="text-align:right">70,00 €</td></tr><tr><td>TVA 20 %</td><td style="text-align:right">14,00 €</td></tr><tr><td class="g">Total TTC</td><td style="text-align:right" class="g">84,00 €</td></tr></table>
      <p class="p">Réglé par carte bancaire le 19/01/2026. Le procès-verbal de contrôle vous a été remis séparément.</p>`),
  },
  {
    // Favorable avec défaillances mineures, phrase « à présenter avant le » ; date du contrôle seulement en pied de page.
    id: 'ct-mineures-pied', type: 'pv_ct',
    attendu: { plaque: 'CS-271-WM', vin: 'ZFA19900001234567', date: '2025-09-09', km: 132045, resultat: 'favorable', echeance: '2027-09-08' },
    html: page('', `
      <div style="border-bottom:3px solid #000;padding-bottom:8px"><b style="font-size:26px">SÉCURITEST DU GRAND LARGE (fictif)</b> &nbsp; Agrément S017G090 - 17000 LA ROCHELLE</div>
      <div class="c g" style="font-size:21px;margin:14px 0">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE PÉRIODIQUE</div>
      <table><tr><td><span class="t">Véhicule</span>FIAT PUNTO - CS-271-WM</td><td><span class="t">VIN</span>ZFA19900001234567</td><td><span class="t">Kilométrage</span>132 045 km</td></tr>
      <tr><td colspan="2"><span class="t">Résultat du contrôle</span><b>A - FAVORABLE</b> (défaillances mineures à réparer)</td><td><span class="t">À présenter au prochain contrôle avant le</span><b>08/09/2027</b></td></tr></table>
      <p class="g">Défaillances mineures</p>
      <table><tr><td>1.1.13.a.1 Plaquettes de freins : usure prononcée AV<br>5.2.3.d.1 Pneumatiques : usure irrégulière AVG, AVD<br>2.6.1.a.1 Direction : jeu léger</td></tr></table>
      <p class="p" style="margin-top:40px">Fait à La Rochelle, le 09/09/2025 - contrôleur 017G0903 - prestation 79,90 € TTC</p>`),
  },
  {
    // Rappel du centre (courrier) : annonce la prochaine échéance, ce n'est pas un procès-verbal. Doit rester non reconnu.
    id: 'ct-courrier-rappel', type: 'inconnu',
    attendu: {},
    html: page('body{font-size:18px}', `
      <p><b style="font-size:22px">AUTO BILAN DES COTEAUX</b><br>12 chemin des Vignes - 69480 ANSE</p>
      <p style="margin-left:55%">M. et Mme BERTHIER<br>8 rue des Tilleuls<br>69400 VILLEFRANCHE</p>
      <p>Anse, le 02/01/2026</p>
      <p><b>Objet : votre prochain contrôle technique</b></p>
      <p>Madame, Monsieur,<br>Le contrôle technique de votre véhicule GE-604-TB arrive à échéance le 10/02/2026. Nous vous invitons à prendre rendez-vous dès maintenant au 04 00 00 69 48 ou sur notre site. Présentez-vous avec le certificat d'immatriculation et le dernier procès-verbal.</p>
      <p>Offre de bienvenue : 10 € de remise sur présentation de ce courrier, jusqu'au 28/02/2026.</p>
      <p>Bien cordialement,<br>L'équipe Auto Bilan</p>`),
  },
];

export function corpusCt() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, html: d.html }));
}
