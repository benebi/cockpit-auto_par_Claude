import { plateformeNative } from '../natif/pont';
import type { Lecteur } from '../../../src/extraction/lecture.js';
import { lirePhoto, type LecteurDePage } from '../../../src/extraction/lectureOptique.js';
import { lireCompteurImage, type LectureCompteur } from '../../../src/extraction/compteur.js';
import { dictionnairePaddle, lirePagePaddle, type MoteurPaddle } from '../../../src/extraction/paddle.js';
import { reglagesLecture, type ModeLecture, type ResultatTesseract } from '../../../src/extraction/ocrCommun.js';
import type { Gris } from '../../../src/extraction/pretraitement.js';
import { textePdf, type ChargeurPdf } from '../../../src/extraction/pdfTexte.js';
import { imageDepuisOctets } from '../photo';
import { chargerPdfjs } from '../pdf';
import { ErreurUtilisateur } from '../../../src/app/application.js';
import { coteDetection, filsDeCalcul } from './fils';

/**
 * Lecture des documents dans le navigateur du téléphone : pdf.js pour le texte des PDF ; pour les photos,
 * après recadrage et redressement, le moteur PP-OCRv5 (onnxruntime-web), et tesseract.js s'il ne peut pas se charger.
 * Moteurs et modèles sont servis avec l'application (dossier /ocr/) : aucune image n'est envoyée nulle part.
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
  if (enCours) return;
  // Les deux réseaux PP-OCR tiennent plusieurs dizaines de Mo : rendus eux aussi, rechargés depuis le cache à la prochaine photo.
  const p = paddle;
  paddle = null;
  void p?.then(() => liberationPaddle?.()).catch(() => undefined);
  if (!travailleur) return;
  const t = travailleur;
  travailleur = null;
  modeActuel = null; // le prochain moteur repart des réglages par défaut
  void t.then((w) => w.terminate()).catch(() => undefined);
}

let modeActuel: ModeLecture | null = null;

/**
 * Moteur PP-OCRv5, chargé à la première photo : les deux réseaux tournent en WebAssembly dans un fil à part
 * (l'interface reste fluide pendant la lecture). Null si l'appareil ne peut pas le charger : tesseract lit alors seul.
 */
let paddle: Promise<LecteurDePage | null> | null = null;

let liberationPaddle: (() => void) | null = null;
function moteurDePage(): Promise<LecteurDePage | null> {
  if (paddle) return paddle;
  const charge: Promise<LecteurDePage | null> = (async () => {
    const ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.wasmPaths = '/ocr/paddle/';
    ort.env.wasm.numThreads = filsDeCalcul();
    ort.env.wasm.proxy = true;
    const octets = async (f: string) => {
      const r = await fetch(`/ocr/paddle/${f}`);
      if (!r.ok) throw new Error(`${f} : ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [detection, reconnaissance, dico] = await Promise.all([
      octets('detection.onnx').then((o) => ort.InferenceSession.create(o, { executionProviders: ['wasm'] })),
      octets('reconnaissance-latin.onnx').then((o) => ort.InferenceSession.create(o, { executionProviders: ['wasm'] })),
      octets('dictionnaire-latin.txt').then((o) => new TextDecoder().decode(o)),
    ]);
    const dictionnaire = dictionnairePaddle(dico);
    liberationPaddle = () => { liberationPaddle = null; void detection.release().catch(() => undefined); void reconnaissance.release().catch(() => undefined); };
    const moteur: MoteurPaddle = {
      async detecter(entree, largeur, hauteur) {
        const s = await detection.run({ [detection.inputNames[0]!]: new ort.Tensor('float32', entree, [1, 3, hauteur, largeur]) });
        return s[detection.outputNames[0]!]!.data as Float32Array;
      },
      async reconnaitre(entree, largeur, hauteur) {
        const s = await reconnaissance.run({ [reconnaissance.inputNames[0]!]: new ort.Tensor('float32', entree, [1, 3, hauteur, largeur]) });
        const o = s[reconnaissance.outputNames[0]!]!;
        return { donnees: o.data as Float32Array, pas: o.dims[1]!, classes: o.dims[2]! };
      },
    };
    const cote = coteDetection();
    return ((g, options) => lirePagePaddle(g, moteur, dictionnaire, { cote, ...options })) as LecteurDePage;
  // Échec (réseau coupé pendant le premier téléchargement, appareil incapable) : tesseract lit cette photo,
  // et la suivante réessaiera le moteur principal.
  })().catch(() => { if (paddle === charge) paddle = null; return null; });
  paddle = charge;
  return paddle;
}

function ocrPret(): Promise<Travailleur> {
  arreterMinuterie();
  travailleur ??= import('tesseract.js').then(({ createWorker }) =>
    createWorker('fra', 1, {
      workerPath: '/ocr/worker.min.js',
      // Application installée : un seul cœur est embarqué (les autres variantes sont retirées du paquet, voir
      // scripts/store-android.mjs) ; le moteur principal exige déjà le même jeu d'instructions (SIMD).
      corePath: plateformeNative() ? '/ocr/tesseract-core-simd-lstm.wasm.js' : '/ocr/',
      langPath: '/ocr/',
      // Le paquet Android décompresse les fichiers .gz à la fabrication : le modèle y est embarqué sans ce suffixe.
      gzip: plateformeNative() !== 'android',
      workerBlobURL: false,
      // Modèle gardé par le navigateur (IndexedDB) après le premier chargement.
      cacheMethod: 'write',
      logger: () => {},
      // Une image illisible rejette déjà la lecture en cours : sans ce gestionnaire, tesseract.js relance en plus une exception non rattrapée.
      errorHandler: () => {},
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

const IMAGE_ABIMEE = 'Cette image ne s’ouvre pas : le fichier est sans doute abîmé ou incomplet. Reprenez la photo, ou choisissez-en une autre.';
/** Signature d'un JPEG, d'un PNG ou d'un WebP : des formats que tout navigateur décode. */
const formatCourant = (o: Uint8Array) => (o[0] === 0xff && o[1] === 0xd8) || (o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47)
  || (o[0] === 0x52 && o[1] === 0x49 && o[2] === 0x46 && o[3] === 0x46 && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50);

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
      const photo = await imageDepuisOctets(image);
      const lirePage = photo ? await moteurDePage() : null;
      // Tesseract n'est démarré que s'il sert : format d'image que la page ne sait pas décoder, ou relais du moteur principal.
      let w: Travailleur | null = lirePage ? null : await ocrPret().catch((e: unknown) => {
        // Aucun des deux moteurs n'a pu se charger et il n'y a pas de réseau : on le dit en clair.
        if (!navigator.onLine) throw new ErreurUtilisateur('L’outil de lecture n’est pas encore sur ce téléphone et il n’y a pas de réseau. Reconnectez-vous une fois, puis reprenez la photo.');
        throw e;
      });
      const reconnaitre = async (g: Gris, mode: ModeLecture) => {
        w ??= await ocrPret();
        if (modeActuel !== mode) { await w.setParameters(reglagesLecture(mode) as never); modeActuel = mode; }
        const c = canvasDepuisGris(g);
        try { return (await w.recognize(c, {}, { text: true, blocks: true })).data as unknown as ResultatTesseract; } finally { liberer(c); }
      };
      if (!photo) {
        // JPEG, PNG ou WebP que le navigateur n'a pas su ouvrir : le fichier est abîmé (photo coupée, transfert interrompu).
        // Tesseract n'y lirait rien de plus ; on le dit en clair plutôt qu'une « erreur interne ».
        if (typeof createImageBitmap === 'function' && formatCourant(image)) throw new ErreurUtilisateur(IMAGE_ABIMEE);
        w ??= await ocrPret();
        const { pageDepuisResultat } = await import('../../../src/extraction/ocrCommun.js');
        const r = await w.recognize(new Blob([image.slice().buffer]), {}, { text: true, blocks: true }).catch(() => { throw new ErreurUtilisateur(IMAGE_ABIMEE); });
        return pageDepuisResultat(r.data as unknown as ResultatTesseract);
      }
      return await lirePhoto(photo, reconnaitre, { ...(options?.redressee ? { redressee: true } : {}), ...(options?.nettete !== undefined ? { nettete: options.nettete } : {}), lirePage });
    } finally {
      enCours--;
      if (!enCours) { arreterMinuterie(); minuterie = setTimeout(libererOcr, INACTIVITE_OCR_MS); }
    }
  },
};

/**
 * Photo du compteur (relevé rapide du kilométrage) : PP-OCR seul, sans recherche de feuille ni redressement.
 * Sans moteur PP-OCR sur l'appareil, rien n'est lu : la saisie au clavier prend le relais.
 */
export async function lireCompteurNavigateur(photo: Blob, options: { precedent?: number | null } = {}): Promise<LectureCompteur> {
  enCours++;
  try {
    const image = await imageDepuisOctets(photo, 1600);
    const lirePage = image ? await moteurDePage() : null;
    if (!image || !lirePage) return { km: null, unite: 'km', confiance: 0, candidats: [], raison: 'aucun_nombre' };
    return await lireCompteurImage(image, lirePage, options);
  } finally {
    enCours--;
    if (!enCours) { arreterMinuterie(); minuterie = setTimeout(libererOcr, INACTIVITE_OCR_MS); }
  }
}
