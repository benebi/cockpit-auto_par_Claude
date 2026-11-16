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
];

export function corpusReel() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, police: 'réel', taille: 0, html: d.html }));
}
