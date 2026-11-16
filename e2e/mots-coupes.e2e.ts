import { test, expect, entrerDemo } from './outils.js';

/**
 * Petit écran et texte agrandi : aucun mot ne se coupe en plein milieu (« Essenti / el »), sur aucune page du mode simple.
 * Un mot coupé vient d'une colonne trop étroite pour la taille du texte : la mise en page doit passer sur une colonne.
 */
const PAGES = ['cockpit', 'garage', 'agenda', 'historique', 'personnaliser'];
for (const [largeur, taille] of [[320, 130], [320, 150], [375, 150]] as const) {
test(`${largeur} px, texte à ${taille} % : aucun mot coupé en deux`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: largeur, height: 640 });
  await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
  await entrerDemo(page);
  for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
  const coupes: string[] = [];
  for (const cle of PAGES) {
    await page.goto(`/#/${cle}`);
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
    await page.waitForTimeout(400);
    const trouves = await page.evaluate(() => {
      const res: string[] = [];
      const marche = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT);
      const r = document.createRange();
      for (let n = marche.nextNode(); n; n = marche.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest('details:not([open]) > :not(summary), [hidden], select, input, textarea, .plaque')) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        const texte = n.textContent ?? '';
        for (const m of texte.matchAll(/[\p{L}\p{N}’'-]{4,}/gu)) {
          r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
          const lignes = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
          if (lignes.size > 1 && !m[0].includes('-')) res.push(m[0]);
        }
      }
      return res;
    });
    coupes.push(...trouves.map((m) => `${cle} : « ${m} »`));
  }
  expect(coupes).toEqual([]);
});
}
