// Unifie les apostrophes des textes affichés : « l'appli » devient « l’appli ».
// À lancer UNE fois, après l'intégration des PR ouvertes (sinon conflits partout) :
//   node scripts/apostrophes.mjs          → liste ce qui changerait, sans rien écrire
//   node scripts/apostrophes.mjs --ecrire → applique
// Ne touche ni aux expressions régulières (ce que tape l'utilisateur doit rester reconnu avec les deux formes),
// ni aux lignes de code qui testent ou découpent du texte. Les commentaires changent aussi : sans effet.
import fs from 'node:fs';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..');
const DOSSIERS = ['web/src', 'src'];
const ecrire = process.argv.includes('--ecrire');
// Une ligne qui manipule du texte saisi garde ses apostrophes droites.
const LIGNE_A_LAISSER = /\.test\(|\.match\(|\.replace\(|\.split\(|new RegExp|\/[^/\n]*'[^/\n]*\/[dgimsuy]*[.,;)\s]/;
const APOSTROPHE = /(?<=[A-Za-zÀ-ÿ])\\?'(?=[A-Za-zÀ-ÿ])/g;

const fichiers = [];
const parcourir = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) parcourir(p);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$/.test(e.name)) fichiers.push(p);
  }
};
for (const d of DOSSIERS) parcourir(path.join(racine, d));

let total = 0;
for (const f of fichiers) {
  const lignes = fs.readFileSync(f, 'utf8').split('\n');
  let n = 0;
  const nouvelles = lignes.map((l) => {
    if (LIGNE_A_LAISSER.test(l)) return l;
    // Une apostrophe dans une chaîne entre apostrophes droites est échappée (\') : la remplacer retire l'échappement.
    return l.replace(APOSTROPHE, () => { n += 1; return '’'; });
  });
  if (n) {
    total += n;
    console.log(`${String(n).padStart(4)}  ${path.relative(racine, f)}`);
    if (ecrire) fs.writeFileSync(f, nouvelles.join('\n'));
  }
}
console.log(`${total} apostrophes ${ecrire ? 'remplacées' : 'à remplacer'}${ecrire ? '' : ' (relancer avec --ecrire)'}.`);
