import { test, entrerDemo, zonesSysteme } from '../outils.js';
/** Diagnostic : zoom navigateur 200 % sur un téléphone de 375 px (188 px utiles) ; captures dans /tmp/claude-0/zoom. */
for (const largeur of [188, 250]) test(`zoom ${largeur}`, async ({ page }) => {
  test.setTimeout(120_000);
  await zonesSysteme(page, 'android', true);
  await page.setViewportSize({ width: largeur, height: Math.round(largeur * 1.78) });
  await entrerDemo(page);
  for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
  for (const p of ['cockpit', 'garage', 'agenda']) { await page.goto(`/#/${p}`); await page.waitForTimeout(800); await page.screenshot({ path: `/tmp/claude-0/zoom/${largeur}-${p}.png`, fullPage: true }); }
});
