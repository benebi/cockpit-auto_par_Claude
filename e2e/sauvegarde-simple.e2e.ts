import { test, expect, entrerDemo, allerPage } from './outils.js';

test.describe('Sauvegarde et menu en mode Essentiel', () => {
  test('sauvegarde : un bouton d’abord, pas d’alarme, la technique derrière « Pourquoi ? »', async ({ page }) => {
    await entrerDemo(page);
    await allerPage(page, /Sauvegarde/);
    await expect(page.getByText(/Aucune sauvegarde pour l’instant/)).toBeVisible();
    await expect(page.getByText(/tout est perdu/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Enregistrer une sauvegarde/ })).toBeVisible();
    // Le journal reste accessible (d'autres écrans y renvoient), replié en bas de page.
    await expect(page.getByText('Journal des modifications')).toBeVisible();
    const protection = page.locator('.protection-donnees');
    await expect(protection).toBeVisible();
    if (await protection.getByRole('button', { name: 'Demander la protection' }).count()) {
      await expect(protection.getByRole('button', { name: 'Demander la protection' })).toBeHidden();
      await protection.getByText('Pourquoi ?').click();
      await expect(protection.getByRole('button', { name: 'Demander la protection' })).toBeVisible();
    }
  });

  test('menu : le choix du thème est écrit en toutes lettres', async ({ page }) => {
    await entrerDemo(page);
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Menu/ }).click();
    const theme = page.getByRole('radiogroup', { name: 'Thème' });
    for (const mot of ['Clair', 'Auto', 'Sombre']) await expect(theme.getByText(mot, { exact: true })).toBeVisible();
    await theme.getByRole('radio', { name: 'Sombre' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
  test('menu : la taille du texte se choisit dans l’appli, en plus du réglage du téléphone, et reste après rechargement', async ({ page }) => {
    await entrerDemo(page);
    const taillePx = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const base = await taillePx();
    const ouvrirMenu = () => page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Menu/ }).click();
    await ouvrirMenu();
    const choix = page.getByRole('radiogroup', { name: 'Taille du texte' });
    for (const mot of ['Normal', 'Grand', 'Très grand']) await expect(choix.getByText(mot, { exact: true })).toBeVisible();
    await expect(choix.getByRole('radio', { name: /normal/ })).toHaveAttribute('aria-checked', 'true');
    await choix.getByRole('radio', { name: 'Texte très grand' }).click();
    expect(await taillePx()).toBeCloseTo(base * 1.3, 0);
    // Tout le texte suit : les tailles sont en rem.
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
    expect(await taillePx()).toBeCloseTo(base * 1.3, 0);
    await ouvrirMenu();
    await expect(choix.getByRole('radio', { name: 'Texte très grand' })).toHaveAttribute('aria-checked', 'true');
    await choix.getByRole('radio', { name: /normal/ }).click();
    expect(await taillePx()).toBeCloseTo(base, 0);
  });
});
