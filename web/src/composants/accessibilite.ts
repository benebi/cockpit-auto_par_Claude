import { useEffect, useLayoutEffect } from 'react';

const FOND = '.app > .principal, .app > .barre-mobile, .app > .lien-evitement';
const GROUPES = '[role="radiogroup"], [role="tablist"]';
const OPTIONS = '[role="radio"], [role="tab"]';

const poserInert = (oui: boolean) => {
  for (const e of document.querySelectorAll<HTMLElement>(FOND)) e.inert = oui;
};

/**
 * Comportements d'accessibilité transverses, branchés une seule fois par l'application :
 * - menu plein écran du téléphone : tant qu'il est ouvert, le reste de l'appli est inerte (un lecteur d'écran
 *   ne lit plus la page cachée dessous) ; toucher l'entrée de la page déjà affichée le referme ;
 * - groupes d'options (role=radiogroup, role=tablist) : les flèches, Début et Fin passent d'une option à l'autre
 *   et la choisissent, partout où un composant ne le fait pas déjà lui-même.
 */
export function useAccessibiliteApp(menuOuvert: boolean, setMenuOuvert: (ouvert: boolean) => void) {
  // Posé après la mémorisation du focus d'origine par useDialogue (effet déclaré avant celui-ci)…
  useEffect(() => {
    if (!menuOuvert) return;
    poserInert(true);
    const nav = document.getElementById('navigation-principale');
    const surClic = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest('.nav-lien[aria-current="page"]')) setMenuOuvert(false);
    };
    nav?.addEventListener('click', surClic);
    return () => nav?.removeEventListener('click', surClic);
  }, [menuOuvert, setMenuOuvert]);
  // … et retiré avant que useDialogue ne rende le focus au bouton Menu (un effet de mise en page passe avant).
  useLayoutEffect(() => {
    if (!menuOuvert) poserInert(false);
    return () => poserInert(false);
  }, [menuOuvert]);

  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      const option = (e.target as HTMLElement | null)?.closest<HTMLElement>(OPTIONS);
      const groupe = option?.closest<HTMLElement>(GROUPES);
      if (!option || !groupe) return;
      const items = [...groupe.querySelectorAll<HTMLElement>(OPTIONS)].filter((x) => !x.hasAttribute('disabled'));
      const i = items.indexOf(option);
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (/Right|Down/.test(e.key) ? 1 : -1) + items.length) % items.length;
      e.preventDefault();
      items[j]!.focus();
      items[j]!.click();
    };
    document.addEventListener('keydown', clavier);
    return () => document.removeEventListener('keydown', clavier);
  }, []);
}
