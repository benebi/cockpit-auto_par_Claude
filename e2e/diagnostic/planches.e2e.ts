import fs from 'node:fs';
import { test, expect, zonesSysteme } from '../outils.js';

/**
 * Planches comparatives des directions de thème : pour chaque écran, l'original et chaque direction côte à côte,
 * barres du téléphone dessinées. Ce n'est pas un test : il ne tourne que sur demande.
 *   DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/planches.e2e.ts
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/planches';
const DIRECTIONS: [string, string][] = [['0', 'Thème d’origine'], ['a', 'A · Resserré'], ['b', 'B · Premium contrasté'], ['c', 'C · Clair et coloré']];
const ECRANS = ['cockpit', 'garage', 'historique'];

test.use({ deviceScaleFactor: 2 });

for (const theme of ['light', 'dark'] as const) {
  test(`planches ${theme}`, async ({ page, browser }) => {
    test.setTimeout(300_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    const nom = theme === 'light' ? 'clair' : 'sombre';
    await page.emulateMedia({ colorScheme: theme });
    await zonesSysteme(page, 'iphone', true);
    const images: Record<string, string[]> = {};
    for (const [cle] of DIRECTIONS) {
      await page.goto(`/?theme=${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
      const demo = page.getByRole('button', { name: /voiture de démo/i });
      if (await demo.count()) await demo.click();
      for (const ecran of ECRANS) {
        await page.goto(`/?theme=${cle}#/${ecran}`);
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
        await page.waitForTimeout(700);
        // Le message de bienvenue de la démo masquerait le bas de l'écran.
        await page.locator('.fermer-toast').first().click({ timeout: 500 }).catch(() => undefined);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.waitForTimeout(250);
        const fichier = `${DOSSIER}/${nom}-${ecran}-${cle === '0' ? 'origine' : cle}.png`;
        await page.screenshot({ path: fichier });
        (images[ecran] ??= []).push(fs.readFileSync(fichier).toString('base64'));
      }
    }
    const planche = await browser.newPage({ deviceScaleFactor: 1 });
    for (const ecran of ECRANS) {
      const fond = theme === 'light' ? '#dfe3ea' : '#1b1f27';
      const encre = theme === 'light' ? '#10141a' : '#eef0f4';
      await planche.setContent(`<body style="margin:0;padding:28px;background:${fond};font:600 26px system-ui,sans-serif;color:${encre};display:inline-flex;gap:28px">${images[ecran]!.map((b, i) => `<figure style="margin:0"><figcaption style="margin:0 0 14px">${DIRECTIONS[i]![1]}</figcaption><img src="data:image/png;base64,${b}" style="display:block;width:412px;border-radius:28px;box-shadow:0 8px 30px rgba(0,0,0,.25)"></figure>`).join('')}</body>`);
      await planche.locator('body').screenshot({ path: `${DOSSIER}/planche-${ecran}-${nom}.png` });
    }
    await planche.close();
  });
}
