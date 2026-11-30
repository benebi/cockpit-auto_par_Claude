import { test, expect, ouvrir } from './outils.js';

/** Veille du 30/11 : un diesel propose l'AdBlue dans « Noter » ; un plein avec remise est redit, prix au litre compris. */
test('diesel : « AdBlue » proposé dans « Noter », plein avec remise redit en clair', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Peugeot');
  await feuille.locator('input').nth(1).fill('308');
  await feuille.getByRole('button', { name: 'Diesel' }).click();
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  await expect(feuille.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await expect(async () => {
    if (await feuille.count()) await feuille.getByRole('button', { name: 'Fermer' }).first().click({ timeout: 2_000 });
    await expect(feuille).toHaveCount(0, { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Scanner' }).click();
  await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
  const noter = page.getByRole('dialog', { name: 'Écrire une note' });
  await expect(noter.getByRole('button', { name: 'AdBlue 10 L 15 €' })).toBeVisible();
  await noter.getByRole('textbox').fill('plein 40 L 72 € remise 3 €');
  await noter.getByRole('button', { name: 'Noter' }).click();
  await expect(page.getByText('Plein noté : 40 L, 69,00 € après remise (1,725 €/L).')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
