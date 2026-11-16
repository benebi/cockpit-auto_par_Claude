// Tableaux de bord composés pour le banc du relevé de compteur : node compteurs.mjs <sortie> [n par modèle] [graine]
// Chaque modèle mêle au total ce qui ne l'est pas : journalier, autonomie, heure, température, vitesse, entretien, graduations.
// Vérité : { km, unite } ; km null quand la photo ne montre pas le total (journalier seul).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/compteurs';
const n = Number(process.argv[3] ?? 3);
let graine = Number(process.argv[4] ?? 7);
const hasard = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
const entre = (a, b) => Math.floor(a + hasard() * (b - a + 1));
const espace = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const virgule = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const heure = () => `${entre(6, 22)}:${String(entre(0, 59)).padStart(2, '0')}`;

/** Cadran à aiguille avec ses graduations (vitesse ou régime). */
function cadran(x, y, r, max, pas, unite, couleur, fond) {
  let s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${fond}" stroke="${couleur}" stroke-width="4"/>`;
  for (let v = 0; v <= max; v += pas) {
    const a = (-225 + (270 * v) / max) * (Math.PI / 180);
    const [cx, cy] = [x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78];
    s += `<line x1="${x + Math.cos(a) * r * 0.92}" y1="${y + Math.sin(a) * r * 0.92}" x2="${x + Math.cos(a) * r}" y2="${y + Math.sin(a) * r}" stroke="${couleur}" stroke-width="3"/>`;
    s += `<text x="${cx}" y="${cy + 8}" font-size="${r * 0.13}" fill="${couleur}" text-anchor="middle" font-family="DejaVu Sans">${v}</text>`;
  }
  const a = (-225 + 270 * hasard() * 0.6) * (Math.PI / 180);
  s += `<line x1="${x}" y1="${y}" x2="${x + Math.cos(a) * r * 0.85}" y2="${y + Math.sin(a) * r * 0.85}" stroke="#e53935" stroke-width="6"/>`;
  s += `<text x="${x}" y="${y + r * 0.45}" font-size="${r * 0.11}" fill="${couleur}" text-anchor="middle" font-family="DejaVu Sans">${unite}</text>`;
  return s;
}

/** Chiffres à sept segments (afficheur LCD), dessinés : aucune police ne les imite fidèlement. */
function segments(texte, x, y, h, couleur) {
  const l = h * 0.55, e = h * 0.11;
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  let s = '', cx = x;
  for (const c of texte) {
    if (c === ' ') { cx += l * 0.5; continue; }
    if (c === '.') { s += `<rect x="${cx}" y="${y + h - e}" width="${e}" height="${e}" fill="${couleur}"/>`; cx += e * 2.5; continue; }
    const on = SEG[c] ?? '';
    const r = (k, rx, ry, w, hh) => (on.includes(k) ? `<rect x="${cx + rx}" y="${y + ry}" width="${w}" height="${hh}" rx="${e / 3}" fill="${couleur}"/>` : '');
    s += r('a', e, 0, l - 2 * e, e) + r('g', e, h / 2 - e / 2, l - 2 * e, e) + r('d', e, h - e, l - 2 * e, e);
    s += r('f', 0, e, e, h / 2 - 1.5 * e) + r('b', l - e, e, e, h / 2 - 1.5 * e) + r('e', 0, h / 2 + e / 2, e, h / 2 - 1.5 * e) + r('c', l - e, h / 2 + e / 2, e, h / 2 - 1.5 * e);
    cx += l + h * 0.18;
  }
  return s;
}

const svg = (largeur, hauteur, fond, corps) => `<!doctype html><html><body style="margin:0;background:${fond}"><svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" style="display:block">${corps}</svg></body></html>`;

const MODELES = {
  // Combiné numérique : ODO, TRIP A, heure, température, autonomie entre deux cadrans.
  'lcd-odo': () => {
    const km = entre(1200, 289000);
    const trip = `${entre(10, 999)}.${entre(0, 9)}`;
    return { km, unite: 'km', html: svg(1600, 900, '#0b0d10', `<rect width="1600" height="900" fill="#0b0d10"/>
      ${cadran(380, 420, 300, 240, 20, 'km/h', '#e8eef5', '#14181d')}${cadran(1220, 420, 300, 8, 1, 'x1000 tr/min', '#e8eef5', '#14181d')}
      <rect x="650" y="230" width="300" height="420" rx="18" fill="#101820" stroke="#2a3644" stroke-width="3"/>
      <text x="800" y="290" font-size="34" fill="#9fd3ff" text-anchor="middle" font-family="DejaVu Sans">${heure()}   ${entre(-5, 32)}°C</text>
      <text x="670" y="380" font-size="26" fill="#9fd3ff" font-family="DejaVu Sans">⛽ ${entre(40, 780)} km</text>
      <text x="670" y="470" font-size="24" fill="#9fd3ff" font-family="DejaVu Sans">TRIP A</text><text x="930" y="470" font-size="34" fill="#e8f4ff" text-anchor="end" font-family="DejaVu Sans">${trip} km</text>
      <text x="670" y="580" font-size="24" fill="#9fd3ff" font-family="DejaVu Sans">ODO</text><text x="930" y="580" font-size="40" fill="#e8f4ff" text-anchor="end" font-family="DejaVu Sans">${km} km</text>`) };
  },
  // Compteur mécanique à rouleaux : six chiffres blancs sur fond noir, sans le dixième, et un journalier à rouleaux dessous.
  'rouleaux': () => {
    const km = entre(10000, 399999);
    const chiffres = String(km).padStart(6, '0');
    const rouleau = (t, x, y, w, rouge = -1) => [...t].map((c, i) => `<rect x="${x + i * w}" y="${y}" width="${w - 4}" height="${w * 1.45}" fill="${i === rouge ? '#c62828' : '#111'}"/><text x="${x + i * w + (w - 4) / 2}" y="${y + w * 1.12}" font-size="${w * 1.05}" fill="#f5f5f5" text-anchor="middle" font-family="DejaVu Sans Mono">${c}</text>`).join('');
    const trip = String(entre(0, 9999)).padStart(4, '0');
    return { km, unite: 'km', html: svg(1400, 1000, '#1a1a1a', `<rect width="1400" height="1000" fill="#1a1a1a"/>
      ${cadran(700, 520, 440, 200, 20, 'km/h', '#f0f0f0', '#202020')}
      <rect x="512" y="610" width="376" height="96" fill="#000"/>${rouleau(chiffres, 520, 615, 62)}
      <text x="900" y="680" font-size="28" fill="#f0f0f0" font-family="DejaVu Sans">km</text>
      <rect x="575" y="740" width="250" height="70" fill="#000"/>${rouleau(trip + String(entre(0, 9)), 580, 744, 48, 4)}`) };
  },
  // Écran central moderne : autonomie, kilométrage total, trajet, entretien à venir.
  'ecran-moderne': () => {
    const km = entre(500, 240000);
    return { km, unite: 'km', html: svg(1500, 900, '#05070a', `<rect width="1500" height="900" fill="#05070a"/>
      <text x="80" y="140" font-size="44" fill="#ffffff" font-family="Liberation Sans">${entre(20, 130)} <tspan font-size="26">km/h</tspan></text>
      <text x="1420" y="140" font-size="34" fill="#cfd8dc" text-anchor="end" font-family="Liberation Sans">${heure()}</text>
      <text x="80" y="330" font-size="30" fill="#90a4ae" font-family="Liberation Sans">Autonomie</text><text x="80" y="390" font-size="52" fill="#ffffff" font-family="Liberation Sans">${entre(60, 900)} km</text>
      <text x="80" y="520" font-size="30" fill="#90a4ae" font-family="Liberation Sans">Trajet 1</text><text x="80" y="580" font-size="44" fill="#ffffff" font-family="Liberation Sans">${entre(1, 400)},${entre(0, 9)} km</text>
      <text x="820" y="330" font-size="30" fill="#90a4ae" font-family="Liberation Sans">Kilométrage total</text><text x="820" y="400" font-size="56" fill="#ffffff" font-family="Liberation Sans">${espace(km)} km</text>
      <text x="820" y="580" font-size="30" fill="#ffb74d" font-family="Liberation Sans">Service dans ${espace(entre(5, 300) * 100)} km</text>
      <text x="80" y="800" font-size="28" fill="#90a4ae" font-family="Liberation Sans">${entre(40, 99) / 10} l/100 km   ${entre(-3, 30)}°C</text>`) };
  },
  // Combiné en miles (importation) : « ODO 56,789 mi », cadran en mph.
  'miles': () => {
    const km = entre(1000, 180000);
    return { km, unite: 'mi', html: svg(1600, 900, '#101010', `<rect width="1600" height="900" fill="#101010"/>
      ${cadran(420, 430, 320, 160, 20, 'MPH', '#fafafa', '#181818')}
      <rect x="880" y="300" width="560" height="260" rx="12" fill="#0d1a12" stroke="#2e7d32" stroke-width="3"/>
      <text x="910" y="380" font-size="34" fill="#9ccc65" font-family="DejaVu Sans">TRIP ${entre(0, 999)}.${entre(0, 9)} mi</text>
      <text x="910" y="480" font-size="44" fill="#c5e1a5" font-family="DejaVu Sans">ODO ${virgule(km)} mi</text>
      <text x="910" y="640" font-size="30" fill="#bdbdbd" font-family="DejaVu Sans">${entre(40, 95)}°F  ${heure()}</text>`) };
  },
  // Afficheur orange à sept segments : ODO sans unité, TRIP au-dessus.
  'segments': () => {
    const km = entre(10000, 350000);
    const trip = `${entre(0, 999)}.${entre(0, 9)}`;
    return { km, unite: 'km', html: svg(1400, 800, '#0a0603', `<rect width="1400" height="800" fill="#0a0603"/>
      <rect x="250" y="160" width="900" height="480" rx="20" fill="#140b04" stroke="#3e2a14" stroke-width="4"/>
      <text x="300" y="300" font-size="40" fill="#ff9800" font-family="DejaVu Sans">TRIP</text>${segments(trip, 560, 230, 90, '#ff9800')}
      <text x="300" y="500" font-size="40" fill="#ff9800" font-family="DejaVu Sans">ODO</text>${segments(String(km), 560, 420, 110, '#ff9800')}
      <text x="1100" y="530" font-size="34" fill="#ff9800" font-family="DejaVu Sans">km</text>`) };
  },
  // Seul le journalier est affiché : le total n'est pas sur la photo.
  'journalier-seul': () => ({ km: null, unite: 'km', html: svg(1400, 800, '#0b0d10', `<rect width="1400" height="800" fill="#0b0d10"/>
      ${cadran(700, 420, 330, 220, 20, 'km/h', '#e0e0e0', '#15181c')}
      <rect x="520" y="520" width="360" height="90" rx="10" fill="#0f1720"/>
      <text x="540" y="580" font-size="34" fill="#80cbc4" font-family="DejaVu Sans">TRIP B</text><text x="860" y="582" font-size="40" fill="#e0f2f1" text-anchor="end" font-family="DejaVu Sans">${entre(1000, 9999)}.${entre(0, 9)}</text>`) }),
  // Voiture électrique : total sans unité collée, autonomie, consommation, charge.
  'electrique': () => {
    const km = entre(800, 160000);
    return { km, unite: 'km', html: svg(1500, 850, '#f4f6f8', `<rect width="1500" height="850" fill="#f4f6f8"/>
      <text x="750" y="230" font-size="150" fill="#1c2833" text-anchor="middle" font-family="Liberation Sans">${entre(20, 130)}</text><text x="750" y="290" font-size="34" fill="#5d6d7e" text-anchor="middle" font-family="Liberation Sans">km/h</text>
      <text x="120" y="480" font-size="34" fill="#5d6d7e" font-family="Liberation Sans">${entre(10, 100)} %   ${entre(30, 520)} km</text>
      <text x="120" y="560" font-size="30" fill="#5d6d7e" font-family="Liberation Sans">${entre(120, 240) / 10} kWh/100 km</text>
      <text x="1380" y="740" font-size="40" fill="#1c2833" text-anchor="end" font-family="Liberation Sans">${espace(km)} km</text>
      <text x="120" y="740" font-size="36" fill="#1c2833" font-family="Liberation Sans">${heure()}   ${entre(-5, 30)} °C</text>`) };
  },
  // Petit afficheur sous le cadran : total seul et heure.
  'petit-afficheur': () => {
    const km = entre(1000, 420000);
    return { km, unite: 'km', html: svg(1400, 1000, '#141414', `<rect width="1400" height="1000" fill="#141414"/>
      ${cadran(700, 470, 420, 220, 20, 'km/h', '#ececec', '#1b1b1b')}
      <rect x="560" y="700" width="280" height="110" rx="8" fill="#0c0f0c"/>
      <text x="700" y="745" font-size="30" fill="#b9f6ca" text-anchor="middle" font-family="DejaVu Sans Mono">${heure()}</text>
      <text x="700" y="795" font-size="36" fill="#b9f6ca" text-anchor="middle" font-family="DejaVu Sans Mono">${km} km</text>`) };
  },
  // Compteur mécanique ancien : cinq rouleaux blancs et le dixième sur rouleau rouge ; le total est la partie entière.
  'rouleaux-dixieme': () => {
    const km = entre(1000, 99999);
    const chiffres = String(km).padStart(5, '0') + String(entre(0, 9));
    const cases = [...chiffres].map((c, i) => `<rect x="${500 + i * 66}" y="640" width="62" height="92" fill="${i === 5 ? '#b71c1c' : '#0e0e0e'}"/><text x="${531 + i * 66}" y="712" font-size="68" fill="#fafafa" text-anchor="middle" font-family="Liberation Mono">${c}</text>`).join('');
    return { km, unite: 'km', html: svg(1400, 1000, '#e9e4d8', `<rect width="1400" height="1000" fill="#e9e4d8"/>
      ${cadran(700, 500, 430, 180, 20, 'km/h', '#202020', '#f3efe6')}<rect x="492" y="632" width="404" height="108" fill="#000"/>${cases}`) };
  },
  // Écran en anglais (voiture importée) : « Odometer », « Range », « Trip A », consommation moyenne.
  'ecran-anglais': () => {
    const km = entre(2000, 260000);
    return { km, unite: 'km', html: svg(1500, 900, '#0d1117', `<rect width="1500" height="900" fill="#0d1117"/>
      <text x="100" y="150" font-size="36" fill="#c9d1d9" font-family="DejaVu Sans">Range</text><text x="100" y="215" font-size="54" fill="#ffffff" font-family="DejaVu Sans">${entre(30, 700)} km</text>
      <text x="100" y="360" font-size="36" fill="#c9d1d9" font-family="DejaVu Sans">Trip A</text><text x="100" y="425" font-size="54" fill="#ffffff" font-family="DejaVu Sans">${entre(1, 900)}.${entre(0, 9)} km</text>
      <text x="820" y="150" font-size="36" fill="#c9d1d9" font-family="DejaVu Sans">Odometer</text><text x="820" y="215" font-size="54" fill="#ffffff" font-family="DejaVu Sans">${espace(km)} km</text>
      <text x="820" y="360" font-size="36" fill="#c9d1d9" font-family="DejaVu Sans">Avg</text><text x="820" y="425" font-size="54" fill="#ffffff" font-family="DejaVu Sans">${entre(40, 90) / 10} L/100km</text>
      <text x="1400" y="820" font-size="40" fill="#8b949e" text-anchor="end" font-family="DejaVu Sans">${heure()}  ${entre(-5, 30)}°C</text>`) };
  },
  // Total à zéros de tête sur afficheur vert, libellé « TOTAL » au-dessus, journalier à côté.
  'total-zeros': () => {
    const km = entre(100, 99999);
    return { km, unite: 'km', html: svg(1300, 700, '#06120a', `<rect width="1300" height="700" fill="#06120a"/>
      <rect x="150" y="180" width="1000" height="340" rx="16" fill="#0b2213" stroke="#1b5e20" stroke-width="4"/>
      <text x="220" y="260" font-size="34" fill="#69f0ae" font-family="DejaVu Sans Mono">TOTAL</text><text x="700" y="260" font-size="34" fill="#69f0ae" font-family="DejaVu Sans Mono">TRIP</text>
      <text x="220" y="370" font-size="70" fill="#b9f6ca" font-family="DejaVu Sans Mono">${String(km).padStart(6, '0')}</text>
      <text x="700" y="370" font-size="70" fill="#b9f6ca" font-family="DejaVu Sans Mono">${entre(0, 999)}.${entre(0, 9)}</text>
      <text x="220" y="470" font-size="34" fill="#69f0ae" font-family="DejaVu Sans Mono">km</text>`) };
  },
};

mkdirSync(sortie, { recursive: true });
const verite = {};
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1600, height: 1000 } });
for (const [nom, faire] of Object.entries(MODELES)) {
  for (let i = 0; i < n; i++) {
    const { km, unite, html } = faire();
    const id = `compteur-${nom}-${i}`;
    await page.setContent(html);
    await page.locator('svg').screenshot({ path: `${sortie}/${id}.png` });
    verite[id] = { km, unite };
  }
}
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(verite, null, 1));
console.log(`${Object.keys(verite).length} tableaux de bord`);
