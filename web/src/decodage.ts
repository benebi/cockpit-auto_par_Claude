/**
 * Décodage économe d'une photo de téléphone. Une photo de 48 à 108 Mpx décodée en entier occupe 200 à 430 Mo de mémoire
 * avant même d'être réduite : sur un téléphone modeste, l'onglet est fermé par le système. Les dimensions sont lues dans
 * l'en-tête du JPEG, et le navigateur décode directement à la taille utile.
 */

/** Dimensions d'un JPEG lues dans son en-tête, et s'il est couché (orientation EXIF 5 à 8 : largeur et hauteur échangées à l'affichage). */
export function tailleJpeg(o: Uint8Array): { largeur: number; hauteur: number; couchee: boolean } | null {
  if (o[0] !== 0xff || o[1] !== 0xd8) return null;
  let couchee = false;
  let i = 2;
  while (i + 9 < o.length) {
    if (o[i] !== 0xff) return null;
    const marque = o[i + 1]!;
    if (marque === 0xff) { i++; continue; }
    const longueur = (o[i + 2]! << 8) | o[i + 3]!;
    if (longueur < 2) return null;
    // SOF0 à SOF15, sauf DHT (C4), JPG (C8) et DAC (CC) : hauteur puis largeur.
    if (marque >= 0xc0 && marque <= 0xcf && marque !== 0xc4 && marque !== 0xc8 && marque !== 0xcc) {
      const hauteur = (o[i + 5]! << 8) | o[i + 6]!, largeur = (o[i + 7]! << 8) | o[i + 8]!;
      return largeur && hauteur ? { largeur, hauteur, couchee } : null;
    }
    if (marque === 0xe1 && o[i + 4] === 0x45 && o[i + 5] === 0x78 && o[i + 6] === 0x69 && o[i + 7] === 0x66) {
      const orientation = orientationExif(o, i + 10, i + 2 + longueur);
      if (orientation !== null) couchee = orientation >= 5 && orientation <= 8;
    }
    i += 2 + longueur;
  }
  return null;
}

/** Étiquette 0x0112 du premier répertoire TIFF, entre `debut` (en-tête TIFF) et `fin`. */
function orientationExif(o: Uint8Array, debut: number, fin: number): number | null {
  if (debut + 8 > fin || fin > o.length) return null;
  const petit = o[debut] === 0x49 && o[debut + 1] === 0x49;
  if (!petit && !(o[debut] === 0x4d && o[debut + 1] === 0x4d)) return null;
  const u16 = (p: number) => (petit ? o[p]! | (o[p + 1]! << 8) : (o[p]! << 8) | o[p + 1]!);
  const u32 = (p: number) => (petit ? (o[p]! | (o[p + 1]! << 8) | (o[p + 2]! << 16) | (o[p + 3]! << 24)) >>> 0 : ((o[p]! << 24) | (o[p + 1]! << 16) | (o[p + 2]! << 8) | o[p + 3]!) >>> 0);
  const repertoire = debut + u32(debut + 4);
  if (repertoire + 2 > fin) return null;
  const n = u16(repertoire);
  for (let k = 0; k < n; k++) {
    const p = repertoire + 2 + k * 12;
    if (p + 12 > fin) return null;
    if (u16(p) === 0x0112) return u16(p + 8);
  }
  return null;
}

/** Taille à demander au décodeur pour que le plus grand côté tienne dans `coteMax` ; null s'il n'y a rien à réduire. */
export function tailleReduite(t: { largeur: number; hauteur: number; couchee: boolean }, coteMax: number): { largeur: number; hauteur: number } | null {
  const l = t.couchee ? t.hauteur : t.largeur, h = t.couchee ? t.largeur : t.hauteur;
  const e = coteMax / Math.max(l, h);
  return e >= 1 ? null : { largeur: Math.max(1, Math.round(l * e)), hauteur: Math.max(1, Math.round(h * e)) };
}

/**
 * Photo décodée à l'endroit (EXIF), directement réduite quand c'est un grand JPEG. Si le navigateur ne rend pas la taille
 * demandée (réduction non prise en charge, ou appliquée avant l'orientation), la photo est décodée en entier comme avant.
 */
export async function decoderPhoto(fichier: Blob, coteMax: number): Promise<ImageBitmap> {
  try {
    const taille = tailleJpeg(new Uint8Array(await fichier.slice(0, 262144).arrayBuffer()));
    const cible = taille && tailleReduite(taille, coteMax);
    if (cible) {
      // Une seule dimension demandée : le navigateur garde les proportions. S'il réduit avant de remettre la photo à l'endroit
      // (photo couchée), le résultat n'a pas la taille attendue et on décode en entier, au lieu d'obtenir une photo étirée
      // aux bonnes dimensions que rien ne permettrait de repérer.
      const img = await createImageBitmap(fichier, { imageOrientation: 'from-image', resizeWidth: cible.largeur, resizeQuality: 'high' });
      if (Math.abs(img.width - cible.largeur) <= 1 && Math.abs(img.height - cible.hauteur) <= 1) return img;
      img.close();
    }
  } catch {
    /* décodage ordinaire ci-dessous */
  }
  return createImageBitmap(fichier, { imageOrientation: 'from-image' });
}
