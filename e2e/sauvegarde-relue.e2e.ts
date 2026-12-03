import { test, expect, entrerDemo, zonesSysteme, controleAccessibilite } from './outils.js';

/**
 * Sauvegarde relue juste après sa création : « Sauvegarde vérifiée : N voitures, M documents », pour la sauvegarde
 * simple comme pour la sauvegarde protégée (relue avec son mot de passe). Rien ne déborde à 320 px, texte à 200 %.
 */
const PHRASE = /Sauvegarde vérifiée : \d+ voitures?, \d+ documents?\./;

for (const [largeur, taille] of [[360, 100], [320, 200]] as const) {
  test(`sauvegarde relue, ${largeur} px, texte à ${taille} %`, async ({ page }, info) => {
    test.skip(info.project.name === 'iphone', 'La sauvegarde se télécharge sur Android seulement.');
    await page.setViewportSize({ width: largeur, height: 740 });
    await zonesSysteme(page, 'android', true);
    await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
    await entrerDemo(page);
    await page.goto('/#/journal');
    await page.getByRole('link', { name: /Enregistrer une sauvegarde/ }).click();
    const ligne = page.locator('.sauvegarde-relue');
    await expect(ligne).toContainText(PHRASE, { timeout: 30_000 });
    // La démo a trois voitures (le compte des documents est vérifié dans tests/sauvegarde-relue.test.ts).
    await expect(ligne).toContainText("3\u00a0voitures");
    await expect(page.getByText(/Dernière sauvegarde aujourd’hui/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    if (taille === 100) await controleAccessibilite(page, 'sauvegarde vérifiée');

    await page.getByRole('button', { name: 'Avec un mot de passe' }).click();
    const proteger = page.getByRole('dialog', { name: 'Protéger par un mot de passe' });
    await proteger.locator('#mdp-nouveau').fill('garage-clio-2026');
    await proteger.locator('#mdp-confirmation').fill('garage-clio-2026');
    await proteger.getByRole('checkbox').check();
    await proteger.getByRole('button', { name: /Enregistrer la sauvegarde protégée/ }).click();
    await expect(proteger).toHaveCount(0, { timeout: 30_000 });
    await expect(ligne).toContainText(PHRASE);
  });
}
