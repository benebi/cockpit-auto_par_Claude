// Rend le corpus élargi en PNG et écrit la vérité attendue (verite.json).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { corpus } from './corpus.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/corpus-propres';
const n = Number(process.argv[3] ?? 6);
mkdirSync(sortie, { recursive: true });
const docs = corpus(n);
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1240, height: 1754 } });
for (const d of docs) {
  await page.setContent(d.html);
  await page.screenshot({ path: `${sortie}/${d.id}.png` });
}
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(Object.fromEntries(docs.map((d) => [d.id, { type: d.type, ...d.attendu, police: d.police, taille: d.taille }])), null, 1));
console.log(`${docs.length} documents`);
