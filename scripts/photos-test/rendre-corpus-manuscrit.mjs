// Rend les papiers remplis à la main (corpus-manuscrit.mjs, POLICES=…) en PNG et écrit la vérité attendue : node rendre-corpus-reel.mjs <sortie>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { corpusManuscrit } from './corpus-manuscrit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/corpus-manuscrit';
mkdirSync(sortie, { recursive: true });
const docs = corpusManuscrit();
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1240, height: 1754 } });
for (const d of docs) { await page.setContent(d.html); await page.screenshot({ path: `${sortie}/${d.id}.png` }); }
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(Object.fromEntries(docs.map((d) => [d.id, { type: d.type, ...d.attendu }])), null, 1));
console.log(`${docs.length} documents`);
