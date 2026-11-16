import fs from 'node:fs';
import { test, expect, zonesSysteme, entrerDemo, ouvrir } from '../outils.js';

/**
 * Feuilles d'ajout à 320 × 568, texte 100, 130 et 150 %, barres du téléphone dessinées.
 * Ce n'est pas un test : DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/feuilles.e2e.ts
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/feuilles';
test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });

for (const texte of [100, 130, 150]) {
  test(`feuilles d'ajout, texte ${texte} %`, async ({ page }) => {
    test.setTimeout(120_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    await zonesSysteme(page, 'iphone', true);
    if (process.env.SOMBRE) await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript((t) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }); }, texte);
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-decrire.png` });
    await page.keyboard.press('Escape');
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
    await barre.getByRole('button', { name: 'Ajouter' }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-ajouter.png` });
    await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Écrire une note/ }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-note.png` });
    await page.keyboard.press('Escape');
    await barre.getByRole('button', { name: 'Ajouter' }).click(); await page.waitForTimeout(300);
    await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Relever le compteur/ }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-compteur.png` });
    await expect(page.getByRole('dialog', { name: 'Relever le compteur' })).toBeVisible();
  });
}
