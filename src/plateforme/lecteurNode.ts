import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { lireOctets, type FichierLu, type Lecteur } from '../extraction/lecture.js';
import { ocr } from '../extraction/ocr.js';

/** Lecteur de l'ordinateur : pdf.js (version Node) et tesseract.js avec le modèle français embarqué. */
export function lecteurNode(cacheOcr: string): Lecteur {
  return { pdf: lirePdf, ocr: (image) => ocr(image, cacheOcr) };
}

/** Texte d'un PDF page par page, en conservant les retours à la ligne. */
async function lirePdf(octets: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: new Uint8Array(octets), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const contenu = await (await pdf.getPage(i)).getTextContent();
    let texte = '';
    for (const item of contenu.items) {
      if (!('str' in item)) continue;
      texte += item.str + (item.hasEOL ? '\n' : ' ');
    }
    // pdf.js sépare les fragments par des blancs multiples : on les ramène à une espace.
    pages.push(texte.replace(/[ \t]{2,}/g, ' ').replace(/ \n/g, '\n'));
  }
  await pdf.destroy();
  return pages;
}

export async function lireFichier(chemin: string, cacheOcr = path.join(process.cwd(), '.cockpit-data', 'ocr')): Promise<FichierLu> {
  return lireOctets(path.basename(chemin), new Uint8Array(readFileSync(chemin)), lecteurNode(cacheOcr));
}
