// Après « cap sync » : prépare la copie Android de l'application et contrôle qu'elle ne peut pas passer sous
// la barre d'état (heure, wifi) ni sous la barre de navigation du téléphone.
//
// L'emballage Capacitor laisse la page s'étendre sous ces barres dès que sa balise viewport contient
// « viewport-fit=cover » (moteur web 140 et plus). Sans elle, il réserve lui-même les deux bandes, sur toutes les
// versions. La balise est donc retirée de la copie Android (la version web et l'iPhone gardent la leur), et
// compat.js la retire aussi à l'exécution, en seconde sécurité.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Poids du paquet : fichiers de la version web inutiles dans l'application installée, retirés des deux copies
// (Android et iPhone). Le lecteur de secours n'y charge qu'un cœur (voir web/src/local/lecteur.ts) : les deux autres
// variantes (3,4 Mo compressés) partent, avec l'aperçu pour les réseaux sociaux et les fichiers de l'hébergeur.
const INUTILES = ['ocr/tesseract-core-relaxedsimd-lstm.wasm.js', 'ocr/tesseract-core-lstm.wasm.js', 'apercu.jpg', '_headers', '404.html'];
for (const copie of ['../android/app/src/main/assets/public', '../ios/App/App/public']) {
  const dossier = path.resolve(import.meta.dirname, copie);
  if (!existsSync(dossier)) continue;
  for (const f of INUTILES) rmSync(path.join(dossier, f), { force: true });
  if (!existsSync(path.join(dossier, 'ocr/tesseract-core-simd-lstm.wasm.js'))) { console.error(`Copie refusée : cœur du lecteur de secours absent de ${copie}`); process.exit(1); }
}

const racine = path.resolve(import.meta.dirname, '../android/app/src/main/assets/public');
const fichier = path.join(racine, 'index.html');
const page = readFileSync(fichier, 'utf8');
const corrigee = page.replace(/(<meta name="viewport" content="[^"]*?),?\s*viewport-fit=cover/, '$1');
if (corrigee !== page) writeFileSync(fichier, corrigee);

const erreurs = [];
if (/viewport-fit=cover/.test(readFileSync(fichier, 'utf8'))) erreurs.push('index.html contient encore viewport-fit=cover');
if (!/<meta name="viewport" content="width=device-width, initial-scale=1/.test(corrigee)) erreurs.push('balise viewport introuvable ou inattendue dans index.html');
if (!/getPlatform\(\) !== 'android'/.test(readFileSync(path.join(racine, 'compat.js'), 'utf8'))) erreurs.push('compat.js ne retire plus viewport-fit=cover sur Android');
if (erreurs.length) { console.error(`Copie Android refusée :\n- ${erreurs.join('\n- ')}`); process.exit(1); }
console.log('Copie Android : la page reste entre la barre d’état et la barre de navigation.');
