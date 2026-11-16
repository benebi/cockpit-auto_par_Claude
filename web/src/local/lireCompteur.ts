/**
 * Lecture du compteur sur une photo du tableau de bord. Interface convenue avec le fil « lecture des documents » :
 * il remplace ce fichier par la vraie lecture, au même chemin et sous les mêmes noms.
 * Règle : `km` n'est rendu qu'à partir de 0,6 de confiance ; sinon `km` est null et `candidats` (trois au plus) sont proposés d'un geste.
 * Des miles ne sont jamais convertis sans le dire.
 */
export interface LectureCompteur {
  km: number | null;
  unite: 'km' | 'mi';
  confiance: number;
  candidats: number[];
  raison?: 'flou' | 'aucun_nombre' | 'ambigu' | 'journalier_seul';
}

/** Faux tant que la vraie lecture n'est pas livrée : le bouton « Photographier » reste caché, aucun bouton mort. */
export const lectureCompteurDisponible = false;

export async function lireCompteur(_photo: Blob): Promise<LectureCompteur> {
  return { km: null, unite: 'km', confiance: 0, candidats: [], raison: 'aucun_nombre' };
}
