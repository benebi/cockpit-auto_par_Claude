import fs from 'node:fs';
import { test, expect, zonesSysteme, ouvrir } from '../outils.js';

/**
 * Captures du premier lancement à 320 × 568 (texte 100 et 130 %, clair ou sombre avec SOMBRE=1), barres du téléphone dessinées :
 * accueil, « Décrire ma voiture », première question de l'essentiel, cockpit de la voiture neuve.
 * Ce n'est pas un test : DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/premier-lancement.e2e.ts
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/premier-lancement';
test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });

for (const texte of [100, 130]) {
  test(`premier lancement, texte ${texte} %`, async ({ page }) => {
    test.setTimeout(120_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    await zonesSysteme(page, 'iphone', true);
    if (process.env.SOMBRE) await page.emulateMedia({ colorScheme: 'dark' });
    if (texte !== 100) await page.addInitScript((t) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }); }, texte);
    await ouvrir(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-accueil.png` });
    await page.screenshot({ path: `${DOSSIER}/${texte}-accueil-entier.png`, fullPage: true });
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await expect(feuille).toBeVisible(); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-decrire.png` });
    await feuille.getByRole('group', { name: 'Marques proposées' }).getByRole('button', { name: 'Renault' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DOSSIER}/${texte}-decrire-marque.png` });
    await feuille.getByRole('group', { name: 'Modèles proposés' }).getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    const vidange = page.getByRole('dialog', { name: 'Vidange' });
    await expect(vidange).toBeVisible(); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-question-vidange.png` });
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    for (const d of await page.getByRole('dialog').all()) await d.getByRole('button', { name: 'Fermer' }).click().catch(() => undefined);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-cockpit-neuf.png` });
    await page.screenshot({ path: `${DOSSIER}/${texte}-cockpit-neuf-entier.png`, fullPage: true });
  });
}
