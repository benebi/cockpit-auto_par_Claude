// Documents fictifs composés à la main sur le modèle de vrais papiers d'atelier, indépendants des gabarits de corpus.mjs :
// en-têtes chargés (SIRET, capital, TVA intracommunautaire, téléphone, IBAN), codes d'articles, plusieurs dates et plusieurs
// totaux sur la même page. Ils servent à vérifier que les règles d'extraction ne sont pas seulement accordées au générateur.
// Toutes les enseignes, personnes, plaques et numéros sont inventés.

const base = `
  body { margin: 0; background: #fff; color: #111; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; position: relative; }
  table { border-collapse: collapse; width: 100%; }
  .d { text-align: right; } .c { text-align: center; }
  .petit { font-size: 15px; color: #333; }
  .gras { font-weight: bold; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    id: 'reel-centre-auto-vidange', type: 'facture',
    attendu: { plaque: 'FK-284-TB', date: '2025-03-14', montant: 12490, km: 98342, operations: 'filtre_huile+vidange' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:19px} .page{padding:60px 240px} hr{border:0;border-top:2px dashed #333}`, `
      <div class="c gras" style="font-size:34px">AUTO SERVICE PLUS</div>
      <div class="c">Centre n° 0417 - ZAC des Acacias<br>44800 SAINT-HERBLAIN<br>Tél. 02 00 00 04 17<br>SIRET 000 000 000 00417 - APE 4520A</div><hr>
      <div>FACTURE N° 0417-25-006613<br>Date : 14/03/2025 15:42<br>Vendeur : 12 - Atelier baie 3</div><hr>
      <div>Client : M. LEGRAND PAUL<br>Carte fidélité : 9250 0417 3381 220<br>Véhicule : PEUGEOT 208 1.2 PURETECH 82<br>Immat : FK-284-TB<br>Km : 98342<br>1ère MEC : 22/06/2019</div><hr>
      <table><tr><td>2218803 FORFAIT VIDANGE CONFORT 5W30</td><td class="d">79,90</td></tr>
      <tr><td>&nbsp;&nbsp;dont huile 5W30 C2 4,5 L</td><td></td></tr>
      <tr><td>2204127 FILTRE A HUILE</td><td class="d">14,00</td></tr>
      <tr><td>2290011 JOINT BOUCHON DE VIDANGE</td><td class="d">2,50</td></tr>
      <tr><td>9000042 TRAITEMENT HUILES USAGEES</td><td class="d">3,50</td></tr>
      <tr><td>9000350 CONTROLE 30 POINTS OFFERT</td><td class="d">0,00</td></tr>
      <tr><td>2260550 LAVE-GLACE 5 L</td><td class="d">25,00</td></tr></table><hr>
      <table><tr><td>TOTAL HT</td><td class="d">104,08</td></tr><tr><td>TVA 20,00 %</td><td class="d">20,82</td></tr>
      <tr class="gras" style="font-size:26px"><td>TOTAL TTC</td><td class="d">124,90 EUR</td></tr>
      <tr><td>CARTE BANCAIRE</td><td class="d">124,90</td></tr></table><hr>
      <div>Prochaine vidange conseillée : 113 000 km ou 03/2026</div>
      <div class="petit">Vous avez cumulé 124 points fidélité. Garantie pièces 2 ans. Merci de votre visite.</div>`),
  },
  {
    id: 'reel-concession-revision', type: 'facture',
    attendu: { plaque: 'GT-517-MZ', vin: 'VF1RJA00568214739', date: '2025-09-02', montant: 38764, km: 45120, operations: 'filtre_air+filtre_habitacle+filtre_huile+vidange' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:17px} td,th{padding:5px 8px} .cadre{border:1.5px solid #000} th{border-bottom:1.5px solid #000;text-align:left;background:#eee} .g td{border:1px solid #000}`, `
      <table><tr><td style="width:55%"><div class="gras" style="font-size:28px">GARAGE DE L'ESTUAIRE SAS</div>Concessionnaire - Réparateur agréé<br>12 avenue des Chantiers - 44600 SAINT-NAZAIRE<br>Tél. 02 00 00 12 12 - atelier@estuaire.example<br><span class="petit">SAS au capital de 250 000 € - RCS Saint-Nazaire 000 000 123 - TVA FR00 000000123</span></td>
      <td class="cadre">M. ET MME BERTHIER<br>8 IMPASSE DES LILAS<br>44500 LA BAULE<br><br>Compte client : 0045871</td></tr></table>
      <h2 style="margin:26px 0 6px">FACTURE ATELIER</h2>
      <table class="g"><tr><td>N° facture<br><b>FA250902-0318</b></td><td>Date facture<br><b>02/09/2025</b></td><td>N° OR<br><b>OR118764</b></td><td>Date d'entrée<br><b>01/09/2025</b></td><td>Réceptionnaire<br><b>S. MOREL</b></td></tr>
      <tr><td>Immatriculation<br><b>GT-517-MZ</b></td><td>Modèle<br><b>CLIO V TCE 90</b></td><td colspan="2">N° de série<br><b>VF1RJA00568214739</b></td><td>Kilométrage<br><b>45 120</b></td></tr>
      <tr><td colspan="2">Date 1ère mise en circulation<br><b>18/11/2021</b></td><td colspan="3">Travaux demandés : révision des 45 000 km ou 2 ans</td></tr></table>
      <table style="margin-top:18px"><tr><th>Référence</th><th>Désignation</th><th class="d">Qté</th><th class="d">P.U. HT</th><th class="d">Rem. %</th><th class="d">Montant HT</th></tr>
      <tr><td>MO-T1</td><td>RÉVISION CONSTRUCTEUR - MAIN D'ŒUVRE</td><td class="d">1,20</td><td class="d">89,00</td><td class="d"></td><td class="d">106,80</td></tr>
      <tr><td>7711943687</td><td>HUILE MOTEUR 5W30 RN17</td><td class="d">4,60</td><td class="d">17,90</td><td class="d">10</td><td class="d">74,11</td></tr>
      <tr><td>152089599R</td><td>FILTRE À HUILE</td><td class="d">1</td><td class="d">14,20</td><td class="d"></td><td class="d">14,20</td></tr>
      <tr><td>165467674R</td><td>FILTRE À AIR</td><td class="d">1</td><td class="d">28,40</td><td class="d"></td><td class="d">28,40</td></tr>
      <tr><td>272775374R</td><td>FILTRE D'HABITACLE</td><td class="d">1</td><td class="d">36,90</td><td class="d"></td><td class="d">36,90</td></tr>
      <tr><td>110265505R</td><td>JOINT DE BOUCHON</td><td class="d">1</td><td class="d">2,10</td><td class="d"></td><td class="d">2,10</td></tr>
      <tr><td>MO-T1</td><td>CONTRÔLE GÉOMÉTRIE (non effectué, à prévoir)</td><td class="d">0</td><td class="d">79,00</td><td class="d"></td><td class="d">0,00</td></tr>
      <tr><td>DIV</td><td>PRODUITS D'ATELIER ET RECYCLAGE</td><td class="d">1</td><td class="d">60,52</td><td class="d"></td><td class="d">60,52</td></tr></table>
      <table style="width:46%;margin:24px 0 0 54%" class="g"><tr><td>Total HT</td><td class="d">323,03</td></tr><tr><td>TVA 20 %</td><td class="d">64,61</td></tr><tr class="gras"><td>NET À PAYER TTC</td><td class="d">387,64 €</td></tr><tr><td>Acompte versé</td><td class="d">0,00</td></tr></table>
      <p>Règlement : carte bancaire le 02/09/2025. Échéance : 02/09/2025.</p>
      <p>Prochain entretien : 60 000 km ou le 02/09/2027, au premier des deux termes.</p>
      <p class="petit">Pièces de rechange garanties 1 an. Les pièces remplacées sont tenues à disposition 8 jours. IBAN FR76 0000 0000 0000 0000 0000 000.</p>`),
  },
  {
    id: 'reel-pneus', type: 'facture',
    attendu: { plaque: 'EB-903-QH', date: '2024-11-21', montant: 46280, km: 132870, operations: 'geometrie+pneus' },
    html: page(`body{font-family:'Liberation Serif',serif;font-size:20px} td,th{padding:6px 8px;border-bottom:1px solid #999} th{text-align:left}`, `
      <div style="background:#123a63;color:#fff;padding:18px 24px"><span style="font-size:32px" class="gras">PNEUS OCÉAN</span> &nbsp; le spécialiste du pneumatique<br><span class="petit" style="color:#fff">Agence de Lorient - 5 rue du Port de Pêche - 56100 LORIENT - 02 00 00 56 10</span></div>
      <p style="margin-top:26px"><b>Facture</b> FC-LOR-24-11873 &nbsp;&nbsp; du 21/11/2024 &nbsp;&nbsp; Page 1/1</p>
      <p>Client : Mme ROUSSEL CLAIRE - 3 rue des Écoles - 56270 PLOEMEUR</p>
      <p>Véhicule : VOLKSWAGEN GOLF VII 1.6 TDI &nbsp;|&nbsp; Immatriculation : EB-903-QH &nbsp;|&nbsp; Kilométrage : 132 870 km</p>
      <table><tr><th>Désignation</th><th class="d">Qté</th><th class="d">Prix unit. TTC</th><th class="d">Total TTC</th></tr>
      <tr><td>PNEU ÉTÉ 205/55 R16 91V - DOT 3624</td><td class="d">4</td><td class="d">89,90</td><td class="d">359,60</td></tr>
      <tr><td>MONTAGE - ÉQUILIBRAGE - VALVE</td><td class="d">4</td><td class="d">14,00</td><td class="d">56,00</td></tr>
      <tr><td>ÉCO-PARTICIPATION PNEUMATIQUE</td><td class="d">4</td><td class="d">1,30</td><td class="d">5,20</td></tr>
      <tr><td>GÉOMÉTRIE TRAIN AVANT</td><td class="d">1</td><td class="d">59,00</td><td class="d">59,00</td></tr>
      <tr><td>REMISE COMMERCIALE</td><td class="d"></td><td class="d"></td><td class="d">-17,00</td></tr></table>
      <table style="width:50%;margin-left:50%;margin-top:20px"><tr><td>Total H.T.</td><td class="d">385,67 €</td></tr><tr><td>T.V.A. 20 %</td><td class="d">77,13 €</td></tr><tr class="gras"><td>Total T.T.C.</td><td class="d">462,80 €</td></tr><tr><td>Réglé par chèque</td><td class="d">462,80 €</td></tr><tr><td>Reste dû</td><td class="d">0,00 €</td></tr></table>
      <p>Profondeur relevée des pneus déposés : AVG 1,8 mm - AVD 1,6 mm - ARG 2,4 mm - ARD 2,2 mm.</p>
      <p>Resserrage des roues à contrôler après 50 km. Pression préconisée : 2,3 bar AV - 2,1 bar AR.</p>
      <p class="petit">SARL Pneus Océan - capital 40 000 € - SIRET 000 000 456 00021</p>`),
  },
  {
    id: 'reel-freins', type: 'facture',
    attendu: { plaque: 'DS-640-LK', date: '2026-01-09', montant: 31416, km: 76450, operations: 'disques+plaquettes' },
    html: page(`body{font-family:'Courier New','Liberation Mono',monospace;font-size:18px} td,th{padding:4px 6px} th{text-align:left;border-bottom:2px solid #000;border-top:2px solid #000}`, `
      <table><tr><td><b style="font-size:26px">SARL GARAGE MARTINEAU</b><br>Mécanique - Carrosserie - Toutes marques<br>27 route de Nantes<br>85000 LA ROCHE-SUR-YON<br>Tél : 02 00 00 85 27</td><td class="d">FACTURE<br>N° : 2026/0038<br>Date : 09/01/2026<br>Client n° : 411LAMY</td></tr></table>
      <p style="margin:26px 0 6px 55%">MONSIEUR LAMY HERVÉ<br>14 CHEMIN DU MOULIN<br>85170 DOMPIERRE</p>
      <p>Véhicule : CITROEN C3 II 1.4 HDI 70&nbsp;&nbsp;&nbsp;Immat. : DS-640-LK<br>Mise en circ. : 05/05/2015&nbsp;&nbsp;&nbsp;Kms : 76450&nbsp;&nbsp;&nbsp;Entré le : 08/01/2026</p>
      <table><tr><th>Code</th><th>Libellé</th><th class="d">Qté</th><th class="d">PU HT</th><th class="d">Total HT</th><th class="c">TVA</th></tr>
      <tr><td>MO1</td><td>REMPLACEMENT DISQUES ET PLAQUETTES AV</td><td class="d">1,50</td><td class="d">58,00</td><td class="d">87,00</td><td class="c">1</td></tr>
      <tr><td>0986494</td><td>JEU DE PLAQUETTES DE FREIN AVANT</td><td class="d">1</td><td class="d">46,80</td><td class="d">46,80</td><td class="c">1</td></tr>
      <tr><td>0986479</td><td>DISQUE DE FREIN AVANT VENTILE</td><td class="d">2</td><td class="d">52,50</td><td class="d">105,00</td><td class="c">1</td></tr>
      <tr><td>NETFR</td><td>NETTOYANT FREINS</td><td class="d">1</td><td class="d">6,00</td><td class="d">6,00</td><td class="c">1</td></tr>
      <tr><td>FENV</td><td>PARTICIPATION ENVIRONNEMENT</td><td class="d">1</td><td class="d">17,00</td><td class="d">17,00</td><td class="c">1</td></tr>
      <tr><td></td><td>Plaquettes AR : usure 60 %, à surveiller</td><td></td><td></td><td></td><td></td></tr>
      <tr><td></td><td>Liquide de frein : à remplacer au prochain passage</td><td></td><td></td><td></td><td></td></tr></table>
      <pre style="font-family:inherit;margin-top:30px;border-top:2px solid #000;padding-top:10px">  Code TVA   Base HT    Taux     Montant TVA
     1       261,80    20,00 %       52,36

                                 TOTAL HT  :     261,80
                                 TOTAL TVA :      52,36
                                 TOTAL TTC :     314,16 €

  Mode de règlement : CB            Date d'échéance : 09/01/2026</pre>
      <p class="petit">SIRET 000 000 789 00014 - RM 85 - TVA intracom FR00000000789 - Assurance décennale n° 00458712</p>`),
  },
  {
    id: 'reel-ct-favorable', type: 'pv_ct',
    attendu: { plaque: 'FA-218-NV', vin: 'VF7SXHMZ6FT542187', date: '2025-06-17', km: 104233, resultat: 'favorable', echeance: '2027-06-16' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:16px} td{border:1px solid #000;padding:5px 7px;vertical-align:top} .t{font-size:12px;color:#222;display:block}`, `
      <table><tr><td style="width:36%"><b>CONTRÔLE AUTO DU LITTORAL</b><br>Centre agréé n° S056T104<br>ZA de Kerpont - 56850 CAUDAN<br>Tél. 02 00 00 56 85</td><td class="c"><b style="font-size:22px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE<br>D'UN VÉHICULE LÉGER</b><br>N° du procès-verbal : 25168004127</td></tr></table>
      <table style="margin-top:8px"><tr><td><span class="t">Nature du contrôle</span>Visite technique périodique</td><td><span class="t">Date du contrôle</span>17/06/2025</td><td><span class="t">Résultat du contrôle</span><b>A - FAVORABLE</b></td><td><span class="t">Limite de validité du contrôle</span><b>16/06/2027</b></td></tr>
      <tr><td><span class="t">Immatriculation et pays</span><b>FA-218-NV</b> F</td><td><span class="t">Date de 1ère mise en circulation</span>24/09/2018</td><td><span class="t">Date d'immatriculation</span>24/09/2018</td><td><span class="t">Kilométrage relevé</span>104 233 km</td></tr>
      <tr><td colspan="2"><span class="t">N° dans la série du type (VIN)</span>VF7SXHMZ6FT542187</td><td><span class="t">Marque / Désignation commerciale</span>CITROEN C4 CACTUS</td><td><span class="t">Catégorie / Énergie</span>M1 / GO</td></tr>
      <tr><td colspan="2"><span class="t">Document présenté</span>Certificat d'immatriculation</td><td colspan="2"><span class="t">Contrôleur agréé</span>n° 056T1042 - Y. GUÉGAN</td></tr></table>
      <p><b>DÉFAILLANCES ET NIVEAUX DE GRAVITÉ</b></p>
      <table><tr><td><b>Défaillances mineures</b><br>1.1.13.a.1 Garnitures ou plaquettes de freins : usure prononcée AV<br>4.1.2.a.1 Orientation des feux de croisement : mauvaise orientation D<br>5.2.3.e.1 Pneumatiques : usure irrégulière ARG, ARD<br>6.1.9.b.1 Autres systèmes et composants : capot de protection manquant</td></tr></table>
      <p><b>MESURES RELEVÉES</b></p>
      <table><tr><td>Freinage - efficacité globale frein de service : 68 % - frein de stationnement : 27 %<br>Déséquilibre essieu 1 : 6 % - essieu 2 : 11 %<br>Pollution : opacité des fumées 0,42 m-1 (limite 1,50)<br>Ripage essieu avant : 2 m/km</td></tr></table>
      <p class="petit">Les défaillances mineures constatées n'obligent pas à une contre-visite mais doivent être réparées. Le contrôle technique ne dispense pas de l'entretien régulier du véhicule. Prochain contrôle technique à effectuer avant la date limite de validité indiquée ci-dessus.</p>
      <p>Signature du contrôleur &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Facture n° 25-004127 : 78,00 € TTC</p>`),
  },
  {
    id: 'reel-ct-contre-visite', type: 'pv_ct',
    attendu: { plaque: 'CX-705-RA', vin: 'WVWZZZ6RZDY118340', date: '2025-10-08', km: 187604, resultat: 'defavorable_majeure', echeance: '2025-12-07' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:17px} td{border:1px solid #000;padding:6px 8px;vertical-align:top} .t{font-size:12px;display:block}`, `
      <div class="c gras" style="font-size:24px;border:2px solid #000;padding:8px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</div>
      <p>SÉCURITÉ CONTRÔLE 35 - Agrément S035C221 - 4 rue de la Rigourdière - 35510 CESSON-SÉVIGNÉ</p>
      <table><tr><td><span class="t">Immatriculation</span>CX-705-RA</td><td><span class="t">Marque</span>VOLKSWAGEN</td><td><span class="t">Désignation commerciale</span>POLO</td><td><span class="t">Énergie</span>ES</td></tr>
      <tr><td colspan="2"><span class="t">Numéro d'identification du véhicule</span>WVWZZZ6RZDY118340</td><td><span class="t">1ère mise en circulation</span>12/07/2013</td><td><span class="t">Kilométrage inscrit au compteur</span>187604</td></tr>
      <tr><td><span class="t">Type de contrôle</span>Contrôle technique périodique</td><td><span class="t">Date du contrôle</span>08/10/2025</td><td colspan="2"><span class="t">Résultat</span><b>S - DÉFAVORABLE pour défaillances majeures</b></td></tr>
      <tr><td colspan="4"><span class="t">Suite à donner</span>Contre-visite à effectuer avant le <b>07/12/2025</b>. Passé ce délai, un contrôle technique complet sera nécessaire.</td></tr></table>
      <p><b>Défaillances majeures (contre-visite obligatoire)</b></p>
      <table><tr><td>1.1.14.a.2 Disques de freins : disque usé AVD, AVG<br>5.2.3.e.2 Pneumatiques : profondeur des sculptures non conforme ARD<br>4.5.2.a.2 Feux de brouillard arrière : source lumineuse défectueuse</td></tr></table>
      <p><b>Défaillances mineures</b></p>
      <table><tr><td>6.2.2.a.1 État de la cabine et de la carrosserie : panneau ou élément endommagé AV<br>8.2.1.2.a.1 Émissions gazeuses : contrôle impossible du dispositif de diagnostic embarqué</td></tr></table>
      <p>Mesures : CO 0,12 % - lambda 1,01 - efficacité de freinage 61 % - déséquilibre AR 22 %</p>
      <p class="petit">Contrôleur n° 035C2217. Validité du visa en cas de contre-visite favorable : jusqu'au 07/10/2027. Montant de la prestation : 79,00 € TTC, contre-visite 15,00 € TTC.</p>`),
  },
  {
    id: 'reel-devis-distribution', type: 'devis',
    attendu: { plaque: 'EV-331-CD', date: '2025-05-12' },
    html: page(`body{font-family:'DejaVu Serif',serif;font-size:18px} td,th{padding:6px 8px;border:1px solid #777} th{background:#ddd}`, `
      <div class="gras" style="font-size:30px">ATELIER DU CANAL</div><div>Entretien et réparation automobile - 9 quai Saint-Cyr - 35000 RENNES - 02 00 00 35 09</div>
      <h2 class="c" style="border:2px solid #000;padding:6px;margin-top:24px">DEVIS N° DV-2025-0412</h2>
      <p>Établi le 12/05/2025 - Valable jusqu'au 12/06/2025</p>
      <p>Client : M. DAVID ANTOINE &nbsp;&nbsp; Véhicule : RENAULT MEGANE IV 1.5 DCI &nbsp;&nbsp; Immatriculation : EV-331-CD &nbsp;&nbsp; Km annoncés : 148 000</p>
      <table><tr><th>Désignation</th><th>Qté</th><th>P.U. HT</th><th>Total HT</th></tr>
      <tr><td>Kit de distribution avec pompe à eau</td><td class="d">1</td><td class="d">189,00</td><td class="d">189,00</td></tr>
      <tr><td>Courroie d'accessoires et galet</td><td class="d">1</td><td class="d">64,00</td><td class="d">64,00</td></tr>
      <tr><td>Liquide de refroidissement 5 L</td><td class="d">1</td><td class="d">22,00</td><td class="d">22,00</td></tr>
      <tr><td>Main d'œuvre remplacement distribution (4,5 h)</td><td class="d">4,5</td><td class="d">62,00</td><td class="d">279,00</td></tr>
      <tr><td>Vidange moteur et filtre à huile (en option)</td><td class="d">1</td><td class="d">79,00</td><td class="d">79,00</td></tr></table>
      <p class="d">Total HT : 633,00 € &nbsp;&nbsp; TVA 20 % : 126,60 € &nbsp;&nbsp; <b>Total TTC : 759,60 €</b></p>
      <p>Bon pour accord, date et signature du client :</p>
      <p class="petit">Devis gratuit. Les prix des pièces sont susceptibles de varier. Acompte de 30 % à la commande.</p>`),
  },
  {
    id: 'reel-facture-acompte', type: 'facture',
    attendu: { plaque: 'FQ-072-JX', date: '2025-12-18', montant: 144850, km: 163900 },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:18px} td,th{padding:6px 8px;border-bottom:1px solid #aaa} th{text-align:left;background:#f0f0f0}`, `
      <table><tr><td style="border:0"><b style="font-size:27px;color:#8a1c1c">CARROSSERIE MÉCANIQUE DU VAL</b><br>ZI Nord - 3 rue Gutenberg - 49300 CHOLET<br>02 00 00 49 30 - SIREN 000 000 321</td><td style="border:0" class="d">Facture n° F-2512-077<br>Cholet, le 18 décembre 2025<br>Réf. dossier : D-2511-164</td></tr></table>
      <p style="margin-left:58%">SCI LES TILLEULS<br>À l'attention de M. GIRAUD<br>2 place de la Mairie<br>49280 LA SÉGUINIÈRE</p>
      <p>Objet : embrayage et volant moteur - PEUGEOT EXPERT 2.0 BLUEHDI - immatriculé FQ-072-JX - 163 900 km au compteur</p>
      <p class="petit">Véhicule déposé le 15/12/2025, restitué le 18/12/2025. Devis accepté n° DV-2511-090 du 28/11/2025.</p>
      <table><tr><th>Désignation</th><th class="d">Quantité</th><th class="d">Prix HT</th><th class="d">Montant HT</th></tr>
      <tr><td>Kit embrayage complet avec butée hydraulique</td><td class="d">1</td><td class="d">312,00</td><td class="d">312,00</td></tr>
      <tr><td>Volant moteur bi-masse</td><td class="d">1</td><td class="d">468,00</td><td class="d">468,00</td></tr>
      <tr><td>Huile de boîte 75W80 (2 L)</td><td class="d">2</td><td class="d">14,50</td><td class="d">29,00</td></tr>
      <tr><td>Main d'œuvre dépose-repose boîte de vitesses</td><td class="d">6,5</td><td class="d">65,00</td><td class="d">422,50</td></tr>
      <tr><td>Remise fidélité 3 %</td><td class="d"></td><td class="d"></td><td class="d">-36,95</td></tr>
      <tr><td>Fournitures d'atelier</td><td class="d">1</td><td class="d">12,53</td><td class="d">12,53</td></tr></table>
      <table style="width:52%;margin-left:48%;margin-top:18px"><tr><td>Montant total HT</td><td class="d">1 207,08 €</td></tr><tr><td>TVA à 20 %</td><td class="d">241,42 €</td></tr><tr class="gras"><td>Montant total TTC</td><td class="d">1 448,50 €</td></tr><tr><td>Acompte reçu le 28/11/2025</td><td class="d">-556,00 €</td></tr><tr class="gras"><td>Net à payer</td><td class="d">892,50 €</td></tr></table>
      <p>Paiement à réception par virement. Date limite de paiement : 17/01/2026. Pénalités de retard : 3 fois le taux d'intérêt légal.</p>`),
  },
  {
    id: 'reel-rapide-plaquettes', type: 'facture',
    attendu: { plaque: 'GH-906-PW', date: '2026-02-03', montant: 15980, km: 58210, operations: 'liquide_frein+plaquettes' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:19px} td{padding:5px 6px}`, `
      <div style="border-bottom:6px solid #e2a400;padding-bottom:10px"><span class="gras" style="font-size:36px">RAPID'FREIN</span> entretien sans rendez-vous<br><span class="petit">Centre de Vannes Ouest - 18 avenue de la Marne - 56000 VANNES - RCS Vannes 000 000 654</span></div>
      <table style="margin-top:20px"><tr><td>Facture : <b>VAN-260203-0021</b></td><td>Le : <b>03/02/2026</b> à 11h08</td><td>Technicien : KÉVIN</td></tr>
      <tr><td>Plaque : <b>GH-906-PW</b></td><td>TOYOTA YARIS HYBRIDE</td><td>Compteur : <b>58 210</b> km</td></tr>
      <tr><td colspan="3">Client : MME FONTAINE LUCIE - 06 00 00 00 21</td></tr></table>
      <table style="margin-top:14px;border-top:2px solid #000;border-bottom:2px solid #000">
      <tr><td>FORFAIT PLAQUETTES AVANT (pièces et pose)</td><td class="d">109,00 €</td></tr>
      <tr><td>PURGE ET REMPLACEMENT DU LIQUIDE DE FREIN DOT 4</td><td class="d">59,00 €</td></tr>
      <tr><td>CONTRÔLE VISUEL DES DISQUES : bon état, épaisseur 20,4 mm (mini 19)</td><td class="d">offert</td></tr>
      <tr><td>CODE PROMO HIVER26</td><td class="d">-8,20 €</td></tr></table>
      <table style="margin-top:12px"><tr><td>Total hors taxes</td><td class="d">133,17 €</td></tr><tr><td>dont TVA (20 %)</td><td class="d">26,63 €</td></tr><tr class="gras" style="font-size:25px"><td>À PAYER</td><td class="d">159,80 €</td></tr><tr><td>Payé par carte - ticket 004417</td><td class="d">159,80 €</td></tr></table>
      <p>Nos conseils : pneus avant à 3 mm, à remplacer avant l'hiver prochain. Prochain contrôle des freins dans 20 000 km.</p>
      <p class="petit">Garantie 2 ans ou 40 000 km sur les plaquettes. Conservez cette facture.</p>`),
  },
  {
    id: 'reel-vidange-seule-dates', type: 'facture',
    attendu: { plaque: 'BV-455-SE', date: '2025-07-29', montant: 9900, km: 211480, operations: 'filtre_huile+vidange', prochain_km: 226000 },
    html: page(`body{font-family:'Liberation Serif',serif;font-size:21px} td,th{padding:7px 9px;border:1px solid #444} th{background:#e8e8e8}`, `
      <div class="c"><b style="font-size:30px">Garage Le Goff &amp; Fils</b><br>Réparateur indépendant depuis 1987<br>2 rue de la Forge - 29800 LANDERNEAU - 02 00 00 29 80</div>
      <p class="d" style="margin-top:30px">Landerneau, le 29 juillet 2025</p>
      <p><b>FACTURE n° 25-0731</b></p>
      <p>Doit : M. KERBRAT YVES, 11 hameau de Kerlaouen, 29800 PLOUÉDERN</p>
      <p>Véhicule : RENAULT KANGOO 1.5 DCI, immatriculé BV-455-SE le 03/02/2011<br>Kilométrage au compteur : 211 480 km</p>
      <table><tr><th>Travaux effectués</th><th>Montant TTC</th></tr>
      <tr><td>Vidange moteur, huile 5W40 (5 litres)</td><td class="d">62,00 €</td></tr>
      <tr><td>Remplacement du filtre à huile</td><td class="d">13,00 €</td></tr>
      <tr><td>Mise à niveau lave-glace et liquide de refroidissement</td><td class="d">6,00 €</td></tr>
      <tr><td>Main d'œuvre</td><td class="d">18,00 €</td></tr>
      <tr><td class="d"><b>Total TTC (dont TVA 16,50 €)</b></td><td class="d"><b>99,00 €</b></td></tr></table>
      <p>Payé en espèces le 29/07/2025.</p>
      <p>Prochaine vidange à 226 000 km ou en juillet 2026.<br>Contrôle technique à passer avant le 14/10/2025.<br>Courroie de distribution remplacée à 180 000 km (facture du 12/03/2023).</p>
      <p class="petit">EURL Le Goff - SIRET 000 000 987 00012 - TVA non récupérable sur véhicule de tourisme</p>`),
  },
  // Seconde série : les autres papiers de la boîte à gants, et des factures aux mises en page moins sages.
  {
    id: 'reel-carte-grise', type: 'carte_grise',
    attendu: { plaque: 'GA-482-RT', vin: 'VR3UPHNKSMT017264', date: '2021-10-14' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:16px} td{border:1px solid #777;padding:4px 6px;vertical-align:top} .t{font-size:11px;color:#333;margin-right:6px}`, `
      <table><tr><td style="border:0"><b>RÉPUBLIQUE FRANÇAISE</b><br><span class="petit">MINISTÈRE DE L'INTÉRIEUR - SPÉCIMEN FICTIF</span></td><td style="border:0" class="d"><b style="font-size:24px">CERTIFICAT D'IMMATRICULATION</b><br><span class="petit">N° de formule 2021KT04817</span></td></tr></table>
      <table style="margin-top:14px">
      <tr><td style="width:34%"><span class="t">A</span><b style="font-size:22px">GA-482-RT</b></td><td><span class="t">B</span>14/10/2021</td><td><span class="t">I</span>03/05/2024</td></tr>
      <tr><td colspan="3"><span class="t">C.1</span>MARCHAND ISABELLE</td></tr>
      <tr><td colspan="3"><span class="t">C.4a</span>EST LE PROPRIÉTAIRE DU VÉHICULE</td></tr>
      <tr><td colspan="3"><span class="t">C.3</span>17 RUE DES TANNEURS<br>37000 TOURS</td></tr>
      <tr><td><span class="t">D.1</span>PEUGEOT</td><td><span class="t">D.2</span>UPHNKS</td><td><span class="t">D.2.1</span>UPHNKS000A52</td></tr>
      <tr><td><span class="t">D.3</span>208</td><td colspan="2"><span class="t">E</span>VR3UPHNKSMT017264</td></tr>
      <tr><td><span class="t">F.1</span>1620</td><td><span class="t">F.2</span>1620</td><td><span class="t">F.3</span>2720</td></tr>
      <tr><td><span class="t">G</span>1165</td><td><span class="t">G.1</span>1090</td><td><span class="t">J</span>M1</td></tr>
      <tr><td><span class="t">J.1</span>VP</td><td><span class="t">J.2</span>AB</td><td><span class="t">J.3</span>CI</td></tr>
      <tr><td><span class="t">K</span>e2*2007/46*0625*08</td><td><span class="t">P.1</span>1199</td><td><span class="t">P.2</span>74</td></tr>
      <tr><td><span class="t">P.3</span>ES</td><td><span class="t">P.6</span>5</td><td><span class="t">Q</span>0,06</td></tr>
      <tr><td><span class="t">S.1</span>5</td><td><span class="t">U.1</span>71</td><td><span class="t">U.2</span>3750</td></tr>
      <tr><td><span class="t">V.7</span>103</td><td><span class="t">V.9</span>EURO 6.3</td><td><span class="t">X.1</span>VISITE AVANT LE 14/10/2025</td></tr>
      <tr><td><span class="t">Y.1</span>164,00</td><td><span class="t">Y.5</span>2,76</td><td><span class="t">Y.6</span>177,76</td></tr>
      <tr><td colspan="3"><span class="t">Z.1</span>CERTIFICAT D'IMMATRICULATION PRÉCÉDENT DU 14/10/2021</td></tr></table>
      <p class="petit">Coupon détachable - Certificat d'immatriculation GA-482-RT - VR3UPHNKSMT017264 - à remplir en cas de cession du véhicule.</p>`),
  },
  {
    id: 'reel-assurance-memo', type: 'attestation_assurance',
    attendu: { plaque: 'FN-136-GY', date: '2025-04-01' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:17px} td{padding:6px 8px;border:1px solid #1d5c3a}`, `
      <div style="border-left:14px solid #1d5c3a;padding-left:16px"><b style="font-size:28px;color:#1d5c3a">MUTUELLE DES DEUX RIVES</b><br><span class="petit">Société d'assurance mutuelle à cotisations variables - Entreprise régie par le Code des assurances - SIREN 000 000 852<br>Agence de Poitiers Centre - 22 boulevard du Grand Cerf - 86000 POITIERS - 05 00 00 86 22</span></div>
      <p class="d">Poitiers, le 24 mars 2025</p>
      <p style="margin-left:55%">M. PERRIN NICOLAS<br>6 ALLÉE DES NOISETIERS<br>86280 SAINT-BENOÎT</p>
      <h2>MÉMO VÉHICULE ASSURÉ<br><span style="font-size:17px;font-weight:normal">Attestation d'assurance responsabilité civile automobile (article R. 211-14 du Code des assurances)</span></h2>
      <table><tr><td>N° de sociétaire</td><td>4471208 K</td><td>N° de contrat</td><td>AUTO 018 4471208 02</td></tr>
      <tr><td>Véhicule</td><td>DACIA SANDERO STEPWAY</td><td>Immatriculation</td><td><b>FN-136-GY</b></td></tr>
      <tr><td>Usage</td><td>Privé et trajet travail</td><td>Formule</td><td>Tous risques - franchise 380 €</td></tr>
      <tr><td>Période de garantie</td><td colspan="3">du <b>01/04/2025</b> à 0 h 00 au <b>31/03/2026</b> à 24 h 00</td></tr></table>
      <p>Le présent document vaut présomption de garantie pour la période indiquée. Votre véhicule est inscrit au Fichier des véhicules assurés depuis le 02/04/2022, date d'effet initiale du contrat.</p>
      <p>Cotisation annuelle : 612,40 € TTC, prélevée en 10 mensualités de 61,24 € le 5 de chaque mois.</p>
      <p>En cas d'accident : 05 00 00 86 00 (24 h/24). Assistance 0 km incluse.</p>
      <p class="petit">Document à conserver dans le véhicule. La vignette verte n'est plus obligatoire depuis le 1er avril 2024.</p>`),
  },
  {
    id: 'reel-contravention', type: 'avis_contravention',
    attendu: { plaque: 'EJ-829-DM', date: '2025-08-23', montant: 13500 },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:16px} td{padding:5px 7px;border:1px solid #000;vertical-align:top} .n{background:#000;color:#fff;padding:3px 8px;font-weight:bold}`, `
      <table><tr><td style="border:0;width:50%"><b>RÉPUBLIQUE FRANÇAISE</b><br>Agence de traitement automatisé des infractions (spécimen fictif)<br>CS 00000 - 35094 RENNES CEDEX 9</td><td style="border:0"><b style="font-size:24px">AVIS DE CONTRAVENTION</b><br>Date de l'avis : 29/08/2025<br>N° de l'avis : 6 045 218 733<br>Clé : 41</td></tr></table>
      <p style="margin-left:55%">MME COLIN SANDRINE<br>31 RUE DU MARÉCHAL FOCH<br>72000 LE MANS</p>
      <p><span class="n">1</span> <b>DESCRIPTION DE L'INFRACTION</b></p>
      <table><tr><td>Le <b>23/08/2025</b> à 16 h 47</td><td>Agent verbalisateur : 448127 - Service : CSI 72</td></tr>
      <tr><td colspan="2">EXCÈS DE VITESSE INFÉRIEUR À 20 KM/H PAR CONDUCTEUR DE VÉHICULE À MOTEUR - VITESSE MAXIMALE AUTORISÉE SUPÉRIEURE À 50 KM/H<br>Prévue par l'art. R. 413-14 § I du Code de la route. Réprimée par l'art. R. 413-14 § I al. 1.</td></tr>
      <tr><td>Lieu : A28 - PR 87+400 - sens Le Mans vers Tours - 72 ÉCOMMOY</td><td>Vitesse limitée à 110 km/h<br>Vitesse enregistrée : 124 km/h<br>Vitesse retenue : 118 km/h</td></tr>
      <tr><td>Immatriculation : <b>EJ-829-DM</b> &nbsp; Pays : FRANCE</td><td>Marque : RENAULT &nbsp; Appareil : MESTA 210C n° 1187 vérifié le 14/01/2025</td></tr></table>
      <p><span class="n">2</span> <b>MONTANT DE L'AMENDE</b> &nbsp; Retrait de point(s) : 1</p>
      <table><tr><td><b>Amende forfaitaire minorée : 90 €</b><br>si paiement dans les 15 jours à compter de la date de l'avis, soit avant le 13/09/2025 (30 jours par télépaiement)</td><td><b>Amende forfaitaire : 135 €</b><br>si paiement entre le 16e et le 45e jour, soit avant le 13/10/2025</td><td><b>Amende forfaitaire majorée : 375 €</b><br>en l'absence de paiement ou de contestation dans les 45 jours</td></tr></table>
      <p><span class="n">3</span> <b>COMMENT PAYER</b> : par télépaiement, par téléphone au 0 800 00 00 00, par chèque à l'ordre du Trésor public.</p>
      <p class="petit">Vous pouvez contester dans un délai de 45 jours à compter de la date d'envoi du présent avis. N° de télépaiement : 60452187330041.</p>`),
  },
  {
    id: 'reel-fps', type: 'avis_fps',
    attendu: { plaque: 'DW-057-BF', date: '2025-11-04', montant: 3500 },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:17px} td{padding:6px 8px;border-bottom:1px solid #888}`, `
      <table><tr><td style="border:0"><b style="font-size:22px">VILLE D'ANGERS</b><br>Direction de la voirie - Stationnement payant<br><span class="petit">Document fictif - Collecte assurée pour le compte de la collectivité</span></td><td style="border:0" class="d">Avis émis le 06/11/2025<br>Réf. 49007 25 8 104 228 617</td></tr></table>
      <h2 style="background:#333;color:#fff;padding:8px">AVIS DE PAIEMENT DU FORFAIT DE POST-STATIONNEMENT</h2>
      <p style="margin-left:55%">M. HUET GRÉGORY<br>9 RUE DE LA ROË<br>49100 ANGERS</p>
      <table><tr><td>Véhicule</td><td>CITROEN - immatriculation <b>DW-057-BF</b></td></tr>
      <tr><td>Constat d'absence ou d'insuffisance de paiement</td><td>le <b>04/11/2025</b> à 10 h 22, par l'agent n° 0317</td></tr>
      <tr><td>Lieu</td><td>14 boulevard du Roi René - zone rouge (2 h maximum)</td></tr>
      <tr><td>Montant du forfait de post-stationnement</td><td>35,00 €</td></tr>
      <tr><td>Montant déjà réglé à l'horodateur (ticket de 09 h 05, fin 09 h 35)</td><td>- 0,00 €</td></tr>
      <tr><td><b>Montant à payer</b></td><td><b>35,00 €</b></td></tr>
      <tr><td>Montant minoré si paiement avant le 10/11/2025</td><td>25,00 €</td></tr>
      <tr><td>Date limite de paiement</td><td>04/02/2026</td></tr></table>
      <p>À défaut de paiement dans les trois mois, le forfait est majoré de 50 € et recouvré par le Trésor public.</p>
      <p class="petit">Recours administratif préalable obligatoire à former dans le délai d'un mois auprès de la Ville d'Angers. Paiement en ligne avec le numéro de référence ci-dessus.</p>`),
  },
  {
    id: 'reel-ticket-carburant', type: 'ticket_energie',
    attendu: { date: '2025-12-27', montant: 7412 },
    html: page(`body{font-family:'Courier New','Liberation Mono',monospace;font-size:24px} .page{padding:80px 330px}`, `
      <div class="c gras" style="font-size:30px">RELAIS DES ONZE ÉCLUSES</div>
      <div class="c">STATION 24/24<br>RD 137 - 35190 TINTÉNIAC<br>SIRET 000 000 147 00033</div>
      <div>----------------------------------</div>
      <div>LE 27/12/25 A 18:04:51<br>TICKET N° 0048812 &nbsp;CAISSE 02<br>POMPE 06</div>
      <div>----------------------------------</div>
      <div>SP95-E10<br>&nbsp;&nbsp;42,38 L x 1,749 EUR/L</div>
      <table><tr><td class="gras">MONTANT</td><td class="d gras">74,12 EUR</td></tr>
      <tr><td>DONT TVA 20,00 %</td><td class="d">12,35 EUR</td></tr>
      <tr><td>TOTAL HT</td><td class="d">61,77 EUR</td></tr></table>
      <div>----------------------------------</div>
      <div>CARTE BANCAIRE SANS CONTACT<br>A0000000421010<br>############4417<br>DEBIT &nbsp;&nbsp;&nbsp;&nbsp;74,12 EUR<br>AUTO. 518204<br>TICKET CLIENT A CONSERVER</div>
      <div>----------------------------------</div>
      <div class="c">LAVAGE ROULEAUX -2 EUR<br>JUSQU'AU 31/01/26<br>MERCI ET BONNE ROUTE</div>`),
  },
  {
    id: 'reel-deux-colonnes-entretien', type: 'facture',
    attendu: { plaque: 'FX-340-HC', vin: 'WF0JXXGAHJKA52318', date: '2025-10-22', montant: 41238, km: 87412, operations: 'filtre_huile+plaquettes+vidange' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:16px} .b{border:1px solid #000;padding:8px 10px} td,th{padding:5px 7px} th{background:#1a1a1a;color:#fff;text-align:left} .l td{border-bottom:1px dotted #666}`, `
      <table><tr><td style="width:60%"><b style="font-size:30px">AUTO BOCAGE</b> <span class="petit">réseau multimarque</span><br>SARL au capital de 15 000 € - 41 route de Fougères - 53100 MAYENNE<br>Tél. 02 00 00 53 41 - contact@auto-bocage.example - SIRET 000 000 258 00019</td><td class="d"><b style="font-size:22px">FACTURE</b><br>FAC 25 10 0147<br>Éditée le 22/10/2025<br>Page 1 sur 1</td></tr></table>
      <table style="margin-top:16px"><tr><td class="b" style="width:50%"><b>VÉHICULE</b><br>FORD FIESTA VII 1.0 ECOBOOST 100<br>Immatriculation ..... FX-340-HC<br>N° de châssis ....... WF0JXXGAHJKA52318<br>1re mise en circ. ... 27/02/2019<br>Kilométrage ......... 87.412<br>Entrée atelier ...... 21/10/2025 08:15<br>Sortie atelier ...... 22/10/2025 17:30</td><td style="width:4%"></td><td class="b"><b>CLIENT</b> n° C004417<br>MME LEBLANC AURÉLIE<br>5 RÉSIDENCE DU VERGER<br>53100 MAYENNE<br>06 00 00 00 47<br><br>Ordre de réparation n° 25-1482 du 14/10/2025</td></tr></table>
      <table class="l" style="margin-top:16px"><tr><th>Réf.</th><th>Désignation</th><th class="d">Qté</th><th class="d">PU HT</th><th class="d">Remise</th><th class="d">Total HT</th></tr>
      <tr><td>FORF-V2</td><td>Vidange moteur et remplacement du filtre à huile</td><td class="d">1</td><td class="d">45,00</td><td class="d"></td><td class="d">45,00</td></tr>
      <tr><td>2 451 018</td><td>Huile 5W20 WSS-M2C948-B, le litre</td><td class="d">4,1</td><td class="d">16,80</td><td class="d">-5 %</td><td class="d">65,44</td></tr>
      <tr><td>2 207 998</td><td>Filtre à huile</td><td class="d">1</td><td class="d">11,90</td><td class="d"></td><td class="d">11,90</td></tr>
      <tr><td>2 384 106</td><td>Jeu de plaquettes de frein arrière</td><td class="d">1</td><td class="d">54,30</td><td class="d"></td><td class="d">54,30</td></tr>
      <tr><td>MO-M2</td><td>Main-d'œuvre remplacement plaquettes arrière</td><td class="d">0,9</td><td class="d">72,00</td><td class="d"></td><td class="d">64,80</td></tr>
      <tr><td>PRE-CT</td><td>Pré-contrôle technique (contrôle technique à passer avant le 27/02/2026)</td><td class="d">1</td><td class="d">39,00</td><td class="d"></td><td class="d">39,00</td></tr>
      <tr><td>2 039 441</td><td>Ampoule H7 55 W</td><td class="d">2</td><td class="d">9,60</td><td class="d"></td><td class="d">19,20</td></tr>
      <tr><td>DIV-01</td><td>Recyclage des déchets et petites fournitures</td><td class="d">1</td><td class="d">44,01</td><td class="d"></td><td class="d">44,01</td></tr></table>
      <table style="margin-top:20px"><tr><td class="b" style="width:52%"><b>Observations du technicien</b><br>Disques arrière à 9,1 mm (mini 8,0). Pneus avant 4 mm.<br>Batterie testée : 71 % - à surveiller cet hiver.<br>Prochaine révision à 102 000 km ou en octobre 2026.</td><td style="width:4%"></td><td class="b"><table><tr><td>Total HT</td><td class="d">343,65</td></tr><tr><td>TVA 20,00 % sur 343,65</td><td class="d">68,73</td></tr><tr><td><b>TOTAL TTC en euros</b></td><td class="d"><b>412,38</b></td></tr><tr><td>Réglé par CB le 22/10/2025</td><td class="d">412,38</td></tr><tr><td>Solde</td><td class="d">0,00</td></tr></table></td></tr></table>
      <p class="petit">Garantie légale de conformité. Taux horaire affichés à l'accueil : M1 62 €, M2 72 €, M3 85 € HT. Aucun escompte pour paiement anticipé.</p>`),
  },
  {
    id: 'reel-pneus-hiver', type: 'facture',
    attendu: { plaque: 'GK-771-VN', date: '2025-11-05', montant: 31840, km: 31256, operations: 'pneus' },
    html: page(`body{font-family:'DejaVu Serif',serif;font-size:18px} td,th{padding:6px 8px} th{border-bottom:2px solid #000;text-align:left} .p td{border-bottom:1px solid #bbb}`, `
      <div class="d"><b style="font-size:30px">Le Comptoir du Pneu</b><br>Montage - Gardiennage - Parallélisme<br>ZA du Haut-Mesnil - 61000 ALENÇON<br>02 00 00 61 07</div>
      <p style="margin-top:30px">Facture <b>n° 25/11/0092</b> &nbsp;—&nbsp; le 05.11.25 &nbsp;—&nbsp; Monteur : Julien</p>
      <p>M. et Mme AUBERT, 12 chemin des Hayes, 61250 DAMIGNY<br>SKODA KAMIQ 1.0 TSI &nbsp;·&nbsp; GK-771-VN &nbsp;·&nbsp; 31 256 km</p>
      <table class="p"><tr><th>Article</th><th class="d">Qté</th><th class="d">Prix TTC</th><th class="d">Montant TTC</th></tr>
      <tr><td>Pneu hiver 205/60 R16 96H XL 3PMSF</td><td class="d">2</td><td class="d">112,00</td><td class="d">224,00</td></tr>
      <tr><td>Forfait montage, équilibrage, valve</td><td class="d">2</td><td class="d">16,50</td><td class="d">33,00</td></tr>
      <tr><td>Permutation et contrôle des pressions</td><td class="d">1</td><td class="d">offert</td><td class="d">0,00</td></tr>
      <tr><td>Gardiennage 4 roues été, saison 2025-2026</td><td class="d">1</td><td class="d">58,00</td><td class="d">58,00</td></tr>
      <tr><td>Éco-contribution (2 x 1,70)</td><td class="d">2</td><td class="d">1,70</td><td class="d">3,40</td></tr></table>
      <p class="d">Total hors taxes 265,33 € &nbsp;·&nbsp; TVA 20 % 53,07 €<br><b style="font-size:24px">Total à régler 318,40 €</b><br>Réglé ce jour par carte.</p>
      <p>Vos pneus été (4 x 205/60 R16 92V, usure AV 5 mm, AR 6 mm) sont stockés sous la référence G-25-0418. Remontage conseillé à partir du 15/03/2026.</p>
      <p>Pensez à faire resserrer vos roues après 50 km.</p>
      <p class="petit">SAS Le Comptoir du Pneu - RCS Alençon 000 000 369 - TVA FR00000000369</p>`),
  },
  {
    id: 'reel-contre-visite-favorable', type: 'pv_ct',
    attendu: { plaque: 'CM-294-XS', vin: 'ZFA31200000684152', date: '2025-05-06', km: 142018, resultat: 'favorable', echeance: '2027-04-10' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:16px} td{border:1px solid #000;padding:5px 7px;vertical-align:top} .t{font-size:12px;display:block;color:#222}`, `
      <table><tr><td style="width:40%"><b>AUTO BILAN DES MAUGES</b><br>Agrément S049D087<br>Rue de l'Industrie - 49600 BEAUPRÉAU<br>02 00 00 49 60</td><td class="c"><b style="font-size:21px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE</b><br>CONTRE-VISITE<br>PV n° 25126000874</td></tr></table>
      <table style="margin-top:8px"><tr><td><span class="t">Immatriculation</span><b>CM-294-XS</b></td><td><span class="t">Date de 1re mise en circulation</span>19/09/2012</td><td><span class="t">Marque</span>FIAT</td><td><span class="t">Dénomination commerciale</span>500</td></tr>
      <tr><td colspan="2"><span class="t">N° d'identification</span>ZFA31200000684152</td><td><span class="t">Énergie</span>ES</td><td><span class="t">Kilométrage relevé</span>142 018</td></tr>
      <tr><td><span class="t">Nature du contrôle</span>Contre-visite</td><td><span class="t">Date de la contre-visite</span>06/05/2025</td><td><span class="t">Date du contrôle initial</span>11/04/2025</td><td><span class="t">PV du contrôle initial</span>25101000655</td></tr>
      <tr><td colspan="2"><span class="t">Résultat de la contre-visite</span><b>A - FAVORABLE</b></td><td colspan="2"><span class="t">Prochain contrôle à effectuer avant le</span><b>10/04/2027</b></td></tr></table>
      <p><b>Points vérifiés en contre-visite</b></p>
      <table><tr><td>1.1.14.a.2 Disques de freins : défaut corrigé<br>4.1.1.a.2 Feux de croisement : défaut corrigé<br>5.3.2.b.2 Rotules de suspension : défaut corrigé</td></tr></table>
      <p><b>Défaillances mineures subsistantes</b></p>
      <table><tr><td>6.1.1.c.1 Châssis : corrosion superficielle<br>8.4.1.a.1 Fuites de liquides : suintement moteur</td></tr></table>
      <p>Mesures : efficacité globale 71 % - déséquilibre avant 4 % - CO 0,08 %</p>
      <p class="petit">Le délai de contre-visite expirait le 10/06/2025. Contrôleur n° 049D0871. Prestation : 18,00 € TTC.</p>`),
  },
  {
    id: 'reel-ordre-reparation', type: 'inconnu',
    attendu: { plaque: 'ER-618-ZP' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:17px} td{border:1px solid #000;padding:6px 8px;vertical-align:top}`, `
      <table><tr><td style="border:0"><b style="font-size:26px">GARAGE DE LA CITADELLE</b><br>Agent de marque - 8 rue Vauban - 50100 CHERBOURG<br>02 00 00 50 08</td><td style="border:0" class="d"><b style="font-size:22px">ORDRE DE RÉPARATION</b><br>OR n° 26-0214<br>Ouvert le 16/02/2026 à 08:10</td></tr></table>
      <table style="margin-top:14px"><tr><td>Client<br><b>M. HAMON ÉRIC</b><br>06 00 00 00 14</td><td>Véhicule<br><b>NISSAN QASHQAI 1.3 DIG-T</b></td><td>Immatriculation<br><b>ER-618-ZP</b></td><td>Km relevés à la réception<br><b>96 540</b></td></tr>
      <tr><td colspan="2">Niveau de carburant : 1/4 &nbsp; Rayures : aile AVD, pare-chocs AR</td><td colspan="2">Restitution prévue le 17/02/2026 vers 17 h</td></tr></table>
      <p><b>Travaux demandés par le client</b></p>
      <table><tr><td>1. Révision annuelle avec vidange et filtre à huile<br>2. Bruit au freinage à l'avant : contrôler disques et plaquettes, devis avant travaux<br>3. Voyant pression des pneus allumé<br>4. Préparer le véhicule pour le contrôle technique du 20/02/2026</td></tr></table>
      <p><b>Estimation</b> : révision 219,00 € TTC, hors travaux complémentaires. Aucun travail supplémentaire ne sera réalisé sans votre accord.</p>
      <p>Je soussigné autorise le garage à effectuer les travaux ci-dessus et à essayer le véhicule sur route.</p>
      <p>Date et signature du client : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Le réceptionnaire : L. DUVAL</p>
      <p class="petit">Les pièces remplacées seront conservées 8 jours. Le garage n'est pas responsable des objets laissés dans le véhicule.</p>`),
  },
  {
    id: 'reel-avis-echeance-assurance', type: 'inconnu',
    attendu: { plaque: 'FS-905-KL' },
    html: page(`body{font-family:'Liberation Serif',serif;font-size:19px} td{padding:6px 8px;border-bottom:1px solid #999}`, `
      <div><b style="font-size:28px">ASSURANCES DU PONANT</b><br><span class="petit">SA au capital de 12 000 000 € - Entreprise régie par le Code des assurances - RCS Brest 000 000 741</span></div>
      <p class="d">Brest, le 2 novembre 2025</p>
      <p style="margin-left:55%">MME JACOB MARTINE<br>4 RUE DE KERGONAN<br>29200 BREST</p>
      <h2>AVIS D'ÉCHÉANCE - Contrat automobile n° 7 204 118 A</h2>
      <p>Madame,<br>Votre contrat arrive à échéance le 1er janvier 2026. Vous trouverez ci-dessous le détail de votre cotisation pour la période du 01/01/2026 au 31/12/2026.</p>
      <table><tr><td>Véhicule assuré</td><td>TOYOTA AYGO X - FS-905-KL</td></tr>
      <tr><td>Coefficient de réduction-majoration</td><td>0,50 (bonus 50 % depuis 4 ans)</td></tr>
      <tr><td>Cotisation hors taxes</td><td class="d">338,15 €</td></tr>
      <tr><td>Taxes et contributions</td><td class="d">96,45 €</td></tr>
      <tr><td><b>Cotisation annuelle TTC</b></td><td class="d"><b>434,60 €</b></td></tr>
      <tr><td>Prélèvement prévu le</td><td class="d">05/01/2026</td></tr></table>
      <p>Vous disposez d'un délai de 20 jours à compter de l'envoi du présent avis pour résilier votre contrat. Votre attestation d'assurance vous sera adressée après paiement.</p>
      <p class="petit">Votre conseiller : agence de Brest Siam, 02 00 00 29 20.</p>`),
  },
  {
    // Petit garage indépendant : en-tête manuscrit d'allure, « Kms », « NET A PAYER », main-d'œuvre en heures.
    id: 'reel-garage-independant', type: 'facture',
    attendu: { plaque: 'CL-552-EK', date: '2025-02-05', montant: 26172, km: 132450, operations: 'filtre_air+filtre_huile+vidange' },
    html: page(`body{font-family:'Liberation Serif',serif;font-size:20px} td,th{border:1px solid #444;padding:5px 8px} th{background:#eee}`, `
      <table style="border:0"><tr><td style="border:0;width:60%"><b style="font-size:32px;font-style:italic">Garage Moreau &amp; Fils</b><br>Mécanique - Carrosserie - Toutes marques<br>12 route de Saumur - 49400 DISTRÉ<br>Tél. 02 00 00 49 40<br>SIRET 000 000 412 00011 - TVA FR 00 000000412</td>
      <td style="border:0" class="d">FACTURE N° 2025-0087<br>Le 05/02/2025</td></tr></table>
      <p>Client : M. et Mme BRUNET - 3 impasse des Vignes - 49400 SAUMUR</p>
      <table><tr><th>Véhicule</th><th>Immatriculation</th><th>Kms</th><th>Mise en circulation</th></tr>
      <tr><td>RENAULT CLIO III 1.5 DCI</td><td>CL-552-EK</td><td>132.450</td><td>18/04/2012</td></tr></table>
      <table style="margin-top:14px"><tr><th>Désignation</th><th>Qté</th><th>P.U. HT</th><th>Montant HT</th></tr>
      <tr><td>Huile moteur 5W40 (bidon 5 L)</td><td class="c">1</td><td class="d">38,50</td><td class="d">38,50</td></tr>
      <tr><td>Filtre à huile</td><td class="c">1</td><td class="d">11,20</td><td class="d">11,20</td></tr>
      <tr><td>Filtre à air</td><td class="c">1</td><td class="d">17,40</td><td class="d">17,40</td></tr>
      <tr><td>Main d'œuvre vidange + filtres</td><td class="c">1,5 h</td><td class="d">62,00</td><td class="d">93,00</td></tr>
      <tr><td>Contrôle niveaux et pression des pneus</td><td class="c">1</td><td class="d">0,00</td><td class="d">0,00</td></tr>
      <tr><td>Recherche bruit train avant (essai routier)</td><td class="c">0,5 h</td><td class="d">62,00</td><td class="d">31,00</td></tr>
      <tr><td>Ingrédients et déchets</td><td class="c">1</td><td class="d">27,00</td><td class="d">27,00</td></tr></table>
      <table style="margin-top:14px;width:45%;margin-left:55%"><tr><td>Total HT</td><td class="d">218,10</td></tr><tr><td>TVA 20 %</td><td class="d">43,62</td></tr><tr><td><b>NET A PAYER</b></td><td class="d"><b>261,72 €</b></td></tr></table>
      <p>Observations : rotule de direction avant gauche avec jeu léger, à surveiller. Plaquettes avant à 40 %.</p>
      <p class="petit">Règlement à réception. Pénalités de retard : 3 fois le taux d'intérêt légal. Indemnité forfaitaire de recouvrement : 40 €.</p>`),
  },
  {
    // Mécanicien à domicile auto-entrepreneur : pas de TVA, un seul total, date en lettres.
    id: 'reel-mecanicien-domicile', type: 'facture',
    attendu: { plaque: 'EZ-118-PL', date: '2025-06-12', montant: 14500, km: 74980, operations: 'plaquettes' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:19px} td{padding:6px 4px;border-bottom:1px solid #bbb}`, `
      <p><b style="font-size:26px">Julien ROCHE - Mécanique à domicile</b><br>Entrepreneur individuel - SIREN 000 000 883<br>06 00 00 08 83 - jroche.meca@exemple.fr</p>
      <p class="d">Facture n° F-2025-041<br>Rennes, le 12 juin 2025</p>
      <p>Cliente : Mme SALAÜN Gwenaëlle, 7 rue de Fougères, 35700 RENNES</p>
      <p>Intervention à domicile sur DACIA SANDERO immatriculée EZ-118-PL, compteur 74 980 km.</p>
      <table><tr><td>Remplacement plaquettes de frein avant (pièces fournies)</td><td class="d">95,00 €</td></tr>
      <tr><td>Jeu de plaquettes avant marque Bosch</td><td class="d">38,00 €</td></tr>
      <tr><td>Déplacement (zone 2)</td><td class="d">12,00 €</td></tr>
      <tr><td><b>Total à payer</b></td><td class="d"><b>145,00 €</b></td></tr></table>
      <p>TVA non applicable, article 293 B du CGI.</p>
      <p>Réglé par virement le 14/06/2025. Disques avant mesurés à 20,6 mm (minimum 19,8 mm) : à prévoir au prochain changement de plaquettes.</p>`),
  },
  {
    // Centre de pneus : quatre pneus, géométrie refusée par le client (ne doit pas compter comme faite).
    id: 'reel-pneus-quatre', type: 'facture',
    attendu: { plaque: 'FD-760-RS', date: '2025-10-17', montant: 52960, km: 61230, operations: 'pneus' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:18px} td,th{padding:6px;border-bottom:1px solid #999} th{text-align:left;border-bottom:2px solid #000}`, `
      <div style="display:flex;justify-content:space-between"><div><b style="font-size:30px">PNEU EXPRESS 31</b><br>Centre de Balma - 2 av. de Toulouse - 31130 BALMA<br>SAS au capital de 50 000 € - RCS Toulouse 000 000 311</div>
      <div class="d">FACTURE<br>N° BAL-25-10-02291<br>Date : 17/10/2025<br>Page 1 / 1</div></div>
      <table style="margin-top:20px"><tr><td>Immatriculation : FD-760-RS</td><td>Véhicule : SKODA OCTAVIA</td><td>Kilométrage : 61 230</td></tr></table>
      <table style="margin-top:20px"><tr><th>Réf.</th><th>Désignation</th><th>Qté</th><th>PU TTC</th><th>Total TTC</th></tr>
      <tr><td>MI2055516V</td><td>Pneu MICHELIN PRIMACY 4 205/55 R16 91V</td><td>4</td><td class="d">112,90</td><td class="d">451,60</td></tr>
      <tr><td>MONT16</td><td>Montage, équilibrage, valve</td><td>4</td><td class="d">16,50</td><td class="d">66,00</td></tr>
      <tr><td>ECOTAXE</td><td>Éco-participation recyclage</td><td>4</td><td class="d">2,84</td><td class="d">11,36</td></tr>
      <tr><td>GEO</td><td>Contrôle géométrie proposé - refusé par le client</td><td>0</td><td class="d">69,00</td><td class="d">0,00</td></tr></table>
      <table style="width:40%;margin-left:60%;margin-top:16px"><tr><td>Dont TVA 20 %</td><td class="d">88,27</td></tr><tr><td><b>TOTAL TTC</b></td><td class="d"><b>529,60 €</b></td></tr></table>
      <p>Pression conseillée : 2,3 bar AV / 2,2 bar AR. Resserrage des roues conseillé après 50 km.</p>`),
  },
  {
    // Révision d'une voiture électrique : pas de vidange, filtre d'habitacle et liquide de frein.
    id: 'reel-revision-electrique', type: 'facture',
    attendu: { plaque: 'GE-245-NA', vin: 'VF1AG000X67452318', date: '2026-01-22', montant: 18970, km: 41870, operations: 'filtre_habitacle+liquide_frein' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:17px} td{padding:5px 8px;border:1px solid #ccc} .bandeau{background:#1d3b5a;color:#fff;padding:12px 16px}`, `
      <div class="bandeau"><b style="font-size:26px">ÉLECTRO GARAGE LYON SUD</b> &nbsp; Atelier véhicules électriques et hybrides</div>
      <p class="petit">45 boulevard de l'Industrie - 69200 VÉNISSIEUX - SIRET 000 000 692 00027 - Agrément IRVE</p>
      <table><tr><td>Facture n°</td><td>FE-26-00118</td><td>Date de facture</td><td>22/01/2026</td></tr>
      <tr><td>Immatriculation</td><td>GE-245-NA</td><td>VIN</td><td>VF1AG000X67452318</td></tr>
      <tr><td>Modèle</td><td>RENAULT ZOE R135</td><td>Kilométrage</td><td>41 870 km</td></tr></table>
      <p><b>Révision constructeur 2 ans / 30 000 km</b></p>
      <table><tr><td>Remplacement filtre d'habitacle à charbon actif</td><td class="d">42,00</td></tr>
      <tr><td>Remplacement liquide de frein DOT 4 (purge complète)</td><td class="d">68,00</td></tr>
      <tr><td>Contrôle batterie de traction (état de santé : 92 %)</td><td class="d">45,00</td></tr>
      <tr><td>Mise à jour logiciel</td><td class="d">0,00</td></tr></table>
      <table style="width:45%;margin-left:55%;margin-top:12px"><tr><td>Total HT</td><td class="d">158,08</td></tr><tr><td>TVA 20 %</td><td class="d">31,62</td></tr><tr><td><b>Total TTC</b></td><td class="d"><b>189,70 €</b></td></tr></table>
      <p>Aucune vidange : moteur électrique. Prochaine révision dans 2 ans ou à 71 870 km.</p>`),
  },
  {
    // Ancien procès-verbal (avant 2018) : « Date de validité », résultat « A » seul, contre-visite « NON ».
    id: 'reel-ct-ancien-format', type: 'pv_ct',
    attendu: { plaque: 'BK-219-FT', vin: 'VF32HRHR8AY105276', date: '2017-03-08', km: 96420, resultat: 'favorable', echeance: '2019-03-07' },
    html: page(`body{font-family:'Liberation Mono',monospace;font-size:17px} td{border:1px solid #000;padding:4px 6px}`, `
      <div class="c gras" style="font-size:22px">PROCES-VERBAL DE CONTROLE TECHNIQUE PERIODIQUE</div>
      <p>CENTRE : AUTOCONTROLE DU VAL - AGREMENT S078K012 - 78200 MANTES-LA-JOLIE</p>
      <table><tr><td>IMMATRICULATION</td><td>BK-219-FT</td><td>DATE 1ERE MEC</td><td>15/06/2010</td></tr>
      <tr><td>N° SERIE</td><td>VF32HRHR8AY105276</td><td>MARQUE/MODELE</td><td>PEUGEOT 207</td></tr>
      <tr><td>KILOMETRAGE</td><td>96420</td><td>ENERGIE</td><td>ES</td></tr>
      <tr><td>DATE DU CONTROLE</td><td>08/03/2017</td><td>RESULTAT</td><td>A</td></tr>
      <tr><td>CONTRE-VISITE</td><td>NON</td><td>DATE DE VALIDITE</td><td>07/03/2019</td></tr></table>
      <p>RESULTAT : A = ACCEPTE &nbsp; S = CONTRE-VISITE OBLIGATOIRE</p>
      <p>DEFAUTS A CORRIGER SANS OBLIGATION DE CONTRE-VISITE :<br>1.2.1 DISQUE : USURE PRONONCEE AV<br>5.1.2 PNEUMATIQUE : USURE IRREGULIERE AVD</p>
      <p>PRIX DE LA PRESTATION : 65,00 EUR TTC</p>`),
  },
  {
    // Utilitaire : contrôle périodique favorable et contrôle complémentaire pollution à une autre date.
    id: 'reel-ct-utilitaire', type: 'pv_ct',
    attendu: { plaque: 'ED-447-WB', vin: 'VF7YCBMFC12345678', date: '2025-04-15', km: 218900, resultat: 'favorable', echeance: '2026-04-14' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:16px} td{border:1px solid #000;padding:5px 7px;vertical-align:top} .t{display:block;font-size:12px}`, `
      <table><tr><td style="width:40%"><b>CT POIDS ET UTILITAIRES</b><br>Agrément S033U219<br>Parc d'activités - 33700 MÉRIGNAC</td><td class="c"><b style="font-size:20px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE<br>VÉHICULE DE CATÉGORIE N1</b></td></tr></table>
      <table style="margin-top:8px"><tr><td><span class="t">Immatriculation</span>ED-447-WB</td><td><span class="t">Genre / Carrosserie</span>CTTE / FOURGON</td><td><span class="t">Kilométrage</span>218 900 km</td></tr>
      <tr><td><span class="t">N° d'identification</span>VF7YCBMFC12345678</td><td><span class="t">Marque / Modèle</span>CITROEN JUMPY</td><td><span class="t">Énergie</span>GO</td></tr>
      <tr><td><span class="t">Date du contrôle</span>15/04/2025</td><td><span class="t">Résultat</span><b>A - FAVORABLE</b></td><td><span class="t">Prochain contrôle périodique avant le</span><b>14/04/2026</b></td></tr></table>
      <p><b>Contrôle complémentaire (pollution)</b> : prochain contrôle complémentaire à effectuer avant le 14/10/2025.</p>
      <p><b>Défaillances mineures</b></p>
      <table><tr><td>6.1.6.a.1 Portes : charnière usée AR<br>1.4.1.a.1 Frein de stationnement : efficacité insuffisante d'un côté</td></tr></table>
      <p class="petit">Contrôleur 033U2190 - Prestation 92,00 € TTC</p>`),
  },
  {
    // Concession : plaquettes et disques avant, avec date de commande des pièces et date de livraison.
    id: 'reel-freins-concession', type: 'facture',
    attendu: { plaque: 'FY-603-CC', vin: 'WVWZZZAWZKY204118', date: '2025-08-27', montant: 48733, km: 68845, operations: 'disques+plaquettes' },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:16px} td,th{border:1px solid #888;padding:5px} th{background:#f0f0f0}`, `
      <table style="border:0"><tr><td style="border:0"><b style="font-size:26px">VW CENTRE ATLANTIQUE</b><br>Distributeur agréé - 115 route de Vannes - 44800 SAINT-HERBLAIN<br>SAS au capital de 300 000 € - SIRET 000 000 448 00035</td>
      <td style="border:0" class="d">FACTURE ATELIER<br>N° 448-F-25-17730<br>du 27/08/2025</td></tr></table>
      <table style="margin-top:10px"><tr><th>Immatriculation</th><th>N° de série</th><th>Modèle</th><th>Km</th><th>Date de commande pièces</th><th>Date de livraison</th></tr>
      <tr><td>FY-603-CC</td><td>WVWZZZAWZKY204118</td><td>POLO VI 1.0 TSI</td><td>68845</td><td>19/08/2025</td><td>27/08/2025</td></tr></table>
      <table style="margin-top:10px"><tr><th>Code</th><th>Libellé</th><th>Qté</th><th>Total TTC</th></tr>
      <tr><td>6R0698151A</td><td>JEU DE PLAQUETTES AV</td><td>1</td><td class="d">96,40</td></tr>
      <tr><td>6R0615301F</td><td>DISQUE DE FREIN AV</td><td>2</td><td class="d">171,60</td></tr>
      <tr><td>01AV</td><td>M.O. REMPLACEMENT DISQUES ET PLAQUETTES AV</td><td>1,6</td><td class="d">191,04</td></tr>
      <tr><td>NETFR</td><td>NETTOYANT FREINS</td><td>1</td><td class="d">8,90</td></tr>
      <tr><td>ENV</td><td>PARTICIPATION ENVIRONNEMENT</td><td>1</td><td class="d">19,39</td></tr></table>
      <table style="width:42%;margin-left:58%;margin-top:10px"><tr><td>Total HT</td><td class="d">406,11</td></tr><tr><td>TVA 20,0 %</td><td class="d">81,22</td></tr><tr><td><b>Total TTC</b></td><td class="d"><b>487,33 €</b></td></tr><tr><td>Acompte versé le 19/08/2025</td><td class="d">100,00</td></tr><tr><td>Reste à payer</td><td class="d">387,33</td></tr></table>
      <p class="petit">Garantie pièces et main-d'œuvre 2 ans. Conservez cette facture pour votre carnet d'entretien.</p>`),
  },
  {
    // Devis de pneus : jamais une facture, jamais des pneus posés.
    id: 'reel-devis-pneus', type: 'devis',
    attendu: { plaque: 'GB-382-HM', date: '2025-11-28' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:18px} td{padding:6px;border-bottom:1px solid #aaa}`, `
      <p><b style="font-size:28px">CENTRE PNEUS DE L'ESTUAIRE</b><br>Quai de la Marine - 76600 LE HAVRE - 02 00 00 76 60</p>
      <h2 class="c">DEVIS N° D-25-1189</h2>
      <p>Établi le 28/11/2025 - valable 30 jours, soit jusqu'au 28/12/2025</p>
      <p>Véhicule : TOYOTA YARIS - Immatriculation GB-382-HM - 52 300 km</p>
      <table><tr><td>2 pneus hiver CONTINENTAL WINTERCONTACT TS 870 185/65 R15 88T</td><td class="d">2 x 98,00</td><td class="d">196,00</td></tr>
      <tr><td>Montage et équilibrage</td><td class="d">2 x 15,00</td><td class="d">30,00</td></tr>
      <tr><td>Stockage des pneus été (une saison)</td><td></td><td class="d">35,00</td></tr>
      <tr><td><b>Total TTC du devis</b></td><td></td><td class="d"><b>261,00 €</b></td></tr></table>
      <p>Bon pour accord, date et signature : ____________________</p>
      <p class="petit">Prix valables sous réserve de disponibilité. Les pneus avant mesurés à 2,1 mm doivent être remplacés rapidement.</p>`),
  },
  {
    // Facture de chaîne rapide sur ticket large : date en pied de page, kilométrage « Km compteur ».
    id: 'reel-ticket-vidange-chaine', type: 'facture',
    attendu: { plaque: 'DQ-871-ZN', date: '2025-05-03', montant: 8990, km: 156700, operations: 'filtre_huile+vidange' },
    html: page(`body{font-family:'Liberation Mono',monospace;font-size:19px} .page{padding:60px 300px}`, `
      <div class="c gras" style="font-size:28px">MIDI AUTO RAPIDE</div>
      <div class="c">Magasin 212 - Avenue de Grasse<br>06400 CANNES<br>SIRET 000 000 212 00212</div>
      <p>--------------------------------------</p>
      <p>FACTURE 212-0057731<br>VEHICULE DQ-871-ZN<br>CITROEN C3 1.4 HDI<br>Km compteur ...... 156700</p>
      <p>--------------------------------------</p>
      <p>OFFRE VIDANGE ECO 5W30 ..... 69,90<br>FILTRE HUILE ............... 15,00<br>RECYCLAGE HUILE ............ 5,00</p>
      <p>--------------------------------------</p>
      <p>TOTAL TTC .................. 89,90<br>DONT TVA 20% ............... 14,98<br>CB SANS CONTACT ............ 89,90</p>
      <p>--------------------------------------</p>
      <p>PROCHAINE VIDANGE : 171700 KM</p>
      <p class="c">03/05/2025 11:08 CAISSE 2</p>
      <p class="c">MERCI ET A BIENTOT</p>`),
    // prochain_km non compté : « 171700 KM » sans séparateur, vérifié à part.
  },
  {
    // Bon de livraison d'un site de pièces : pas une facture d'atelier, doit rester « non reconnu ».
    id: 'reel-bon-livraison-pieces', type: 'inconnu',
    attendu: {},
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:17px} td,th{border:1px solid #999;padding:5px}`, `
      <p><b style="font-size:26px">PIÈCES-AUTO-EXPRESS.EXEMPLE</b><br>Entrepôt logistique - 59000 LILLE</p>
      <h2>BON DE LIVRAISON N° BL-8812045</h2>
      <p>Commande n° 3304518 du 02/03/2026 - Expédiée le 03/03/2026 - Transporteur : colis standard</p>
      <p>Destinataire : M. KERVELLA Yann, 22 rue du Port, 29900 CONCARNEAU</p>
      <table><tr><th>Référence</th><th>Désignation</th><th>Qté</th></tr>
      <tr><td>0 986 494 525</td><td>Jeu de plaquettes de frein avant</td><td>1</td></tr>
      <tr><td>F 026 407 157</td><td>Filtre à huile</td><td>1</td></tr>
      <tr><td>5W30-C3-5L</td><td>Huile moteur 5W30 C3 5 litres</td><td>1</td></tr></table>
      <p>Compatibilité vérifiée pour : PEUGEOT 308 II 1.6 BLUEHDI (selon les informations saisies)</p>
      <p class="petit">Ce document n'est pas une facture. Votre facture est disponible dans votre espace client.</p>`),
  },
  {
    // Ancienne carte grise (avant 2009) : numéro FNI, champs sans les cases du certificat actuel.
    id: 'reel-carte-grise-fni', type: 'carte_grise',
    attendu: { plaque: '7845 TV 56', vin: 'VF7NFKFVC27654321', date: '2004-06-18' },
    html: page(`body{font-family:'Liberation Serif',serif;font-size:17px} td{border:1px solid #555;padding:4px 6px;vertical-align:top} .t{font-size:12px;margin-right:6px;font-weight:bold}`, `
      <div class="c"><b>RÉPUBLIQUE FRANÇAISE</b> - PRÉFECTURE DU MORBIHAN (spécimen fictif)</div>
      <div class="c gras" style="font-size:26px;margin:10px 0">CERTIFICAT D'IMMATRICULATION</div>
      <table><tr><td><span class="t">A</span>N° d'immatriculation : <b style="font-size:22px">7845 TV 56</b></td><td><span class="t">B</span>Date de 1re immatriculation : 18/06/2004</td></tr>
      <tr><td colspan="2"><span class="t">C.1</span>LE GOFF ANNICK - 5 RUE DU PORT - 56100 LORIENT</td></tr>
      <tr><td><span class="t">D.1</span>Marque : CITROEN</td><td><span class="t">D.2</span>Type : NFKFVC</td></tr>
      <tr><td><span class="t">D.3</span>Dénomination commerciale : XSARA PICASSO</td><td><span class="t">E</span>N° dans la série du type : VF7NFKFVC27654321</td></tr>
      <tr><td><span class="t">J.1</span>Genre national : VP</td><td><span class="t">P.3</span>Énergie : ES</td></tr>
      <tr><td><span class="t">P.6</span>Puissance fiscale : 7</td><td><span class="t">I</span>Date de la présente carte : 22/02/2008</td></tr></table>
      <p class="petit">Le titulaire doit déclarer tout changement d'adresse dans le délai d'un mois. Ancien numéro conservé jusqu'à la vente du véhicule.</p>`),
  },
  {
    // Carte internationale d'assurance (carte verte) : codes pays, période de validité, sans « attestation ».
    id: 'reel-carte-verte', type: 'attestation_assurance',
    attendu: { plaque: 'GF-903-LM', date: '2026-01-01' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:16px;background:#fff} .vert{border:3px solid #2e7d32;padding:14px} td{border:1px solid #2e7d32;padding:5px 7px;vertical-align:top} .t{display:block;font-size:11px;color:#2e7d32}`, `
      <div class="vert"><div class="c"><b style="font-size:22px">CARTE INTERNATIONALE D'ASSURANCE AUTOMOBILE</b><br>INTERNATIONAL MOTOR INSURANCE CARD</div>
      <table style="margin-top:10px"><tr><td><span class="t">1. Valable du / Valid from</span>01/01/2026</td><td><span class="t">au / to (inclus)</span>31/12/2026</td><td><span class="t">2. Code pays / Code de l'assureur / Numéro</span>F / 412 / 88 015 774</td></tr>
      <tr><td><span class="t">3. N° d'immatriculation / Registration n°</span><b>GF-903-LM</b></td><td><span class="t">4. Catégorie du véhicule</span>A</td><td><span class="t">5. Marque du véhicule</span>KIA</td></tr>
      <tr><td colspan="3"><span class="t">6. Validité territoriale</span>A B BG CY CZ D DK E EST F FIN GB GR H HR I IRL IS L LT LV M N NL P PL RO S SK SLO CH AND SRB</td></tr>
      <tr><td colspan="2"><span class="t">8. Nom et adresse du souscripteur</span>M. FAURE THOMAS<br>12 AVENUE JEAN JAURÈS - 38000 GRENOBLE</td><td><span class="t">9. Délivrée par</span>ALPES ASSURANCES MUTUELLES<br>Bureau central français</td></tr></table>
      <p class="petit">Cette carte doit être présentée en cas de contrôle à l'étranger. Contrat n° 88 015 774, renouvelé le 15/12/2025.</p></div>`),
  },
  {
    // Avis de contravention de stationnement (amende fixe 35 €), sans excès de vitesse.
    id: 'reel-contravention-stationnement', type: 'avis_contravention',
    attendu: { plaque: 'HB-217-KC', date: '2026-02-11', montant: 13500 },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:16px} td{padding:5px 7px;border:1px solid #000;vertical-align:top}`, `
      <table><tr><td style="border:0"><b>RÉPUBLIQUE FRANÇAISE</b><br>Centre national de traitement (spécimen fictif)</td><td style="border:0" class="d"><b style="font-size:22px">AVIS DE CONTRAVENTION</b><br>N° 7 104 662 908 - édité le 15/02/2026</td></tr></table>
      <p style="margin-left:55%">M. ROUSSEL ANTOINE<br>3 PLACE DU MARCHÉ<br>59000 LILLE</p>
      <table><tr><td>Date et heure de l'infraction</td><td>11/02/2026 à 08 h 12</td></tr>
      <tr><td>Nature</td><td>ARRÊT OU STATIONNEMENT GÊNANT D'UN VÉHICULE SUR UN TROTTOIR (Art. R. 417-10 du Code de la route)</td></tr>
      <tr><td>Lieu</td><td>RUE NATIONALE - 59000 LILLE</td></tr>
      <tr><td>Véhicule</td><td>PEUGEOT - <b>HB-217-KC</b> - FRANCE</td></tr>
      <tr><td>Classe</td><td>Contravention de 4e classe - sans retrait de points</td></tr></table>
      <p><b>Montant de l'amende forfaitaire : 135 €</b> &nbsp; (amende minorée : 90 € si paiement dans les 15 jours)</p>
      <p class="petit">À défaut de paiement ou de requête en exonération dans le délai de 45 jours, l'amende sera majorée à 375 €.</p>`),
  },
  {
    // Distribution en concession : courroie et pompe à eau, kilométrage au compteur, prochain remplacement annoncé.
    id: 'reel-distribution', type: 'facture',
    attendu: { plaque: 'DL-338-YJ', date: '2025-09-30', montant: 89640, km: 159870 },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:16px} td,th{border:1px solid #666;padding:5px} th{background:#e8e8e8}`, `
      <div style="display:flex;justify-content:space-between"><div><b style="font-size:24px">GARAGE DE LA VALLÉE - AGENT RENAULT</b><br>8 rue de la Gare - 68500 GUEBWILLER<br>SIRET 000 000 685 00018</div><div class="d"><b>FACTURE N° 25/1847</b><br>Guebwiller, le 30/09/2025</div></div>
      <table style="margin-top:14px"><tr><th>Immatriculation</th><th>Véhicule</th><th>Kilométrage</th><th>1re MEC</th></tr><tr><td>DL-338-YJ</td><td>RENAULT MEGANE III 1.5 DCI 110</td><td>159 870</td><td>03/11/2014</td></tr></table>
      <table style="margin-top:12px"><tr><th>Désignation</th><th>Qté</th><th>Montant TTC</th></tr>
      <tr><td>Kit de distribution avec pompe à eau</td><td>1</td><td class="d">356,40</td></tr>
      <tr><td>Courroie accessoires et galet</td><td>1</td><td class="d">98,20</td></tr>
      <tr><td>Liquide de refroidissement 5 L</td><td>1</td><td class="d">31,00</td></tr>
      <tr><td>Main d'œuvre distribution (4,2 h)</td><td>1</td><td class="d">411,00</td></tr></table>
      <table style="width:40%;margin-left:60%;margin-top:10px"><tr><td>Total HT</td><td class="d">747,00</td></tr><tr><td>TVA 20 %</td><td class="d">149,40</td></tr><tr><td><b>Total TTC</b></td><td class="d"><b>896,40 €</b></td></tr></table>
      <p>Prochain remplacement de la distribution : 279 870 km ou 6 ans (septembre 2031).</p>`),
  },
  {
    // Carrosserie après sinistre : le total de la facture n'est pas ce que le client paie (franchise).
    id: 'reel-carrosserie-sinistre', type: 'facture',
    attendu: { plaque: 'FW-441-BN', date: '2025-07-08', montant: 184260 },
    html: page(`body{font-family:'Liberation Sans',sans-serif;font-size:16px} td,th{border:1px solid #888;padding:5px}`, `
      <p><b style="font-size:26px">CARROSSERIE DU LAC</b><br>Réparateur agréé assurances - 12 rue des Pêcheurs - 74000 ANNECY - SIRET 000 000 740 00026</p>
      <p class="d">FACTURE N° C-2025-0412<br>Date de facture : 08/07/2025</p>
      <p>Sinistre n° 25-778104 du 21/06/2025 - Assureur : ALPES ASSURANCES MUTUELLES - Expert : cabinet MONTAGNE EXPERTISES</p>
      <p>Véhicule : TOYOTA C-HR - FW-441-BN - Kilométrage non relevé</p>
      <table><tr><th>Désignation</th><th>Montant HT</th></tr>
      <tr><td>Bouclier avant (pièce + peinture)</td><td class="d">682,50</td></tr>
      <tr><td>Aile avant droite (redressage + peinture)</td><td class="d">418,00</td></tr>
      <tr><td>Optique avant droit</td><td class="d">434,00</td></tr></table>
      <table style="width:50%;margin-left:50%;margin-top:10px"><tr><td>Total HT</td><td class="d">1 535,50</td></tr><tr><td>TVA 20 %</td><td class="d">307,10</td></tr><tr><td><b>Total TTC</b></td><td class="d"><b>1 842,60 €</b></td></tr>
      <tr><td>Pris en charge par l'assureur</td><td class="d">1 542,60</td></tr><tr><td>Franchise à la charge du client</td><td class="d">300,00</td></tr></table>`),
  },
  {
    // Contrôle technique d'une moto (catégorie L, depuis 2024).
    id: 'reel-ct-moto', type: 'pv_ct',
    attendu: { plaque: 'FR-559-ZD', vin: 'JYARN23E0KA012345', date: '2025-05-20', km: 23870, resultat: 'favorable', echeance: '2028-05-19' },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:16px} td{border:1px solid #000;padding:5px 7px;vertical-align:top} .t{display:block;font-size:12px}`, `
      <div class="c gras" style="font-size:22px">PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE DE CATÉGORIE L</div>
      <p>MOTO CONTRÔLE GIRONDE - Agrément S033M011 - 33600 PESSAC</p>
      <table><tr><td><span class="t">Immatriculation</span>FR-559-ZD</td><td><span class="t">Catégorie</span>L3e - MTT2</td><td><span class="t">Marque / Modèle</span>YAMAHA MT-07</td></tr>
      <tr><td><span class="t">N° d'identification</span>JYARN23E0KA012345</td><td><span class="t">Kilométrage</span>23 870 km</td><td><span class="t">Énergie</span>ES</td></tr>
      <tr><td><span class="t">Date du contrôle</span>20/05/2025</td><td><span class="t">Résultat</span><b>A - FAVORABLE</b></td><td><span class="t">Date limite du prochain contrôle</span>19/05/2028</td></tr></table>
      <p><b>Défaillances mineures</b></p><table><tr><td>4.1.2.a.1 Feu de croisement : orientation incorrecte<br>5.2.3.e.1 Pneumatique AR : usure proche de la limite</td></tr></table>
      <p class="petit">Prestation : 55,00 € TTC. Prochain contrôle dans 3 ans.</p>`),
  },
  {
    // Page de carnet d'entretien tamponnée : la dernière révision est proposée (date, kilométrage), jamais affirmée.
    id: 'reel-carnet-entretien', type: 'carnet_entretien',
    attendu: { plaque: 'EK-702-SV', km: 89540, operations: 'vidange' },
    html: page(`body{font-family:'Liberation Serif',serif;font-size:18px} .case{border:2px solid #444;padding:12px;margin-bottom:14px}`, `
      <div class="c gras" style="font-size:24px">CARNET DE GARANTIE ET D'ENTRETIEN</div>
      <p>Véhicule : RENAULT CAPTUR - Immatriculation EK-702-SV - Mise en circulation 14/03/2017</p>
      <div class="case"><b>Révision des 60 000 km</b><br>Effectuée le 12/05/2022 à 60 210 km<br>Vidange, filtre à huile, filtre à air, contrôle 40 points<br><i>Tampon : GARAGE CENTRAL - 44000 NANTES</i></div>
      <div class="case"><b>Révision des 90 000 km</b><br>Effectuée le 03/06/2024 à 89 540 km<br>Vidange, filtres, bougies<br><i>Tampon : AUTO SERVICE NANTES SUD</i></div>
      <div class="case"><b>Révision des 120 000 km</b><br>Effectuée le ............ à ............ km</div>`),
  },
  {
    // Ticket de péage : un ticket de caisse d'autoroute, ni carburant ni facture d'atelier.
    id: 'reel-ticket-peage', type: 'inconnu',
    attendu: {},
    html: page(`body{font-family:'Liberation Mono',monospace;font-size:22px} .page{padding:80px 340px}`, `
      <div class="c gras">AUTOROUTES DU SUD (fictif)</div>
      <div class="c">Gare de péage de VIENNE<br>SAS au capital de 000 000 €</div>
      <p>--------------------------------</p>
      <p>CLASSE 1<br>ENTREE : LYON SUD<br>SORTIE : VIENNE</p>
      <p>MONTANT TTC ........ 4,20 EUR<br>DONT TVA 20% ....... 0,70 EUR<br>PAYE PAR CB</p>
      <p>--------------------------------</p>
      <p class="c">14/08/2025 18:42<br>VOIE 07 TICKET 0418</p>
      <p class="c">BONNE ROUTE</p>`),
  },
  {
    // Facture d'entretien en lettres capitales sans accents, date sur deux chiffres, total « A PAYER ».
    id: 'reel-entretien-capitales', type: 'facture',
    attendu: { plaque: 'AX-064-PB', date: '2025-01-17', montant: 21340, km: 204310, operations: 'filtre_huile+plaquettes+vidange' },
    html: page(`body{font-family:'Liberation Mono',monospace;font-size:17px} td{padding:3px 6px}`, `
      <p>GARAGE DES QUATRE ROUTES<br>RN 12 - 22200 GUINGAMP<br>TEL 02 00 00 22 20<br>SIRET 000 000 222 00013</p>
      <p>FACTURE NO 25017 DU 17/01/25</p>
      <p>CLIENT : LE BRIS JEAN-YVES<br>VEHICULE : PEUGEOT PARTNER 1.6 HDI<br>IMMAT : AX-064-PB &nbsp;&nbsp; KM : 204310</p>
      <table><tr><td>VIDANGE HUILE MOTEUR 5W30 5L</td><td class="d">52,00</td></tr>
      <tr><td>FILTRE A HUILE</td><td class="d">12,40</td></tr>
      <tr><td>PLAQUETTES AVANT</td><td class="d">48,90</td></tr>
      <tr><td>MAIN D OEUVRE 1,3 H</td><td class="d">78,00</td></tr>
      <tr><td>PRODUITS ATELIER</td><td class="d">22,10</td></tr></table>
      <p>TOTAL HT 177,83<br>TVA 20% 35,57<br>A PAYER 213,40 EUR</p>
      <p>PNEUS AR A 3 MM A REMPLACER PROCHAINEMENT</p>`),
  },
  {
    // Facture de batterie posée en centre auto, avec reprise de l'ancienne batterie.
    id: 'reel-batterie', type: 'facture',
    attendu: { plaque: 'GL-085-WT', date: '2025-12-02', montant: 16990, km: 12480 },
    html: page(`body{font-family:'DejaVu Sans',sans-serif;font-size:18px} .page{padding:60px 220px} td{padding:4px 0}`, `
      <div class="c gras" style="font-size:28px">AUTO CENTRE DES DUNES</div>
      <div class="c">Route de Royan - 17200 SAINT-SULPICE<br>SIRET 000 000 172 00019</div>
      <p>Facture 172-25-11804 - le 02/12/2025<br>Immatriculation GL-085-WT - Compteur 12 480 km</p>
      <table><tr><td>Batterie 70 Ah 680 A EN (pose comprise)</td><td class="d">169,90</td></tr>
      <tr><td>Reprise ancienne batterie</td><td class="d">0,00</td></tr>
      <tr><td>Test du circuit de charge</td><td class="d">0,00</td></tr>
      <tr><td><b>Total TTC</b></td><td class="d"><b>169,90 €</b></td></tr></table>
      <p class="petit">Dont TVA 20 % : 28,32 €. Garantie batterie 3 ans.</p>`),
  },
];

export function corpusReel() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, police: 'réel', taille: 0, html: d.html }));
}
