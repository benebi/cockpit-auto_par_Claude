import type { Page } from '@playwright/test';
import { test, expect, ouvrir, entrerDemo, zonesSysteme, chevauchements } from '../outils.js';

/**
 * Diagnostic : « Moto ou scooter » à la création (toutes tailles, barre d'état), puis essai à froid « relever le compteur »
 * et « noter une réparation » en mode simple. Captures et textes de chaque écran ; défauts listés en fin de test.
 */
const motsCoupes = (page: Page) => page.evaluate(() => {
  const res: string[] = [];
  const base = document.querySelector('[role="dialog"]') ?? document.querySelector('main');
  if (!base) return res;
  const marche = document.createTreeWalker(base, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('details:not([open]) > :not(summary), [hidden], select, input, textarea, .plaque')) continue;
    for (const m of (n.textContent ?? '').matchAll(/[\p{L}’'-]{3,}|\p{N}{2,}/gu)) {
      r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      if (new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size > 1 && !m[0].includes('-')) res.push(m[0]);
    }
  }
  return res;
});

for (const [largeur, taille, schema] of [[280, 100, 'light'], [320, 150, 'dark'], [360, 200, 'light'], [412, 130, 'dark']] as const) {
  test(`moto ou scooter : ${largeur} px, ${taille} %, ${schema}`, async ({ page }) => {
    test.setTimeout(120_000);
    await zonesSysteme(page, 'android');
    await page.setViewportSize({ width: largeur, height: 740 });
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' });
    await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
    const defauts: string[] = [];
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const f = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    for (const [marque, modele] of [['Honda', 'PCX 125'], ['Yamaha', 'MT-07']] as const) {
      await f.getByRole('textbox', { name: 'Marque' }).fill(marque);
      await f.getByRole('textbox', { name: 'Modèle' }).fill(modele);
      const groupe = f.getByRole('group', { name: 'Moto ou scooter' });
      await expect(groupe).toBeVisible();
      await groupe.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `/tmp/claude-0/moto/${largeur}-${taille}-${schema}-${marque}.png` });
      console.log('MOTO', largeur, taille, marque, (await groupe.innerText()).replace(/\n+/g, ' | '));
      defauts.push(...(await motsCoupes(page)).map((m) => `${marque} : mot coupé « ${m} »`));
      defauts.push(...(await chevauchements(page, 'android')).filter((z) => !z.startsWith('sous la barre de gestes')).map((z) => `${marque} : ${z}`));
      const cote = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (cote > 1) defauts.push(`${marque} : défile de côté ${cote} px`);
    }
    console.log('DEFAUTS', JSON.stringify(defauts));
  });
}

test('essai à froid : relever le compteur puis noter une réparation (mode simple)', async ({ page }) => {
  test.setTimeout(180_000);
  await zonesSysteme(page, 'android');
  await page.setViewportSize({ width: 360, height: 780 });
  let n = 0;
  const d = page.getByRole('dialog');
  const cap = async (nom: string) => { await page.waitForTimeout(600); await page.screenshot({ path: `/tmp/claude-0/froid2/${String(++n).padStart(2, '0')}-${nom}.png` }); const t = (await d.count()) ? await d.first().innerText() : await page.locator('main').innerText(); const toasts = await page.locator('.toast').allInnerTexts(); console.log(`ECRAN ${n} ${nom} :: ${t.replace(/\n+/g, ' | ').slice(0, 900)}${toasts.length ? ` || TOAST ${toasts.join(' / ').replace(/\n+/g, ' | ')}` : ''}`); };
  await entrerDemo(page);
  for (const x of await page.locator('.fermer-toast').all()) await x.click({ force: true }).catch(() => undefined);
  await cap('cockpit');
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  await barre.getByRole('button', { name: 'Scanner' }).click();
  await cap('ajouter');
  await d.getByRole('button', { name: /Relever le compteur/ }).click();
  await cap('compteur');
  const champ = d.getByLabel(/Kilométrage affiché/);
  const avant = await d.innerText();
  const km = Number((/(\d[\d\s  ]{3,})\s?km/.exec(avant)?.[1] ?? '90000').replace(/\D/g, '')) + 1200;
  await champ.fill(String(km));
  await cap('compteur-rempli');
  await d.locator('button[type=submit]').click();
  await cap('compteur-enregistre');
  await barre.getByRole('button', { name: 'Scanner' }).click();
  await d.getByRole('button', { name: /Écrire une note/ }).click();
  await cap('note');
  await d.getByRole('textbox').first().fill('Plaquettes avant changées au garage hier, 185 €');
  await cap('note-remplie');
  await d.getByRole('button', { name: /Noter/ }).click();
  await cap('note-enregistree');
  for (let i = 0; i < 2 && (await d.count()); i++) { await cap(`apres-note-${i}`); const b = d.getByRole('button', { name: /Oui|C’est ça|Enregistrer|Terminé|Fermer/ }).first(); if (await b.count()) await b.click(); else break; }
  await page.goto('/#/cockpit');
  await cap('cockpit-fin');
  await page.goto('/#/historique');
  await cap('historique');
});
