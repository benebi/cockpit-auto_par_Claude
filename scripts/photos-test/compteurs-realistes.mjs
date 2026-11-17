// Tableaux de bord plus proches d'une vraie photo : node compteurs-realistes.mjs <sortie> [n par modèle] [graine]
// Ce que les dessins de compteurs.mjs n'avaient pas : segments éteints encore visibles (« 8 » fantômes), rouleaux mécaniques
// dont le dernier chiffre est à mi-course, aiguille qui passe devant la fenêtre du compteur, verre bombé avec dégradé et
// reflets, afficheur à matrice de points, écran couleur aux petits chiffres gris, combiné de moto, totaliseur d'utilitaire.
// Vérité : { km, unite } ; un rouleau à mi-course compte pour le chiffre qui s'en va (le compteur n'a pas encore passé le km).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/compteurs-realistes';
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

const MODELES = {
  // Afficheur ambre : segments éteints visibles, journalier au-dessus, total dessous.
  'segments-fantomes': () => {
    const km = entre(1500, 299999);
    const trip = `${entre(0, 999)}.${entre(0, 9)}`;
    return { km, unite: 'km', html: svg(1500, 820, '#050505', `<rect width="1500" height="820" fill="#050505"/>
      <rect x="230" y="170" width="1040" height="480" rx="30" fill="#140c02" stroke="#3a2a10" stroke-width="6"/>
      <text x="300" y="300" font-size="38" fill="#ffb300" font-family="DejaVu Sans">TRIP</text>${segments(trip.padStart(5, ' '), 600, 230, 90, '#ffb300', '#2b1d06')}
      <text x="300" y="510" font-size="38" fill="#ffb300" font-family="DejaVu Sans">ODO</text>${segments(String(km).padStart(6, ' '), 560, 420, 120, '#ffb300', '#2b1d06')}
      <text x="1190" y="545" font-size="34" fill="#ffb300" font-family="DejaVu Sans">km</text>`) };
  },
  // Rouleaux dans le cadran de vitesse, aiguille par-dessus, dernier rouleau à mi-course, journalier à rouleaux dessous.
  'rouleaux-aiguille': () => {
    const km = entre(10000, 199999);
    const c = cadran(800, 520, 470, 220, 20, 'km/h', entre(60, 150));
    return { km, unite: 'km', html: svg(1600, 1050, '#0a0a0a', `<rect width="1600" height="1050" fill="#0a0a0a"/>${c.fond}
      <rect x="590" y="640" width="420" height="96" fill="#000" stroke="#777" stroke-width="3"/>${rouleaux(String(km).padStart(6, '0'), 600, 650, 68, { course: hasard() < 0.5 ? 0.35 : 0 })}
      <rect x="650" y="770" width="300" height="70" fill="#000" stroke="#777" stroke-width="2"/>${rouleaux(`${entre(0, 999)}`.padStart(3, '0') + entre(0, 9), 660, 775, 40, { rouge: 3 })}
      ${c.aiguille}`) };
  },
  // Écran couleur : petits chiffres gris du total en bas, gros chiffres de vitesse, entretien et consommation.
  'ecran-couleur': () => {
    const km = entre(800, 260000);
    return { km, unite: 'km', html: svg(1600, 900, '#020203', `<rect x="40" y="40" width="1520" height="820" rx="60" fill="url(#ecran)"/>
      <text x="800" y="400" font-size="230" fill="#f5f7fa" text-anchor="middle" font-family="Liberation Sans">${entre(20, 130)}</text><text x="800" y="470" font-size="40" fill="#8fa3b8" text-anchor="middle" font-family="Liberation Sans">km/h</text>
      <text x="150" y="250" font-size="34" fill="#8fa3b8" font-family="Liberation Sans">🔧 ${espace(entre(10, 290) * 100)} km</text>
      <text x="150" y="330" font-size="34" fill="#8fa3b8" font-family="Liberation Sans">⌀ ${entre(40, 95) / 10} l/100</text>
      <text x="1450" y="250" font-size="40" fill="#8fa3b8" text-anchor="end" font-family="Liberation Sans">${heure()}</text><text x="1450" y="320" font-size="34" fill="#8fa3b8" text-anchor="end" font-family="Liberation Sans">${entre(-4, 31)} °C</text>
      <text x="300" y="780" font-size="40" fill="#7b8a99" font-family="Liberation Sans">${entre(1, 999)},${entre(0, 9)} km</text>
      <text x="1300" y="780" font-size="40" fill="#7b8a99" text-anchor="end" font-family="Liberation Sans">${espace(km)} km</text>`) };
  },
  // Matrice de points verte : « ODO » et « TRIP » en points.
  'matrice-points': () => {
    const km = entre(1000, 999999);
    return { km, unite: 'km', html: svg(1500, 760, '#030503', `<rect x="160" y="140" width="1180" height="480" rx="20" fill="#071207" stroke="#1d3a1d" stroke-width="5"/>
      ${matrice(`TRIP ${entre(0, 999)}.${entre(0, 9)}`.padEnd(12, ' '), 230, 220, 14, '#7dff7d', '#0f230f')}
      ${matrice(`ODO ${String(km).padStart(6, '0')}`, 200, 420, 16, '#7dff7d', '#0f230f')}
      <text x="1260" y="440" font-size="40" fill="#7dff7d" font-family="DejaVu Sans">km</text>`) };
  },
  // Rouleaux à zéros de tête avec un espace au milieu (« 045 812 ») et la plaque « km » à droite.
  'rouleaux-zeros': () => {
    const km = entre(100, 99999);
    const s = String(km).padStart(6, '0');
    return { km, unite: 'km', html: svg(1300, 600, '#151515', `<rect width="1300" height="600" fill="#151515"/>
      <rect x="250" y="190" width="760" height="190" rx="10" fill="#050505" stroke="#5a5a5a" stroke-width="4"/>
      ${rouleaux(s.slice(0, 3), 280, 210, 100)}${rouleaux(s.slice(3), 620, 210, 100)}
      <text x="1050" y="320" font-size="54" fill="#dddddd" font-family="Liberation Sans">km</text>`) };
  },
  // Combiné de moto : rapport engagé, horloge, deux journaliers et le total.
  'moto-lcd': () => {
    const km = entre(500, 120000);
    return { km, unite: 'km', html: svg(1400, 800, '#000', `<rect x="100" y="100" width="1200" height="600" rx="80" fill="#a8b5a0"/>
      ${segments(String(entre(0, 199)), 200, 180, 170, '#141a12', '#97a38f')}<text x="560" y="350" font-size="40" fill="#141a12" font-family="DejaVu Sans">km/h</text>
      <text x="900" y="250" font-size="60" fill="#141a12" font-family="DejaVu Sans">${['N', '1', '2', '3', '4', '5', '6'][entre(0, 6)]}</text>
      <text x="1050" y="250" font-size="44" fill="#141a12" font-family="DejaVu Sans">${heure()}</text>
      <text x="200" y="500" font-size="36" fill="#141a12" font-family="DejaVu Sans">TRIP1</text>${segments(`${entre(0, 999)}.${entre(0, 9)}`, 360, 450, 60, '#141a12', '#97a38f')}
      <text x="200" y="620" font-size="36" fill="#141a12" font-family="DejaVu Sans">ODO</text>${segments(String(km), 360, 565, 70, '#141a12', '#97a38f')}
      <text x="880" y="630" font-size="34" fill="#141a12" font-family="DejaVu Sans">km</text>`) };
  },
  // Utilitaire : « TOTAL » et « JOUR » en français, chiffres blancs sur fond noir mat.
  'utilitaire-total-jour': () => {
    const km = entre(40000, 480000);
    return { km, unite: 'km', html: svg(1500, 800, '#0c0c0c', `<rect x="300" y="200" width="900" height="400" rx="24" fill="#16191c" stroke="#3b4248" stroke-width="5"/>
      <text x="360" y="300" font-size="40" fill="#a7b0b8" font-family="Liberation Sans">JOUR</text><text x="1140" y="300" font-size="56" fill="#f2f2f2" text-anchor="end" font-family="Liberation Sans">${entre(0, 999)},${entre(0, 9)} km</text>
      <text x="360" y="470" font-size="40" fill="#a7b0b8" font-family="Liberation Sans">TOTAL</text><text x="1140" y="470" font-size="64" fill="#f2f2f2" text-anchor="end" font-family="Liberation Sans">${espace(km)} km</text>
      <text x="360" y="560" font-size="32" fill="#a7b0b8" font-family="Liberation Sans">${heure()}   ${entre(-4, 31)} °C   AdBlue ${entre(10, 100)} %</text>`) };
  },
  // Journalier seul à l'écran (le total est sur une autre page du combiné) : rien ne doit être rendu.
  'journalier-seul-realiste': () => ({ km: null, unite: 'km', html: svg(1500, 820, '#050505', `<rect x="230" y="170" width="1040" height="480" rx="30" fill="#140c02" stroke="#3a2a10" stroke-width="6"/>
      <text x="300" y="350" font-size="38" fill="#ffb300" font-family="DejaVu Sans">TRIP B</text>${segments(`${entre(100, 9999)}.${entre(0, 9)}`, 560, 280, 120, '#ffb300', '#2b1d06')}
      <text x="1190" y="400" font-size="34" fill="#ffb300" font-family="DejaVu Sans">km</text>`) }),
};

mkdirSync(sortie, { recursive: true });
const verite = {};
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1600, height: 1100 } });
for (const [nom, faire] of Object.entries(MODELES)) {
  for (let i = 0; i < n; i++) {
    const { km, unite, html } = faire();
    const id = `reel-${nom}-${i}`;
    await page.setContent(html);
    await page.locator('svg').screenshot({ path: `${sortie}/${id}.png` });
    verite[id] = { km, unite };
  }
}
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(verite, null, 1));
console.log(`${Object.keys(verite).length} tableaux de bord`);
