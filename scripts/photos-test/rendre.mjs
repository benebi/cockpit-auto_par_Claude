// Rend chaque document fictif en PNG (scan parfait), point de départ des photos dégradées.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';
import { DOCUMENTS } from './documents.mjs';

const sortie = process.argv[2] ?? 'scripts/photos-test/propres';
mkdirSync(sortie, { recursive: true });
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1240, height: 1754 }, deviceScaleFactor: 1 });
for (const d of DOCUMENTS) {
  await page.setContent(d.html);
  await page.screenshot({ path: `${sortie}/${d.id}.png`, fullPage: false });
}
await navigateur.close();
console.log(`${DOCUMENTS.length} documents rendus dans ${sortie}`);
