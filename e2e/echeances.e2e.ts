import { test, expect, ouvrir } from './outils.js';

/** Ce que voit l'utilisateur à l'ouverture quand quelque chose est en retard, et après « C'est fait ». */
test('en retard : la sécurité d’abord sur la tuile, puis tout rentre dans l’ordre après « C’est fait »', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Renault');
  await feuille.locator('input').nth(1).fill('Clio');
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  await expect(page.getByText('Voiture créée')).toBeVisible();

  // Vidange il y a deux ans : la première réponse remplace le message « Voiture créée » et son bouton « Annuler ».
  await feuille.getByRole('button', { name: 'Il y a 2 ans' }).click();
  await feuille.getByRole('button', { name: /C’est fait/ }).click();
  await expect(page.getByText('Voiture créée')).toHaveCount(0);
  // Contrôle technique : date limite dans dix jours.
  await expect(feuille.getByRole('heading', { name: 'Contrôle technique' })).toBeVisible();
  await feuille.locator('input[type=date]').fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10));
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(feuille.getByRole('heading', { name: 'Plaquettes de frein' })).toBeVisible();
  await feuille.getByRole('button', { name: 'Je ne sais pas' }).click();
  // Pneus mesurés sous le minimum légal.
  await expect(feuille.getByRole('heading', { name: 'Pneus' })).toBeVisible();
  await feuille.getByRole('radio', { name: 'Mesurés' }).click();
  await feuille.locator('input[inputmode=decimal]').fill('1,5');
  await feuille.locator('button[type=submit]').click();
  await expect(feuille).toHaveCount(0);

  const tuile = page.locator('.carte-voiture-chiffres');
  const essentiel = page.locator('.carte-essentiel');
  // Deux retards : les pneus (sécurité) passent avant la vidange, comme dans « À faire en premier ».
  await expect(tuile).toContainText(/En retard\s*Pneus/);
  await expect(essentiel).toContainText('4 à prévoir');
  await expect(essentiel.getByRole('button', { name: /Vidange/ })).toContainText(/À faire maintenant.*dépassé depuis 12 mois/s);
  await expect(essentiel.getByRole('button', { name: /Contrôle technique/ })).toContainText(/dans (9|10) jours/);
  await expect(page.locator('.action-principale')).toContainText('Les 4 pneus sous le minimum légal');
  await expect(page.locator('.action-principale')).toContainText(/Votre mesure : 1,5 mm \(\d{2}\/\d{2}\/\d{4}\)\./);

  // Pneus changés : il reste la vidange en retard.
  await essentiel.getByRole('button', { name: /Pneus/ }).click();
  await feuille.locator('button[type=submit]').click();
  await expect(feuille).toHaveCount(0);
  await expect(tuile).toContainText(/En retard\s*Vidange/);
  await expect(page.getByText('Les 4 pneus sous le minimum légal')).toHaveCount(0);

  // Vidange faite : plus rien « en retard », la prochaine est dans un an.
  await essentiel.getByRole('button', { name: /Vidange/ }).click();
  await feuille.getByRole('button', { name: /C’est fait/ }).click();
  await expect(feuille).toHaveCount(0);
  await expect(tuile).not.toContainText('En retard');
  await expect(essentiel.getByRole('button', { name: /Vidange/ })).toContainText(/dans 12 mois/);
});
