import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix } from './outils.js';

/**
 * Accessibilité du mode simple, sur le parcours d'un nouvel utilisateur (les pages de la démo en profil complet
 * sont couvertes par accessibilite.e2e.ts) : accueil vide, premier document, « C'est prêt », questions de l'essentiel,
 * cockpit simple, compteur, ajout, note, confirmation d'une facture, menu, agenda, garage.
 * Sur chaque écran, en thème clair et sombre :
 * - axe-core (WCAG 2.2 A et AA) : aucune violation, quel que soit son niveau (contrastes, noms lus par les lecteurs d'écran) ;
 * - zones tactiles : au moins 44 px de côté ;
 * - texte : jamais sous 12 px (11 px pour les libellés de la barre du bas, sous leur icône).
 * Et avec le texte agrandi à 150 % dans les réglages du téléphone : le parcours se fait jusqu'au bout,
 * sans défilement de côté ni bouton hors d'atteinte.
 */
type Controle = (page: Page, ecran: string) => Promise<void>;

async function controleComplet(page: Page, ecran: string) {
  await page.waitForTimeout(450); // fin des animations d'entrée
  const fenetre = (await page.getByRole('dialog').count()) > 0;
  let axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  if (fenetre) axe = axe.include('[role="dialog"]');
  const violations = (await axe.analyze()).violations.map((v) => `${v.impact} ${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')}`);
  expect.soft(violations, `${ecran} : axe`).toEqual([]);
  const m = await page.evaluate((racine) => {
    const base = document.querySelector(racine) ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'
        && !e.closest('[aria-hidden="true"], .visuellement-cache, [inert], details:not([open]) > :not(summary)');
    };
    const nom = (e: Element) => `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)} »`;
    const cibles = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=radio], [role=tab]')]
      // Lien d'évitement : au clavier seulement. Case à cocher : c'est son libellé entier qui se touche.
      .filter((e) => visible(e) && !e.matches('.lien-evitement'))
      .map((e) => (e.matches('input[type=checkbox], input[type=radio]') ? e.closest('label') ?? e : e))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
      .map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}×${Math.round(r.height)} ${nom(e)}`; });
    const petits: string[] = [];
    for (const e of base.querySelectorAll('*')) {
      if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1)) continue;
      const taille = parseFloat(getComputedStyle(e).fontSize);
      if (taille < (e.closest('.barre-mobile') ? 11 : 12)) petits.push(`${taille}px ${nom(e)}`);
    }
    return { cibles, petits };
  }, fenetre ? '[role="dialog"]' : 'body');
  expect.soft(m.cibles, `${ecran} : zones tactiles sous 44 px`).toEqual([]);
  expect.soft(m.petits, `${ecran} : textes trop petits`).toEqual([]);
}

async function controleTexteAgrandi(page: Page, ecran: string) {
  await page.waitForTimeout(300);
  const trop = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect.soft(trop, `${ecran} : la page défile de côté`).toBeLessThanOrEqual(1);
}

/** Le parcours d'un nouvel utilisateur en mode simple ; `controle` est appelé sur chaque écran. */
async function parcours(page: Page, controle: Controle) {
  const fenetre = page.getByRole('dialog');
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  await ouvrir(page);
  await controle(page, 'accueil vide');

  // Sans document : la feuille « Décrire ma voiture », compléments facultatifs dépliés.
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  await expect(page.getByRole('dialog', { name: 'Décrire ma voiture' })).toBeVisible();
  await controle(page, 'décrire ma voiture');
  await fenetre.getByRole('button', { name: 'Peugeot' }).click();
  await fenetre.getByRole('button', { name: '208', exact: true }).click();
  await controle(page, 'décrire ma voiture, compléments');
  await fenetre.getByRole('button', { name: 'Fermer' }).click();
  await expect(fenetre).toHaveCount(0);

  const tuile = page.getByRole('button', { name: /Charger un document/ });
  const selecteur = await selecteurOuChoix(page, tuile);
  if (selecteur) await selecteur.setFiles(texte('carte-grise.txt'));
  else {
    await controle(page, 'feuille « Charger »');
    await choisirFichier(page, fenetre.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  }
  await expect(fenetre.getByRole('heading', { name: /Votre véhicule est trouvé/ })).toBeVisible({ timeout: 60_000 });
  await controle(page, 'véhicule trouvé');
  await fenetre.getByRole('button', { name: 'Créer mon véhicule' }).click();
  await expect(fenetre.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
  await controle(page, 'c’est prêt');

  await fenetre.getByRole('button', { name: 'Régler mes rappels' }).click();
  const vidange = page.getByRole('dialog', { name: 'Vidange' });
  await expect(vidange).toBeVisible();
  await controle(page, 'question vidange');
  await vidange.getByRole('button', { name: 'Il y a 6 mois' }).click();
  await vidange.getByRole('button', { name: 'C’est fait' }).click();
  await expect(page.getByRole('dialog', { name: 'Contrôle technique' })).toBeVisible();
  await controle(page, 'question contrôle technique');
  await fenetre.getByRole('button', { name: /Passer/ }).click();
  await expect(page.getByRole('dialog', { name: 'Plaquettes de frein' })).toBeVisible();
  await controle(page, 'question plaquettes');
  await fenetre.getByRole('button', { name: /Passer/ }).click();
  await expect(page.getByRole('dialog', { name: 'Pneus' })).toBeVisible();
  await controle(page, 'question pneus');
  await fenetre.getByRole('button', { name: 'Fermer' }).click();
  await expect(fenetre).toHaveCount(0);
  await controle(page, 'cockpit simple');

  await page.getByRole('button', { name: /^Compteur/ }).click();
  await expect(fenetre).toBeVisible();
  await controle(page, 'feuille compteur');
  await page.keyboard.press('Escape');
  await barre.getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByRole('dialog', { name: 'Ajouter' })).toBeVisible();
  await controle(page, 'feuille « Ajouter »');
  await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
  await expect(fenetre.getByRole('textbox')).toBeVisible();
  await controle(page, 'feuille note');
  await page.keyboard.press('Escape');

  await barre.getByRole('button', { name: 'Ajouter' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await expect(fenetre.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await controle(page, 'confirmation de la facture');
  await fenetre.getByRole('button', { name: 'Oui, c’est ça' }).click();
  await expect(fenetre).toHaveCount(0);

  await barre.getByRole('button', { name: /^Menu/ }).click();
  await expect(page.locator('.barre-laterale.ouverte')).toBeVisible();
  await controle(page, 'menu');
  await page.keyboard.press('Escape');
  for (const cle of ['agenda', 'garage']) {
    await page.goto(`/#/${cle}`);
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
    await controle(page, `page ${cle}`);
  }
}

for (const schema of ['light', 'dark'] as const) {
  test(`mode simple, thème ${schema === 'light' ? 'clair' : 'sombre'} : contrastes, noms, zones tactiles et tailles de texte sur tout le parcours`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' }); // animations d'entrée coupées : on mesure l'écran posé
    await parcours(page, controleComplet);
  });
}

test('mode simple, texte agrandi à 150 % : le parcours se fait jusqu’au bout, sans défilement de côté', async ({ page }) => {
  test.setTimeout(240_000);
  // Texte agrandi dans les réglages du téléphone : Chrome Android grossit tout le texte de la page.
  await page.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:150%;text-size-adjust:150%}'; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); });
  await parcours(page, controleTexteAgrandi);
});
