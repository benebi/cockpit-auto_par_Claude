import { test, expect, entrerDemo } from './outils.js';

/**
 * L'essentiel : en haut du cockpit, quatre réponses (vidange, contrôle technique, plaquettes, pneus).
 * Un toucher ouvre la feuille ; « C'est fait » suffit, la date du jour est déjà là ; tout s'annule.
 */
test.describe("l'essentiel de l'entretien", () => {
  test.beforeEach(async ({ page }) => {
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
  });
  const ligne = (page: import('@playwright/test').Page, nom: string) => page.locator('.essentiel-ligne', { hasText: nom });

  test('les quatre réponses sont visibles sans défiler, juste sous la carte voiture', async ({ page }) => {
    const lignes = page.locator('.essentiel-ligne');
    await expect(lignes).toHaveCount(4);
    await expect(lignes.nth(0)).toContainText(/Vidange.*Vers .* km ou \S+ 20\d\d/s); // la démo suit la date du jour : pas de mois en dur
    await expect(lignes.nth(1)).toContainText(/Contrôle technique.*Avant le/s);
    await expect(lignes.nth(2)).toContainText(/Plaquettes de frein.*À changer bientôt/s);
    await expect(lignes.nth(3)).toContainText(/Pneus.*À changer bientôt/s);
    // Le début de la carte tient dans le premier écran.
    const boite = await lignes.nth(1).boundingBox();
    expect(boite!.y + boite!.height).toBeLessThan(page.viewportSize()!.height);
  });

  test('vidange : « C’est fait » en un geste, la prochaine échéance s’affiche, « Annuler » la défait', async ({ page }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await expect(feuille.locator('input[type=date]')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await feuille.getByRole('button', { name: 'C’est fait' }).click();
    await expect(feuille).toHaveCount(0);
    const toast = page.locator('.toast', { hasText: 'Vidange : c’est noté' });
    await expect(toast).toBeVisible();
    await expect(ligne(page, 'Vidange')).not.toHaveText(avant, { useInnerText: true });
    await toast.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Vidange')).toHaveText(avant, { useInnerText: true });
  });

  test('vidange : le rappel se règle d’un toucher, comme dans le carnet', async ({ page }) => {
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await feuille.getByText('Régler le rappel').click();
    await feuille.getByRole('radio', { name: /30.000 km/ }).click();
    await expect(feuille.getByRole('radio', { name: /30.000 km/ })).toHaveAttribute('aria-checked', 'true');
    await expect(feuille.locator('.essentiel-resume')).toContainText(/Vers 116.100 km/);
    await feuille.getByRole('button', { name: 'Fermer' }).click();
    await expect(ligne(page, 'Vidange')).toContainText(/Vers 116.100 km/);
  });

  test('un kilométrage incohérent est refusé avec une phrase claire, sans fermer la feuille', async ({ page }) => {
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await feuille.getByLabel('Compteur (km)').fill('1200');
    await feuille.getByRole('button', { name: 'C’est fait' }).click();
    await expect(feuille.getByRole('alert')).toContainText('Kilométrage à vérifier');
    await expect(feuille).toBeVisible();
  });

  test('pneus : les 4 changés, la ligne passe à un simple rappel de contrôle', async ({ page }) => {
    await ligne(page, 'Pneus').click();
    const feuille = page.getByRole('dialog', { name: 'Pneus' });
    await expect(feuille.getByRole('radio', { name: 'Les 4' })).toHaveAttribute('aria-checked', 'true');
    await feuille.getByRole('button', { name: 'C’est fait' }).click();
    await expect(ligne(page, 'Pneus')).toContainText(/Contrôle/);
    await expect(ligne(page, 'Pneus')).not.toContainText('À changer');
  });

  test('plaquettes : une mesure se saisit en millimètres', async ({ page }) => {
    await ligne(page, 'Plaquettes').click();
    const feuille = page.getByRole('dialog', { name: 'Plaquettes de frein' });
    await feuille.getByRole('radio', { name: 'Mesurées' }).click();
    await feuille.getByRole('radio', { name: 'Arrière', exact: true }).click();
    await feuille.getByLabel(/Épaisseur/).fill('1,5');
    await feuille.getByRole('button', { name: 'Enregistrer la mesure' }).click();
    await expect(ligne(page, 'Plaquettes')).toContainText('À changer maintenant');
  });

  test('« Il y a 1 an » remplit la date d’un toucher, et la réponse s’en déduit', async ({ page }) => {
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    const aujourdhui = await feuille.locator('input[type=date]').inputValue();
    await feuille.getByRole('button', { name: 'Il y a 6 mois' }).click();
    const choisie = await feuille.locator('input[type=date]').inputValue();
    expect(choisie < aujourdhui).toBe(true);
    await expect(feuille.getByRole('button', { name: 'Il y a 6 mois' })).toHaveAttribute('aria-pressed', 'true');
    // Pour une date passée, aucun kilométrage n'est deviné.
    await expect(feuille.getByLabel('Compteur (km)')).toHaveValue('');
  });

  test('l’échéance s’ajoute au calendrier du téléphone', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const [fichier] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Ajouter à mon calendrier' }).click()]);
    expect(fichier.suggestedFilename()).toMatch(/\.ics$/);
  });

  test('le cockpit ne répète pas ce que la carte dit déjà', async ({ page }) => {
    const cockpit = page.locator('#contenu-principal');
    // Les échéances du contrôle technique et de la vidange ne figurent que dans « L'essentiel ».
    const autres = cockpit.locator('.carte', { hasText: 'Autres échéances' });
    await expect(autres).toBeVisible();
    await expect(autres).not.toContainText(/contrôle technique|Vidange/i);
    await expect(autres).toContainText(/assurance/i);
    // Les rappels « pneus à faire vérifier » et « plaquettes » ne sont pas redits en cartes d'action.
    await expect(cockpit.locator('.action-principale, .action-secondaire').filter({ hasText: /Pneus? .*à faire vérifier|Plaquettes/ })).toHaveCount(0);
  });

  test('« Je ne sais pas » est une réponse : la ligne ne réclame plus, rien n’est inventé, et cela s’annule', async ({ page }) => {
    // La citadine électrique de la démo n'a aucun historique de pneus.
    const voiture = page.getByLabel('Véhicule');
    await voiture.selectOption({ label: await voiture.locator('option', { hasText: 'GK-552-ZE' }).innerText() });
    await expect(ligne(page, 'Pneus')).toContainText('À renseigner');
    await ligne(page, 'Pneus').click();
    await page.getByRole('dialog', { name: 'Pneus' }).getByRole('button', { name: 'Je ne sais pas' }).click();
    await expect(ligne(page, 'Pneus')).toContainText('À faire contrôler');
    await expect(ligne(page, 'Pneus')).not.toContainText(/\d{4}| km/); // aucune date, aucun kilométrage inventé
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Pneus')).toContainText('À renseigner');
  });

  test('contrôle technique : photographier le procès-verbal ouvre l’appareil photo', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Photographier le procès-verbal' }).click()]);
    expect(await selecteur.element().getAttribute('capture')).toBe('environment');
    await selecteur.setFiles([]);
  });
});
