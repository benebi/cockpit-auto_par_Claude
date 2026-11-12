import type { ImageRgba } from '../../src/plateforme/png.js';
import { redresserPhoto } from '../../src/extraction/pretraitement.js';

/** Côté le plus long gardé avant le redressement : au-delà, plus lent sans être plus juste. */
const COTE_MAX = 3000;

/** Pixels d'une image (JPEG, PNG, WEBP), remise à l'endroit selon l'EXIF et réduite si très grande. */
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
    return { largeur: d.width, hauteur: d.height, pixels: new Uint8Array(d.data.buffer) };
  } catch {
    return null;
  }
}

/**
 * Décodage natif réduit (aperçu caviardé) : `echelle` = taille obtenue / taille d'origine, pour replacer les mots de l'OCR.
 * Sans orientation EXIF : les mots ont été placés sur l'image telle qu'elle est rangée dans le coffre (déjà redressée).
 */
export async function imageReduite(octets: Uint8Array, coteMax: number): Promise<{ image: ImageRgba; echelle: number } | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const source = await createImageBitmap(new Blob([octets.slice().buffer]), { imageOrientation: 'from-image' });
    // Les mots de l'OCR sont placés sur l'image lue par imageDepuisOctets (réduite à COTE_MAX) : même repère ici.
    const largeurOrigine = Math.round(source.width * Math.min(1, COTE_MAX / Math.max(source.width, source.height)));
    const e = Math.min(1, coteMax / Math.max(source.width, source.height));
    const l = Math.max(1, Math.round(source.width * e)), h = Math.max(1, Math.round(source.height * e));
    const canvas = document.createElement('canvas');
    canvas.width = l;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, l, h);
    source.close();
    const d = ctx.getImageData(0, 0, l, h);
    return { image: { largeur: l, hauteur: h, pixels: new Uint8Array(d.data.buffer) }, echelle: l / largeurOrigine };
  } catch {
    return null;
  }
}

/** Image → JPEG. */
async function enJpeg(image: ImageRgba, qualite = 0.9): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = image.largeur;
  canvas.height = image.hauteur;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(image.pixels), image.largeur, image.hauteur), 0, 0);
  return new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', qualite));
}

/**
 * Photo de document prise au téléphone : remise à l'endroit, feuille repérée sur la table, recadrée et redressée
 * (perspective, inclinaison, paysage). L'image gardée comme original est cette page redressée, plus lisible,
 * et c'est elle qui est lue : les preuves surlignées tombent au bon endroit.
 */
export async function preparerPhoto(f: File): Promise<File> {
  if (!/\.(jpe?g|png|webp)$/i.test(f.name)) return f;
  const image = await imageDepuisOctets(f);
  if (!image) return f;
  try {
    const r = redresserPhoto(image);
    const blob = await enJpeg(r.image);
    if (!blob) return f;
    const prete = new File([blob], f.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg', lastModified: f.lastModified });
    redressees.add(prete);
    return prete;
  } catch {
    return f;
  }
}

/** Photos déjà redressées ici : la lecture optique les lit telles quelles, sans refaire le redressement. */
const redressees = new WeakSet<File>();
export const estRedressee = (f: File) => redressees.has(f);
