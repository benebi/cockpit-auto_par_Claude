// Tickets de caisse thermiques composés à la main (largeur 80 mm, police à chasse fixe, abréviations de caisse) :
// atelier rapide, pneus, recharge électrique, carburant, et des tickets qui ne sont pas un entretien (lavage, achat de pièces
// au comptoir, parking) et doivent rester « non reconnus » ou garder leur propre type. Tout est inventé.

const base = `
  body { margin: 0; background: #fff; color: #222; font-family: 'DejaVu Sans Mono','Liberation Mono',monospace; font-size: 22px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 80px 330px; }
  table { border-collapse: collapse; width: 100%; } td { padding: 1px 0; }
  .d { text-align: right; } .c { text-align: center; } .g { font-weight: bold; } .p { font-size: 18px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;
const trait = '<div>------------------------------------</div>';

const DOCS = [
  {
    id: 'tick-pneus-centre', type: 'facture',
    attendu: { plaque: 'FB-224-QM', date: '2026-03-14', montant: 23800, km: 98450, operations: 'pneus' },
    html: page('', `
      <div class="c g" style="font-size:28px">PNEUS ET SERVICES DU LITTORAL</div>
      <div class="c">ZA du Moulin - 85300 CHALLANS<br>SIRET 000 000 853 00031</div>${trait}
      <div>FACTURE N° 853-26-004412<br>LE 14/03/26 &nbsp;10:22 &nbsp;VENDEUR 07</div>
      <div>IMMAT : FB-224-QM &nbsp; KM : 98 450</div>${trait}
      <table><tr><td>2 X PNEU 205/55 R16 91V</td><td class="d">178,00</td></tr>
      <tr><td>2 X MONTAGE EQUILIBRAGE</td><td class="d">40,00</td></tr>
      <tr><td>2 X VALVE</td><td class="d">8,00</td></tr>
      <tr><td>ECOTAXE PNEUS</td><td class="d">12,00</td></tr></table>${trait}
      <table><tr><td class="g">NET A PAYER</td><td class="d g">238,00 EUR</td></tr>
      <tr><td>DONT TVA 20%</td><td class="d">39,67</td></tr>
      <tr><td>CB</td><td class="d">238,00</td></tr></table>${trait}
      <div class="c">PRESSIONS CONSEILLEES AV 2,3 AR 2,2<br>MERCI DE VOTRE VISITE</div>`),
  },
  {
    id: 'tick-plaquettes-express', type: 'facture',
    attendu: { plaque: 'EM-610-RD', date: '2025-09-30', montant: 12490, km: 121300, operations: 'plaquettes' },
    html: page('body{font-size:20px}', `
      <div class="c g" style="font-size:26px">FREIN EXPRESS 31</div>
      <div class="c">142 route d'Espagne<br>31100 TOULOUSE<br>TEL 05 00 00 31 42</div>${trait}
      <div>TICKET FACTURE 0031-118204<br>DATE 30/09/2025 HEURE 17:41</div>
      <div>VEH. EM-610-RD &nbsp;RENAULT MEGANE III<br>KILOMETRAGE 121300</div>${trait}
      <table><tr><td>REMPL. PLAQUETTES AV</td><td class="d">89,90</td></tr>
      <tr><td>CONTROLE DISQUES AV</td><td class="d">0,00</td></tr>
      <tr><td>CONTROLE NIVEAU LIQ. FREIN</td><td class="d">0,00</td></tr>
      <tr><td>FORFAIT POSE</td><td class="d">35,00</td></tr></table>${trait}
      <table><tr><td class="g">TOTAL TTC</td><td class="d g">124,90</td></tr>
      <tr><td>REMISE FIDELITE</td><td class="d">-5,00 (prochaine)</td></tr></table>${trait}
      <div class="c p">DISQUES AV A PREVOIR SOUS 10 000 KM<br>CONSERVEZ CE TICKET</div>`),
    // Contrôles offerts (disques, niveau) : ni des disques ni un liquide de frein remplacés.
  },
  {
    id: 'tick-vidange-colonnes', type: 'facture',
    attendu: { plaque: 'GH-381-XA', date: '2026-01-08', montant: 7999, km: 45120, operations: 'filtre_huile+vidange' },
    html: page('body{font-size:19px} .page{padding:80px 300px}', `
      <div class="c g" style="font-size:26px">OK GARAGE RAPIDE</div>
      <div class="c">Centre commercial des Portes - 77100 MEAUX</div>${trait}
      <div>Fact. 7710-26-00091 &nbsp; Date 08.01.2026</div>
      <div>Immat. GH-381-XA &nbsp; Km 45120</div>${trait}
      <table><tr><td>Qte</td><td>Designation</td><td class="d">Mt</td></tr>
      <tr><td>4,5</td><td>HUILE 0W20 C5 (L)</td><td class="d">49,50</td></tr>
      <tr><td>1</td><td>FILTRE A HUILE</td><td class="d">14,49</td></tr>
      <tr><td>1</td><td>MO VIDANGE</td><td class="d">16,00</td></tr></table>${trait}
      <table><tr><td class="g">A PAYER</td><td class="d g">79,99 €</td></tr>
      <tr><td>HT 66,66</td><td class="d">TVA 13,33</td></tr></table>${trait}
      <div class="c p">PROCHAINE VIDANGE A 60 120 KM<br>OU LE 08/01/2027</div>`),
  },
  {
    id: 'tick-carburant-gazole', type: 'ticket_energie',
    attendu: { date: '2026-02-03', montant: 6340 },
    html: page('', `
      <div class="c g" style="font-size:28px">STATION DU PLATEAU</div>
      <div class="c">RN 88 - 43000 LE PUY-EN-VELAY</div>${trait}
      <div>03/02/2026 07:58:12 &nbsp;POMPE 3</div>
      <div>GAZOLE B7<br>VOLUME &nbsp;&nbsp;37,21 L<br>PRIX/L &nbsp;&nbsp;1,704 EUR</div>${trait}
      <table><tr><td class="g">TOTAL</td><td class="d g">63,40 EUR</td></tr>
      <tr><td>TVA 20%</td><td class="d">10,57</td></tr></table>${trait}
      <div>CARTE FIDELITE ****8812<br>POINTS GAGNES 63 &nbsp;SOLDE 1 240<br>BON DE 5,00 EUR A 1 500 POINTS</div>${trait}
      <div class="c">MERCI DE VOTRE VISITE</div>`),
  },
  {
    id: 'tick-recharge-borne', type: 'ticket_energie',
    attendu: { date: '2025-11-22', montant: 1874 },
    html: page('body{font-size:20px}', `
      <div class="c g" style="font-size:26px">RECHARGE AIRE DES GENETS</div>
      <div class="c">A84 sens Rennes-Caen</div>${trait}
      <div>SESSION 7F21-0093<br>BORNE 04 &nbsp;PRISE CCS</div>
      <div>DEBUT 22/11/2025 14:03<br>FIN &nbsp;&nbsp;22/11/2025 14:31</div>${trait}
      <table><tr><td>ENERGIE</td><td class="d">31,24 kWh</td></tr>
      <tr><td>PRIX</td><td class="d">0,59 EUR/kWh</td></tr>
      <tr><td>FRAIS DE SESSION</td><td class="d">0,31</td></tr>
      <tr><td class="g">TOTAL TTC</td><td class="d g">18,74 EUR</td></tr></table>${trait}
      <div class="c p">PUISSANCE MAX 148 kW</div>`),
  },
  {
    // Lavage : un ticket de station, mais ni carburant ni entretien. Doit rester « non reconnu ».
    id: 'tick-lavage', type: 'inconnu',
    attendu: {},
    html: page('', `
      <div class="c g" style="font-size:28px">LAVAGE DES TROIS PONTS</div>
      <div class="c">12 av. de la Gare - 08000 CHARLEVILLE</div>${trait}
      <div>18/04/2026 11:15 &nbsp;PISTE 2</div>
      <div>PROGRAMME PREMIUM<br>PRELAVAGE + CIRE + SECHAGE</div>${trait}
      <table><tr><td class="g">TOTAL TTC</td><td class="d g">12,00 EUR</td></tr>
      <tr><td>DONT TVA 20%</td><td class="d">2,00</td></tr></table>${trait}
      <div class="c">CODE ASPIRATEUR 4471<br>A BIENTOT</div>`),
  },
  {
    // Achat de pièces au comptoir d'un magasin, posées par le client : ce n'est pas un entretien fait par un atelier.
    id: 'tick-comptoir-balais', type: 'inconnu',
    attendu: {},
    html: page('body{font-size:20px}', `
      <div class="c g" style="font-size:26px">MAXI PIECES AUTO</div>
      <div class="c">Magasin de VANNES - 56000<br>TICKET DE CAISSE</div>${trait}
      <div>CAISSE 03 &nbsp;TICKET 004118<br>LE 05/10/2025 A 16:20</div>${trait}
      <table><tr><td>BALAIS ESSUIE-GLACE 600+450</td><td class="d">24,90</td></tr>
      <tr><td>LAVE-GLACE -20°C 5L</td><td class="d">6,50</td></tr>
      <tr><td>AMPOULE H7 X2</td><td class="d">9,90</td></tr></table>${trait}
      <table><tr><td class="g">TOTAL</td><td class="d g">41,30 EUR</td></tr>
      <tr><td>ESPECES</td><td class="d">50,00</td></tr>
      <tr><td>RENDU</td><td class="d">8,70</td></tr></table>${trait}
      <div class="c p">ECHANGE SOUS 30 JOURS SUR PRESENTATION DU TICKET</div>`),
  },
  {
    id: 'tick-revision-concession', type: 'facture',
    attendu: { plaque: 'FW-702-LB', date: '2026-05-19', montant: 31260, km: 60230, operations: 'filtre_air+filtre_habitacle+filtre_huile+vidange' },
    html: page('body{font-size:19px} .page{padding:80px 300px}', `
      <div class="c g" style="font-size:26px">GARAGE CENTRAL DE L'OUEST</div>
      <div class="c">Agent toutes marques<br>4 bd Jean Moulin - 44100 NANTES<br>SIRET 000 000 441 00044</div>${trait}
      <div>FACTURE 441-0261187 DU 19/05/2026<br>OR N° 26-1187 &nbsp;CLIENT 004471</div>
      <div>FW-702-LB &nbsp;PEUGEOT 2008 1.2 PURETECH<br>COMPTEUR : 60 230 KM</div>${trait}
      <table><tr><td>REVISION CONSTRUCTEUR</td><td class="d"></td></tr>
      <tr><td>&nbsp;VIDANGE HUILE 0W30 4,2L</td><td class="d">71,40</td></tr>
      <tr><td>&nbsp;FILTRE A HUILE</td><td class="d">16,80</td></tr>
      <tr><td>&nbsp;FILTRE A AIR</td><td class="d">28,90</td></tr>
      <tr><td>&nbsp;FILTRE HABITACLE</td><td class="d">32,40</td></tr>
      <tr><td>MAIN D'OEUVRE 1,3 H</td><td class="d">111,00</td></tr></table>${trait}
      <table><tr><td>TOTAL HT</td><td class="d">260,50</td></tr>
      <tr><td>TVA 20 %</td><td class="d">52,10</td></tr>
      <tr><td class="g">TOTAL TTC</td><td class="d g">312,60 EUR</td></tr></table>${trait}
      <div class="p">PROCHAIN ENTRETIEN : 80 230 KM OU 05/2027<br>BALAIS AV USES - A PREVOIR</div>`),
  },
  {
    // Ticket d'horodateur : un paiement de stationnement, pas un avis de contravention ni un FPS.
    id: 'tick-horodateur', type: 'inconnu',
    attendu: {},
    html: page('body{font-size:24px} .page{padding:80px 380px}', `
      <div class="c g">VILLE DE DIJON</div>
      <div class="c">HORODATEUR 1182<br>ZONE ORANGE</div>${trait}
      <div>PLAQUE GD-519-PS</div>
      <div>DEBUT 09/03/2026 09:12<br>FIN &nbsp;&nbsp;09/03/2026 11:12</div>
      <div class="g">PAYE 3,20 EUR</div>${trait}
      <div class="c p">A PLACER DERRIERE LE PARE-BRISE</div>`),
  },
  {
    id: 'tick-geometrie', type: 'facture',
    attendu: { plaque: 'DZ-955-FC', date: '2025-08-11', montant: 8900, km: 143870, operations: 'geometrie' },
    html: page('body{font-size:20px}', `
      <div class="c g" style="font-size:26px">ALIGN' PNEUS 62</div>
      <div class="c">Rue de l'Industrie - 62300 LENS</div>${trait}
      <div>FACT 62-2508-00377 &nbsp;11/08/2025</div>
      <div>DZ-955-FC &nbsp;&nbsp;143 870 KM</div>${trait}
      <table><tr><td>GEOMETRIE TRAIN AV</td><td class="d">69,00</td></tr>
      <tr><td>CONTROLE TRAIN AR</td><td class="d">20,00</td></tr></table>${trait}
      <table><tr><td class="g">TOTAL TTC</td><td class="d g">89,00</td></tr></table>${trait}
      <div class="p">AVANT : PARALLELISME +2,4 mm<br>APRES : +0,3 mm</div>`),
  },
];

export function corpusTickets() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, html: d.html }));
}
