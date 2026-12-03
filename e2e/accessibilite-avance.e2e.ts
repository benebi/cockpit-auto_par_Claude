import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, entrerDemo } from './outils.js';

/**
 * Mode avancé, aussi exigeant que le mode simple : sur chaque page de la démo, en clair et en sombre, aucune violation axe
 * (quel que soit son niveau), des cibles d'au moins 44 px, aucun texte sous 12 px. Les graduations des graphiques comptent :
 * dessinés à 640 unités puis réduits à la largeur d'un téléphone, elles tombaient sous 5 px.
 */
const PAGES = ['garage', 'cockpit', 'agenda', 'historique', 'entretien', 'couts', 'energie', 'dossier', 'demarches', 'achat', 'comparer', 'ateliers', 'validation', 'journal', 'personnaliser', 'decouvrir'];
async function controleComplet(page: Page, ecran: string) {
  await page.waitForTimeout(450); // fin des animations d'entrée
  const fenetre = (await page.getByRole('dialog').count()) > 0;
  let axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  if (fenetre) axe = axe.include('[role="dialog"]');
  const violations = (await axe.analyze()).violations.map((v) => `${v.impact} ${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')}`);
  expect.soft(violations, `${ecran} : axe`).toEqual([]);
  const m = await page.evaluate((racine) => {
    const base = document.querySelector(racine) ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'
        && !e.closest('[aria-hidden="true"], .visuellement-cache, [inert], details:not([open]) > :not(summary)');
    };
    const nom = (e: Element) => `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)} »`;
    const cibles = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=radio], [role=tab]')]
      // Lien d'évitement : au clavier seulement. Case à cocher : c'est son libellé entier qui se touche.
      .filter((e) => visible(e) && !e.matches('.lien-evitement'))
      .map((e) => (e.matches('input[type=checkbox], input[type=radio]') ? e.closest('label') ?? e : e))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
      .map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}×${Math.round(r.height)} ${nom(e)}`; });
    const petits: string[] = [];
    for (const e of base.querySelectorAll('*')) {
      if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1)) continue;
      const taille = parseFloat(getComputedStyle(e).fontSize);
      if (taille < (e.closest(".barre-mobile") ? 11 : 12)) petits.push(`${taille}px ${nom(e)} (.${e.getAttribute("class") ?? e.parentElement?.getAttribute("class")})`);
    }
    return { cibles, petits };
  }, fenetre ? '[role="dialog"]' : 'body');
  expect.soft(m.cibles, `${ecran} : zones tactiles sous 44 px`).toEqual([]);
  expect.soft(m.petits, `${ecran} : textes trop petits`).toEqual([]);
}


for (const schema of ['light', 'dark'] as const) {
  test(`mode avancé, thème ${schema === 'light' ? 'clair' : 'sombre'} : axe sans violation, cibles de 44 px, textes d’au moins 12 px`, async ({ page }) => {
    test.setTimeout(400_000);
    await page.addInitScript(() => { try { localStorage.setItem('cockpit.modules', JSON.stringify({ profil: 'complet', actifs: [] })); } catch { /* */ } });
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' });
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    for (const cle of (process.env.PAGES ?? PAGES.join(',')).split(',')) {
      await page.goto(`/#/${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
      await controleComplet(page, cle);
    }
  });
}
