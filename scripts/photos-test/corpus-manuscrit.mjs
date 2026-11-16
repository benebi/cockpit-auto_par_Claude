// Papiers remplis à la main (artisan, mécanicien à domicile, bon d'atelier) : imprimé de base, écriture manuscrite par-dessus.
// Les polices manuscrites (licence OFL, paquets @fontsource) ne sont pas dans le dépôt : POLICES=<dossier> doit contenir
// caveat-latin-400-normal.woff2, kalam-latin-400-normal.woff2, patrick-hand-latin-400-normal.woff2, indie-flower-latin-400-normal.woff2
// (npm pack @fontsource/caveat … puis extraire). Usage : POLICES=… node rendre-corpus-manuscrit.mjs <sortie>
// Toutes les enseignes, personnes, plaques et numéros sont inventés.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

function police(nom) {
  const dossier = process.env.POLICES ?? '/tmp/polices';
  const trouve = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? trouve(path.join(d, e.name)) : e.name === `${nom}-latin-400-normal.woff2` ? [path.join(d, e.name)] : []));
  const f = trouve(dossier)[0];
  if (!f) throw new Error(`police ${nom} introuvable dans ${dossier}`);
  return `@font-face{font-family:'${nom}';src:url(data:font/woff2;base64,${readFileSync(f).toString('base64')}) format('woff2')}`;
}

const base = `
  body { margin: 0; background: #fff; color: #111; font-family: 'DejaVu Sans', sans-serif; }
  .page { width: 1240px; min-height: 1754px; box-sizing: border-box; padding: 70px 80px; position: relative; }
  table { border-collapse: collapse; width: 100%; }
  .d { text-align: right; } .c { text-align: center; }
  .m { color: #1a3a8f; display: inline-block; }
  .ligne { border-bottom: 1px solid #9aa; height: 46px; }
`;
const page = (main, css, corps) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${police(main)}${base}.m{font-family:'${main}';font-size:34px}${css}</style></head><body><div class="page">${corps}</div></body></html>`;
/** Écriture penchée et irrégulière, ligne par ligne. */
const ecrit = (t, r = 0, dx = 0) => `<span class="m" style="transform:rotate(${r}deg) translateX(${dx}px)">${t}</span>`;

export function corpusManuscrit() {
  return [
    {
      // Facture de mécanicien indépendant : imprimé vierge, tout le reste écrit au stylo.
      id: 'manu-facture-vidange', type: 'facture',
      attendu: { plaque: 'FD-318-KR', date: '2026-03-12', montant: 13250, km: 154320, operations: 'filtre_huile+vidange' },
      html: page('caveat', '', `
        <div style="font-size:30px;font-weight:bold">GARAGE DU CHÂTEAU</div><div>Mécanique toutes marques - 12 rue du Lavoir - 71100 CHALON-SUR-SAÔNE<br>SIRET 000 000 711 00010</div>
        <div style="margin-top:40px;font-size:28px;font-weight:bold">FACTURE N° ${ecrit('2026-041', -1)}</div>
        <p>Date : ${ecrit('le 12/03/2026', -1.5)}</p>
        <p>Véhicule : ${ecrit('Clio IV', 1)} &nbsp; Immatriculation : ${ecrit('FD-318-KR', -0.5)} &nbsp; Kilométrage : ${ecrit('154 320 km', 1)}</p>
        <table style="margin-top:30px"><tr><th style="text-align:left;border-bottom:2px solid #000">Désignation</th><th class="d" style="border-bottom:2px solid #000">Montant</th></tr>
        <tr class="ligne"><td>${ecrit('Vidange huile 5W30 (4,5 L)', -1)}</td><td class="d">${ecrit('58,00', 1)}</td></tr>
        <tr class="ligne"><td>${ecrit('Filtre à huile', 0.5)}</td><td class="d">${ecrit('12,50', -1)}</td></tr>
        <tr class="ligne"><td>${ecrit("Main d'œuvre 1 h", -0.5)}</td><td class="d">${ecrit('62,00', 0.5)}</td></tr>
        <tr class="ligne"><td></td><td></td></tr></table>
        <p class="d" style="margin-top:30px;font-size:24px">Total TTC : ${ecrit('132,50 €', -2)}</p>
        <p style="font-size:15px">TVA non applicable, art. 293 B du CGI.</p>`),
    },
    {
      // Bon d'intervention d'un mécanicien à domicile, entièrement manuscrit sur papier à lignes.
      id: 'manu-domicile-plaquettes', type: 'facture',
      attendu: { plaque: 'EJ-552-TN', date: '2025-11-08', montant: 9500, km: 87410, operations: 'plaquettes' },
      html: page('kalam', `.page{background:repeating-linear-gradient(#fff 0 58px,#c8d3e6 58px 60px)} .m{font-size:32px;line-height:60px}`, `
        <div>${ecrit('FACTURE - Romain Petit, mécanicien à domicile', -1)}</div>
        <div>${ecrit('SIRET 000 000 385 00012 - 06 00 00 38 50', 0.5)}</div>
        <div>${ecrit('Date : 08/11/2025', -0.5)}</div>
        <div>${ecrit('Client : Mme Garnier - Peugeot 308 EJ-552-TN', 1)}</div>
        <div>${ecrit('Compteur : 87 410 km', -1)}</div>
        <div>${ecrit('Remplacement plaquettes avant (pièces fournies) ...... 95,00', 0.5)}</div>
        <div>${ecrit('Contrôle niveaux offert', -0.5)}</div>
        <div>${ecrit('Total à payer : 95,00 €', -1)}</div>
        <div>${ecrit('Payé en espèces', 1)}</div>`),
    },
    {
      // Facture imprimée par le garage, kilométrage et date ajoutés au stylo dans les cases restées vides.
      id: 'manu-cases-pneus', type: 'facture',
      attendu: { plaque: 'GB-470-LS', date: '2026-01-27', montant: 31600, km: 61225, operations: 'pneus' },
      html: page('patrick-hand', `td{border:1px solid #000;padding:8px 10px}`, `
        <table><tr><td style="border:0;font-size:30px;font-weight:bold">PNEUS EXPRESS 33</td><td style="border:0" class="d">FACTURE N° PE-26-0193</td></tr></table>
        <p>Avenue de la Libération - 33700 MÉRIGNAC - SIRET 000 000 337 00021</p>
        <table style="margin-top:20px"><tr><td>Date</td><td>${ecrit('27/01/2026', -1)}</td><td>Immatriculation</td><td>GB-470-LS</td></tr>
        <tr><td>Kilométrage</td><td>${ecrit('61 225', 1)}</td><td>Véhicule</td><td>TOYOTA YARIS</td></tr></table>
        <table style="margin-top:30px"><tr><td>4 pneus 185/65 R15 88H été</td><td class="d">276,00</td></tr>
        <tr><td>Montage, équilibrage, valves</td><td class="d">40,00</td></tr>
        <tr><td><b>Total TTC</b></td><td class="d"><b>316,00 €</b></td></tr></table>
        <p style="margin-top:40px">Pression conseillée : ${ecrit('2,3 bars AV / 2,1 AR', -1)}</p>`),
    },
    {
      // Ticket d'atelier rempli à la main, total entouré, sans aucune ligne imprimée pour le kilométrage.
      id: 'manu-ticket-batterie', type: 'facture', // Le banc ne suit pas la batterie (hors des familles d'entretien).
      attendu: { plaque: 'DN-207-HC', date: '2025-12-19', montant: 14900, km: 203150 },
      html: page('indie-flower', `.page{width:820px;padding:50px} .m{font-size:30px}`, `
        <div class="c" style="font-size:26px;font-weight:bold">AUTO DÉPANNAGE 24</div><div class="c">Route de Bergerac - 24100 CREYSSE</div>
        <div class="c" style="margin:20px 0;font-size:24px">FACTURE</div>
        <div>${ecrit('19/12/2025', -2)}</div>
        <div>${ecrit('Kangoo DN-207-HC', 1)} &nbsp; ${ecrit('203150 km', -1)}</div>
        <div style="margin-top:20px">${ecrit('Batterie 70 Ah posée', 0)}</div>
        <div>${ecrit('+ recyclage ancienne', 1)}</div>
        <div style="margin-top:20px;border:3px solid #1a3a8f;border-radius:50%;padding:10px 30px;display:inline-block">${ecrit('Total 149 €', -3)}</div>
        <div style="margin-top:30px;font-size:14px">Merci de votre confiance</div>`),
    },
    {
      // Devis écrit à la main : rien n'est fait, la date n'est pas celle d'une intervention.
      id: 'manu-devis-distribution', type: 'devis',
      attendu: { plaque: 'CY-614-PA', date: '2026-02-20', montant: 68000 },
      html: page('caveat', '', `
        <div style="font-size:30px;font-weight:bold">MÉCA SERVICES</div><div>Zone artisanale - 59400 CAMBRAI</div>
        <div style="margin-top:40px;font-size:30px;font-weight:bold">DEVIS</div>
        <p>${ecrit('Le 20/02/2026', -1)}</p>
        <p>${ecrit('Golf VII 1.6 TDI - CY-614-PA - 178 900 km', 0.5)}</p>
        <p>${ecrit('Kit distribution + pompe à eau : 520,00', -0.5)}</p>
        <p>${ecrit("Main d'œuvre 2,5 h : 160,00", 1)}</p>
        <p>${ecrit('Total TTC : 680,00 €', -1.5)}</p>
        <p>Devis valable 1 mois. Bon pour accord : ............</p>`),
    },
    {
      // Facture avec une rature : le premier kilométrage écrit est barré, le bon est à côté.
      id: 'manu-rature-km', type: 'facture',
      attendu: { plaque: 'FS-903-BE', date: '2026-04-02', montant: 18900, km: 112480, operations: 'filtre_air+filtre_huile+vidange' },
      html: page('kalam', '', `
        <div style="font-size:30px;font-weight:bold">GARAGE MARTIN</div><div>3 place de l'Église - 35500 VITRÉ - SIRET 000 000 355 00018</div>
        <div style="margin-top:40px;font-size:28px;font-weight:bold">FACTURE ${ecrit('n° 318', 0)}</div>
        <p>Date : ${ecrit('02/04/2026', -1)}</p>
        <p>Immat. : ${ecrit('FS-903-BE', 1)} &nbsp; Km : ${ecrit('<s>112 840</s>', -1)} ${ecrit('112 480', 1)}</p>
        <table style="margin-top:20px"><tr class="ligne"><td>${ecrit('Révision : vidange, filtre huile, filtre à air', -0.5)}</td><td class="d">${ecrit('189,00', 1)}</td></tr></table>
        <p class="d">Net à payer : ${ecrit('189,00 €', -1)}</p>`),
    },
    {
      // Note de passage rapide : liquide de frein purgé, montant écrit en lettres et en chiffres.
      id: 'manu-liquide-frein', type: 'facture',
      attendu: { plaque: 'GK-128-ZT', date: '2025-10-15', montant: 6500, km: 33870, operations: 'liquide_frein' },
      html: page('patrick-hand', '', `
        <div style="font-size:30px;font-weight:bold">ATELIER DES DEUX ROUTES</div><div>RN 7 - 26200 MONTÉLIMAR</div>
        <div style="margin-top:40px;font-size:28px;font-weight:bold">FACTURE</div>
        <p>${ecrit('15/10/2025 - Ford Fiesta GK-128-ZT - 33 870 km', -1)}</p>
        <p>${ecrit('Purge et remplacement liquide de frein DOT 4', 0.5)}</p>
        <p>${ecrit('Total : 65,00 € (soixante-cinq euros)', -0.5)}</p>`),
    },
    {
      // Carnet de bord personnel : ce n'est pas un document de garage, il doit rester « non reconnu ».
      id: 'manu-carnet-perso', type: 'inconnu',
      attendu: { plaque: 'FD-318-KR' },
      html: page('indie-flower', `.m{font-size:30px;line-height:56px}`, `
        <div>${ecrit('Mon carnet - Clio FD-318-KR', -1)}</div>
        <div>${ecrit('12/03 : vidange chez le garage du Château', 0.5)}</div>
        <div>${ecrit('penser aux plaquettes vers 160 000', -0.5)}</div>
        <div>${ecrit('pneus hiver dans le garage', 1)}</div>`),
    },
  ];
}
