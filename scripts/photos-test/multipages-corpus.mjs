// Banc des documents en plusieurs photos : chaque facture, devis ou procès-verbal des corpus est coupé en deux (avant le
// cadre des totaux, sinon avant le dernier tiers des blocs), chaque moitié photographiée à part, comme un document de deux
// pages pris en deux photos. Écrit <sortie>/<id>--p1.png, <id>--p2.png et verite.json.
// Ensuite : degrader.py, banc.ts sur les photos, puis multipages-assembler.mjs qui réunit les deux lectures d'un même
// document (texte « page 1 \f page 2 ») pour banc.ts --textes.
// Usage : node scripts/photos-test/multipages-corpus.mjs <sortie>
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/banc-multipages';
mkdirSync(sortie, { recursive: true });
const ici = import.meta.dirname;
const docs = [];
for (const f of readdirSync(ici).filter((x) => /^corpus-(?!manuscrit).+\.mjs$/.test(x))) {
  const m = await import(path.join(ici, f));
  for (const [nom, fn] of Object.entries(m)) {
    if (typeof fn !== 'function' || !/^corpus/.test(nom) || fn.length > 0) continue;
    const liste = fn();
    if (Array.isArray(liste)) for (const d of liste) if (d?.html && d?.id && ['facture', 'devis', 'pv_ct'].includes(d.type)) docs.push(d);
  }
}

/** Repère de coupe avant le cadre des totaux, sinon avant le dernier tiers des blocs du document. */
function avecCoupe(html) {
  const repere = '<div id="coupe"></div>';
  if (/<table class="(?:tot|[^"]*\btot\b)/.test(html)) return html.replace(/<table class="(?:tot|[^"]*\btot\b)/, (x) => repere + x);
  const blocs = [...html.matchAll(/\n\s*<(?:p|table|h2|div)\b/g)];
  if (blocs.length < 3) return null;
  const i = blocs[Math.floor((blocs.length * 2) / 3)].index;
  return html.slice(0, i) + repere + html.slice(i);
}

const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1240, height: 1754 } });
const verite = {};
for (const d of docs) {
  const html = avecCoupe(d.html);
  if (!html) continue;
  await page.setContent(html.replace('min-height: 1754px', 'min-height: 0'));
  const { y, h } = await page.evaluate(() => ({ y: document.getElementById('coupe').getBoundingClientRect().top, h: document.documentElement.scrollHeight }));
  if (y < 200 || h - y < 80) continue;
  // Chaque moitié garde une marge blanche, comme une page photographiée.
  await page.screenshot({ path: `${sortie}/${d.id}--p1.png`, clip: { x: 0, y: 0, width: 1240, height: Math.round(y) + 40 }, fullPage: true });
  await page.screenshot({ path: `${sortie}/${d.id}--p2.png`, clip: { x: 0, y: Math.max(0, Math.round(y) - 30), width: 1240, height: Math.round(h - y) + 100 }, fullPage: true });
  verite[d.id] = { type: d.type, ...d.attendu };
}
await navigateur.close();
writeFileSync(path.join(sortie, 'verite.json'), JSON.stringify(verite, null, 1));
console.log(`${Object.keys(verite).length} documents en deux photos`);
