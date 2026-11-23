import { test, expect, entrerDemo, controleAccessibilite, controleOrdre } from './outils.js';

/**
 * Parcours simplifié (planche validée par Ben le 17/11/2026) : la barre du bas n'a que trois gestes,
 * Accueil, Scanner et Réglages ; tout le reste se trouve sous Réglages, « Plus de fonctions ».
 */
const barre = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Navigation rapide' });

test('barre du bas : Accueil, Scanner, Réglages, rien d’autre', async ({ page }) => {
  await entrerDemo(page);
  await expect(barre(page).getByRole('button')).toHaveText([/Accueil/, /Scanner/, /Réglages/]);
  await expect(barre(page).getByRole('button', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page');
  await barre(page).getByRole('button', { name: 'Scanner' }).click();
  const feuille = page.getByRole('dialog', { name: 'Scanner' });
  await expect(feuille.getByRole('button', { name: /appareil photo/ })).toBeVisible();
  await expect(feuille.getByRole('button', { name: /^Choisir/ }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(feuille).toBeHidden();
});

test('Réglages : prévenir, vidange, voitures, sauvegarde, et « Plus de fonctions » ouvre tout le reste', async ({ page }) => {
  await entrerDemo(page);
  await barre(page).getByRole('button', { name: /^Réglages/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeVisible();
  await expect(barre(page).getByRole('button', { name: /^Réglages/ })).toHaveAttribute('aria-current', 'page');
  const main = page.locator('main');
  await expect(main.getByRole('link', { name: /Ajouter à mon calendrier/ })).toHaveAttribute('href', /agenda\.ics$/);
  // Me prévenir : un mois et une semaine avant par défaut, le jour même sur demande ; le choix reste après rechargement.
  await expect(main.getByRole('checkbox', { name: 'Un mois avant' })).toBeChecked();
  await expect(main.getByRole('checkbox', { name: 'Une semaine avant' })).toBeChecked();
  await expect(main.getByRole('checkbox', { name: 'Le jour même' })).not.toBeChecked();
  await main.getByRole('checkbox', { name: 'Le jour même' }).check();
  await page.reload();
  await expect(main.getByRole('checkbox', { name: 'Le jour même' })).toBeChecked();
  // Vidange : le rythme se lit, et se change sur place.
  const vidange = main.locator('details.reglages-repli').filter({ has: page.locator('summary', { hasText: /Tous les|Rythme/ }) });
  await expect(vidange.locator('summary')).toContainText(/Tous les 15.000.km ou 1.an/);
  await vidange.locator('summary').click();
  await expect(vidange.getByRole('radiogroup', { name: 'Tous les combien de kilomètres' }).getByRole('radio', { name: /^15.000.km$/ })).toHaveAttribute('aria-checked', 'true');
  await main.getByRole('button', { name: /Mes voitures/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mon garage' })).toBeVisible();

  await barre(page).getByRole('button', { name: /^Réglages/ }).click();
  await main.getByRole('button', { name: /Sauvegarde/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sauvegarde' })).toBeVisible();

  await barre(page).getByRole('button', { name: /^Réglages/ }).click();
  await main.getByRole('button', { name: /Plus de fonctions/ }).click();
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(menu.getByRole('button', { name: 'Historique' })).toBeVisible();
  await menu.getByRole('button', { name: 'Historique' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Historique' })).toBeVisible();
});

for (const sombre of [false, true]) {
  test(`Réglages lisibles au lecteur d’écran et contrastés, thème ${sombre ? 'sombre' : 'clair'}`, async ({ page }) => {
    if (sombre) await page.emulateMedia({ colorScheme: 'dark' });
    await entrerDemo(page);
    await barre(page).getByRole('button', { name: /^Réglages/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Me prévenir' })).toBeVisible();
    await controleAccessibilite(page, `Réglages (${sombre ? 'sombre' : 'clair'})`);
    await controleOrdre(page, 'Réglages');
  });
}

for (const [largeur, hauteur] of [[280, 653], [320, 568], [412, 915]] as const) {
  test(`Réglages et barre du bas sans rien de coupé (${largeur}×${hauteur})`, async ({ page }) => {
    await page.setViewportSize({ width: largeur, height: hauteur });
    await entrerDemo(page);
    await barre(page).getByRole('button', { name: /^Réglages/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Me prévenir' })).toBeVisible();
    const defauts = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const pb: string[] = [];
      for (const e of document.querySelectorAll<HTMLElement>('main .reglages *, .barre-mobile button span')) {
        const r = e.getBoundingClientRect();
        if (!r.width || e.closest('.visuellement-cache')) continue;
        if (r.right > vw + 1) pb.push(`dépasse : ${e.textContent?.trim().slice(0, 40)}`);
        if (e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') pb.push(`coupé : ${e.textContent?.trim().slice(0, 40)}`);
      }
      return pb;
    });
    expect(defauts).toEqual([]);
    for (const b of await barre(page).getByRole('button').all()) {
      const r = (await b.boundingBox())!;
      expect(Math.min(r.width, r.height), 'cible tactile de la barre').toBeGreaterThanOrEqual(44);
    }
  });
}
