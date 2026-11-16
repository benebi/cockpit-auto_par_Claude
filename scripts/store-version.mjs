// Numéros de version de l'application installée, tenus ensemble sur Android et iPhone.
//
//   node scripts/store-version.mjs            augmente le numéro de construction (à faire avant chaque envoi)
//   node scripts/store-version.mjs 1.1        change aussi la version affichée sur les stores
//   node scripts/store-version.mjs --lire     affiche les numéros sans rien changer
//
// Android : versionCode (entier strictement croissant exigé par Google Play) et versionName (android/app/build.gradle).
// iPhone : CURRENT_PROJECT_VERSION et MARKETING_VERSION (ios/App/App.xcodeproj/project.pbxproj), mêmes valeurs.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..');
const gradle = path.join(racine, 'android/app/build.gradle');
const pbxproj = path.join(racine, 'ios/App/App.xcodeproj/project.pbxproj');

export function lireVersions(textes = { gradle: readFileSync(gradle, 'utf8'), pbxproj: readFileSync(pbxproj, 'utf8') }) {
  const code = Number(/versionCode (\d+)/.exec(textes.gradle)?.[1]);
  const nom = /versionName "([^"]+)"/.exec(textes.gradle)?.[1];
  const constructions = [...textes.pbxproj.matchAll(/CURRENT_PROJECT_VERSION = (\d+);/g)].map((m) => Number(m[1]));
  const marketing = [...textes.pbxproj.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1]);
  return { android: { code, nom }, ios: { constructions, marketing } };
}

const args = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  const v = lireVersions();
  if (args.includes('--lire')) { console.log(JSON.stringify(v)); process.exit(0); }
  const nouveauNom = args.find((a) => /^\d+\.\d+(\.\d+)?$/.test(a));
  if (args.length && !nouveauNom) { console.error('Version attendue sous la forme 1.1 ou 1.1.0'); process.exit(1); }
  const suivant = Math.max(v.android.code, ...v.ios.constructions) + 1;
  const nom = nouveauNom ?? v.android.nom;
  writeFileSync(gradle, readFileSync(gradle, 'utf8').replace(/versionCode \d+/, `versionCode ${suivant}`).replace(/versionName "[^"]+"/, `versionName "${nom}"`));
  writeFileSync(pbxproj, readFileSync(pbxproj, 'utf8').replace(/CURRENT_PROJECT_VERSION = \d+;/g, `CURRENT_PROJECT_VERSION = ${suivant};`).replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${nom};`));
  console.log(`Version ${nom}, construction ${suivant} (Android et iPhone).`);
}
