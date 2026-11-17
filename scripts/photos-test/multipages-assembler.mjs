// Réunit les lectures des deux photos d'un même document (<id>--p1--<scénario>.jpg et <id>--p2--<scénario>.jpg, lues par
// banc.ts) en une lecture de deux pages « <id>--<scénario>.jpg », texte séparé par « \f » et mots rangés par page, à rejouer
// avec : npx tsx scripts/photos-test/banc.ts --textes <verite.json> <sortie.json>
// Usage : node scripts/photos-test/multipages-assembler.mjs <banc-resultats.json> <sortie.json>
import { readFileSync, writeFileSync } from 'node:fs';

const [entree, sortie] = process.argv.slice(2);
const lus = JSON.parse(readFileSync(entree, 'utf8'));
const parDoc = new Map();
for (const r of lus) {
  const m = r.fichier.match(/^(.+)--p([12])--(.+)\.jpg$/);
  if (!m) continue;
  const cle = `${m[1]}--${m[3]}.jpg`;
  (parDoc.get(cle) ?? parDoc.set(cle, {}).get(cle))[m[2]] = r;
}
const assembles = [];
for (const [fichier, { 1: p1, 2: p2 }] of parDoc) {
  if (!p1 || !p2) continue;
  assembles.push({
    fichier, ms: p1.ms + p2.ms, // Comme l’application (lecture.ts) : la confiance du document est la moyenne de celles des pages.
    confiance: (p1.confiance + p2.confiance) / 2,
    texte: `${p1.texte}\f${p2.texte}`, mots: [p1.mots ?? [], p2.mots ?? []],
  });
}
writeFileSync(sortie, JSON.stringify(assembles));
console.log(`${assembles.length} documents assemblés`);
