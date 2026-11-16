// Icône et écran de lancement de l'application installée, à partir d'une des propositions de store/icones/.
//
//   node scripts/store-icone.mjs a          (ou b, c, ou le chemin d'un SVG 1024 × 1024)
//
// Le SVG doit commencer par un fond plein (<rect width="1024" height="1024" fill="#…"/>) : ce fond devient la couleur
// de l'icône adaptative d'Android et de l'écran de lancement, le reste devient le motif.
// Produit, sans rien télécharger (rendu par le Chromium de Playwright) :
// - Android : ic_launcher (carré), ic_launcher_round (rond), ic_launcher_foreground (motif réduit à la zone sûre de
//   l'icône adaptative, que chaque fabricant découpe à sa façon), icône monochrome (Android 13, icônes à thème),
//   couleur de fond, écrans de lancement (anciens Android) ; Android 12 et plus montre l'icône sur la couleur de fond.
// - iPhone : AppIcon 1024 × 1024 sans transparence (exigence d'Apple), écran de lancement 2732 × 2732.
// - store/sortie-icone/ : icône 512 × 512 pour Google Play (moins de 1 Mo) et 1024 × 1024 pour l'App Store.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const racine = path.resolve(import.meta.dirname, '..');
const choix = process.argv[2];
if (!choix) { console.error('Usage : node scripts/store-icone.mjs a|b|c|chemin.svg'); process.exit(1); }
const source = /^[abc]$/i.test(choix) ? path.join(racine, `store/icones/icone-${choix.toLowerCase()}.svg`) : path.resolve(choix);
const svg = readFileSync(source, 'utf8');
const fond = /^<svg[^>]*>\s*<rect width="1024" height="1024" fill="(#[0-9a-fA-F]{6})"\s*\/>/.exec(svg)?.[1];
if (!fond) { console.error(`${source} : fond plein 1024 × 1024 introuvable en tête du SVG`); process.exit(1); }
const motif = svg.replace(/<rect width="1024" height="1024" fill="#[0-9a-fA-F]{6}"\s*\/>/, '');
const blanc = motif.replace(/(fill|stroke)="#(?!fff\b|ffffff\b)[0-9a-fA-F]{3,6}"/gi, (_, a) => `${a}="#fff"`).replace(/stroke="#fff" stroke-width="26"/, 'stroke="none"');

// Zone sûre de l'icône adaptative : 66 dp sur 108. Le motif est réduit pour y tenir entièrement.
const REDUCTION_ADAPTATIVE = 0.62;
const DENSITES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const navigateur = await chromium.launch();
const page = await navigateur.newPage({ deviceScaleFactor: 1 });
const src = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
/** Rend une image `l` × `h` : `contenu` (SVG) de côté `cote`, centré, sur `couleur` (ou transparent), avec un `rayon`. */
async function rendre(sortie, { l, h = l, contenu, cote = Math.min(l, h), couleur = null, rayon = '0' }) {
  await page.setViewportSize({ width: l, height: h });
  await page.setContent(`<html><body style="margin:0;width:${l}px;height:${h}px;display:grid;place-items:center;background:${couleur ?? 'transparent'}">
    <div style="width:${cote}px;height:${cote}px;border-radius:${rayon};overflow:hidden"><img src="${src(contenu)}" style="width:100%;height:100%;display:block"></div></body></html>`);
  await page.locator('img').evaluate((i) => i.decode());
  mkdirSync(path.dirname(sortie), { recursive: true });
  writeFileSync(sortie, await page.screenshot({ omitBackground: couleur === null, type: 'png' }));
}
const reduit = (s, k) => s.replace(/viewBox="0 0 1024 1024"/, `viewBox="${512 - 512 / k} ${512 - 512 / k} ${1024 / k} ${1024 / k}"`);

const res = path.join(racine, 'android/app/src/main/res');
for (const [d, k] of Object.entries(DENSITES)) {
  await rendre(`${res}/mipmap-${d}/ic_launcher.png`, { l: Math.round(48 * k), contenu: svg, rayon: '12%' });
  await rendre(`${res}/mipmap-${d}/ic_launcher_round.png`, { l: Math.round(48 * k), contenu: svg, rayon: '50%' });
  await rendre(`${res}/mipmap-${d}/ic_launcher_foreground.png`, { l: Math.round(108 * k), contenu: reduit(motif, REDUCTION_ADAPTATIVE) });
  await rendre(`${res}/mipmap-${d}/ic_launcher_monochrome.png`, { l: Math.round(108 * k), contenu: reduit(blanc, REDUCTION_ADAPTATIVE) });
}
const adaptative = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;
writeFileSync(`${res}/mipmap-anydpi-v26/ic_launcher.xml`, adaptative);
writeFileSync(`${res}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptative);
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${fond.toUpperCase()}</color>
</resources>
`);
// Écrans de lancement des Android d'avant 12 : la couleur de fond, l'icône au centre.
const ecrans = { 'drawable': [480, 320], 'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720], 'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280], 'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280], 'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920] };
for (const [d, [l, h]] of Object.entries(ecrans)) await rendre(`${res}/${d}/splash.png`, { l, h, contenu: motif, cote: Math.round(Math.min(l, h) * 0.45), couleur: fond });

const ios = path.join(racine, 'ios/App/App/Assets.xcassets');
await rendre(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, { l: 1024, contenu: svg, couleur: fond });
for (const n of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await rendre(`${ios}/Splash.imageset/${n}`, { l: 2732, contenu: motif, cote: 900, couleur: fond });

const sortie = path.join(racine, 'store/sortie-icone');
await rendre(`${sortie}/google-play-512.png`, { l: 512, contenu: svg, couleur: fond });
await rendre(`${sortie}/app-store-1024.png`, { l: 1024, contenu: svg, couleur: fond });
await navigateur.close();
console.log(`Icône ${path.basename(source)} appliquée (fond ${fond}). Reste : npm run store:preparer, puis fabriquer.`);
