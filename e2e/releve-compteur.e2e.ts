import { test, expect, entrerDemo } from './outils.js';

/** Demande de Ben (16/11) : relever le compteur vite, de partout. Le raccourci de l'icône ouvre directement la feuille. */
test.describe('relever le compteur', () => {
  test.beforeEach(async ({ page }) => {
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
  });

  test('le raccourci « #/compteur » ouvre la feuille ; un chiffre, Entrée, c’est enregistré', async ({ page }) => {
    await page.goto('/#/compteur');
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    await expect(feuille).toContainText(/Dernier relevé : 96.044 km/);
    await expect(page).toHaveURL(/#\/cockpit$/);
    // Pas de bouton photo tant que la lecture du compteur n'est pas livrée : aucun bouton mort.
    await expect(feuille.getByRole('button', { name: /Photographier/ })).toHaveCount(0);
    const champ = feuille.getByLabel(/Kilométrage affiché/);
    await expect(champ).toBeFocused();
    await champ.fill('96000');
    await champ.press('Enter');
    await expect(feuille.getByRole('alert')).toContainText('C’est moins que votre dernier relevé');
    await champ.fill('97 200');
    await champ.press('Enter');
    await expect(feuille).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Compteur.*mettre à jour$/ })).toContainText(/97.200/);
  });

  test('la feuille s’ouvre aussi depuis la tuile du cockpit', async ({ page }) => {
    await page.getByRole('button', { name: /^Compteur.*mettre à jour$/ }).click();
    await expect(page.getByRole('dialog', { name: 'Relever le compteur' })).toBeVisible();
  });
});
