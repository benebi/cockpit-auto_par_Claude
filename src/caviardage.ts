import type { Depot } from './plateforme/depot.js';
import jpeg from 'jpeg-js';
import { ecrirePng, estPng, lirePng, type ImageRgba } from './plateforme/png.js';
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

/**
 * Recouvre en noir les mots OCR qui touchent une plage sensible. Renvoie un PNG, ou null si le format n'est pas pris en charge.
 * `coteMax` : l'image produite est réduite (après le masquage) pour un aperçu rapide à fabriquer et à afficher.
 */
export function imageCaviardee(octets: Uint8Array, mots: MotOcr[], plages: Plage[], options: { coteMax?: number } = {}): Uint8Array | null {
  let largeur: number;
  let hauteur: number;
  let pixels: Uint8Array;
  if (estPng(octets)) {
    const png = lirePng(octets);
    if (!png) return null;
    ({ largeur, hauteur, pixels } = png);
  } else if (octets[0] === 0xff && octets[1] === 0xd8) {
    const j = jpeg.decode(octets, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 512 });
    ({ width: largeur, height: hauteur } = j);
    pixels = j.data;
  } else {
    return null;
  }
  masquer({ largeur, hauteur, pixels }, mots, plages);
  const facteur = options.coteMax ? Math.ceil(Math.max(largeur, hauteur) / options.coteMax) : 1;
  // Aperçu : PNG compressé rapidement (niveau 1), l'image réduite reste nette pour la lecture à l'écran.
  if (facteur > 1) return ecrirePng(reduire({ largeur, hauteur, pixels }, facteur), 1);
  return ecrirePng({ largeur, hauteur, pixels }, options.coteMax ? 1 : 6);
}

/**
 * Recouvre en noir, dans l'image, les mots qui touchent une plage sensible. `echelle` : rapport entre l'image
 * et celle sur laquelle l'OCR a placé les mots (aperçu décodé en plus petit par la plateforme).
 */
export function masquer(img: ImageRgba, mots: MotOcr[], plages: Plage[], echelle = 1): void {
  const { largeur, hauteur, pixels } = img;
  const marge = Math.max(1, Math.round(3 * echelle));
  for (const m of mots) {
    if (!plages.some(([a, b]) => m.fin > a && m.debut < b)) continue;
    const x0 = Math.max(0, Math.floor(m.x0 * echelle) - marge);
    const y0 = Math.max(0, Math.floor(m.y0 * echelle) - marge);
    const x1 = Math.min(largeur, Math.ceil(m.x1 * echelle) + marge);
    const y1 = Math.min(hauteur, Math.ceil(m.y1 * echelle) + marge);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * largeur + x) * 4;
        pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255;
      }
    }
  }
}

/** Réduction par moyenne de blocs facteur × facteur : un masque noir reste noir (aucun pixel d'origine ne réapparaît). */
function reduire(img: { largeur: number; hauteur: number; pixels: Uint8Array }, f: number) {
  const largeur = Math.max(1, Math.floor(img.largeur / f));
  const hauteur = Math.max(1, Math.floor(img.hauteur / f));
  const pixels = new Uint8Array(largeur * hauteur * 4);
  const n = f * f;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < f; dy++) {
        let i = ((y * f + dy) * img.largeur + x * f) * 4;
        for (let dx = 0; dx < f; dx++, i += 4) { r += img.pixels[i]!; g += img.pixels[i + 1]!; b += img.pixels[i + 2]!; }
      }
      const o = (y * largeur + x) * 4;
      pixels[o] = r / n; pixels[o + 1] = g / n; pixels[o + 2] = b / n; pixels[o + 3] = 255;
    }
  }
  return { largeur, hauteur, pixels };
}

/** Fichier image de chaque page dans le coffre, s'il existe. */
export function imagesDuDocument(coffre: Depot, doc: DocumentRecu): (string | null)[] {
  if (!doc.mots) return doc.pages.map(() => null);
  const fichiers = coffre.noms().filter((f) => f.startsWith(doc.empreinte));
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
export function caviarderDocument(etat: Etat, coffre: Depot, doc: DocumentRecu, options: { coteMax?: number } = {}): PageCaviardee[] {
  const connues = valeursIdentite(etat, doc.id);
  const images = imagesDuDocument(coffre, doc);
  return doc.pages.map((texte, i) => {
    const plages = plagesSensibles(texte, connues);
    const fichier = images[i];
    const octets = fichier && doc.mots?.[i] ? coffre.lire(fichier) : null;
    const image = octets ? imageCaviardee(octets, doc.mots![i]!, plages, options) : null;
    return { page: i + 1, image, texte: texteCaviarde(texte, plages), nbMasques: plages.length };
  });
}
