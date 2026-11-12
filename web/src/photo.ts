import type { ImageRgba } from '../../src/plateforme/png.js';
import { redresserPhoto } from '../../src/extraction/pretraitement.js';
import { COTE_MAX, QUALITE_JPEG } from './photo-reglages';

/** Réduit un canvas à rien : WebKit ne rend sa mémoire qu'ainsi (limite totale des canvas sur iPhone). */
const liberer = (c: HTMLCanvasElement) => { c.width = c.height = 0; };

/** Pixels d'une image (JPEG, PNG, WEBP, HEIC si le navigateur la décode), remise à l'endroit selon l'EXIF et réduite si très grande. */
export async function imageDepuisOctets(octets: Uint8Array | Blob, coteMax = COTE_MAX): Promise<ImageRgba | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const blob = octets instanceof Blob ? octets : new Blob([octets.slice().buffer]);
    const img = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    const e = Math.min(1, coteMax / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * e);
    canvas.height = Math.round(img.height * e);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
    liberer(canvas);
    return { largeur: d.width, hauteur: d.height, pixels: new Uint8Array(d.data.buffer) };
  } catch {
    return null;
  }
}

/** Image → JPEG. */
async function enJpeg(image: ImageRgba, qualite = QUALITE_JPEG): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = image.largeur;
  canvas.height = image.hauteur;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(image.pixels), image.largeur, image.hauteur), 0, 0);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', qualite));
  liberer(canvas);
  return blob;
}

const HEIC = /\.(heic|heif)$/i;
const IMAGE = /\.(jpe?g|png|webp|heic|heif)$/i;

/** Message pour une photo HEIC que ce navigateur ne sait pas décoder (Chrome, Firefox ; Safari, lui, sait). */
export const MESSAGE_HEIC =
  'Photo au format HEIC, que ce navigateur ne sait pas lire. Choisissez-la depuis la galerie (elle est alors convertie en JPEG), ou réglez l’appareil photo sur JPEG (iPhone : Réglages → Appareil photo → Formats → « Le plus compatible »).';

type ReponseTravail = { blob?: Blob; illisible?: boolean; erreur?: string };

/** Redressement dans un worker quand le navigateur le permet (OffscreenCanvas) ; null s'il faut le faire ici. */
async function preparerHorsFil(f: File): Promise<ReponseTravail | null> {
  if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  try {
    if (!new OffscreenCanvas(1, 1).getContext('2d')) return null;
  } catch {
    return null;
  }
  let w: Worker;
  try {
    w = new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  try {
    return await new Promise<ReponseTravail | null>((ok) => {
      w.onmessage = (e: MessageEvent<ReponseTravail>) => ok(e.data);
      w.onerror = (e) => { e.preventDefault(); ok(null); };
      w.postMessage({ fichier: f });
    });
  } finally {
    w.terminate();
  }
}

/**
 * Photo de document prise au téléphone : remise à l'endroit, feuille repérée sur la table, recadrée et redressée
 * (perspective, inclinaison, paysage). L'image gardée comme original est cette page redressée, plus lisible,
 * et c'est elle qui est lue : les preuves surlignées tombent au bon endroit.
 * Le travail se fait hors du fil principal quand c'est possible. Une photo HEIC est convertie en JPEG si le
 * navigateur sait la décoder ; sinon, une erreur explique quoi faire (jamais « format ignoré » sans explication).
 */
export async function preparerPhoto(f: File): Promise<File> {
  if (!IMAGE.test(f.name)) return f;
  const heic = HEIC.test(f.name);
  const nomJpeg = f.name.replace(/\.\w+$/, '.jpg');
  const enFichier = (blob: Blob) => new File([blob], nomJpeg, { type: 'image/jpeg', lastModified: f.lastModified });

  const horsFil = await preparerHorsFil(f);
  if (horsFil?.blob) return enFichier(horsFil.blob);
  if (horsFil?.illisible && heic) throw new Error(MESSAGE_HEIC);

  const image = await imageDepuisOctets(f);
  if (!image) {
    if (heic) throw new Error(MESSAGE_HEIC);
    return f;
  }
  try {
    const r = redresserPhoto(image);
    const blob = await enJpeg(r.image);
    if (blob) return enFichier(blob);
  } catch {
    /* redressement impossible : on garde la photo telle quelle, sauf une HEIC, qu'il faut convertir */
  }
  if (!heic) return f;
  const brut = await enJpeg(image);
  if (brut) return enFichier(brut);
  throw new Error(MESSAGE_HEIC);
}
