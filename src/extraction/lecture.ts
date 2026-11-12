import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Methode, MotOcr } from '../core/types.js';
import { ocr } from './ocr.js';

export interface FichierLu {
  octets: Uint8Array;
  typeMime: string;
  pages: string[];
  methode: Methode;
  mots?: MotOcr[][];
  confianceOcr?: number;
}

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

/** Lit un fichier déjà en mémoire (import depuis l'interface). */
export async function lireOctets(nom: string, octets: Uint8Array, cacheOcr: string): Promise<FichierLu> {
  const ext = path.extname(nom).toLowerCase();
  if (ext === '.pdf') {
    const pages = await lirePdf(octets);
    if (!pages.join('').trim()) {
      throw new FormatNonPrisEnCharge('PDF sans texte (scan) : convertissez ses pages en images pour la reconnaissance optique.', 'pdf_sans_texte');
    }
    return { octets, typeMime: 'application/pdf', pages, methode: 'texte_pdf' };
  }
  if (ext === '.txt' || ext === '.csv') {
    return { octets, typeMime: ext === '.csv' ? 'text/csv' : 'text/plain', pages: new TextDecoder().decode(octets).split('\f'), methode: 'texte_pdf' };
  }
  if (MIME[ext]) {
    const page = await ocr(octets, cacheOcr);
    return { octets, typeMime: MIME[ext]!, pages: [page.texte], mots: [page.mots], confianceOcr: page.confiance, methode: 'ocr' };
  }
  throw new FormatNonPrisEnCharge(`Format non pris en charge : ${ext || 'sans extension'} (formats acceptés : PDF, JPG, PNG, WEBP, TXT, CSV).`);
}

/** Plusieurs images formant un seul document (scan multipage, pages d'un PDF scanné). */
export async function lirePagesImages(images: Uint8Array[], cacheOcr: string): Promise<{ pages: string[]; mots: MotOcr[][]; confianceOcr: number }> {
  const res = [];
  for (const img of images) res.push(await ocr(img, cacheOcr));
  return { pages: res.map((r) => r.texte), mots: res.map((r) => r.mots), confianceOcr: res.reduce((s, r) => s + r.confiance, 0) / Math.max(1, res.length) };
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

export class FormatNonPrisEnCharge extends Error {
  constructor(message: string, readonly code = 'format') {
    super(message);
  }
}

export async function lireFichier(chemin: string, cacheOcr = path.join(process.cwd(), '.cockpit-data', 'ocr')): Promise<FichierLu> {
  return lireOctets(path.basename(chemin), new Uint8Array(readFileSync(chemin)), cacheOcr);
}
