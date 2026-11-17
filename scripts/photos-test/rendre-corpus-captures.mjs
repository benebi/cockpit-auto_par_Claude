// Rend les captures d'écran (corpus-captures.mjs) comme un téléphone les enregistre, et écrit la vérité attendue :
// node rendre-corpus-captures.mjs <sortie>
// Trois téléphones (360, 390 et 430 points de large, densité 3, 3 et 2,625), plus une copie recompressée comme après un
// passage par une messagerie (JPEG qualité 35, moitié de la taille).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { corpusCaptures } from './corpus-captures.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sortie = process.argv[2] ?? '/tmp/corpus-captures';
mkdirSync(sortie, { recursive: true });
const docs = corpusCaptures();
const ecrans = [['petit', 360, 780, 3], ['moyen', 390, 844, 3], ['grand', 430, 932, 2.625], ['messagerie', 390, 844, 1.5]];
const navigateur = await chromium.launch();
for (const [nom, largeur, hauteur, densite] of ecrans) {
  const page = await navigateur.newPage({ viewport: { width: largeur, height: hauteur }, deviceScaleFactor: densite });
  for (const d of docs) {
    await page.setContent(d.html);
    // Le banc ne lit que des JPEG : qualité 95 pour une capture telle quelle, presque sans perte.
    await page.screenshot({ path: `${sortie}/${d.id}--${nom}.jpg`, type: 'jpeg', quality: nom === 'messagerie' ? 35 : 95 });
  }
  await page.close();
}
await navigateur.close();
writeFileSync(`${sortie}/verite.json`, JSON.stringify(Object.fromEntries(docs.map((d) => [d.id, { type: d.type, ...d.attendu }])), null, 1));
console.log(`${docs.length} captures × ${ecrans.length} écrans`);
