/**
 * Double touche (essai à froid du 17/11) : la première touche fait apparaître un autre bouton sous le doigt
 * (ligne qui remonte après un retrait, bouton « + » sous une feuille qui se ferme, lien de calendrier),
 * et la seconde le déclenche sans que personne l'ait voulu. Une touche presque au même endroit, dans le même
 * instant, sur un autre élément que la première, est ignorée. Le clavier (detail 0) n'est jamais filtré.
 */
const DELAI_MS = 400;
const RAYON_PX = 16;
const CIBLE = 'button, a[href], [role="button"], [role="menuitem"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], summary, label, input[type="checkbox"], input[type="radio"]';

export function garderDoubleTouche(racine: Document = document) {
  let derniere: { t: number; x: number; y: number; el: Element } | null = null;
  racine.addEventListener('click', (e) => {
    if (e.detail === 0 || (window as unknown as { __sansGardeDoubleTouche?: boolean }).__sansGardeDoubleTouche) return;
    const el = (e.target as Element | null)?.closest?.(CIBLE) ?? null;
    const maintenant = performance.now();
    const p = derniere;
    if (el && p && maintenant - p.t < DELAI_MS && Math.hypot(e.clientX - p.x, e.clientY - p.y) < RAYON_PX && p.el !== el && !p.el.contains(el) && !el.contains(p.el)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (el) derniere = { t: maintenant, x: e.clientX, y: e.clientY, el };
  }, true);
}
