import fs from 'node:fs';
import { test, expect, zonesSysteme } from '../outils.js';

/**
 * Captures des écrans hors thème à 320 × 568 (texte 100 % et 130 %), barres du téléphone dessinées.
 * Ce n'est pas un test : DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/petits-ecrans.e2e.ts
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/petits-ecrans';
test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });

for (const texte of (process.env.TEXTES ?? "100,130").split(",").map(Number)) {
  test(`petits écrans, texte ${texte} %`, async ({ page }) => {
    test.setTimeout(240_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    await zonesSysteme(page, 'iphone', true);
    if (process.env.SOMBRE) await page.emulateMedia({ colorScheme: 'dark' });
    if (texte !== 100) await page.addInitScript((t) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }); }, texte);
    await page.goto('/');
    await page.getByRole('button', { name: /voiture de démo/i }).click();
    await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    const attendre = () => expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
    for (const cle of (process.env.PAGES ?? 'cockpit,garage,agenda,historique,personnaliser,sauvegarde,validation').split(',')) {
      await page.goto(`/#/${cle}`); await attendre(); await page.waitForTimeout(500);
      await page.screenshot({ path: `${DOSSIER}/${texte}-${cle}.png` });
      await page.screenshot({ path: `${DOSSIER}/${texte}-${cle}-entier.png`, fullPage: true });
    }
    await page.goto('/#/cockpit'); await attendre();
    const notes = page.locator('.carte', { has: page.getByRole('heading', { name: /Notes/ }) }).first();
    await notes.scrollIntoViewIfNeeded().catch(() => undefined); await page.waitForTimeout(300);
    await page.screenshot({ path: `${DOSSIER}/${texte}-notes.png` });
    const pv = page.locator('.carte', { has: page.getByRole('heading', { name: /Contraventions/ }) }).first();
    await pv.scrollIntoViewIfNeeded().catch(() => undefined); await page.waitForTimeout(300);
    await pv.screenshot({ path: `${DOSSIER}/${texte}-contraventions.png` });
    // Relevé du compteur, puis clavier ouvert (la page perd 45 % de sa hauteur).
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Relever le compteur/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    await expect(feuille).toBeVisible(); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-compteur.png` });
    await feuille.locator('input[inputmode=numeric]').focus();
    await page.setViewportSize({ width: 320, height: 312 }); await page.waitForTimeout(400);
    await page.screenshot({ path: `${DOSSIER}/${texte}-compteur-clavier.png` });
    await page.setViewportSize({ width: 320, height: 568 });
  });
}
