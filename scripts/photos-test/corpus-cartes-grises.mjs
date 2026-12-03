// Cartes grises pour l'écran « C'est bien votre voiture ? » : tout ce que l'appli en reprend est vérifié, plaque, marque
// (D.1), modèle (D.3), énergie (P.3), première immatriculation (B) et échéance du contrôle technique (X.1, quand elle est
// encore à venir le 18/11/2026). Quatre mises en page : tableau, carte réelle sur deux colonnes en petits caractères,
// libellés écrits en toutes lettres (certificat provisoire, PDF), ancienne carte FNI.
// Personnes, plaques et numéros inventés ; numéros VIN de forme valide mais fictifs.

const VEHICULES = [
  { plaque: 'GH-482-KT', b: '15/03/2017', i: '02/09/2022', marque: 'PEUGEOT', d2: '1PHN6ZPN', modele: '308', energie: 'GO', vin: 'VF3LBYHZPHS123456', x1: null, titulaire: 'MARTIN CLAIRE' },
  { plaque: 'FQ-150-DS', b: '02/12/2019', i: '02/12/2019', marque: 'TOYOTA', d2: 'MXPH10', modele: 'YARIS HYBRID', energie: 'EH', vin: 'VNKKH3D3X0A123456', x1: '01/12/2026', titulaire: 'GARNIER PAUL' },
  { plaque: 'EK-907-LB', b: '28/06/2016', i: '11/01/2021', marque: 'RENAULT', d2: 'RJAB1R', modele: 'CLIO', energie: 'ES', vin: 'VF15RBJ0A56123456', x1: null, titulaire: 'DUBOIS ANNE' },
  { plaque: 'GT-318-PA', b: '09/02/2024', i: '09/02/2024', marque: 'TESLA', d2: '005YLRWD', modele: 'MODEL Y', energie: 'EL', vin: 'XP7YGCEK3RB123456', x1: '08/02/2028', titulaire: 'LEFEBVRE NICOLAS' },
  { plaque: 'DX-204-QM', b: '17/10/2015', i: '04/05/2019', marque: 'CITROEN', d2: 'SXBHZ6', modele: 'C4 PICASSO', energie: 'GO', vin: 'VF73DBHZMFJ123456', x1: null, titulaire: 'MOREAU JULIE' },
  { plaque: 'FZ-671-HC', b: '23/01/2021', i: '23/01/2021', marque: 'VOLKSWAGEN', d2: 'AUCZEZ', modele: 'GOLF', energie: 'ES', vin: 'WVWZZZCDZMW123456', x1: '22/01/2025', titulaire: 'ROUSSEAU MARC' },
  { plaque: 'GB-935-XV', b: '30/04/2021', i: '30/04/2021', marque: 'DACIA', d2: 'DJF3NH', modele: 'SANDERO', energie: 'EG', vin: 'UU1DJF00366123456', x1: '29/04/2025', titulaire: 'FONTAINE LUCAS' },
  { plaque: 'CV-512-ER', b: '06/07/2012', i: '19/03/2018', marque: 'MERCEDES-BENZ', d2: '204K1A', modele: 'CLASSE C', energie: 'GO', vin: 'WDD2040021A123456', x1: '18/03/2027', titulaire: 'GIRARD SOPHIE' },
  { plaque: 'FH-843-NJ', b: '14/09/2019', i: '01/10/2023', marque: 'LAND ROVER', d2: 'LVA1H7', modele: 'RANGE ROVER EVOQUE', energie: 'GH', vin: 'SALZA2AN5LH123456', x1: null, titulaire: 'BONNET ERIC' },
  { plaque: 'GL-027-TS', b: '11/03/2022', i: '11/03/2022', marque: 'KIA', d2: 'CDB0P1', modele: 'NIRO', energie: 'EE', vin: 'KNACC81CGN5123456', x1: '10/03/2026', titulaire: 'LAMBERT ISABELLE' },
  { plaque: 'EB-468-WK', b: '20/11/2015', i: '07/06/2020', marque: 'FORD', d2: 'DXA1JTDA', modele: 'FIESTA', energie: 'ES', vin: 'WF0DXXGAKDF123456', x1: null, titulaire: 'FRANCOIS THIERRY' },
  { plaque: 'GE-159-BY', b: '05/10/2021', i: '05/10/2021', marque: 'ALFA ROMEO', d2: '949AXN1B', modele: 'GIULIA', energie: 'ES', vin: 'ZARFANAN3M7123456', x1: '04/10/2025', titulaire: 'MERCIER ANTOINE' },
  { plaque: 'FA-726-GD', b: '12/06/2018', i: '15/02/2024', marque: 'BMW', d2: '1K51', modele: 'SERIE 1', energie: 'GO', vin: 'WBA1K510105J12345', x1: '14/06/2027', titulaire: 'CHEVALIER MANON' },
  { plaque: 'GR-380-MF', b: '27/07/2023', i: '27/07/2023', marque: 'MG', d2: 'AS23', modele: 'MG4', energie: 'EL', vin: 'LSJW74U93PZ123456', x1: '26/07/2027', titulaire: 'BLANC HUGO' },
  { plaque: 'BN-631-AH', b: '03/05/2011', i: '22/08/2016', marque: 'OPEL', d2: 'P-J', modele: 'ASTRA', energie: 'GO', vin: 'W0LPE6EG1BG123456', x1: '21/05/2027', titulaire: 'GUERIN CHANTAL' },
  { plaque: 'FW-294-VC', b: '18/12/2020', i: '18/12/2020', marque: 'SKODA', d2: 'NJAAEX', modele: 'FABIA', energie: 'ES', vin: 'TMBEP6NJ3MZ123456', x1: '17/12/2024', titulaire: 'MULLER ELISE' },
  { plaque: 'GK-713-RN', b: '08/02/2022', i: '08/02/2022', marque: 'DS', d2: 'JBHNSW', modele: 'DS 7 CROSSBACK', energie: 'EE', vin: 'VR1JJEHZRNY123456', x1: '07/02/2026', titulaire: 'HENRY DAVID' },
  { plaque: 'EP-058-JT', b: '25/08/2017', i: '25/08/2017', marque: 'FIAT', d2: '312AXA1A', modele: '500', energie: 'ES', vin: 'ZFA3120000J123456', x1: null, titulaire: 'ROCHE MARIE' },
];

const base = `
  body { margin: 0; color: #111; font-family: 'Liberation Sans', sans-serif; }
  .page { width: 1240px; box-sizing: border-box; padding: 70px 80px; }
`;
const page = (fond, css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base} body{background:${fond}} ${css}</style></head><body><div class="page">${corps}</div></body></html>`;
const x1Texte = (v, forme) => (v.x1 ? (forme === 0 ? `VISITE AVANT LE ${v.x1}` : v.x1) : '');

/** Carte présentée en tableau à cases, comme un duplicata imprimé. */
function tableau(v, n) {
  const c = (code, valeur, attrs = '') => `<td${attrs}><span class="t">${code}</span>${valeur}</td>`;
  return page('#fff', `table { border-collapse: collapse; width: 100%; font-size: 17px; } td { border: 1px solid #777; padding: 5px 7px; vertical-align: top; }
    .t { font-size: 11px; color: #333; margin-right: 6px; }`, `
    <table><tr><td style="border:0"><b>RÉPUBLIQUE FRANÇAISE</b><br><span style="font-size:12px">SPÉCIMEN FICTIF</span></td>
    <td style="border:0;text-align:right"><b style="font-size:24px">CERTIFICAT D'IMMATRICULATION</b></td></tr></table>
    <table style="margin-top:14px">
    <tr>${c('A', `<b style="font-size:22px">${v.plaque}</b>`, ' style="width:34%"')}${c('B', v.b)}${c('I', v.i)}</tr>
    <tr>${c('C.1', v.titulaire, ' colspan="3"')}</tr><tr>${c('C.3', '12 RUE DES LILAS<br>44000 NANTES', ' colspan="3"')}</tr>
    <tr>${c('D.1', v.marque)}${c('D.2', v.d2)}${c('D.3', v.modele)}</tr>
    <tr>${c('E', v.vin, ' colspan="2"')}${c('J', 'M1')}</tr>
    <tr>${c('J.1', 'VP')}${c('P.1', v.energie === 'EL' ? '' : '1499')}${c('P.3', v.energie)}</tr>
    <tr>${c('S.1', '5')}${c('V.9', '715/2007*2018/1832EURO6')}${c('X.1', x1Texte(v, n % 2))}</tr></table>`);
}

/** Carte réelle : deux colonnes serrées en petits caractères sur fond vert pâle, codes en gras devant chaque valeur. */
function siv(v, n) {
  const l = (code, valeur) => `<div class="l"><b>${code}</b> ${valeur}</div>`;
  return page('#eef3e6', `.carte { display: flex; gap: 60px; font-size: 15px; margin-top: 18px; } .col { flex: 1; } .l { margin: 7px 0; white-space: nowrap; }
    .l b { display: inline-block; min-width: 40px; font-size: 13px; } .titre { font-size: 22px; font-weight: bold; letter-spacing: 1px; }`, `
    <div class="titre">CERTIFICAT D'IMMATRICULATION</div><div style="font-size:12px">RÉPUBLIQUE FRANÇAISE · SPÉCIMEN FICTIF · N° ${2016 + (n % 8)}AB${String(40000 + n * 7311).slice(0, 5)}</div>
    <div class="carte"><div class="col">
      ${l('A', `<span style="font-size:20px;font-weight:bold">${v.plaque}</span>`)}${l('B', v.b)}${l('C.1', v.titulaire)}${l('C.4a', 'EST LE PROPRIÉTAIRE DU VÉHICULE')}
      ${l('C.3', '8 ALLÉE DES TILLEULS')}${l('', '69003 LYON')}${l('I', v.i)}${l('X.1', x1Texte(v, (n + 1) % 2))}${l('Y.1', '0,00')}${l('Y.6', '13,76')}
    </div><div class="col">
      ${l('D.1', v.marque)}${l('D.2', v.d2)}${l('D.2.1', `${v.d2.slice(0, 4)}A${n}`)}${l('D.3', v.modele)}${l('E', v.vin)}
      ${l('F.1', '1890')}${l('F.2', '1890')}${l('G', '1405')}${l('J', 'M1')}${l('J.1', 'VP')}${l('J.3', 'CI')}
      ${l('P.1', v.energie === 'EL' ? '' : '1199')}${l('P.2', '96')}${l('P.3', v.energie)}${l('P.6', '6')}${l('S.1', '5')}${l('V.7', v.energie === 'EL' ? '0' : '118')}
    </div></div>`);
}

/** Certificat provisoire ou duplicata en PDF : le libellé est écrit entre le code et la valeur. */
function libelles(v, n) {
  const l = (code, libelle, valeur) => `<tr><td class="c">${code}</td><td class="lib">${libelle}</td><td>${valeur}</td></tr>`;
  return page('#fff', `table { border-collapse: collapse; width: 100%; font-size: 17px; margin-top: 20px; } td { padding: 6px 8px; border-bottom: 1px solid #ccc; }
    .c { width: 60px; font-weight: bold; } .lib { width: 420px; color: #444; }`, `
    <div style="font-size:24px;font-weight:bold">CERTIFICAT D'IMMATRICULATION${n % 2 ? ' - DUPLICATA' : ''}</div><div style="font-size:12px">SPÉCIMEN FICTIF</div>
    <table>
    ${l('A', "Numéro d'immatriculation", `<b>${v.plaque}</b>`)}${l('B', 'Date de première immatriculation', v.b)}${l('I', "Date d'immatriculation", v.i)}
    ${l('C.1', 'Nom, prénoms ou raison sociale', v.titulaire)}${l('D.1', 'Marque', v.marque)}${l('D.2', 'Type, variante, version', v.d2)}
    ${l('D.3', 'Dénomination commerciale', v.modele)}${l('E', "Numéro d'identification du véhicule", v.vin)}${l('J.1', 'Genre national', 'VP')}
    ${l('P.3', "Type de carburant ou source d'énergie", v.energie)}${l('S.1', 'Nombre de places assises', '5')}
    ${v.x1 ? l('X.1', 'Date du prochain contrôle technique', x1Texte(v, n % 2)) : ''}</table>`);
}

/** Ancienne carte FNI (plaque « 1234 AB 56 ») gardée pour la mise en page : codes et valeurs en ligne, police à empattements. */
function ancienne(v, n) {
  const l = (code, valeur) => `<span class="k">${code}</span> ${valeur}`;
  return page('#f6efe1', `.p { font-family: 'Liberation Serif', serif; font-size: 18px; line-height: 2.1; } .k { font-weight: bold; margin-left: 30px; } .k:first-child { margin-left: 0; }`, `
    <div style="font-family:'Liberation Serif',serif;font-size:26px;font-weight:bold;text-align:center">CERTIFICAT D'IMMATRICULATION</div>
    <div class="p" style="margin-top:20px">
    <div>${l('A', `<b>${v.plaque}</b>`)}${l('B', v.b)}${l('I', v.i)}</div>
    <div>${l('C.1', v.titulaire)}</div><div>${l('C.3', '3 PLACE DE LA MAIRIE 21000 DIJON')}</div>
    <div>${l('D.1', v.marque)}${l('D.2', v.d2)}</div><div>${l('D.3', v.modele)}</div>
    <div>${l('E', v.vin)}${l('J.1', 'VP')}</div>
    <div>${l('P.1', v.energie === 'EL' ? '' : '1598')}${l('P.3', v.energie)}${l('P.6', '7')}</div>
    ${v.x1 ? `<div>${l('X.1', x1Texte(v, n % 2))}</div>` : ''}</div>`);
}

const AUJOURDHUI = '2026-11-18';
const iso = (d) => d.split('/').reverse().join('-');
const MISES_EN_PAGE = [['tableau', tableau], ['siv', siv], ['libelles', libelles], ['ancienne', ancienne]];

export function corpusCartesGrises() {
  return VEHICULES.map((v, n) => {
    const [nom, rendre] = MISES_EN_PAGE[n % MISES_EN_PAGE.length];
    const x1 = v.x1 && iso(v.x1) >= AUJOURDHUI ? iso(v.x1) : undefined;
    return {
      id: `cgv-${nom}-${v.marque.toLowerCase().replace(/[^a-z]+/g, '')}`, type: 'carte_grise',
      attendu: { plaque: v.plaque, vin: v.vin, date: iso(v.b), marque: v.marque, modele: v.modele, energie: v.energie, ...(x1 ? { echeance: x1 } : {}) },
      html: rendre(v, n),
    };
  });
}
