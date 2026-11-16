import { redresserPhoto } from '../../src/extraction/pretraitement.js';
import { COTE_MAX, QUALITE_JPEG } from './photo-reglages';
import { decoderPhoto } from './decodage';

/**
 * Préparation d'une photo hors du fil principal : décodage (orientation EXIF), réduction, repérage et redressement
 * de la feuille, puis JPEG. Le redressement d'une photo de 12 à 48 Mpx bloquait l'interface plusieurs secondes.
 * Réponse : { blob, nettete, conseils } (JPEG redressé, netteté de la photo d'origine et conseils de prise de vue), ou { illisible: true } si le navigateur ne sait pas décoder l'image (HEIC
 * sur Chrome), ou { erreur } pour toute autre panne (la page refait alors le travail elle-même).
 */
const portee = self as unknown as { onmessage: ((e: MessageEvent<{ fichier: Blob }>) => void) | null; postMessage: (m: unknown) => void };

portee.onmessage = async (e) => {
  let img: ImageBitmap;
  try {
    img = await decoderPhoto(e.data.fichier, COTE_MAX);
  } catch {
    portee.postMessage({ illisible: true });
    return;
  }
  try {
    const echelle = Math.min(1, COTE_MAX / Math.max(img.width, img.height));
    const l = Math.max(1, Math.round(img.width * echelle));
    const h = Math.max(1, Math.round(img.height * echelle));
    const canvas = new OffscreenCanvas(l, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, l, h);
    img.close();
    const d = ctx.getImageData(0, 0, l, h);
    const r = redresserPhoto({ largeur: d.width, hauteur: d.height, pixels: new Uint8Array(d.data.buffer) });
    const sortie = new OffscreenCanvas(r.image.largeur, r.image.hauteur);
    sortie.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(r.image.pixels), r.image.largeur, r.image.hauteur), 0, 0);
    const blob = await sortie.convertToBlob({ type: 'image/jpeg', quality: QUALITE_JPEG });
    canvas.width = canvas.height = sortie.width = sortie.height = 0;
    portee.postMessage({ blob, nettete: r.nettete, conseils: r.conseils });
  } catch (err) {
    portee.postMessage({ erreur: String(err) });
  }
};
