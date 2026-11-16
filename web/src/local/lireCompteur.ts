/**
 * Relevé rapide du kilométrage : lecture d'une photo du compteur, entièrement sur le téléphone.
 * `km` n'est rendu que si la lecture est sûre (confiance ≥ 0,6) ; sinon `candidats` (au plus trois) sont à proposer
 * d'un geste, et la saisie au clavier reste toujours possible. Les miles ne sont jamais convertis.
 * Raisons : 'flou' (reprendre la photo), 'aucun_nombre', 'ambigu' (plusieurs totaux possibles),
 * 'journalier_seul' (seul le compteur journalier est visible : photographier le total).
 */
import type { LectureCompteur } from '../../../src/extraction/compteur.js';

export type { LectureCompteur } from '../../../src/extraction/compteur.js';
export { SEUIL_COMPTEUR } from '../../../src/extraction/compteur.js';

/** La vraie lecture est livrée : le bouton « Photographier » du relevé est visible. */
export const lectureCompteurDisponible = true;

/** Le moteur OCR n'est chargé qu'au premier relevé : l'ouverture de l'application n'en paie pas le prix. */
export async function lireCompteur(photo: Blob, options: { precedent?: number | null } = {}): Promise<LectureCompteur> {
  const { lireCompteurNavigateur } = await import('./lecteur');
  return lireCompteurNavigateur(photo, options);
}
