/**
 * Demande d'ouvrir la série de questions de « L'essentiel » dès que la carte s'affiche
 * (après la création du véhicule, la carte n'est pas encore à l'écran : la demande attend).
 */
/** Heure de la demande : passé trente secondes sans carte à l'écran, elle est oubliée. */
let demande = 0;
const NOM = 'cockpit:essentiel-questions';

export function demanderQuestionsEssentiel() {
  demande = Date.now();
  window.dispatchEvent(new Event(NOM));
}

/** À appeler par la carte : `lancer` est appelé une fois par demande, tout de suite si elle attendait déjà. */
export function ecouterQuestionsEssentiel(lancer: () => void): () => void {
  const consommer = () => { const recente = Date.now() - demande < 30_000; demande = 0; if (recente) lancer(); };
  consommer();
  window.addEventListener(NOM, consommer);
  return () => window.removeEventListener(NOM, consommer);
}
