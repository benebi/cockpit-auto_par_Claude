import type { Lecteur } from '../../../src/extraction/lecture.js';
import { lirePhoto } from '../../../src/extraction/lectureOptique.js';
import { PSM, type ModeLecture, type ResultatTesseract } from '../../../src/extraction/ocrCommun.js';
import type { Gris } from '../../../src/extraction/pretraitement.js';
import { textePdf, type ChargeurPdf } from '../../../src/extraction/pdfTexte.js';
import { imageDepuisOctets } from '../photo';

/**
 * Lecture des documents dans le navigateur du téléphone : pdf.js pour le texte des PDF,
 * tesseract.js pour les photos, après prétraitement (recadrage, redressement, éclairage, sens de lecture).
 * Le moteur OCR et le modèle français sont servis avec l'application (dossier /ocr/) : aucune image n'est envoyée nulle part.
 */
type Travailleur = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;
let travailleur: Promise<Travailleur> | null = null;

let modeActuel: ModeLecture | null = null;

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

/** Image en niveaux de gris → canvas, que tesseract.js lit directement. */
function canvasDepuisGris(g: Gris): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = g.largeur;
  canvas.height = g.hauteur;
  const ctx = canvas.getContext('2d')!;
  const donnees = ctx.createImageData(g.largeur, g.hauteur);
  for (let i = 0; i < g.px.length; i++) {
    const v = g.px[i]!;
    donnees.data[i * 4] = v; donnees.data[i * 4 + 1] = v; donnees.data[i * 4 + 2] = v; donnees.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(donnees, 0, 0);
  return canvas;
}

export const lecteurNavigateur: Lecteur = {
  async pdf(octets) {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return textePdf(pdfjs.getDocument as unknown as ChargeurPdf, octets);
  },
  async ocr(image, options) {
    const w = await ocrPret();
    const photo = await imageDepuisOctets(image);
    const reconnaitre = async (g: Gris, mode: ModeLecture) => {
      if (modeActuel !== mode) { await w.setParameters({ tessedit_pageseg_mode: PSM[mode] } as never); modeActuel = mode; }
      return (await w.recognize(canvasDepuisGris(g), {}, { text: true, blocks: true })).data as unknown as ResultatTesseract;
    };
    if (!photo) {
      const { pageDepuisResultat } = await import('../../../src/extraction/ocrCommun.js');
      const r = await w.recognize(new Blob([image.slice().buffer]), {}, { text: true, blocks: true });
      return pageDepuisResultat(r.data as unknown as ResultatTesseract);
    }
    return lirePhoto(photo, reconnaitre, options?.redressee ? { redressee: true } : {});
  },
};
