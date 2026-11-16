import { test, expect, entrerDemo } from './outils.js';

// « Relever le compteur » se trouve sans chercher : dans le menu et dans la feuille « Ajouter » (demande de Ben, 16/11/2026).
test('« Relever le compteur » s’ouvre depuis le menu et depuis « Ajouter »', async ({ page }) => {
  await entrerDemo(page);
  for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });

  await barre.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Relever le compteur' }).click();
  const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
  await expect(feuille).toBeVisible();
  await feuille.getByRole('button', { name: 'Fermer' }).click();
  await expect(feuille).toHaveCount(0);

  await barre.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Relever le compteur/ }).click();
  await expect(page.getByRole('dialog', { name: 'Relever le compteur' })).toBeVisible();
});
