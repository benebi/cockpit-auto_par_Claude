import type { Page } from '@playwright/test';
import { test, expect, entrerDemo } from './outils.js';

/** Texte agrandi dans les réglages du téléphone : tout texte visible grandit avec la taille de base (une taille figée en px ne bouge pas). */
const tailles = (page: Page) => page.evaluate(() => {
  const res: Record<string, number> = {};
  const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let i = 0;
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const el = n.parentElement; if (!el || !(n.textContent ?? '').trim()) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    res[`${el.tagName}.${el.className}|${(n.textContent ?? '').trim().slice(0, 30)}|${i++}`] = parseFloat(getComputedStyle(el).fontSize);
  }
  return res;
});
const ECRANS: [string, (p: Page) => Promise<void>][] = [
  ['cockpit', async (p) => { await p.goto('/#/cockpit'); }],
  ['compteur', async (p) => { await p.goto('/#/compteur'); await expect(p.getByRole('dialog')).toBeVisible(); }],
  ['question CT', async (p) => { await p.goto('/#/cockpit'); await p.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click(); await expect(p.getByRole('dialog')).toBeVisible(); }],
  ['question vidange', async (p) => { await p.goto('/#/cockpit'); await p.locator('.essentiel-ligne', { hasText: 'Vidange' }).click(); await expect(p.getByRole('dialog')).toBeVisible(); }],
  ['note', async (p) => { await p.goto('/#/note'); await p.waitForTimeout(300); }],
  ['garage', async (p) => { await p.goto('/#/garage'); }],
  ['agenda', async (p) => { await p.goto('/#/agenda'); }],
  ['historique', async (p) => { await p.goto('/#/historique'); }],
];
test('chaque texte suit la taille du téléphone', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 412, height: 915 });
  await entrerDemo(page);
  const figes: string[] = [];
  for (const [nom, aller] of ECRANS) {
    const mesure = async (pct: number) => {
      await page.addInitScript((t) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }); }, pct);
      await page.goto('/#/'); await page.reload();
      await aller(page); await page.waitForTimeout(500);
      return tailles(page);
    };
    const a = await mesure(100); const b = await mesure(150);
    expect(Object.keys(a).length, nom).toBeGreaterThan(10);
    for (const [k, v] of Object.entries(a)) if (b[k] && b[k] / v < 1.3) figes.push(`${nom} : ${k.split('|').slice(0, 2).join(' « ')} » ${v}→${b[k]}`);
  }
  expect(figes).toEqual([]);
});
