// Papiers du véhicule composés à la main sur d'autres présentations que corpus-reel.mjs : attestations d'assurance d'autres
// assureurs (provisoire, flotte, deux-roues), cartes grises (deux colonnes, barrée « vendu »), et des papiers voisins qui ne
// sont ni l'un ni l'autre (certificat de cession, avis d'échéance, résiliation). Assureurs, personnes et plaques inventés.

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; font-size: 17px; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; }
  table { border-collapse: collapse; width: 100%; } td { padding: 5px 8px; vertical-align: top; }
  .b td { border: 1px solid #555; } .t { font-size: 11px; color: #333; margin-right: 8px; }
  .c { text-align: center; } .d { text-align: right; } .g { font-weight: bold; } .p { font-size: 14px; }
`;
const page = (css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${base}${css}</style></head><body><div class="page">${corps}</div></body></html>`;

const DOCS = [
  {
    // Attestation provisoire (un mois), sans « mémo » : période en toutes lettres « valable du … au … ».
    id: 'pap-assurance-provisoire', type: 'attestation_assurance',
    attendu: { plaque: 'GH-207-KL', date: '2026-02-03' },
    html: page('', `
      <p><b style="font-size:26px;color:#0b3d91">ASSURANCES DU BEFFROI</b><br><span class="p">Entreprise régie par le Code des assurances - 59000 LILLE - SIREN 000 000 591</span></p>
      <h2 class="c">ATTESTATION PROVISOIRE D'ASSURANCE</h2>
      <p>Nous soussignés, Assurances du Beffroi, attestons que le véhicule désigné ci-dessous est garanti en responsabilité civile (article L. 211-1 du Code des assurances).</p>
      <table class="b"><tr><td>Souscripteur</td><td>Mme LEFEBVRE CAMILLE</td></tr><tr><td>Véhicule</td><td>RENAULT CLIO V - immatriculation <b>GH-207-KL</b></td></tr>
      <tr><td>Contrat</td><td>AU-26-0047312</td></tr><tr><td>Validité</td><td>Valable du 03/02/2026 au 02/03/2026 inclus</td></tr></table>
      <p>Cette attestation provisoire sera remplacée par le mémo véhicule assuré à réception du premier règlement.</p>
      <p class="d">Fait à Lille, le 03/02/2026</p>`),
  },
  {
    // Deux-roues : « scooter », mémo en colonnes, date d'effet et d'échéance séparées.
    id: 'pap-assurance-scooter', type: 'attestation_assurance',
    attendu: { plaque: 'FZ-338-RD', date: '2025-09-15' },
    html: page('body{font-family:"Liberation Sans",sans-serif}', `
      <table><tr><td><b style="font-size:24px">MOTARDS ASSURÉS DU SUD-OUEST</b><br><span class="p">33000 BORDEAUX - courtier ORIAS 00 000 333</span></td><td class="d"><b style="font-size:20px">MÉMO VÉHICULE ASSURÉ</b><br>Deux-roues motorisé</td></tr></table>
      <table class="b" style="margin-top:16px"><tr><td><span class="t">Assuré</span>M. DUBOS JULIEN</td><td><span class="t">N° de contrat</span>2RM-0912-55841</td></tr>
      <tr><td><span class="t">Véhicule</span>YAMAHA XMAX 125 (scooter)</td><td><span class="t">Immatriculation</span><b>FZ-338-RD</b></td></tr>
      <tr><td><span class="t">Date d'effet</span>15/09/2025</td><td><span class="t">Date d'échéance</span>14/09/2026</td></tr></table>
      <p class="p">Garanties : responsabilité civile, protection du conducteur, vol et incendie. Équipement du pilote couvert jusqu'à 1 500 €.</p>`),
  },
  {
    // Flotte d'entreprise : plusieurs véhicules listés, une seule période. La plaque n'est pas affirmée (lequel ?).
    id: 'pap-assurance-flotte', type: 'attestation_assurance',
    attendu: { date: '2026-01-01' },
    html: page('', `
      <p><b style="font-size:24px">CAISSE MUTUELLE DES ARTISANS</b> - 69003 LYON</p>
      <h2>Attestation d'assurance - contrat flotte</h2>
      <p>Entreprise assurée : SARL BÂTI-RHÔNE, 14 rue Garibaldi, 69006 LYON. Contrat flotte n° FL-2026-00813.</p>
      <p>Période de garantie : du 01/01/2026 au 31/12/2026.</p>
      <table class="b"><tr><td class="g">Immatriculation</td><td class="g">Véhicule</td><td class="g">Usage</td></tr>
      <tr><td>EK-410-VB</td><td>RENAULT TRAFIC</td><td>Professionnel</td></tr>
      <tr><td>FP-922-CN</td><td>CITROEN BERLINGO</td><td>Professionnel</td></tr>
      <tr><td>GD-057-HT</td><td>PEUGEOT PARTNER</td><td>Professionnel</td></tr></table>`),
    // plaque non comptée : trois véhicules, aucun n'est « le » véhicule du document.
  },
  {
    // Carte grise en deux colonnes, codes de champs à gauche des valeurs, date B sur deux chiffres d'année absente.
    id: 'pap-carte-grise-colonnes', type: 'carte_grise',
    attendu: { plaque: 'EB-913-PZ', vin: 'VF1RJA00X61234578', date: '2016-06-21' },
    html: page('body{font-family:"Liberation Sans",sans-serif;font-size:16px}', `
      <table><tr><td><b>RÉPUBLIQUE FRANÇAISE</b><br><span class="p">SPÉCIMEN FICTIF</span></td><td class="d"><b style="font-size:22px">CERTIFICAT D'IMMATRICULATION</b></td></tr></table>
      <table style="margin-top:12px"><tr><td style="width:50%">
        <b>A</b> &nbsp;EB-913-PZ<br><b>B</b> &nbsp;21/06/2016<br><b>C.1</b> &nbsp;ROUX ALEXANDRE<br><b>C.3</b> &nbsp;5 IMPASSE DES LILAS 44300 NANTES<br><b>D.1</b> &nbsp;RENAULT<br><b>D.2</b> &nbsp;RJA0X6<br><b>D.3</b> &nbsp;CAPTUR<br><b>E</b> &nbsp;VF1RJA00X61234578</td>
      <td><b>F.2</b> &nbsp;1652<br><b>G</b> &nbsp;1251<br><b>I</b> &nbsp;12/09/2019<br><b>J</b> &nbsp;M1<br><b>J.1</b> &nbsp;VP<br><b>P.1</b> &nbsp;1461<br><b>P.3</b> &nbsp;GO<br><b>P.6</b> &nbsp;5<br><b>V.9</b> &nbsp;715/2007*136/2014W<br><b>X.1</b> &nbsp;—</td></tr></table>`),
  },
  {
    // Carte barrée et annotée « Vendu le … à … H … » : la plaque reste la même, la date B aussi.
    id: 'pap-carte-grise-barree', type: 'carte_grise',
    attendu: { plaque: 'DX-604-GA', vin: 'WVWZZZAUZFW123456', date: '2015-03-11' },
    html: page('body{font-size:16px}', `
      <div class="c"><b style="font-size:22px">CERTIFICAT D'IMMATRICULATION</b><br><span class="p">spécimen fictif</span></div>
      <table class="b" style="margin-top:12px"><tr><td><span class="t">A</span><b>DX-604-GA</b></td><td><span class="t">B</span>11/03/2015</td><td><span class="t">I</span>02/07/2020</td></tr>
      <tr><td colspan="3"><span class="t">C.1</span>GARNIER THOMAS</td></tr>
      <tr><td><span class="t">D.1</span>VOLKSWAGEN</td><td><span class="t">D.3</span>GOLF</td><td><span class="t">E</span>WVWZZZAUZFW123456</td></tr>
      <tr><td><span class="t">P.3</span>ES</td><td><span class="t">P.6</span>6</td><td><span class="t">V.9</span>EURO 6B</td></tr></table>
      <p style="font-size:30px;font-family:'DejaVu Serif',serif;transform:rotate(-8deg);margin-top:40px;color:#14306b">Vendu le 18/10/2026 à 14 H 30<br>signature : T. Garnier</p>`),
  },
  {
    // Certificat de cession (cerfa 15776) : cite plaque, VIN et dates, mais ce n'est pas une carte grise.
    id: 'pap-cession', type: 'inconnu',
    attendu: {},
    html: page('', `
      <div class="c"><b style="font-size:22px">DÉCLARATION DE CESSION D'UN VÉHICULE</b><br>cerfa n° 15776 (spécimen fictif)</div>
      <table class="b" style="margin-top:14px"><tr><td>Numéro d'immatriculation</td><td>DX-604-GA</td></tr><tr><td>Date de première immatriculation</td><td>11/03/2015</td></tr>
      <tr><td>Numéro d'identification du véhicule</td><td>WVWZZZAUZFW123456</td></tr><tr><td>Marque / Dénomination commerciale</td><td>VOLKSWAGEN GOLF</td></tr>
      <tr><td>Kilométrage inscrit au compteur</td><td>142 300 km</td></tr></table>
      <p><b>L'ancien propriétaire</b> : M. GARNIER THOMAS, cède le véhicule le 18/10/2026 à 14 h 30.<br><b>Le nouveau propriétaire</b> : Mme BLANC SOPHIE, 3 rue Neuve, 35000 RENNES.</p>
      <p class="p">Certificat d'immatriculation remis barré, avec la mention « vendu le » ou « cédé le » et l'heure de la cession.</p>`),
  },
  {
    // Avis d'échéance : la nouvelle cotisation et la période à venir, pas une preuve d'assurance. Non reconnu.
    id: 'pap-avis-echeance', type: 'inconnu',
    attendu: {},
    html: page('', `
      <p><b style="font-size:24px">ASSURANCES DU BEFFROI</b></p>
      <p style="margin-left:55%">Mme LEFEBVRE CAMILLE<br>9 rue Solférino<br>59000 LILLE</p>
      <h2>AVIS D'ÉCHÉANCE</h2>
      <p>Contrat automobile AU-26-0047312 - véhicule GH-207-KL. Échéance principale du 03/02/2027.</p>
      <table class="b"><tr><td>Cotisation annuelle TTC</td><td class="d">684,20 €</td></tr><tr><td>Dont taxes</td><td class="d">173,10 €</td></tr><tr><td>Prélèvement le</td><td class="d">05/02/2027</td></tr></table>
      <p class="p">Votre attestation (mémo véhicule assuré) pour la nouvelle période vous sera adressée après paiement.</p>`),
  },
  {
    // Courrier de résiliation : la garantie s'arrête, ce n'est pas une attestation. Non reconnu.
    id: 'pap-resiliation', type: 'inconnu',
    attendu: {},
    html: page('', `
      <p><b style="font-size:24px">MOTARDS ASSURÉS DU SUD-OUEST</b></p>
      <p style="margin-left:55%">M. DUBOS JULIEN<br>12 cours Victor-Hugo<br>33000 BORDEAUX</p>
      <p>Bordeaux, le 20/08/2026</p>
      <p><b>Objet : confirmation de résiliation</b></p>
      <p>Nous accusons réception de votre demande. Le contrat 2RM-0912-55841 garantissant le véhicule FZ-338-RD est résilié à compter du 14/09/2026 à 24 h. Aucune attestation ne pourra être délivrée au-delà de cette date.</p>`),
  },
];

export function corpusPapiers() {
  return DOCS.map((d) => ({ id: d.id, type: d.type, attendu: d.attendu, html: d.html }));
}
