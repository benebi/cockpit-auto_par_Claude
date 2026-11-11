import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Methode } from '../core/types.js';

export interface FichierLu {
  octets: Uint8Array;
  typeMime: string;
  pages: string[];
  methode: Methode;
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

export class FormatNonPrisEnCharge extends Error {}

export async function lireFichier(chemin: string): Promise<FichierLu> {
  const octets = new Uint8Array(readFileSync(chemin));
  const ext = path.extname(chemin).toLowerCase();
  if (ext === '.pdf') {
    const pages = await lirePdf(octets);
    if (!pages.join('').trim()) {
      throw new FormatNonPrisEnCharge('PDF sans texte (scan) : la reconnaissance optique (OCR) arrive dans une prochaine étape.');
    }
    return { octets, typeMime: 'application/pdf', pages, methode: 'texte_pdf' };
  }
  if (ext === '.txt') {
    return { octets, typeMime: 'text/plain', pages: new TextDecoder().decode(octets).split('\f'), methode: 'texte_pdf' };
  }
  if (['.jpg', '.jpeg', '.png', '.heic', '.webp'].includes(ext)) {
    throw new FormatNonPrisEnCharge('Photo : la reconnaissance optique (OCR) arrive dans une prochaine étape.');
  }
  throw new FormatNonPrisEnCharge(`Format non pris en charge : ${ext || 'sans extension'}.`);
}
