// Banc des PDF : chaque papier des corpus est imprimé en PDF (A4) tel quel, puis coupé en deux pages (saut de page avant le
// cadre des totaux, ou au milieu du document), et son texte est lu comme dans l'application (pdf.js, lignes reconstruites).
// Écrit <sortie>/verite.json et <sortie>/textes.json, à rejouer avec : npx tsx scripts/photos-test/banc.ts --textes
// <sortie>/verite.json <sortie>/textes.json
// Usage : node scripts/photos-test/pdf-corpus.mjs <sortie>
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const { textePdf } = await import('../../src/extraction/pdfTexte.ts');

const sortie = process.argv[2] ?? '/tmp/banc-pdf';
mkdirSync(sortie, { recursive: true });
const ici = import.meta.dirname;
const docs = [];
for (const f of readdirSync(ici).filter((x) => /^corpus-(?!manuscrit).+\.mjs$/.test(x))) {
  const m = await import(path.join(ici, f));
  for (const [nom, fn] of Object.entries(m)) {
    if (typeof fn !== 'function' || !/^corpus/.test(nom) || fn.length > 0) continue;
    const liste = fn();
    if (Array.isArray(liste)) for (const d of liste) if (d?.html && d?.id && d?.type) docs.push(d);
  }
}

/** Saut de page avant le cadre des totaux, sinon avant le dernier tiers des blocs du document. */
function deuxPages(html) {
  const saut = '<div style="break-after:page"></div>';
  if (/<table class="(?:tot|[^"]*\btot\b)/.test(html)) return html.replace(/<table class="(?:tot|[^"]*\btot\b)/, (x) => saut + x);
  const blocs = [...html.matchAll(/\n\s*<(?:p|table|h2|div)\b/g)];
  if (blocs.length < 3) return null;
  const i = blocs[Math.floor((blocs.length * 2) / 3)].index;
  return html.slice(0, i) + saut + html.slice(i);
}

const navigateur = await chromium.launch();
const page = await navigateur.newPage();
const verite = {}, textes = [];
const charger = (o) => pdfjs.getDocument({ ...o, verbosity: 0 });
for (const d of docs) {
  for (const [suffixe, html] of [['pdf', d.html], ['pdf2p', deuxPages(d.html)]]) {
    if (!html) continue;
    await page.setContent(html.replace('min-height: 1754px', 'min-height: 0'));
    const octets = new Uint8Array(await page.pdf({ format: 'A4', printBackground: true }));
    const pages = (await textePdf(charger, octets)).filter((t) => t.trim());
    const fichier = `${d.id}--${suffixe}.jpg`;
    verite[d.id] = { type: d.type, ...d.attendu };
    textes.push({ fichier, ms: 0, confiance: 1, texte: pages.join('\f') });
  }
}
await navigateur.close();
writeFileSync(path.join(sortie, 'verite.json'), JSON.stringify(verite, null, 1));
writeFileSync(path.join(sortie, 'textes.json'), JSON.stringify(textes));
console.log(`${docs.length} papiers, ${textes.length} PDF`);
