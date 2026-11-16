import fs from 'node:fs';
import { test, expect } from '../outils.js';

/**
 * Relevé du texte visible de chaque écran du mode simple (démo, 390 × 844), pour traquer le texte superflu.
 * Ce n'est pas un test : DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/textes-simple.e2e.ts
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/textes-simple';
test.use({ viewport: { width: 390, height: 844 } });

test('textes du mode simple', async ({ page }) => {
  test.setTimeout(240_000);
  fs.mkdirSync(DOSSIER, { recursive: true });
  await page.goto('/');
  fs.writeFileSync(`${DOSSIER}/accueil.txt`, await page.locator('body').innerText());
  await page.getByRole('button', { name: /voiture de démo/i }).click();
  await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
  for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
  const attendre = () => expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
  for (const cle of ['cockpit', 'garage', 'agenda', 'historique', 'personnaliser']) {
    await page.goto(`/#/${cle}`); await attendre(); await page.waitForTimeout(500);
    fs.writeFileSync(`${DOSSIER}/${cle}.txt`, await page.locator('main').innerText());
  }
  await page.goto('/#/cockpit'); await attendre();
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  await barre.getByRole('button', { name: /^Menu/ }).click(); await page.waitForTimeout(300);
  fs.writeFileSync(`${DOSSIER}/menu.txt`, await page.locator('.barre-laterale').innerText());
  await page.keyboard.press('Escape');
  await barre.getByRole('button', { name: 'Ajouter' }).click(); await page.waitForTimeout(300);
  fs.writeFileSync(`${DOSSIER}/ajouter.txt`, await page.getByRole('dialog', { name: 'Ajouter' }).innerText());
  await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Relever le compteur/ }).click(); await page.waitForTimeout(400);
  fs.writeFileSync(`${DOSSIER}/compteur.txt`, await page.getByRole('dialog', { name: 'Relever le compteur' }).innerText());
  await page.keyboard.press('Escape');
  await barre.getByRole('button', { name: 'Ajouter' }).click(); await page.waitForTimeout(300);
  await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click(); await page.waitForTimeout(400);
  fs.writeFileSync(`${DOSSIER}/note.txt`, await page.getByRole('dialog').last().innerText());
});
