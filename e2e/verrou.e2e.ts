import { test, expect, entrerDemo, zonesSysteme, controleAccessibilite } from './outils.js';

/**
 * Verrou facultatif (veille du 23/11) : activé dans Réglages, il demande le code à l'ouverture ; mauvais code refusé,
 * bon code ouvre ; il se retire avec le code actuel. Rien ne déborde à 320 px avec le texte à 200 %.
 */
for (const [largeur, taille] of [[360, 100], [320, 200]] as const) {
  test(`verrou à l’ouverture, ${largeur} px, texte à ${taille} %`, async ({ page }) => {
    await page.setViewportSize({ width: largeur, height: 740 });
    await zonesSysteme(page, 'android', true);
    await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Réglages' }).click();
    await page.getByText('Verrouiller l’appli', { exact: true }).click();
    await expect(page.getByText(/s’il est oublié, il faudra effacer les données de l’appli/)).toBeVisible();
    await page.getByLabel('Nouveau code (4 chiffres)').fill('4821');
    await page.getByLabel('Le même code, encore une fois').fill('4812');
    await page.getByRole('button', { name: 'Activer le verrou' }).click();
    await expect(page.getByText('Les deux codes ne sont pas les mêmes.')).toBeVisible();
    await page.getByLabel('Nouveau code (4 chiffres)').fill('4821');
    await page.getByLabel('Le même code, encore une fois').fill('4821');
    await page.getByRole('button', { name: 'Activer le verrou' }).click();
    await expect(page.getByText('Verrou activé', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Appli verrouillée' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navigation rapide' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    if (taille === 100) await controleAccessibilite(page, 'appli verrouillée');
    const code = page.getByLabel('Votre code à 4 chiffres');
    await code.fill('1111');
    await expect(page.getByText(/Code incorrect\. Encore 4 essais/)).toBeVisible();
    await page.getByRole('button', { name: 'Code oublié ?' }).click();
    await expect(page.getByText(/restaurez votre sauvegarde/)).toBeVisible();
    await code.fill('4821');
    await expect(page.getByRole('navigation', { name: 'Navigation rapide' })).toBeVisible();

    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Réglages' }).click();
    await page.getByText('Verrou activé', { exact: true }).click();
    await page.getByLabel('Code actuel, pour retirer le verrou').fill('4821');
    await page.getByRole('button', { name: 'Retirer le verrou' }).click();
    await expect(page.getByText('Verrou retiré.')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Navigation rapide' })).toBeVisible();
  });
}
