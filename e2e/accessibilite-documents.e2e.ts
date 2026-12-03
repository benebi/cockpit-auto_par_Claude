import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix, controleAccessibilite, controleOrdre } from './outils.js';

/**
 * Accessibilité des écrans que le parcours principal ne montre pas (mode simple, clair et sombre) :
 * - bilan d'un papier dont rien n'est retenu d'office (facture allemande : phrase à confirmer d'un geste),
 * - complément « kilométrage non lu » (facture anglaise en miles), document non reconnu (rapport TÜV) ;
 * - « À valider » groupé par document, l'historique.
 * Partout : axe-core WCAG 2.2 AA, zones de 44 px, textes de 12 px, ordre de lecture ; et le focus va sur la réponse
 * attendue quand une fenêtre s'ouvre, puis revient sur le bouton qui l'a ouverte quand elle se ferme.
 */
const nomFocus = (page: Page) => page.evaluate(() => {
  const e = document.activeElement as HTMLElement | null;
  return e ? (e.getAttribute('aria-label') || e.innerText || e.tagName).replace(/\s+/g, ' ').trim() : '';
});

async function voiture(page: Page) {
  await ouvrir(page);
  const f = page.getByRole('dialog');
  const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (sel) await sel.setFiles(texte('carte-grise.txt')); else await choisirFichier(page, f.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  const creer = f.getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ });
  await creer.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(500); // une vraie lecture prend plus qu'une demi-seconde (garde contre la double touche)
  await creer.click();
  await f.getByRole('button', { name: 'Aller à l’accueil' }).waitFor();
  await page.waitForTimeout(500);
  await f.getByRole('button', { name: 'Aller à l’accueil' }).click();
  await expect(f).toHaveCount(0);
}

async function importer(page: Page, fichier: string) {
  await page.goto('/#/cockpit');
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte(fichier));
  await expect(page.getByRole('dialog').getByRole('button', { name: /Oui, c’est ça|Terminé/ }).first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(500);
}

for (const schema of ['light', 'dark'] as const) {
  test(`papiers étrangers, « À valider » et historique, thème ${schema === 'light' ? 'clair' : 'sombre'}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' });
    const controle = async (ecran: string) => { await controleAccessibilite(page, ecran); await controleOrdre(page, ecran); };
    const f = page.getByRole('dialog');
    await voiture(page);

    await importer(page, 'frontalier-allemande.txt');
    await expect(f.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible();
    // Rien n'est retenu d'office : jamais « Rien à valider ».
    await expect(f).not.toContainText('Rien à valider');
    expect(await nomFocus(page), 'focus à l’ouverture du bilan').toBe('Oui, c’est ça');
    await controle('facture allemande, phrase à confirmer');
    await page.keyboard.press('Escape');
    await expect(f).toHaveCount(0);

    await importer(page, 'frontalier-anglaise.txt');
    await expect(f).toContainText(/Kilométrage non lu/);
    await controle('facture anglaise, kilométrage à ajouter');
    await page.keyboard.press('Escape');

    await importer(page, 'frontalier-tuv.txt');
    await expect(f.getByRole('heading', { name: 'Qu’est-ce que c’est ?' })).toBeVisible();
    await controle('document non reconnu');
    await page.keyboard.press('Escape');
    await expect(f).toHaveCount(0);

    await page.goto('/#/validation');
    await expect(page.getByRole('heading', { name: /informations? à vérifier/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Tout confirmer \(\d+\)/ }).first()).toBeVisible();
    await controle('à valider, groupé par document');
    // Un geste confirme tout un document ; la page reste lisible et sans violation après.
    await page.getByRole('button', { name: /^Tout confirmer \(\d+\)/ }).first().click();
    await expect(page.locator('.toast', { hasText: /informations confirmées/ })).toBeVisible();
    await controle('à valider, un document confirmé');

    await page.goto('/#/historique');
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
    await controle('historique');
  });
}

test('focus : une fenêtre ouverte prend le focus, et le rend au bouton qui l’a ouverte en se fermant', async ({ page }) => {
  await voiture(page);
  const ajouter = page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' });
  await ajouter.focus();
  await page.keyboard.press('Enter');
  const feuille = page.getByRole('dialog', { name: 'Scanner' });
  await expect(feuille).toBeVisible();
  expect(await feuille.evaluate((d) => d.contains(document.activeElement)), 'le focus entre dans la feuille').toBe(true);
  // Tab reste dans la feuille (piège à focus) : dix tabulations n'en sortent pas.
  for (let i = 0; i < 10; i++) await page.keyboard.press('Tab');
  expect(await feuille.evaluate((d) => d.contains(document.activeElement)), 'le focus reste dans la feuille').toBe(true);
  await page.keyboard.press('Escape');
  await expect(feuille).toHaveCount(0);
  expect(await nomFocus(page), 'le focus revient sur « Scanner »').toMatch(/Scanner/);
});

test('zoom 200 % (188 px) : la barre du bas n’affiche que ses icônes, mais chaque bouton garde son nom', async ({ page }) => {
  await page.setViewportSize({ width: 188, height: 400 });
  await voiture(page);
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  for (const nom of ['Accueil', 'Scanner', /^Réglages/]) await expect(barre.getByRole('button', { name: nom })).toBeVisible();
  // Trois boutons dans 188 px : 44 px chacun est impossible ; chaque bouton garde au moins les 24 px du critère WCAG 2.5.8 (AA).
  for (const b of await barre.getByRole('button').all()) {
    const r = (await b.boundingBox())!;
    expect(Math.min(r.width, r.height), await b.innerText()).toBeGreaterThanOrEqual(24);
  }
  const violations = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id} : ${v.nodes[0]?.target.join(' ')}`);
  expect(violations).toEqual([]);
});
