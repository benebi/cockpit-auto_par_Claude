import { test, expect, entrerDemo } from './outils.js';

/**
 * Essai à froid 61 (texte agrandi à 130 %, écran de 375×667) : dans « Écrire une note », le champ était serré entre
 * le micro et « Noter » (on ne lisait que la fin de la phrase), et le choix de la voiture en tête coupait le nom.
 */
for (const [nom, css] of [
  ['texte agrandi 130 %', 'html{-webkit-text-size-adjust:130%;text-size-adjust:130%}'],
  ['police du système 130 %', 'html{font-size:130%}'],
] as const) {
  test(`note et choix de la voiture lisibles, ${nom} (375×667)`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.addInitScript((c) => { const s = document.createElement('style'); s.textContent = c; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); }, css);
    await entrerDemo(page);
    const choix = page.getByRole('combobox', { name: 'Véhicule' });
    expect((await choix.boundingBox())!.width, 'le choix de la voiture prend la largeur laissée par la recherche').toBeGreaterThan(280);

    await page.getByRole('button', { name: 'Ajouter', exact: true }).last().click();
    await page.getByRole('button', { name: /Écrire une note/ }).click();
    const feuille = page.getByRole('dialog');
    const champ = feuille.getByRole('textbox').first();
    await expect(champ).toBeVisible();
    const largeurFeuille = (await feuille.boundingBox())!.width;
    expect((await champ.boundingBox())!.width, 'le champ de la note prend toute la ligne').toBeGreaterThan(largeurFeuille * 0.8);
    const noter = feuille.getByRole('button', { name: 'Noter' });
    expect((await noter.boundingBox())!.y, '« Noter » sous le champ').toBeGreaterThan((await champ.boundingBox())!.y + 20);
  });
}
