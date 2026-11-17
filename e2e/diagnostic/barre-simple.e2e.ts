import { test, expect, entrerDemo } from '../outils.js';
for (const sombre of [false, true]) test(`barre simple ${sombre ? 'sombre' : 'clair'}`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  if (sombre) await page.emulateMedia({ colorScheme: 'dark' });
  await entrerDemo(page);
  await page.getByRole('button', { name: 'Fermer la notification' }).first().click().catch(() => undefined);
  const s = sombre ? 'sombre' : 'clair';
  await page.screenshot({ path: `/tmp/claude-0/barre-${s}-accueil.png` });
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /Réglages/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Réglages' })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `/tmp/claude-0/barre-${s}-reglages.png` });
  await page.getByRole('heading', { name: 'Mes données' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/claude-0/barre-${s}-reglages-bas.png` });
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `/tmp/claude-0/barre-${s}-scanner.png` });
});
