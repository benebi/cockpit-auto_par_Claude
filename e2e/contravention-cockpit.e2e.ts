import { test, expect, entrerDemo } from './outils.js';

/**
 * Carte Contraventions du cockpit : deux boutons à la fois (payer, déjà réglée), le reste se déplie.
 */
test('contravention : payer en avant, « Déjà réglée » propose les trois suites, « Contestée » range l’avis', async ({ page }) => {
  await entrerDemo(page);
  for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
  const carte = page.locator('.carte', { has: page.getByRole('heading', { name: /Contraventions/ }) }).first();
  await expect(carte.getByRole('link', { name: /Payer sur amendes\.gouv\.fr/ })).toBeVisible();
  await expect(carte.getByRole('button', { name: 'Contestée' })).toHaveCount(0);
  await expect(carte.getByRole('link', { name: /Contester ou désigner/ })).toBeHidden();
  await carte.getByText('Montants, délais, contester').click();
  await expect(carte.getByRole('link', { name: /Contester ou désigner sur antai\.gouv\.fr/ })).toBeVisible();
  const regle = carte.getByRole('button', { name: 'Déjà réglée' });
  await regle.click();
  await expect(regle).toHaveAttribute('aria-expanded', 'true');
  await carte.getByRole('group', { name: 'Comment l’avis a été réglé' }).getByRole('button', { name: 'Contestée' }).click();
  await expect(carte.locator('.badge.ok', { hasText: 'Contestée' })).toBeVisible();
  await expect(carte.getByRole('button', { name: 'Déjà réglée' })).toHaveCount(0);
});
