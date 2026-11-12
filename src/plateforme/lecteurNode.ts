import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { lireOctets, type FichierLu, type Lecteur } from '../extraction/lecture.js';
import { ocr } from '../extraction/ocr.js';
import { textePdf, type ChargeurPdf } from '../extraction/pdfTexte.js';

/** Lecteur de l'ordinateur : pdf.js (version Node) et tesseract.js avec le modèle français embarqué. */
export function lecteurNode(cacheOcr: string): Lecteur {
  return { pdf: lirePdf, ocr: (image) => ocr(image, cacheOcr) };
}

const lirePdf = (octets: Uint8Array) => textePdf(getDocument as unknown as ChargeurPdf, octets);

export async function lireFichier(chemin: string, cacheOcr = path.join(process.cwd(), '.cockpit-data', 'ocr')): Promise<FichierLu> {
  return lireOctets(path.basename(chemin), new Uint8Array(readFileSync(chemin)), lecteurNode(cacheOcr));
}
