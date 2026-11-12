import { useEffect, useRef } from 'react';

/**
 * Bouton Retour (Android, geste retour, Retour du navigateur) : il ferme la feuille, le menu ou la fenêtre
 * ouverte au lieu de changer la page derrière.
 *
 * Chaque calque ouvert ajoute une entrée d'historique (même adresse) qui porte le nombre de calques ouverts.
 * Sur « popstate », on ferme les calques en trop par rapport à l'entrée atteinte. Un calque fermé autrement
 * (bouton ×, Échap, action) retire son entrée par history.back(), pour qu'aucune entrée fantôme ne reste.
 * history.back() est asynchrone : un calque ouvert juste après (« Ajouter » → « Noter ») attend que ce retour
 * soit fait avant d'ajouter sa propre entrée, sinon le retour l'emporterait.
 * La navigation par hash (#/page) n'est pas touchée : elle crée des entrées sans calque, qui ferment tout.
 */
interface Calque { fermer: () => void; pousse: boolean }
const pile: Calque[] = [];
let retoursAttendus = 0;
let ecoute = false;

const niveau = (etat: unknown) => {
  const n = (etat as { calques?: unknown } | null)?.calques;
  return typeof n === 'number' ? n : 0;
};

function pousser(c: Calque) {
  history.pushState({ ...(history.state ?? {}), calques: pile.indexOf(c) + 1 }, '');
  c.pousse = true;
}

function ecouter() {
  if (ecoute || typeof window === 'undefined') return;
  ecoute = true;
  window.addEventListener('popstate', (e) => {
    if (retoursAttendus > 0) {
      // Fin d'un retour demandé par la fermeture d'un calque : les calques ouverts entre-temps prennent leur entrée.
      retoursAttendus--;
      if (!retoursAttendus) for (const c of pile) if (!c.pousse) pousser(c);
      return;
    }
    const atteint = niveau(e.state);
    while (pile.length > atteint) pile.pop()!.fermer();
  });
}

/** Nombre de calques ouverts représentés dans l'entrée d'historique courante. */
export const calquesDansHistorique = () => (typeof history === 'undefined' ? 0 : niveau(history.state));

/** Tant que `ouvert`, le bouton Retour appelle `fermer` au lieu de quitter la page. */
export function useRetourFerme(ouvert: boolean, fermer: (() => void) | undefined) {
  const rappel = useRef(fermer);
  rappel.current = fermer;
  const actif = ouvert && !!fermer;
  useEffect(() => {
    if (!actif) return;
    ecouter();
    const calque: Calque = { fermer: () => rappel.current?.(), pousse: false };
    pile.push(calque);
    const profondeur = pile.length;
    if (!retoursAttendus) pousser(calque);
    return () => {
      const i = pile.indexOf(calque);
      if (i < 0) return; // déjà fermé par Retour : son entrée n'existe plus
      pile.splice(i, 1);
      // Fermé autrement : on retire son entrée, si c'est encore elle qui est affichée.
      if (calque.pousse && niveau(history.state) >= profondeur) {
        retoursAttendus++;
        history.back();
      }
    };
  }, [actif]);
}
