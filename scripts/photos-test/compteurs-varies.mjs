// Tableaux de bord jamais vus par les bancs précédents : node compteurs-varies.mjs <sortie> [n par modèle] [graine]
// Pièges visés : autonomie plus grosse que le total, « Entretien dans 2 400 km » au centre, journaliers A et B à cinq chiffres,
// compteur en miles avec virgule des milliers, libellés anglais et allemands, menu d'infodivertissement (« Kilométrage total »),
// alerte qui recouvre l'écran, voiture neuve (total à deux chiffres), rouleaux « MILES », écran hybride (autonomie électrique).
// Vérité : { km, unite } ; km null quand le total n'est pas à l'écran.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/compteurs-varies';
const n = Number(process.argv[3] ?? 3);
let graine = Number(process.argv[4] ?? 31);
const hasard = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
const entre = (a, b) => Math.floor(a + hasard() * (b - a + 1));
const espace = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const heure = () => `${entre(6, 22)}:${String(entre(0, 59)).padStart(2, '0')}`;

const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
/** Sept segments, segments éteints dessinés en sombre (on les voit sur un vrai afficheur), chiffres légèrement penchés. */
function segments(texte, x, y, h, allume, eteint) {
  const l = h * 0.55, e = h * 0.11;
  let s = `<g transform="skewX(-6)">`, cx = x;
  for (const c of texte) {
    if (c === ' ') { cx += l * 0.5; continue; }
    if (c === '.') { s += `<rect x="${cx}" y="${y + h - e}" width="${e}" height="${e}" fill="${allume}"/>`; cx += e * 2.5; continue; }
    const on = SEG[c] ?? '';
    const r = (k, rx, ry, w, hh) => `<rect x="${cx + rx}" y="${y + ry}" width="${w}" height="${hh}" rx="${e / 3}" fill="${on.includes(k) ? allume : eteint}"/>`;
    s += r('a', e, 0, l - 2 * e, e) + r('g', e, h / 2 - e / 2, l - 2 * e, e) + r('d', e, h - e, l - 2 * e, e);
    s += r('f', 0, e, e, h / 2 - 1.5 * e) + r('b', l - e, e, e, h / 2 - 1.5 * e) + r('e', 0, h / 2 + e / 2, e, h / 2 - 1.5 * e) + r('c', l - e, h / 2 + e / 2, e, h / 2 - 1.5 * e);
    cx += l + h * 0.18;
  }
  return `${s}</g>`;
}

/** Matrice de points 5 × 7. */
const POINTS = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'], ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
function matrice(texte, x, y, p, allume, eteint) {
  let s = '';
  [...texte].forEach((c, k) => (POINTS[c] ?? POINTS[' ']).forEach((ligne, j) => [...ligne].forEach((b, i) => {
    s += `<circle cx="${x + (k * 6 + i) * p}" cy="${y + j * p}" r="${p * 0.38}" fill="${b === '1' ? allume : eteint}"/>`;
  })));
  return s;
}

/** Rouleaux mécaniques ; le dernier peut être à mi-course (moitié basse du chiffre courant, moitié haute du suivant). */
function rouleaux(chiffres, x, y, w, { rouge = -1, course = 0 } = {}) {
  const h = w * 1.45;
  return [...chiffres].map((c, i) => {
    const cx = x + i * w;
    const fond = i === rouge ? '#a61b1b' : '#101010';
    const fin = i === chiffres.length - 1 && course > 0;
    const suivant = String((Number(c) + 1) % 10);
    const decal = fin ? course * h : 0;
    return `<clipPath id="r${x}${i}"><rect x="${cx}" y="${y}" width="${w - 5}" height="${h}"/></clipPath>
      <rect x="${cx}" y="${y}" width="${w - 5}" height="${h}" fill="${fond}"/>
      <g clip-path="url(#r${x}${i})"><text x="${cx + (w - 5) / 2}" y="${y + h * 0.78 - decal}" font-size="${w * 1.02}" fill="#eeeeee" text-anchor="middle" font-family="DejaVu Sans Mono">${c}</text>
      ${fin ? `<text x="${cx + (w - 5) / 2}" y="${y + h * 0.78 + h - decal}" font-size="${w * 1.02}" fill="#eeeeee" text-anchor="middle" font-family="DejaVu Sans Mono">${suivant}</text>` : ''}</g>
      <rect x="${cx}" y="${y}" width="${w - 5}" height="${h * 0.22}" fill="url(#ombreRouleau)"/><rect x="${cx}" y="${y + h * 0.78}" width="${w - 5}" height="${h * 0.22}" fill="url(#ombreRouleauBas)"/>`;
  }).join('');
}

const DEFS = `<defs>
  <linearGradient id="ombreRouleau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.85"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="ombreRouleauBas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.85"/></linearGradient>
  <radialGradient id="verre" cx="0.3" cy="0.2" r="0.9"><stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.03"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>
  <linearGradient id="ecran" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2735"/><stop offset="1" stop-color="#090a0f"/></linearGradient>
</defs>`;
const svg = (l, h, fond, corps) => `<!doctype html><html><body style="margin:0;background:${fond}"><svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" style="display:block">${DEFS}${corps}<rect width="${l}" height="${h}" fill="url(#verre)"/></svg></body></html>`;

/** Cadran avec graduations et aiguille ; `aiguille` en degrés (0 = à gauche en bas). */
function cadran(x, y, r, max, pas, unite, aiguille) {
  let s = `<circle cx="${x}" cy="${y}" r="${r}" fill="#121417" stroke="#5c6670" stroke-width="5"/>`;
  for (let v = 0; v <= max; v += pas / 2) {
    const a = (-225 + (270 * v) / max) * (Math.PI / 180), major = v % pas === 0;
    s += `<line x1="${x + Math.cos(a) * r * (major ? 0.86 : 0.91)}" y1="${y + Math.sin(a) * r * (major ? 0.86 : 0.91)}" x2="${x + Math.cos(a) * r * 0.97}" y2="${y + Math.sin(a) * r * 0.97}" stroke="#e6e6e6" stroke-width="${major ? 4 : 2}"/>`;
    if (major) s += `<text x="${x + Math.cos(a) * r * 0.72}" y="${y + Math.sin(a) * r * 0.72 + r * 0.05}" font-size="${r * 0.12}" fill="#f0f0f0" text-anchor="middle" font-family="Liberation Sans">${v}</text>`;
  }
  s += `<text x="${x}" y="${y - r * 0.3}" font-size="${r * 0.09}" fill="#c0c0c0" text-anchor="middle" font-family="Liberation Sans">${unite}</text>`;
  const a = (-225 + aiguille) * (Math.PI / 180);
  return { fond: s, aiguille: `<line x1="${x - Math.cos(a) * r * 0.15}" y1="${y - Math.sin(a) * r * 0.15}" x2="${x + Math.cos(a) * r * 0.9}" y2="${y + Math.sin(a) * r * 0.9}" stroke="#ff5a1f" stroke-width="9" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="${r * 0.08}" fill="#222" stroke="#666" stroke-width="3"/>` };
}

const virgule = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const ecran = (corps) => svg(1600, 900, '#020203', `<rect x="40" y="40" width="1520" height="820" rx="60" fill="url(#ecran)"/>${corps}`);
const t = (x, y, taille, texte, { c = '#f5f7fa', ancre = 'start', police = 'Liberation Sans' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${taille}" fill="${c}" text-anchor="${ancre}" font-family="${police}">${texte}</text>`;

const MODELES = {
  // Électrique : autonomie en très gros au centre, total en petit dans un coin.
  'autonomie-grande': () => {
    const km = entre(300, 90000);
    return { km, unite: 'km', html: ecran(`${t(800, 380, 220, `${entre(120, 520)}`, { ancre: 'middle' })}${t(800, 450, 46, 'km', { c: '#8fa3b8', ancre: 'middle' })}
      <rect x="600" y="500" width="400" height="40" rx="8" fill="none" stroke="#8fa3b8" stroke-width="4"/><rect x="606" y="506" width="${entre(60, 380)}" height="28" fill="#3ccf6e"/>
      ${t(1040, 532, 36, `${entre(8, 99)} %`, { c: '#8fa3b8' })}${t(150, 200, 34, `${heure()}`, { c: '#8fa3b8' })}${t(1450, 200, 34, `${entre(-4, 31)} °C`, { c: '#8fa3b8', ancre: 'end' })}
      ${t(150, 790, 36, `${entre(100, 260)} Wh/km`, { c: '#7b8a99' })}${t(1450, 790, 36, `${espace(km)} km`, { c: '#7b8a99', ancre: 'end' })}`) };
  },
  // Rappel d'entretien en plein écran, total dessous.
  'entretien-dans': () => {
    const km = entre(5000, 250000);
    return { km, unite: 'km', html: ecran(`${t(800, 230, 54, '🔧 Entretien', { ancre: 'middle' })}${t(800, 360, 110, `dans ${espace(entre(1, 299) * 100)} km`, { ancre: 'middle' })}
      ${t(800, 450, 54, `ou ${entre(10, 365)} jours`, { c: '#c9d3dd', ancre: 'middle' })}${t(800, 700, 42, `Total ${espace(km)} km`, { c: '#8fa3b8', ancre: 'middle' })}`) };
  },
  // Rappel d'entretien seul (le total n'est pas affiché) : rien ne doit être rendu.
  'entretien-seul': () => ({ km: null, unite: 'km', html: ecran(`${t(800, 260, 54, 'Service', { ancre: 'middle' })}${t(800, 420, 120, `${espace(entre(10, 299) * 100)} km`, { ancre: 'middle' })}
      ${t(800, 520, 54, `${entre(10, 365)} jours`, { c: '#c9d3dd', ancre: 'middle' })}`) }),
  // Journaliers A et B jusqu'à cinq chiffres, total sur la troisième ligne.
  'trip-a-b-total': () => {
    const km = entre(20000, 350000);
    return { km, unite: 'km', html: svg(1500, 820, '#060606', `<rect x="200" y="140" width="1100" height="560" rx="24" fill="#0f1215" stroke="#3b4248" stroke-width="5"/>
      ${t(260, 270, 44, 'TRIP A', { c: '#a7b0b8' })}${t(1240, 270, 64, `${entre(0, 9999)}.${entre(0, 9)} km`, { ancre: 'end' })}
      ${t(260, 420, 44, 'TRIP B', { c: '#a7b0b8' })}${t(1240, 420, 64, `${entre(1000, 99999)}.${entre(0, 9)} km`, { ancre: 'end' })}
      ${t(260, 580, 44, 'ODO', { c: '#a7b0b8' })}${t(1240, 580, 70, `${km} km`, { ancre: 'end' })}`) };
  },
  // Américain : cadran en mph, total « 48,213 mi » avec virgule des milliers.
  'miles-virgule': () => {
    const km = entre(1200, 240000);
    const c = cadran(800, 520, 470, 160, 20, 'MPH', entre(30, 120));
    return { km, unite: 'mi', html: svg(1600, 1050, '#0a0a0a', `<rect width="1600" height="1050" fill="#0a0a0a"/>${c.fond}
      <rect x="560" y="650" width="480" height="150" rx="10" fill="#05080a" stroke="#4a545e" stroke-width="3"/>
      ${t(800, 705, 40, `TRIP ${entre(0, 999)}.${entre(0, 9)} mi`, { c: '#9fb3c4', ancre: 'middle' })}${t(800, 775, 52, `ODO ${virgule(km)} mi`, { ancre: 'middle' })}${c.aiguille}`) };
  },
  // Libellés anglais : « Range », « Odometer », « Avg ».
  'anglais-range': () => {
    const km = entre(800, 300000);
    return { km, unite: 'km', html: ecran(`${t(150, 250, 44, 'Range', { c: '#8fa3b8' })}${t(150, 340, 90, `${entre(80, 990)} km`)}
      ${t(1450, 250, 44, 'Avg', { c: '#8fa3b8', ancre: 'end' })}${t(1450, 340, 90, `${entre(40, 95) / 10} L/100km`, { ancre: 'end' })}
      ${t(150, 700, 40, 'Odometer', { c: '#8fa3b8' })}${t(150, 780, 56, `${virgule(km)} km`)}${t(1450, 780, 56, `${entre(-4, 31)}°C`, { ancre: 'end' })}`) };
  },
  // Libellés allemands : « Gesamt », « Tageskm », « Reichweite ».
  'allemand': () => {
    const km = entre(5000, 400000);
    return { km, unite: 'km', html: svg(1500, 800, '#0c0c0c', `<rect x="250" y="160" width="1000" height="480" rx="24" fill="#16191c" stroke="#3b4248" stroke-width="5"/>
      ${t(310, 270, 40, 'Reichweite', { c: '#a7b0b8' })}${t(1190, 270, 60, `${entre(50, 990)} km`, { ancre: 'end' })}
      ${t(310, 400, 40, 'Tageskm', { c: '#a7b0b8' })}${t(1190, 400, 60, `${entre(0, 999)},${entre(0, 9)} km`, { ancre: 'end' })}
      ${t(310, 540, 40, 'Gesamt', { c: '#a7b0b8' })}${t(1190, 540, 66, `${espace(km).replace(/ /g, '.')} km`, { ancre: 'end' })}`) };
  },
  // Menu de l'écran central : « Kilométrage total », « Depuis le départ », « Prochain entretien ».
  'menu-vehicule': () => {
    const km = entre(1000, 280000);
    return { km, unite: 'km', html: ecran(`${t(120, 150, 46, '‹  Véhicule  ›  Informations', { c: '#c9d3dd' })}<rect x="100" y="180" width="1400" height="3" fill="#33404d"/>
      ${t(140, 300, 46, 'Kilométrage total')}${t(1460, 300, 46, `${espace(km)} km`, { ancre: 'end' })}
      ${t(140, 420, 46, 'Depuis le départ')}${t(1460, 420, 46, `${entre(1, 900)} km`, { ancre: 'end' })}
      ${t(140, 540, 46, 'Prochain entretien')}${t(1460, 540, 46, `${espace(entre(10, 299) * 100)} km / ${entre(10, 365)} j`, { ancre: 'end' })}
      ${t(140, 660, 46, 'Consommation moyenne')}${t(1460, 660, 46, `${entre(40, 95) / 10} l/100 km`, { ancre: 'end' })}`) };
  },
  // Alerte qui recouvre la moitié de l'écran, le total reste lisible dessous.
  'alerte': () => {
    const km = entre(10000, 300000);
    return { km, unite: 'km', html: ecran(`${t(800, 330, 180, `${entre(0, 130)}`, { ancre: 'middle' })}
      <rect x="300" y="380" width="1000" height="260" rx="30" fill="#3a2a05" stroke="#ffb300" stroke-width="5"/>
      ${t(800, 480, 60, '⚠ Niveau d\'huile bas', { c: '#ffd36b', ancre: 'middle' })}${t(800, 570, 44, `Faire l'appoint sous ${entre(50, 500)} km`, { c: '#ffd36b', ancre: 'middle' })}
      ${t(1300, 790, 40, `${espace(km)} km`, { c: '#7b8a99', ancre: 'end' })}${t(300, 790, 40, `${entre(1, 999)},${entre(0, 9)} km`, { c: '#7b8a99' })}`) };
  },
  // Voiture neuve : total à deux ou trois chiffres.
  'voiture-neuve': () => {
    const km = entre(5, 480);
    return { km, unite: 'km', html: svg(1500, 820, '#050505', `<rect x="230" y="170" width="1040" height="480" rx="30" fill="#140c02" stroke="#3a2a10" stroke-width="6"/>
      ${t(300, 330, 38, 'TRIP', { c: '#ffb300', police: 'DejaVu Sans' })}${segments(`${entre(0, 99)}.${entre(0, 9)}`.padStart(5, ' '), 600, 260, 90, '#ffb300', '#2b1d06')}
      ${t(300, 530, 38, 'ODO', { c: '#ffb300', police: 'DejaVu Sans' })}${segments(String(km).padStart(6, ' '), 560, 440, 120, '#ffb300', '#2b1d06')}
      ${t(1190, 560, 34, 'km', { c: '#ffb300', police: 'DejaVu Sans' })}`) };
  },
  // Rouleaux mécaniques britanniques avec la plaque « MILES ».
  'rouleaux-miles': () => {
    const km = entre(1000, 199999);
    return { km, unite: 'mi', html: svg(1300, 600, '#151515', `<rect width="1300" height="600" fill="#151515"/>
      <rect x="250" y="190" width="660" height="190" rx="10" fill="#050505" stroke="#5a5a5a" stroke-width="4"/>${rouleaux(String(km).padStart(6, '0'), 280, 210, 100)}
      ${t(950, 320, 54, 'MILES', { c: '#dddddd' })}`) };
  },
  // Hybride rechargeable : autonomie électrique et thermique, total en bas.
  'hybride': () => {
    const km = entre(1000, 200000);
    return { km, unite: 'km', html: ecran(`${t(150, 230, 40, '⚡ EV', { c: '#3ccf6e' })}${t(150, 330, 96, `${entre(5, 80)} km`)}
      ${t(1450, 230, 40, '⛽', { c: '#ffb300', ancre: 'end' })}${t(1450, 330, 96, `${entre(200, 900)} km`, { ancre: 'end' })}
      ${t(800, 560, 60, `${entre(20, 130)} km/h`, { ancre: 'middle', c: '#c9d3dd' })}${t(800, 790, 40, `${espace(km)} km`, { c: '#7b8a99', ancre: 'middle' })}`) };
  },
};

mkdirSync(sortie, { recursive: true });
const verite = {};
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1600, height: 1100 } });
for (const [nom, faire] of Object.entries(MODELES)) {
  for (let i = 0; i < n; i++) {
    const { km, unite, html } = faire();
    const id = `var-${nom}-${i}`;
    await page.setContent(html);
    await page.locator('svg').screenshot({ path: `${sortie}/${id}.png` });
    verite[id] = { km, unite };
  }
}
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(verite, null, 1));
console.log(`${Object.keys(verite).length} tableaux de bord`);
