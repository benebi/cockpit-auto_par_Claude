import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, ouvrir, zonesSysteme, valider } from '../outils.js';
/**
 * Captures de l'essai du 4 décembre (375 × 812, barre d'état Android affichée) : OUT=dossier DIAGNOSTIC=1 npx playwright test e2e/diagnostic/essai-4-decembre --project=android
 */
const OUT = process.env.OUT ?? '/tmp/essai';
async function preparer(page: Page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await zonesSysteme(page, 'android', true);
}
const fermerMessages = async (page: Page) => { for (const b of await page.getByRole('button', { name: /Fermer le message|Fermer$/ }).all()) await b.click().catch(() => {}); };
const ligne = (page: Page, nom: string) => page.locator('.essentiel-ligne', { has: page.locator('.essentiel-nom', { hasText: nom }) });

test('1 et 2 : accueil de la démo trié, une ligne par sujet, puis « Fait » sur la vidange', async ({ page }) => {
  await preparer(page);
  await entrerDemo(page);
  await page.waitForTimeout(600);
  await page.locator('.toast, [role=status]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).style.display = 'none')).catch(() => {});
  await page.locator('.carte-essentiel').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 260));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/1-accueil-trie.png` });
  // Plus bas : « Autres échéances » ne redit plus plaquettes ni pneus.
  await page.getByRole('heading', { name: 'Autres échéances' }).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 420));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/2-une-ligne-par-sujet.png` });
  // « Fait » sur la vidange : elle descend.
  await ligne(page, 'Vidange').click();
  await valider(page.getByRole('dialog', { name: /Vidange/ }));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(ligne(page, 'Vidange')).toContainText(/Vers 11\d/);
  await page.waitForTimeout(400);
  await page.locator('.toast, [role=status]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).style.display = 'none')).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.carte-essentiel').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 260));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/1b-apres-fait-vidange.png` });
  console.log((await page.locator('.essentiel-nom').allInnerTexts()).join(' | '));
});

test('3 : Clio créée à la main, « Je ne sais pas » partout : chaque ligne a une date', async ({ page }) => {
  await preparer(page);
  await ouvrir(page);
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  const f = page.getByRole('dialog', { name: 'Décrire ma voiture' });
  await f.getByRole('button', { name: 'Renault' }).click();
  await f.getByRole('button', { name: 'Clio' }).click();
  await f.getByRole('button', { name: 'Créer ma voiture' }).click();
  await page.waitForTimeout(1500);
  if (!(await page.getByRole('dialog').count())) await page.getByRole('button', { name: /Répondre aux \d questions/ }).click();
  for (let i = 0; i < 6; i++) {
    const d = page.getByRole('dialog').first();
    if (!(await d.isVisible({ timeout: 4000 }).catch(() => false))) break;
    await page.screenshot({ path: `${OUT}/q-${i}.png` });
    const nsp = d.getByRole('button', { name: 'Je ne sais pas' });
    if (await nsp.count()) { await page.waitForTimeout(600); await nsp.first().click(); } else await d.getByRole('button', { name: /Fermer|Plus tard|Passer/ }).first().click();
    await page.waitForTimeout(700);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.locator('.toast, [role=status]').evaluateAll((els) => els.forEach((e) => (e as HTMLElement).style.display = 'none')).catch(() => {});
  await page.locator('.carte-essentiel').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 200));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/3-je-ne-sais-pas-date.png` });
  console.log(await page.locator('main').innerText());
});
