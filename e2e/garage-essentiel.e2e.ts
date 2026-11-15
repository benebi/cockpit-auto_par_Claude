import { test, expect, entrerDemo } from './outils.js';

// Garage en mode Essentiel : chaque carte dit la voiture, son compteur et la chose à faire. L'argent et la consommation sont en Avancé.
test('garage, mode Essentiel : ni dépenses ni consommation, et la chose à faire n’est pas répétée', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrerDemo(page);
  await page.goto('/#/garage');
  const cartes = page.locator('.vehicule-garage');
  await expect(cartes).toHaveCount(3);
  await expect(page.getByText(/sur 12 mois/)).toHaveCount(0);
  await expect(page.getByText(/\/100 km/)).toHaveCount(0);
  await expect(page.getByText('Chiffres du garage')).toHaveCount(0);
  // Le compteur reste, et la chose à faire aussi.
  const peugeot = cartes.filter({ hasText: 'PEUGEOT 308' });
  await expect(peugeot.locator('.faits-garage')).toContainText(/km/);
  await expect(peugeot.locator('.prioritaire-garage')).toContainText(/avis de contravention/);
  // L'amende est déjà la chose à faire : sa date n'est pas redite dessous.
  await expect(peugeot.locator('.faits-garage')).not.toContainText(/Amende/);

  // En Avancé, les chiffres reviennent.
  await page.goto('/#/personnaliser');
  await page.getByRole('radio', { name: /Avancé/ }).click();
  await page.goto('/#/garage');
  await expect(page.getByText(/sur 12 mois/).first()).toBeVisible();
  await expect(page.getByText('Chiffres du garage')).toBeVisible();
});
