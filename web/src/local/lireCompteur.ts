/**
 * Lecture du compteur sur une photo du tableau de bord : place réservée, remplacée telle quelle par la vraie lecture
 * du fil « lecture des documents » (PR 124, même chemin, mêmes noms). `LECTURE_FACTICE` n'existe que dans ce fichier :
 * tant qu'il est là, le bouton « Photographier le compteur » reste caché, aucun bouton mort.
 */
export interface LectureCompteur {
  km: number | null;
  unite: 'km' | 'mi';
  confiance: number;
  candidats: number[];
  raison?: 'flou' | 'aucun_nombre' | 'ambigu' | 'journalier_seul';
}

export const SEUIL_COMPTEUR = 0.6;
export const LECTURE_FACTICE = true;

export async function lireCompteur(_photo: Blob, _options: { precedent?: number | null } = {}): Promise<LectureCompteur> {
  return { km: null, unite: 'km', confiance: 0, candidats: [], raison: 'aucun_nombre' };
}
