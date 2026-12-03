import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * L'appli vouvoie, partout. Ce test lit tous les fichiers qui portent du texte affiché (interface, cœur, règles,
 * page d'accueil, service worker) et refuse le moindre tutoiement, pour que les deux formes ne se mélangent jamais.
 */
const RACINE = resolve(import.meta.dirname, '..');
const fichiers = (dossier: string): string[] => readdirSync(dossier).flatMap((n) => {
  const chemin = join(dossier, n);
  if (statSync(chemin).isDirectory()) return n === 'node_modules' || n === 'vendor' ? [] : fichiers(chemin);
  return /\.(tsx?|json|html|js|webmanifest)$/.test(n) ? [chemin] : [];
});
const TUTOIEMENT = [
  // Pronoms et possessifs de la deuxième personne du singulier.
  /(?<![\p{L}\p{N}_$.'’-])(tu|toi|ton|ta|tes|t['’]\p{L}+)(?![\p{L}\p{N}_('’:=.-])/giu,
  // « Peux-tu », « As-tu », « Souviens-toi », « Il te reste ».
  /(?<=\p{L})-(tu|toi)(?![\p{L}_-])/giu,
  /(?<![\p{L}_$.])(il|elle|on|je|ça|cela|qui) te (?=\p{L})/giu,
  // Impératifs au singulier les plus probables dans une appli (« reprends-la », « rapproche-toi », « Ajoute ta facture »).
  /(?<![\p{L}_])(reprends|prends|rapproche|ajoute|choisis|indique|vérifie|réponds|scanne|essaie|touche|appuie|regarde|ouvre|ferme|garde|dis)-(la|le|les|toi|moi|nous)(?![\p{L}_])/giu,
];

describe('ton des textes', () => {
  it('aucun tutoiement dans les textes de l’appli', () => {
    const trouves: string[] = [];
    for (const f of [...fichiers(join(RACINE, 'web/src')), ...fichiers(join(RACINE, 'src')), ...fichiers(join(RACINE, 'packs')), join(RACINE, 'web/index.html'), ...fichiers(join(RACINE, 'web/public'))]) {
      readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
        if (ligne.length > 2000) return; // fichiers compactés (bibliothèques embarquées)
        for (const r of TUTOIEMENT) for (const m of ligne.matchAll(r)) trouves.push(`${f.slice(RACINE.length + 1)}:${i + 1} « ${m[0]} » dans : ${ligne.trim().slice(0, 120)}`);
      });
    }
    expect(trouves).toEqual([]);
  });
});
