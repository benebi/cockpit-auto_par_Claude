import type { Page } from '@playwright/test';
import { test, expect, entrerDemo } from './outils.js';

/**
 * Petit écran et texte agrandi : aucun mot ne se coupe en plein milieu (« Essenti / el »), sur aucune page du mode simple.
 * Un mot coupé vient d'une colonne trop étroite pour la taille du texte : la mise en page doit passer sur une colonne.
 */
const motsCoupes = (page: Page, racine: string) => page.evaluate((sel) => {
  const res: string[] = [];
  const marche = document.createTreeWalker(document.querySelector(sel) ?? document.body, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('details:not([open]) > :not(summary), [hidden], select, input, textarea, .plaque')) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const texte = n.textContent ?? '';
    for (const m of texte.matchAll(/[\p{L}’'-]{3,}|[\p{L}\p{N}’'-]{4,}|\p{N}{2,}/gu)) {
      r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      const lignes = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
      if (lignes.size > 1 && !m[0].includes('-')) res.push(m[0]);
    }
  }
    return res;
}, racine);

// L'agenda compte aussi le calendrier (masqué aux lecteurs d'écran, mais vu) : « LU / N. » ou « 1 / 6 » y étaient coupés.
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
    const trouves = await motsCoupes(page, 'main');
    coupes.push(...trouves.map((m) => `${cle} : « ${m} »`));
  }
  // Feuilles du mode simple : Ajouter, Écrire une note, Relever le compteur.
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  await page.goto('/#/cockpit');
  await barre.getByRole('button', { name: 'Ajouter' }).click(); await page.waitForTimeout(350);
  coupes.push(...(await motsCoupes(page, '.feuille')).map((m) => `Ajouter : « ${m} »`));
  await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Relever le compteur/ }).click(); await page.waitForTimeout(350);
  coupes.push(...(await motsCoupes(page, '.feuille')).map((m) => `compteur : « ${m} »`));
  await page.keyboard.press('Escape');
  await barre.getByRole('button', { name: 'Ajouter' }).click(); await page.waitForTimeout(350);
  await page.getByRole('button', { name: /Écrire une note/ }).click(); await page.waitForTimeout(350);
  coupes.push(...(await motsCoupes(page, '.feuille')).map((m) => `note : « ${m} »`));
  expect(coupes).toEqual([]);
});
}

/** Mode avancé : ses pages ont plus de colonnes (trois tuiles, répartitions, onglets), à vérifier de même. */
const PAGES_AVANCEES = ['cockpit', 'historique', 'journal', 'demarches', 'entretien', 'couts', 'energie', 'dossier'];
for (const [largeur, taille] of [[320, 130], [320, 150]] as const) {
  test(`mode avancé, ${largeur} px, texte à ${taille} % : aucun mot coupé en deux`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: largeur, height: 640 });
    await page.addInitScript((t) => {
      try { localStorage.setItem('cockpit.modules', JSON.stringify({ profil: 'complet', actifs: [] })); } catch { /* stockage indisponible */ }
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; });
    }, taille);
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    const coupes: string[] = [];
    for (const cle of PAGES_AVANCEES) {
      await page.goto(`/#/${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
      await page.waitForTimeout(400);
      coupes.push(...(await motsCoupes(page, 'main')).map((m) => `${cle} : « ${m} »`));
    }
    expect(coupes).toEqual([]);
  });
}
