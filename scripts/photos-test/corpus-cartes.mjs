// Cartes grises d'autres genres et papiers qui leur ressemblent : moto, camping-car, certificat provisoire WW, duplicata,
// cases B et I dans l'autre ordre, véhicule importé, et deux papiers qui doivent rester « non reconnus » (certificat de
// situation administrative, accusé d'enregistrement d'un changement de titulaire).
// Personnes, plaques et numéros inventés ; numéros VIN de forme valide mais fictifs.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'Liberation Sans', sans-serif; font-size: 16px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td { border: 1px solid #777; padding: 4px 6px; vertical-align: top; }
  .t { font-size: 11px; color: #333; margin-right: 6px; } .d { text-align: right; } .c { text-align: center; } .petit { font-size: 12px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;
const entete = (titre = "CERTIFICAT D'IMMATRICULATION", formule = '2024KT00000') => `
  <table><tr><td style="border:0"><b>RÉPUBLIQUE FRANÇAISE</b><br><span class="petit">MINISTÈRE DE L'INTÉRIEUR - SPÉCIMEN FICTIF</span></td>
  <td style="border:0" class="d"><b style="font-size:24px">${titre}</b><br><span class="petit">N° de formule ${formule}</span></td></tr></table>`;
const c = (code, valeur, attrs = '') => `<td${attrs}><span class="t">${code}</span>${valeur}</td>`;

const DOCS = [
  {
    // Moto : genre MTL, catégorie L3e, pas de case F.3 ni de V.9 « EURO 6 ».
    id: 'cg-moto', type: 'carte_grise',
    attendu: { plaque: 'FR-618-HB', vin: 'JYARN47E0PA012345', date: '2023-04-21' },
    html: page('.page{background:#f7f2f8}', `${entete(undefined, '2023KM11742')}
      <table style="margin-top:14px">
      <tr>${c('A', '<b style="font-size:22px">FR-618-HB</b>', ' style="width:34%"')}${c('B', '21/04/2023')}${c('I', '21/04/2023')}</tr>
      <tr>${c('C.1', 'LEROY THOMAS', ' colspan="3"')}</tr><tr>${c('C.3', '5 IMPASSE DES CERISIERS<br>49100 ANGERS', ' colspan="3"')}</tr>
      <tr>${c('D.1', 'YAMAHA')}${c('D.2', 'RM40')}${c('D.3', 'MT-07')}</tr>
      <tr>${c('E', 'JYARN47E0PA012345', ' colspan="2"')}${c('J', 'L3e')}</tr>
      <tr>${c('J.1', 'MTL')}${c('P.1', '689')}${c('P.2', '54')}</tr>
      <tr>${c('P.3', 'ES')}${c('S.1', '2')}${c('V.9', '168/2013*2020/1356EURO5')}</tr>
      <tr>${c('Y.1', '0,00')}${c('Y.6', '13,76', ' colspan="2"')}</tr></table>`),
  },
  {
    // Camping-car : genre VASP, carrosserie autocaravane, changement de titulaire en 2025 (I bien après B), Z.1 daté.
    id: 'cg-camping-car', type: 'carte_grise',
    attendu: { plaque: 'EC-342-ZP', vin: 'ZFA25000002A61234', date: '2016-06-09' },
    html: page('', `${entete(undefined, '2025KV20977')}
      <table style="margin-top:14px">
      <tr>${c('A', '<b style="font-size:22px">EC-342-ZP</b>', ' style="width:34%"')}${c('B', '09/06/2016')}${c('I', '17/02/2025')}</tr>
      <tr>${c('C.1', 'BERTRAND ET MONIQUE FAURE', ' colspan="3"')}</tr><tr>${c('C.3', 'LE MOULIN BAS<br>24200 SARLAT-LA-CANÉDA', ' colspan="3"')}</tr>
      <tr>${c('D.1', 'FIAT')}${c('D.3', 'DUCATO AUTOCARAVANE')}${c('F.2', '3500')}</tr>
      <tr>${c('E', 'ZFA25000002A61234', ' colspan="2"')}${c('J', 'M1')}</tr>
      <tr>${c('J.1', 'VASP')}${c('J.3', 'AUTOCARAVANE')}${c('P.3', 'GO')}</tr>
      <tr>${c('X.1', 'VISITE AVANT LE 08/06/2026')}${c('Z.1', 'TRANSFORMÉ LE 12/03/2019 - RÉCEPTION À TITRE ISOLÉ', ' colspan="2"')}</tr></table>`),
  },
  {
    // Certificat provisoire d'un véhicule acheté neuf : plaque WW, valable un mois.
    id: 'cg-provisoire-ww', type: 'carte_grise',
    attendu: { plaque: 'WW-412-KD', vin: 'VF1RJA00X71234567', date: '2026-10-28' },
    html: page('', `${entete("CERTIFICAT D'IMMATRICULATION PROVISOIRE (WW)", '2026WW08814')}
      <p><b>Valable jusqu'au 27/11/2026</b>, en attente du certificat définitif.</p>
      <table>
      <tr>${c('A', '<b style="font-size:22px">WW-412-KD</b>', ' style="width:34%"')}${c('B', '28/10/2026')}${c('I', '28/10/2026')}</tr>
      <tr>${c('C.1', 'NGUYEN LINH', ' colspan="3"')}</tr>
      <tr>${c('D.1', 'RENAULT')}${c('D.3', 'CLIO')}${c('J.1', 'VP')}</tr>
      <tr>${c('E', 'VF1RJA00X71234567', ' colspan="3"')}</tr></table>`),
  },
  {
    // Duplicata après perte : la mention et sa date (case I) ne changent pas la première immatriculation.
    id: 'cg-duplicata', type: 'carte_grise',
    attendu: { plaque: 'DJ-905-MK', vin: 'WVWZZZAUZEP512345', date: '2014-09-30' },
    html: page('', `${entete(undefined, '2026KD03321')}
      <p class="c" style="font-size:20px;letter-spacing:3px"><b>DUPLICATA</b></p>
      <table>
      <tr>${c('A', '<b style="font-size:22px">DJ-905-MK</b>', ' style="width:34%"')}${c('B', '30/09/2014')}${c('I', '06/01/2026')}</tr>
      <tr>${c('C.1', 'ROUSSEAU CLAIRE', ' colspan="3"')}</tr>
      <tr>${c('D.1', 'VOLKSWAGEN')}${c('D.3', 'GOLF')}${c('J.1', 'VP')}</tr>
      <tr>${c('E', 'WVWZZZAUZEP512345', ' colspan="2"')}${c('P.3', 'GO')}</tr>
      <tr>${c('Z.1', 'DUPLICATA DÉLIVRÉ LE 06/01/2026 SUITE À DÉCLARATION DE PERTE', ' colspan="3"')}</tr></table>`),
  },
  {
    // Cases dans l'autre ordre : I avant B sur la ligne, codes écrits « (I) » et « (B) ».
    id: 'cg-ordre-inverse', type: 'carte_grise',
    attendu: { plaque: 'GK-127-SN', vin: 'VF3MCYHZRKS123456', date: '2019-03-05' },
    html: page('', `${entete(undefined, '2024KS77012')}
      <table style="margin-top:14px">
      <tr><td style="width:34%">(A) <b style="font-size:22px">GK-127-SN</b></td><td>(I) 11/07/2024</td><td>(B) 05/03/2019</td></tr>
      <tr><td colspan="3">(C.1) PETIT JULIEN</td></tr>
      <tr><td>(D.1) PEUGEOT</td><td>(D.3) 3008</td><td>(J.1) VP</td></tr>
      <tr><td colspan="2">(E) VF3MCYHZRKS123456</td><td>(P.3) GO</td></tr></table>`),
  },
  {
    // Véhicule importé : la première immatriculation (B) est étrangère, bien avant la date française (I).
    id: 'cg-importe', type: 'carte_grise',
    attendu: { plaque: 'FZ-760-AE', vin: 'WBA8E9C50GK123456', date: '2014-08-22' },
    html: page('', `${entete(undefined, '2020KI00458')}
      <table style="margin-top:14px">
      <tr>${c('A', '<b style="font-size:22px">FZ-760-AE</b>', ' style="width:34%"')}${c('B', '22/08/2014')}${c('I', '10/01/2020')}</tr>
      <tr>${c('C.1', 'MULLER STÉPHANE', ' colspan="3"')}</tr>
      <tr>${c('D.1', 'BMW')}${c('D.3', '320D')}${c('J.1', 'VP')}</tr>
      <tr>${c('E', 'WBA8E9C50GK123456', ' colspan="2"')}${c('P.3', 'GO')}</tr>
      <tr>${c('Z.1', 'VÉHICULE IMPORTÉ D\'ALLEMAGNE - IMMATRICULATION ÉTRANGÈRE PRÉCÉDENTE DU 22/08/2014', ' colspan="3"')}</tr></table>`),
  },
  {
    // Certificat de situation administrative (non-gage) : plaque, VIN et dates, mais pas une carte grise.
    id: 'cg-situation-administrative', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b>RÉPUBLIQUE FRANÇAISE</b> - SPÉCIMEN FICTIF</p>
      <h2 class="c">CERTIFICAT DE SITUATION ADMINISTRATIVE DÉTAILLÉ</h2>
      <p>Établi le 03/11/2026 à 14 h 22</p>
      <table><tr><td>Numéro d'immatriculation</td><td>GK-127-SN</td></tr><tr><td>Date de première immatriculation</td><td>05/03/2019</td></tr>
      <tr><td>Date du certificat d'immatriculation</td><td>11/07/2024</td></tr><tr><td>Numéro VIN</td><td>VF3MCYHZRKS123456</td></tr></table>
      <p><b>Situation :</b> aucun gage, aucune opposition, véhicule non déclaré volé.</p>
      <p class="petit">Ce certificat ne vaut pas certificat d'immatriculation.</p>`),
  },
  {
    // Accusé d'enregistrement d'un changement de titulaire : le futur certificat est annoncé, ce n'en est pas un.
    id: 'cg-accuse-enregistrement', type: 'inconnu', attendu: {},
    html: page('', `
      <p><b>RÉPUBLIQUE FRANÇAISE</b> - SPÉCIMEN FICTIF</p>
      <h2 class="c">ACCUSÉ D'ENREGISTREMENT DE LA DEMANDE DE CHANGEMENT DE TITULAIRE</h2>
      <p>Demande n° 2026-11-0048812 enregistrée le 04/11/2026.</p>
      <table><tr><td>Immatriculation</td><td>DJ-905-MK</td></tr><tr><td>Nouveau titulaire</td><td>GARNIER PAUL</td></tr></table>
      <p>Votre certificat d'immatriculation vous sera adressé par courrier. En attendant, ce document et le certificat provisoire vous permettent de circuler un mois.</p>`),
  },
];

export function corpusCartes() { return DOCS; }
