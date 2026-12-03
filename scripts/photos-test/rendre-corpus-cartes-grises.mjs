// Rend les cartes grises du banc d'identité (corpus-cartes-grises.mjs), recadrées sur la carte, et écrit la vérité :
// node rendre-corpus-cartes-grises.mjs <sortie> ; puis degrader.py <sortie> <photos> net,perspective,ombre-forte,froisse-fort,flou,nuit
// et BANC_AUJOURDHUI=2026-11-18 npx tsx banc.ts <photos> <sortie>/verite.json (l'échéance X.1 n'est lue qu'avec la date du jour).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { corpusCartesGrises } from './corpus-cartes-grises.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/corpus-cartes-grises';
mkdirSync(sortie, { recursive: true });
const docs = corpusCartesGrises();
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1240, height: 1754 } });
for (const d of docs) { await page.setContent(d.html); await page.locator('.page').screenshot({ path: `${sortie}/${d.id}.png` }); }
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(Object.fromEntries(docs.map((d) => [d.id, { type: d.type, ...d.attendu }])), null, 1));
console.log(`${docs.length} documents`);
