import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { Etat } from './core/etat.js';
import type { DocumentRecu, MotOcr } from './core/types.js';
import { vinValide } from './extraction/outils.js';

/**
 * Caviardage des originaux avant partage. Le principe est de masquer trop plutôt que pas assez :
 * nom, adresse, VIN, IBAN, téléphone et e-mail sont recouverts, sur le texte comme sur l'image.
 * Les pixels masqués sont réellement remplacés : l'image produite ne contient plus la donnée.
 */

export type Plage = [number, number];

const MOTIFS: RegExp[] = [
  /\b[A-HJ-NPR-Z0-9]{17}\b/g, // VIN (filtré par vinValide)
  /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g, // IBAN
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // e-mail
  /(?:\+33[ .]?|\b0)[1-9](?:[ .-]?\d{2}){4}\b/g, // téléphone
  /\b\d{1,4}(?:[ ]?(?:bis|ter))?[ ,]+(?:rue|avenue|av\.|boulevard|bd|chemin|all[ée]e|impasse|place|route|quai|cours|lotissement|lieu-dit)\b[^\n]*/gi, // voie
  /\b\d{5}[ ]+(?![Kk][Mm]\b)[A-ZÉÈÀÂÎÔÛÇ][A-Za-zÉÈÀÂÎÔÛÇéèêëàâîïôûüç' -]{1,40}/g, // code postal et commune
];

/** Valeur qui suit une étiquette de personne : « Client : … », « C.1 … », « Titulaire … ». */
const ETIQUETTES = /(?:\b(?:client|nom|titulaire|propri[ée]taire|conducteur|adresse|domicile)\b|\bC\.[134](?:\.\d)?\b)[ \t]*[:.]?[ \t]*([^\n]+)/gi;

function fusionner(plages: Plage[]): Plage[] {
  const triees = [...plages].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const sortie: Plage[] = [];
  for (const p of triees) {
    const d = sortie.at(-1);
    if (d && p[0] <= d[1]) d[1] = Math.max(d[1], p[1]);
    else sortie.push([...p]);
  }
  return sortie;
}

/** Plages sensibles d'une page : motifs génériques et valeurs d'identité extraites de ce document. */
export function plagesSensibles(texte: string, valeursConnues: string[] = []): Plage[] {
  const plages: Plage[] = [];
  for (const motif of MOTIFS) {
    for (const m of texte.matchAll(motif)) {
      if (motif === MOTIFS[0] && !vinValide(m[0])) continue;
      plages.push([m.index!, m.index! + m[0].length]);
    }
  }
  for (const m of texte.matchAll(ETIQUETTES)) {
    const valeur = m[1]!;
    const debut = m.index! + m[0].length - valeur.length;
    plages.push([debut, debut + valeur.trimEnd().length]);
  }
  for (const v of valeursConnues.filter((x) => x.trim().length >= 3)) {
    let i = texte.indexOf(v);
    while (i >= 0) {
      plages.push([i, i + v.length]);
      i = texte.indexOf(v, i + v.length);
    }
  }
  return fusionner(plages);
}

/** Valeurs d'identité extraites du document (nom du titulaire, VIN) : masquées partout où elles apparaissent. */
export function valeursIdentite(etat: Etat, documentId: string): string[] {
  return [...etat.assertions.values()]
    .filter((a) => a.preuve?.documentId === documentId && (a.sensibilite === 'identite' || a.predicat === 'vehicule.vin'))
    .flatMap((a) => [a.valeur.type === 'texte' ? a.valeur.texte : '', a.preuve?.extrait ?? '']);
}

export function texteCaviarde(texte: string, plages: Plage[]): string {
  let sortie = '';
  let curseur = 0;
  for (const [a, b] of plages) {
    sortie += texte.slice(curseur, a) + texte.slice(a, b).replace(/[^\s]/g, '█');
    curseur = b;
  }
  return sortie + texte.slice(curseur);
}

/** Recouvre en noir les mots OCR qui touchent une plage sensible. Renvoie un PNG, ou null si le format n'est pas pris en charge. */
export function imageCaviardee(octets: Uint8Array, mots: MotOcr[], plages: Plage[]): Uint8Array | null {
  let largeur: number;
  let hauteur: number;
  let pixels: Uint8Array;
  const tampon = Buffer.from(octets);
  if (tampon.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    const png = PNG.sync.read(tampon);
    ({ width: largeur, height: hauteur } = png);
    pixels = png.data;
  } else if (tampon[0] === 0xff && tampon[1] === 0xd8) {
    const j = jpeg.decode(tampon, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 512 });
    ({ width: largeur, height: hauteur } = j);
    pixels = j.data;
  } else {
    return null;
  }
  const marge = 3;
  for (const m of mots) {
    if (!plages.some(([a, b]) => m.fin > a && m.debut < b)) continue;
    const x0 = Math.max(0, Math.floor(m.x0) - marge);
    const y0 = Math.max(0, Math.floor(m.y0) - marge);
    const x1 = Math.min(largeur, Math.ceil(m.x1) + marge);
    const y1 = Math.min(hauteur, Math.ceil(m.y1) + marge);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * largeur + x) * 4;
        pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255;
      }
    }
  }
  const sortie = new PNG({ width: largeur, height: hauteur });
  sortie.data = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  return new Uint8Array(PNG.sync.write(sortie));
}

/** Fichier image de chaque page dans le coffre, s'il existe. */
export function imagesDuDocument(coffre: string, doc: DocumentRecu): (string | null)[] {
  if (!doc.mots || !existsSync(coffre)) return doc.pages.map(() => null);
  const fichiers = readdirSync(coffre).filter((f) => f.startsWith(doc.empreinte));
  return doc.pages.map((_, i) => fichiers.find((f) => f.endsWith(`.page${i + 1}.png`)) ?? (i === 0 ? fichiers.find((f) => /\.(jpe?g|png|webp)$/i.test(f)) : undefined) ?? null);
}

export interface PageCaviardee {
  page: number;
  /** PNG caviardé quand la page est une image décodable, sinon null. */
  image: Uint8Array | null;
  texte: string;
  nbMasques: number;
}

/** Version partageable d'un document : chaque page caviardée en image (si possible) et en texte. */
export function caviarderDocument(etat: Etat, coffre: string, doc: DocumentRecu): PageCaviardee[] {
  const connues = valeursIdentite(etat, doc.id);
  const images = imagesDuDocument(coffre, doc);
  return doc.pages.map((texte, i) => {
    const plages = plagesSensibles(texte, connues);
    const fichier = images[i];
    const image = fichier && doc.mots?.[i] ? imageCaviardee(readFileSync(path.join(coffre, fichier)), doc.mots[i]!, plages) : null;
    return { page: i + 1, image, texte: texteCaviarde(texte, plages), nbMasques: plages.length };
  });
}
