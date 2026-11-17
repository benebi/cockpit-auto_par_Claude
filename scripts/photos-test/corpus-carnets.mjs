// Pages de carnets d'entretien tamponnés, photographiées telles quelles : grilles constructeur, cases manuscrites, tampons de
// garage penchés par-dessus, page de garantie, page « contrôles » cochée. Une page de carnet donne sa dernière révision ou vidange
// lisible, seulement proposée ; garantie, contrôles cochés, distribution et page vierge restent « non reconnus ». Garages et
// plaques inventés. La vidange compte pour une révision (même famille que dans l'appli).

const base = `
  body { margin: 0; background: #5d6166; color: #1a1a1a; font-family: 'Liberation Serif', serif; }
  .page { width: 1240px; height: 1754px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; }
  .feuille { background: #fbf7ec; width: 1000px; padding: 50px 56px; font-size: 26px; line-height: 1.4; box-shadow: 0 8px 30px rgba(0,0,0,.45); }
  .t { font-weight: bold; font-size: 36px; text-align: center; margin-bottom: 18px; font-family: 'Liberation Sans', sans-serif; }
  table { width: 100%; border-collapse: collapse; } td, th { border: 2px solid #8a8070; padding: 10px 12px; vertical-align: top; }
  .main { font-family: 'Comic Neue', 'DejaVu Sans', cursive; color: #1b2f8a; font-size: 30px; }
  .tampon { display: inline-block; border: 4px solid #2a4d9b; color: #2a4d9b; padding: 8px 14px; font-family: 'Liberation Sans', sans-serif; font-size: 22px; font-weight: bold; opacity: .82; }
  .rouge { border-color: #b02a2a; color: #b02a2a; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;
const tampon = (nom, ville, rot, rouge = false) => `<span class="tampon${rouge ? ' rouge' : ''}" style="transform:rotate(${rot}deg)">${nom}<br>${ville}<br>Tél. 02 00 00 00 00</span>`;

const DOCS = [
  {
    id: 'carnet-grille-constructeur', type: 'carnet_entretien', attendu: { km: 58912, operations: 'vidange' },
    html: page('', `<div class="feuille"><div class="t">ENTRETIEN PÉRIODIQUE</div><table>
      <tr><th>Opération</th><th>Kilométrage</th><th>Date</th><th>Cachet du réparateur</th></tr>
      <tr><td>Révision 30 000 km ou 2 ans</td><td class="main">29 640</td><td class="main">12/03/2022</td><td>${tampon('GARAGE BELLEVUE (fictif)', '35000 RENNES', -8)}</td></tr>
      <tr><td>Révision 60 000 km ou 4 ans</td><td class="main">58 912</td><td class="main">02/04/2024</td><td>${tampon('AUTO SERVICE DU LAC (fictif)', '74000 ANNECY', 5)}</td></tr>
      <tr><td>Révision 90 000 km ou 6 ans</td><td></td><td></td><td></td></tr></table></div>`),
  },
  {
    id: 'carnet-tampon-sur-chiffres', type: 'carnet_entretien', attendu: { km: 74205, operations: 'vidange' },
    html: page('', `<div class="feuille"><div class="t">CARNET DE SERVICE</div>
      <p>Visite n° 3 — Vidange + filtre à huile + filtre à air</p><p>Km au compteur : <span class="main">74 205</span></p><p>Date : <span class="main">18 / 09 / 2025</span></p>
      <div style="margin-top:-120px;margin-left:380px">${tampon('CENTRE AUTO DES PINS (fictif)', '40000 MONT-DE-MARSAN', -14, true)}</div>
      <p style="margin-top:60px">Prochaine visite à <span class="main">94 000</span> km ou le <span class="main">09/2026</span></p><p>Signature :</p></div>`),
  },
  {
    id: 'carnet-garantie', type: 'inconnu', attendu: {},
    html: page('', `<div class="feuille"><div class="t">CERTIFICAT DE GARANTIE</div>
      <p>Véhicule : <b>Berline 5 portes</b> — Immatriculation <b>FK-318-RZ</b></p><p>N° de série : VF1AB000000000000</p>
      <p>Date de mise en circulation : 14/06/2021</p><p>Livré le 14/06/2021 à 12 km</p><p>Garantie constructeur : 2 ans kilométrage illimité</p>
      <p>Garantie anticorrosion : 12 ans</p><div style="text-align:right">${tampon('CONCESSION OUEST (fictif)', '44000 NANTES', 4)}</div></div>`),
  },
  {
    id: 'carnet-controles-coches', type: 'inconnu', attendu: {},
    html: page('', `<div class="feuille"><div class="t">CONTRÔLES À EFFECTUER</div><table>
      <tr><td>☑ Niveau d'huile moteur</td><td>☑ Liquide de frein</td></tr><tr><td>☑ Plaquettes avant</td><td>☐ Plaquettes arrière</td></tr>
      <tr><td>☑ Pneumatiques (usure, pression)</td><td>☑ Balais d'essuie-glace</td></tr><tr><td>☐ Courroie d'accessoires</td><td>☑ Éclairage</td></tr></table>
      <p>Kilométrage : <span class="main">41 330</span> &nbsp; Date : <span class="main">05/11/2025</span></p><div style="text-align:right">${tampon('GARAGE MARTIN (fictif)', '21000 DIJON', -5)}</div></div>`),
  },
  {
    id: 'carnet-manuscrit-libre', type: 'carnet_entretien', attendu: { km: 126900, operations: 'vidange' },
    html: page('', `<div class="feuille"><div class="t">SUIVI D'ENTRETIEN</div>
      <p class="main">15/01/2023 — 102 300 km — vidange + filtres</p><p class="main">03/07/2023 — 109 850 km — pneus AV</p>
      <p class="main">20/02/2024 — 118 400 km — plaquettes + disques AV</p><p class="main">11/10/2024 — 126 900 km — vidange</p>
      <div style="text-align:center;margin-top:30px">${tampon('GARAGE DU CENTRE (fictif)', '63000 CLERMONT-FD', 9)}</div></div>`),
  },
  {
    id: 'carnet-distribution', type: 'inconnu', attendu: {},
    html: page('', `<div class="feuille"><div class="t">REMPLACEMENT DE LA COURROIE DE DISTRIBUTION</div><table>
      <tr><th>Préconisé</th><th>Effectué à</th><th>Le</th><th>Cachet</th></tr>
      <tr><td>150 000 km ou 10 ans</td><td class="main">148 760 km</td><td class="main">28/05/2025</td><td>${tampon('MOTEURS 2000 (fictif)', '31000 TOULOUSE', -6)}</td></tr></table>
      <p>Prochain remplacement : 300 000 km ou 2035</p></div>`),
  },
  {
    id: 'carnet-page-vierge', type: 'inconnu', attendu: {},
    html: page('', `<div class="feuille"><div class="t">ENTRETIEN PÉRIODIQUE</div><table>
      <tr><th>Opération</th><th>Kilométrage</th><th>Date</th><th>Cachet</th></tr>
      <tr><td>Révision 120 000 km ou 8 ans</td><td></td><td></td><td></td></tr><tr><td>Révision 150 000 km ou 10 ans</td><td></td><td></td><td></td></tr>
      <tr><td>Révision 180 000 km ou 12 ans</td><td></td><td></td><td></td></tr></table></div>`),
  },
  {
    id: 'carnet-anglais', type: 'carnet_entretien', attendu: { km: 31905, operations: 'vidange' },
    html: page('', `<div class="feuille"><div class="t">SERVICE RECORD</div><table>
      <tr><th>Service</th><th>Mileage</th><th>Date</th><th>Dealer stamp</th></tr>
      <tr><td>Annual service</td><td class="main">23,410</td><td class="main">04/02/2024</td><td>${tampon('NORTH ROAD MOTORS (fictitious)', 'LEEDS', -7)}</td></tr>
      <tr><td>Major service</td><td class="main">31,905</td><td class="main">11/02/2025</td><td>${tampon('NORTH ROAD MOTORS (fictitious)', 'LEEDS', 6)}</td></tr></table></div>`),
  },
];

export function corpusCarnets() { return DOCS; }
