import path from 'node:path';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { reglagesLecture, pageDepuisResultat, type ModeLecture, type PageOcr, type ResultatTesseract } from './ocrCommun.js';
import { lirePhoto, type LecteurDePage } from './lectureOptique.js';
import { dictionnairePaddle, lirePagePaddle, type MoteurPaddle } from './paddle.js';
import { grisVersRgba } from './pretraitement.js';
import { lireCompteurImage, type LectureCompteur } from './compteur.js';
import { ecrirePng, lirePng, type ImageRgba } from '../plateforme/png.js';

/**
 * OCR entièrement local (tesseract.js + modèle français embarqué dans node_modules).
 * Aucune image ne quitte l'ordinateur et aucun service externe n'est appelé.
 */
type Worker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;
let worker: Promise<Worker> | null = null;

function cheminModeles(): string {
  const require = createRequire(import.meta.url);
  return path.join(path.dirname(require.resolve('@tesseract.js-data/fra/package.json')), process.env.COCKPIT_MODELE_OCR ?? '4.0.0');
}

async function obtenirWorker(cache: string): Promise<Worker> {
  if (!worker) {
    mkdirSync(cache, { recursive: true });
    const { createWorker } = await import('tesseract.js');
    worker = createWorker('fra', 1, { langPath: cheminModeles(), gzip: true, cachePath: cache, logger: () => {} });
  }
  return worker;
}

/** Décode une photo JPEG ou PNG ; null pour un format que l'on ne sait pas décoder ici (WEBP). */
export function decoderImage(octets: Uint8Array): ImageRgba | null {
  if (octets[0] === 0xff && octets[1] === 0xd8) {
    const j = jpeg.decode(octets, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
    return { largeur: j.width, hauteur: j.height, pixels: j.data };
  }
  return lirePng(octets);
}

/**
 * Moteur PP-OCR (onnxruntime-web, WebAssembly : le même que sur le téléphone), chargé à la première photo.
 * COCKPIT_MOTEUR_OCR=tesseract l'écarte ; s'il ne se charge pas, tesseract lit seul.
 */
let paddle: Promise<LecteurDePage | null> | null = null;
export function moteurDePage(): Promise<LecteurDePage | null> {
  if (process.env.COCKPIT_MOTEUR_OCR === 'tesseract') return Promise.resolve(null);
  paddle ??= (async () => {
    const dossier = fileURLToPath(new URL('../../modeles/paddle/', import.meta.url));
    const ort = await import('onnxruntime-web');
    ort.env.wasm.numThreads = Number(process.env.COCKPIT_FILS_OCR ?? 1);
    const [detection, reconnaissance] = await Promise.all(['detection.onnx', 'reconnaissance-latin.onnx'].map((f) => ort.InferenceSession.create(readFileSync(path.join(dossier, f)), { executionProviders: ['wasm'] })));
    const dictionnaire = dictionnairePaddle(readFileSync(path.join(dossier, 'dictionnaire-latin.txt'), 'utf8'));
    const moteur: MoteurPaddle = {
      async detecter(entree, largeur, hauteur) {
        const s = await detection!.run({ [detection!.inputNames[0]!]: new ort.Tensor('float32', entree, [1, 3, hauteur, largeur]) });
        return s[detection!.outputNames[0]!]!.data as Float32Array;
      },
      async reconnaitre(entree, largeur, hauteur) {
        const s = await reconnaissance!.run({ [reconnaissance!.inputNames[0]!]: new ort.Tensor('float32', entree, [1, 3, hauteur, largeur]) });
        const o = s[reconnaissance!.outputNames[0]!]!;
        return { donnees: o.data as Float32Array, pas: o.dims[1]!, classes: o.dims[2]! };
      },
    };
    return ((g, options) => lirePagePaddle(g, moteur, dictionnaire, options)) as LecteurDePage;
  })().catch((e) => { if (process.env.COCKPIT_TRACE_OCR) console.error(e); return null; });
  return paddle;
}

let modeActuel: ModeLecture | null = null;
async function regler(w: Worker, mode: ModeLecture): Promise<void> {
  if (modeActuel === mode) return;
  await w.setParameters(reglagesLecture(mode) as never);
  modeActuel = mode;
}

export async function ocr(image: Uint8Array, cache: string): Promise<PageOcr> {
  const w = await obtenirWorker(cache);
  const photo = decoderImage(image);
  if (!photo) {
    const r = await w.recognize(Buffer.from(image), {}, { text: true, blocks: true });
    return pageDepuisResultat(r.data as ResultatTesseract);
  }
  return lirePhoto(photo, async (g, mode) => {
    await regler(w, mode);
    const r = await w.recognize(Buffer.from(ecrirePng(grisVersRgba(g))), {}, { text: true, blocks: true });
    return r.data as ResultatTesseract;
  }, { lirePage: await moteurDePage() });
}

/** Photo du compteur (relevé rapide du kilométrage) : lue par PP-OCR seul, sans recherche de feuille. */
export async function lireCompteur(image: Uint8Array, options: { precedent?: number | null } = {}): Promise<LectureCompteur> {
  const photo = decoderImage(image);
  const lirePage = await moteurDePage();
  if (!photo || !lirePage) return { km: null, unite: 'km', confiance: 0, candidats: [], raison: 'aucun_nombre' };
  return lireCompteurImage(photo, lirePage, options);
}

export async function arreterOcr(): Promise<void> {
  if (worker) {
    const w = await worker;
    worker = null;
    modeActuel = null;
    await w.terminate();
  }
}
