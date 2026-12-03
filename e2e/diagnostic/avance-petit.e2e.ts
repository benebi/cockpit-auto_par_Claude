import fs from 'node:fs';
import { test, expect, zonesSysteme } from '../outils.js';

/**
 * Mode avancé à 320 × 568, texte 130 et 150 %, barres du téléphone dessinées (diagnostic, pas un test).
 *   DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/avance-petit.e2e.ts
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/avance-petit';
const PAGES = (process.env.PAGES ?? 'cockpit,historique,journal,demarches,entretien,couts,energie,dossier,achat').split(',');
test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });

for (const texte of (process.env.TEXTES ?? '130,150').split(',').map(Number)) {
  test(`mode avancé, texte ${texte} %`, async ({ page }) => {
    test.setTimeout(240_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    await zonesSysteme(page, 'iphone', true);
    if (process.env.SOMBRE) await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript((t) => {
      try { localStorage.setItem('cockpit.modules', JSON.stringify({ profil: 'complet', actifs: [] })); } catch { /* */ }
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; });
    }, texte);
    await page.goto('/');
    await page.getByRole('button', { name: /voiture de démo/i }).click();
    await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    const coupes: string[] = [];
    for (const cle of PAGES) {
      await page.goto(`/#/${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DOSSIER}/${texte}-${cle}.png`, fullPage: true });
      // Débordements : la page ne doit jamais défiler de côté, aucun élément ne doit dépasser l'écran.
      const d = await page.evaluate(() => {
        const res: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) res.push(`page large de ${document.documentElement.scrollWidth}`);
        for (const e of document.querySelectorAll('#contenu-principal *')) {
          const r = e.getBoundingClientRect();
          if (r.width && r.right > innerWidth + 1 && !e.closest('.puces, [style*="overflow"], .defilement-horizontal')) res.push(`${e.tagName.toLowerCase()}.${(e as HTMLElement).className} dépasse (${Math.round(r.right)})`);
        }
        return res.slice(0, 6);
      });
      coupes.push(...d.map((x) => `${cle} : ${x}`));
    }
    console.log(`DEBORDEMENTS ${texte}\n${coupes.join('\n')}`);
  });
}
