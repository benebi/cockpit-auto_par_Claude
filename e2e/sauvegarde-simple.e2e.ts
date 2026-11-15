import { test, expect, entrerDemo, allerPage } from './outils.js';

test.describe('Sauvegarde et menu en mode Essentiel', () => {
  test('sauvegarde : un bouton d’abord, pas d’alarme, la technique derrière « Pourquoi ? »', async ({ page }) => {
    await entrerDemo(page);
    await allerPage(page, /Sauvegarde/);
    await expect(page.getByText(/Aucune sauvegarde pour l’instant/)).toBeVisible();
    await expect(page.getByText(/tout est perdu/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Enregistrer une sauvegarde/ })).toBeVisible();
    // Le journal technique n'est pas montré en Essentiel.
    await expect(page.getByText('Journal des modifications')).toHaveCount(0);
    const protection = page.locator('.protection-donnees');
    await expect(protection).toBeVisible();
    if (await protection.getByRole('button', { name: 'Demander la protection' }).count()) {
      await expect(protection.getByRole('button', { name: 'Demander la protection' })).toBeHidden();
      await protection.getByText('Pourquoi ?').click();
      await expect(protection.getByRole('button', { name: 'Demander la protection' })).toBeVisible();
    }
  });

  test('mode Avancé : le journal des modifications reste accessible', async ({ page }) => {
    await entrerDemo(page);
    await allerPage(page, /Plus de fonctions/);
    await page.getByRole('radio', { name: /Avancé/ }).click();
    await allerPage(page, /Sauvegarde/);
    await expect(page.getByText('Journal des modifications')).toBeVisible();
  });

  test('menu : le choix du thème est écrit en toutes lettres', async ({ page }) => {
    await entrerDemo(page);
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Menu/ }).click();
    const theme = page.getByRole('radiogroup', { name: 'Thème' });
    for (const mot of ['Clair', 'Auto', 'Sombre']) await expect(theme.getByText(mot, { exact: true })).toBeVisible();
    await theme.getByRole('radio', { name: 'Sombre' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});
