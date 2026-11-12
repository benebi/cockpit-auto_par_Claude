import type { Lecteur } from '../../../src/extraction/lecture.js';
import { lirePhoto } from '../../../src/extraction/lectureOptique.js';
import { PSM, type ModeLecture, type ResultatTesseract } from '../../../src/extraction/ocrCommun.js';
import type { Gris } from '../../../src/extraction/pretraitement.js';
import { textePdf, type ChargeurPdf } from '../../../src/extraction/pdfTexte.js';
import { imageDepuisOctets } from '../photo';
import { chargerPdfjs } from '../pdf';

/**
 * Lecture des documents dans le navigateur du téléphone : pdf.js pour le texte des PDF,
 * tesseract.js pour les photos, après prétraitement (recadrage, redressement, éclairage, sens de lecture).
 * Le moteur OCR et le modèle français sont servis avec l'application (dossier /ocr/) : aucune image n'est envoyée nulle part.
 */
type Travailleur = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;
let travailleur: Promise<Travailleur> | null = null;
/** Le moteur OCR (une centaine de Mo de mémoire wasm) est libéré après une minute sans lecture. */
export const INACTIVITE_OCR_MS = 60_000;
let enCours = 0;
let minuterie: ReturnType<typeof setTimeout> | null = null;

function arreterMinuterie() {
  if (minuterie) clearTimeout(minuterie);
  minuterie = null;
}

/** Libère le moteur OCR s'il ne lit rien (inactivité, page masquée) : il sera recréé à la prochaine lecture. */
export function libererOcr() {
  arreterMinuterie();
  if (enCours || !travailleur) return;
  const t = travailleur;
  travailleur = null;
  modeActuel = null; // le prochain moteur repart des réglages par défaut
  void t.then((w) => w.terminate()).catch(() => undefined);
}

let modeActuel: ModeLecture | null = null;

function ocrPret(): Promise<Travailleur> {
  arreterMinuterie();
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
  const t = travailleur;
  t.catch(() => { if (travailleur === t) travailleur = null; });
  return t;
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

/** Réduit un canvas à rien : WebKit ne rend sa mémoire qu'ainsi (limite totale des canvas sur iPhone). */
const liberer = (c: HTMLCanvasElement) => { c.width = c.height = 0; };

export const lecteurNavigateur: Lecteur = {
  async pdf(octets) {
    const pdfjs = await chargerPdfjs();
    return textePdf(pdfjs.getDocument as unknown as ChargeurPdf, octets);
  },
  async ocr(image, options) {
    enCours++;
    try {
      const w = await ocrPret();
      const photo = await imageDepuisOctets(image);
      const reconnaitre = async (g: Gris, mode: ModeLecture) => {
        if (modeActuel !== mode) { await w.setParameters({ tessedit_pageseg_mode: PSM[mode] } as never); modeActuel = mode; }
        const c = canvasDepuisGris(g);
        try { return (await w.recognize(c, {}, { text: true, blocks: true })).data as unknown as ResultatTesseract; } finally { liberer(c); }
      };
      if (!photo) {
        const { pageDepuisResultat } = await import('../../../src/extraction/ocrCommun.js');
        const r = await w.recognize(new Blob([image.slice().buffer]), {}, { text: true, blocks: true });
        return pageDepuisResultat(r.data as unknown as ResultatTesseract);
      }
      return await lirePhoto(photo, reconnaitre, options?.redressee ? { redressee: true } : {});
    } finally {
      enCours--;
      if (!enCours) { arreterMinuterie(); minuterie = setTimeout(libererOcr, INACTIVITE_OCR_MS); }
    }
  },
};
