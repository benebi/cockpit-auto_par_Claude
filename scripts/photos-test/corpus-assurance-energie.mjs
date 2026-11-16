// Attestations d'assurance et tickets de carburant ou de recharge d'autres mises en page, et quatre papiers voisins qui doivent
// rester « non reconnus » (relevé d'information, certificat de non-gage, ticket de péage, ticket de parking).
// Assureurs, stations, personnes et plaques inventés.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; } .g { font-weight: bold; }
  .p { font-size: 14px; }
  .ticket { width: 560px; margin: 0 auto; font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace; font-size: 22px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Mémo véhicule assuré : la carte verte n'existe plus, la période est écrite « du … au … ».
    id: 'ae-memo-assure', type: 'attestation_assurance',
    attendu: { plaque: 'GL-472-SB', date: '2026-03-01' },
    html: page('', `
      <p><b style="font-size:24px">MUTUELLE DES ROUTES DE L'OUEST</b><br><span class="p">Société d'assurance mutuelle (spécimen fictif)</span></p>
      <h2 style="border:2px solid #000;padding:8px" class="c">MÉMO VÉHICULE ASSURÉ</h2>
      <table class="b"><tr><td>Souscripteur</td><td>M. BRETON YANN</td></tr><tr><td>Contrat n°</td><td>AU 4471 2208</td></tr>
      <tr><td>Véhicule</td><td>DACIA SANDERO - immatriculation GL-472-SB</td></tr>
      <tr><td>Période de validité</td><td>du 01/03/2026 au 28/02/2027</td></tr></table>
      <p class="p">Document à conserver dans le véhicule. En cas d'accident, composez le 02 00 00 00 44.</p>`),
  },
  {
    // « Assuré du … au … » sur une seule ligne, en lettres capitales.
    id: 'ae-attestation-capitales', type: 'attestation_assurance',
    attendu: { plaque: 'FW-118-NC', date: '2025-06-15' },
    html: page('body{font-family:"Liberation Sans",sans-serif;text-transform:uppercase}', `
      <p><b style="font-size:24px">ASSURANCES DU LITTORAL</b></p>
      <p><b style="font-size:22px">ATTESTATION D'ASSURANCE AUTOMOBILE</b></p>
      <p>Nous certifions que le véhicule immatriculé FW-118-NC (PEUGEOT 2008) est assuré du 15/06/2025 au 14/06/2026 auprès de notre société, contrat n° 88 120 417.</p>
      <p>Garanties : responsabilité civile, vol, incendie, bris de glace.</p>
      <p>Fait à La Rochelle, le 02/06/2025.</p>`),
  },
  {
    // Recharge rapide sur autoroute : des kWh, pas des litres.
    id: 'ae-recharge-rapide', type: 'ticket_energie',
    attendu: { date: '2026-04-11', montant: 2862 },
    html: page('.page{padding:80px 0}', `<div class="ticket">
      <div class="c g">IONIQUE CHARGE (fictif)</div><div class="c">Aire de Beaune-Tailly - A6</div><br>
      <div>Date : 11/04/2026 14:52</div><div>Borne : FR*ION*E0412 - point 3</div>
      <div>Énergie délivrée : 53,0 kWh</div><div>Durée : 00:31:12</div><div>Prix : 0,54 €/kWh</div><br>
      <div class="g">TOTAL TTC : 28,62 €</div><div>dont TVA 20 % : 4,77 €</div><br><div>CB **** 4410 - Merci</div></div>`),
  },
  {
    // Carburant, montant écrit « EUR » et litres avant le prix.
    id: 'ae-carburant-eur', type: 'ticket_energie',
    attendu: { date: '2026-02-26', montant: 6840 },
    html: page('.page{padding:80px 0}', `<div class="ticket">
      <div class="c g">STATION DU MOULIN</div><div class="c">RN 7 - 26200 MONTÉLIMAR</div><br>
      <div>26/02/2026 07:41 POMPE 04</div><div>GAZOLE</div><div>38,21 L x 1,790 EUR/L</div><br>
      <div class="g">MONTANT 68,40 EUR</div><div>TVA 20,00% 11,40</div><br><div>TICKET N° 004417</div></div>`),
  },
  {
    // Relevé d'information de l'assureur : l'historique des sinistres, pas une attestation.
    id: 'ae-releve-information', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b style="font-size:24px">RELEVÉ D'INFORMATIONS</b><br>Assurances du Littoral (spécimen fictif)</p>
      <p>Établi le 20/05/2026 à la demande de l'assuré, M. GUÉRIN PAUL, pour le contrat n° 88 120 417, véhicule FW-118-NC.</p>
      <table class="b"><tr><td>Date de souscription</td><td>15/06/2021</td></tr><tr><td>Coefficient de réduction-majoration</td><td>0,68</td></tr><tr><td>Sinistres des 5 dernières années</td><td>aucun</td></tr><tr><td>Résiliation</td><td>à la demande de l'assuré au 14/06/2026</td></tr></table>`),
  },
  {
    // Certificat de situation administrative (« non-gage ») : il parle de la carte grise sans en être une.
    id: 'ae-non-gage', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b>MINISTÈRE DE L'INTÉRIEUR</b> (spécimen fictif)</p>
      <h2>CERTIFICAT DE SITUATION ADMINISTRATIVE DÉTAILLÉ</h2>
      <p>Immatriculation : EK-305-TR &nbsp; Date de première immatriculation : 12/09/2017</p>
      <p>Date du certificat d'immatriculation : 03/11/2022</p>
      <table class="b"><tr><td>Gage</td><td>aucun</td></tr><tr><td>Opposition</td><td>aucune</td></tr><tr><td>Vol</td><td>non signalé</td></tr></table>
      <p>Certificat établi le 14/05/2026 à 10 h 18.</p>`),
  },
  {
    // Ticket de péage : un montant et une date, mais ni carburant ni énergie.
    id: 'ae-peage', type: 'inconnu', attendu: {},
    html: page('.page{padding:80px 0}', `<div class="ticket">
      <div class="c g">AUTOROUTES DU SUD (fictif)</div><div class="c">Gare de Lançon - A7</div><br>
      <div>12/04/2026 16:20</div><div>Entrée : Orange Centre</div><div>Classe 1</div><br>
      <div class="g">MONTANT : 21,40 EUR</div><div>CB **** 4410</div></div>`),
  },
  {
    // Ticket de parking payé : il ne doit pas passer pour un forfait de post-stationnement.
    id: 'ae-parking', type: 'inconnu', attendu: {},
    html: page('.page{padding:80px 0}', `<div class="ticket">
      <div class="c g">PARKING GARE CENTRE</div><div class="c">Parc de stationnement souterrain</div><br>
      <div>Entrée 09/03/2026 08:02</div><div>Sortie 09/03/2026 18:47</div><div>Durée 10 h 45</div><br>
      <div class="g">TOTAL TTC 14,50 €</div><div>Merci de votre visite</div></div>`),
  },
];

export function corpusAssuranceEnergie() { return DOCS; }
