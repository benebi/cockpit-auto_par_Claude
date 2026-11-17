// Papiers étrangers ou rares : certificat belge (plaque belge, jamais prise pour une plaque française), factures belge et
// d'un dépanneur d'autoroute, facture allemande et permis de circulation suisse (non reconnus), facture à plaque FNI.
// Garages, personnes et plaques inventés ; totaux recalculés à la main.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 5px 8px; vertical-align: top; text-align: left; }
  .b td, .b th { border: 1px solid #666; } .d { text-align: right !important; } .c { text-align: center; } .g { font-weight: bold; }
  .p { font-size: 14px; } .t { font-size: 11px; color: #333; margin-right: 8px; } .tot { width: 45%; margin-left: 55%; margin-top: 14px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Certificat belge bilingue : codes européens (A, B, E…), plaque au format belge, qui n'est pas une plaque française.
    id: 'et-certificat-belge', type: 'carte_grise',
    attendu: { vin: 'WBA8E9C50GK123459', date: '2016-09-02' },
    html: page('', `
      <div class="c"><b>ROYAUME DE BELGIQUE - KONINKRIJK BELGIË</b><br><b style="font-size:22px">CERTIFICAT D'IMMATRICULATION - INSCHRIJVINGSBEWIJS</b><br><span class="p">spécimen fictif</span></div>
      <table class="b" style="margin-top:14px"><tr><td><span class="t">A</span><b>1-KBW-482</b></td><td><span class="t">B</span>02/09/2016</td><td><span class="t">I</span>17/01/2023</td></tr>
      <tr><td colspan="3"><span class="t">C.1.1</span>JANSSENS &nbsp;<span class="t">C.1.2</span>PIETER &nbsp;<span class="t">C.1.3</span>RUE DE LA STATION 12, 1300 WAVRE</td></tr>
      <tr><td><span class="t">D.1</span>BMW</td><td><span class="t">D.3</span>318D</td><td><span class="t">E</span>WBA8E9C50GK123459</td></tr>
      <tr><td><span class="t">P.1</span>1995</td><td><span class="t">P.3</span>DIESEL</td><td><span class="t">V.9</span>EURO 6</td></tr></table>`),
  },
  {
    // Facture belge : TVA 21 %, plaque belge (non comptée), kilométrage.
    id: 'et-facture-belge', type: 'facture',
    attendu: { date: '2026-03-21', montant: 31702, km: 112480, operations: 'filtre_huile+vidange' },
    html: page('', `
      <table><tr><td><b style="font-size:24px">GARAGE DU BRABANT WALLON SRL</b><br>Chaussée de Bruxelles 210 - 1300 WAVRE<br><span class="p">TVA BE 0000.000.130</span></td>
      <td class="d"><b style="font-size:22px">FACTURE</b><br>N° 26/0388<br>Date : 21/03/2026</td></tr></table>
      <p>Client : JANSSENS PIETER - Véhicule BMW 318D - plaque 1-KBW-482 - kilométrage 112 480 km</p>
      <table class="b"><tr><th>Description</th><th class="d">Montant HTVA</th></tr>
      <tr><td>Vidange huile moteur 5W30 (5,2 L)</td><td class="d">82,00</td></tr><tr><td>Filtre à huile</td><td class="d">19,00</td></tr>
      <tr><td>Main-d'œuvre entretien 1,5 h</td><td class="d">111,00</td></tr><tr><td>Recyclage huile usagée</td><td class="d">50,00</td></tr></table>
      <table class="tot"><tr><td>Total HTVA</td><td class="d">262,00</td></tr><tr><td>TVA 21 %</td><td class="d">55,02</td></tr><tr><td class="g">Total TVAC</td><td class="d g">317,02 €</td></tr></table>`),
  },
  {
    // Dépannage sur autoroute : facture de service, aucune opération d'entretien.
    id: 'et-depannage-autoroute', type: 'facture',
    attendu: { plaque: 'FE-918-MW', date: '2026-08-02', montant: 32040, operations: '' },
    html: page('', `
      <p><b style="font-size:24px">DÉPANNAGE AUTOROUTIER DU MORVAN</b><br>Agréé autoroute A6 - 89200 AVALLON - 24 h/24</p>
      <h3>Facture n° DAM-2608-114 du 02/08/2026</h3>
      <p>Intervention sur A6, PK 214, sens Paris-Lyon, à 16 h 40. Véhicule RENAULT ESPACE immatriculé FE-918-MW.</p>
      <table class="b"><tr><td>Forfait dépannage-remorquage autoroute (tarif réglementé)</td><td class="d">185,00</td></tr>
      <tr><td>Majoration dimanche et jour férié (50 %)</td><td class="d">82,00</td></tr></table>
      <table class="tot"><tr><td>Total HT</td><td class="d">267,00</td></tr><tr><td>TVA 20 %</td><td class="d">53,40</td></tr><tr><td class="g">Total TTC</td><td class="d g">320,40 €</td></tr></table>
      <p class="p">Véhicule déposé au garage partenaire le plus proche. Diagnostic et réparation non compris.</p>`),
  },
  {
    // Facture allemande : lue en mots français depuis le 17/11 (frontaliers), tout seulement proposé.
    id: 'et-rechnung', type: 'facture',
    attendu: { date: '2026-05-14', montant: 12555, km: 64210, operations: 'filtre_huile+vidange' },
    html: page('', `
      <p><b style="font-size:24px">AUTOHAUS AM RHEIN GMBH</b><br>Rheinstraße 5 - 79539 LÖRRACH</p>
      <h2>RECHNUNG Nr. 2026-04417</h2>
      <p>Datum: 14.05.2026 - Kennzeichen: LÖ-AR 228 - Kilometerstand: 64 210</p>
      <table class="b"><tr><td>Ölwechsel inkl. Motoröl 5W-30</td><td class="d">89,00</td></tr><tr><td>Ölfilter</td><td class="d">16,50</td></tr>
      <tr><td>Nettobetrag</td><td class="d">105,50</td></tr><tr><td>MwSt. 19 %</td><td class="d">20,05</td></tr><tr><td class="g">Gesamtbetrag</td><td class="d g">125,55 EUR</td></tr></table>`),
  },
  {
    // Permis de circulation suisse : pas un certificat français (pas de codes de champs). Non reconnu.
    id: 'et-permis-suisse', type: 'inconnu',
    attendu: {},
    html: page('', `
      <div class="c"><b>CONFÉDÉRATION SUISSE</b><br><b style="font-size:22px">PERMIS DE CIRCULATION</b><br><span class="p">spécimen fictif</span></div>
      <table class="b" style="margin-top:14px"><tr><td>Plaques de contrôle</td><td>GE 412 088</td></tr><tr><td>Détenteur</td><td>MULLER ANNE, Rue du Rhône 8, 1204 Genève</td></tr>
      <tr><td>Marque et type</td><td>TOYOTA RAV4</td></tr><tr><td>Numéro de châssis</td><td>JTMW43FV40D123456</td></tr>
      <tr><td>1re mise en circulation</td><td>05.04.2021</td></tr><tr><td>Lieu et date</td><td>Genève, 12.06.2024</td></tr></table>`),
  },
  {
    // Facture française d'un véhicule de collection en plaque FNI, après son libellé.
    id: 'et-facture-fni', type: 'facture',
    attendu: { plaque: '782 KZ 75', date: '2025-10-04', montant: 14880, km: 98300, operations: 'filtre_huile+vidange' },
    html: page('body{font-family:"DejaVu Serif",serif}', `
      <p><b style="font-size:24px">ATELIER DES ANCIENNES</b><br>14 rue des Artisans - 78000 VERSAILLES</p>
      <h3>FACTURE N° AA-2510-021</h3>
      <table class="b"><tr><td>Date</td><td>04/10/2025</td></tr><tr><td>Véhicule</td><td>PEUGEOT 504 COUPÉ</td></tr>
      <tr><td>Immatriculation</td><td>782 KZ 75</td></tr><tr><td>Kilométrage</td><td>98 300 km</td></tr></table>
      <table class="b" style="margin-top:12px"><tr><td>Vidange huile 20W50 minérale (4 L)</td><td class="d">48,00</td></tr><tr><td>Filtre à huile</td><td class="d">16,00</td></tr>
      <tr><td>Main-d'œuvre 1 h</td><td class="d">60,00</td></tr></table>
      <table class="tot"><tr><td>Total HT</td><td class="d">124,00</td></tr><tr><td>TVA 20 %</td><td class="d">24,80</td></tr><tr><td class="g">Total TTC</td><td class="d g">148,80 €</td></tr></table>`),
  },
];

export function corpusEtrangers() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, html: d.html }));
}
