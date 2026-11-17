// Petits papiers collés dans la voiture et photographiés tels quels : étiquette de rappel de vidange (pare-brise, montant
// de portière), étiquette de distribution sous le capot, étiquette de pression des pneus, vignette Crit'Air, carnet
// d'entretien tamponné. Les étiquettes d'entretien sont lues (prochaine échéance, ce qui a été fait), tout seulement proposé ;
// les autres doivent rester « non reconnus » (un kilométrage « prochaine vidange » n'est pas un relevé du compteur).
// Garages, plaques et numéros inventés.

const base = `
  body { margin: 0; background: #6b6f73; color: #111; font-family: 'Liberation Sans', sans-serif; }
  .page { width: 1240px; height: 1754px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; }
  .eti { background: #fff; border-radius: 18px; padding: 34px 40px; width: 720px; font-size: 30px; line-height: 1.35; box-shadow: 0 6px 24px rgba(0,0,0,.4); }
  .t { font-weight: bold; font-size: 38px; text-align: center; } .p { font-size: 22px; color: #333; text-align: center; } .ligne { border-bottom: 2px solid #999; padding: 6px 0; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    id: 'et-vidange-pare-brise', type: 'etiquette_entretien', attendu: { prochain_km: 113450, echeance: '2027-03-01', km: 98450 },
    html: page('.eti{background:#ffe14d}', `<div class="eti"><div class="t">PROCHAINE VIDANGE</div><div class="p">GARAGE DUPUIS (fictif) - 02 00 00 18 44</div>
      <div class="ligne">Date : 03/2027</div><div class="ligne">ou à : 113 450 km</div><div class="ligne">Huile : 5W30 C3</div><div class="ligne">Vidange faite à 98 450 km le 14/03/2026</div></div>`),
  },
  {
    id: 'et-vidange-reseau', type: 'etiquette_entretien', attendu: { prochain_km: 87200, echeance: '2027-09-01', plaque: 'GA-604-XT' },
    html: page('', `<div class="eti"><div class="t">NEXT SERVICE / PROCHAIN ENTRETIEN</div><div class="p">Centre auto (fictif) - www.exemple.fr</div>
      <div class="ligne">Km : 87 200</div><div class="ligne">Date : 09 / 2027</div><div class="ligne">Immat : GA-604-XT</div></div>`),
  },
  {
    id: 'et-distribution', type: 'etiquette_entretien', attendu: { prochain_km: 240000, echeance: '2031-01-01', km: 120300 },
    html: page('.eti{background:#e9f2ff}', `<div class="eti"><div class="t">KIT DE DISTRIBUTION REMPLACÉ</div>
      <div class="ligne">Le : 12/05/2025</div><div class="ligne">À : 120 300 km</div><div class="ligne">Prochain remplacement : 240 000 km ou 2031</div><div class="p">Garage des Tilleuls (fictif)</div></div>`),
  },
  {
    id: 'et-pression-pneus', type: 'inconnu', attendu: {},
    html: page('.eti{width:820px}', `<div class="eti"><div class="t">PRESSION DES PNEUMATIQUES (bar)</div>
      <table style="width:100%;font-size:28px;border-collapse:collapse"><tr><td></td><td>AV</td><td>AR</td></tr>
      <tr><td>205/55 R16 91V</td><td>2,3</td><td>2,1</td></tr><tr><td>Charge maxi</td><td>2,5</td><td>2,8</td></tr>
      <tr><td>T125/80 R16</td><td>4,2</td><td>4,2</td></tr></table></div>`),
  },
  {
    id: 'et-critair', type: 'inconnu', attendu: {},
    html: page('.eti{background:#f6c200;border-radius:50%;width:560px;height:560px;display:flex;flex-direction:column;justify-content:center;align-items:center}', `<div class="eti">
      <div class="p">CERTIFICAT QUALITÉ DE L'AIR (fictif)</div><div class="t" style="font-size:120px">2</div><div class="t">GA-604-XT</div><div class="p">Date de 1re immat. 02/03/2019</div></div>`),
  },
  {
    id: 'et-carnet-entretien', type: 'carnet_entretien', attendu: { km: 89410, operations: 'vidange' },
    html: page('.eti{width:900px;background:#fbf6ea}', `<div class="eti"><div class="t">CARNET D'ENTRETIEN</div>
      <table style="width:100%;font-size:26px;border-collapse:collapse">
      <tr><td class="ligne">Révision des 60 000 km</td><td class="ligne">Km : 59 870</td><td class="ligne">Date : 22/04/2024</td></tr>
      <tr><td class="ligne">Révision des 90 000 km</td><td class="ligne">Km : 89 410</td><td class="ligne">Date : 17/04/2025</td></tr>
      <tr><td class="ligne">Révision des 120 000 km</td><td class="ligne">Km :</td><td class="ligne">Date :</td></tr></table>
      <div class="p" style="border:3px solid #2a4d9b;color:#2a4d9b;display:inline-block;padding:8px;transform:rotate(-6deg)">GARAGE MOREAU (fictif)<br>49400 DISTRÉ</div></div>`),
  },
];

export function corpusEtiquettes() { return DOCS; }
