/**
 * « Relever le compteur » s'ouvre de partout : menu, tuile du cockpit, raccourci de l'icône (« #/compteur »).
 * Une seule feuille, posée une fois dans l'application, écoute cette demande.
 */
const NOM = 'cockpit:releve-compteur';

export function demanderReleveCompteur(vehiculeId?: string) {
  window.dispatchEvent(new CustomEvent(NOM, { detail: vehiculeId ?? null }));
}

export function ecouterReleveCompteur(ouvrir: (vehiculeId: string | null) => void): () => void {
  const surDemande = (e: Event) => ouvrir((e as CustomEvent<string | null>).detail);
  window.addEventListener(NOM, surDemande);
  return () => window.removeEventListener(NOM, surDemande);
}
