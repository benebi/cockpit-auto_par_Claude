import type { Lecteur } from '../../../src/extraction/lecture.js';
import { pageDepuisResultat } from '../../../src/extraction/ocrCommun.js';
import { textePdf, type ChargeurPdf } from '../../../src/extraction/pdfTexte.js';

/**
 * Lecture des documents dans le navigateur du téléphone : pdf.js pour le texte des PDF,
 * tesseract.js pour les photos. Le moteur OCR et le modèle français sont servis avec l'application
 * (dossier /ocr/) : aucune image n'est envoyée nulle part.
 */
type Travailleur = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;
let travailleur: Promise<Travailleur> | null = null;

function ocrPret(): Promise<Travailleur> {
  travailleur ??= import('tesseract.js').then(({ createWorker }) =>
    createWorker('fra', 1, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr/',
      langPath: '/ocr/',
      gzip: true,
      workerBlobURL: false,
      // Modèle gardé par le navigateur (IndexedDB) après le premier chargement.
      cacheMethod: 'write',
      logger: () => {},
    }));
  return travailleur;
}

export const lecteurNavigateur: Lecteur = {
  async pdf(octets) {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return textePdf(pdfjs.getDocument as unknown as ChargeurPdf, octets);
  },
  async ocr(image) {
    const w = await ocrPret();
    const blob = new Blob([image.slice().buffer]);
    const r = await w.recognize(blob, {}, { text: true, blocks: true });
    return pageDepuisResultat(r.data as Parameters<typeof pageDepuisResultat>[0]);
  },
};
