// Rend les factures pneus et freins de centres auto (corpus-pneus-freins.mjs) en PNG et écrit la vérité attendue : node rendre-corpus-pneus-freins.mjs <sortie>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { corpusPneusFreins } from './corpus-pneus-freins.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/corpus-pneus-freins';
mkdirSync(sortie, { recursive: true });
const docs = corpusPneusFreins();
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1240, height: 1754 } });
for (const d of docs) { await page.setContent(d.html); await page.screenshot({ path: `${sortie}/${d.id}.png` }); }
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(Object.fromEntries(docs.map((d) => [d.id, { type: d.type, ...d.attendu }])), null, 1));
console.log(`${docs.length} documents`);
