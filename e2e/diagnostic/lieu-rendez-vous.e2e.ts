import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, zonesSysteme } from '../outils.js';
/**
 * Captures du 5/12 : le centre du dernier contrôle et le garage de la dernière facture, sous la ligne qui approche.
 * OUT=dossier DIAGNOSTIC=1 npx playwright test e2e/diagnostic/lieu-rendez-vous --project=android
 */
const OUT = process.env.OUT ?? '/tmp/lieu';
async function preparer(page: Page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await zonesSysteme(page, 'android', true);
}

test('lieu du dernier rendez-vous sous les lignes qui approchent', async ({ page }) => {
  await preparer(page);
  await entrerDemo(page);
  await page.waitForTimeout(600);
  await page.locator('.toast, [role=status]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).style.display = 'none')).catch(() => {});
  const lieux = page.locator('.essentiel-lieu');
  await expect(lieux.first()).toBeVisible();
  console.log(await lieux.allInnerTexts());
  console.log(await page.locator('.essentiel-lieu a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href)));
  await lieux.first().evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 330));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/lieu-accueil.png` });
});

test('contrôle technique qui approche : le centre du dernier contrôle', async ({ page }) => {
  await preparer(page);
  // Quatre mois après le chargement de la démo : son contrôle technique approche.
  await page.clock.install({ time: new Date() });
  await entrerDemo(page);
  await page.clock.setSystemTime(new Date(Date.now() + 125 * 86_400_000));
  await page.reload();
  await expect(page.locator('.carte-essentiel')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(600);
  await page.locator('.toast, [role=status]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).style.display = 'none')).catch(() => {});
  const ct = page.locator('li', { has: page.locator('.essentiel-nom', { hasText: 'Contrôle technique' }) }).locator('.essentiel-lieu');
  await expect(ct).toBeVisible();
  console.log(await ct.innerText());
  await ct.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 330));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/lieu-controle-technique.png` });
});
