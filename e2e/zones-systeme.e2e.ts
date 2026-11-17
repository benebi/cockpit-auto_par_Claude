import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, ouvrir, zonesSysteme, chevauchements, TELEPHONES } from './outils.js';

/**
 * Appli affichée bord à bord (installée sur l'écran d'accueil, ou emballée pour les stores) : rien ne doit se lire
 * ni se toucher sous l'heure, l'encoche ou la barre de gestes du téléphone, ni à l'arrivée sur un écran, ni après
 * avoir fait défiler, ni dans le menu, une feuille ou la fiche d'un document.
 * Retour de Ben du 15/11/2026 : « la barre du haut est gênée par l'heure, l'icône du wifi ». Les navigateurs de test
 * ne dessinent pas ces zones : ce test les simule (Chromium seulement).
 */
const PAGES = ['cockpit', 'garage', 'agenda', 'historique', 'journal', 'personnaliser', 'validation'];

async function allerA(page: Page, cle: string) {
  await page.goto(`/#/${cle}`);
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
  await page.waitForTimeout(400);
}

for (const profil of Object.keys(TELEPHONES) as (keyof typeof TELEPHONES)[]) {
  test.describe(`téléphone ${profil} bord à bord`, () => {
    test.beforeEach(async ({ page }) => {
      test.skip(!(await zonesSysteme(page, profil)), 'marges du système non simulables dans ce navigateur');
    });

    test(`${profil} : accueil et pages, en haut de page puis après défilement`, async ({ page }) => {
      test.setTimeout(180_000);
      await ouvrir(page);
      expect.soft(await chevauchements(page, profil), 'accueil').toEqual([]);
      await entrerDemo(page);
      for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
      for (const cle of PAGES) {
        await allerA(page, cle);
        expect.soft(await chevauchements(page, profil), `${cle}, haut de page`).toEqual([]);
        await page.evaluate(() => window.scrollBy(0, 260));
        await page.waitForTimeout(150);
        expect.soft(await chevauchements(page, profil), `${cle}, après défilement`).toEqual([]);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(150);
        expect.soft(await chevauchements(page, profil), `${cle}, bas de page`).toEqual([]);
      }
    });

    test(`${profil} : menu, feuilles et fiche d’un document`, async ({ page }) => {
      await entrerDemo(page);
      for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
      const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
      await barre.getByRole('button', { name: /^Menu/ }).click();
      await expect(page.locator('.barre-laterale.ouverte')).toBeVisible();
      expect.soft(await chevauchements(page, profil), 'menu').toEqual([]);
      // Petit écran et texte « Très grand » : le menu défile, et son haut ne passe pas sous l'heure.
      const ecran = page.viewportSize();
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByRole('radio', { name: 'Texte très grand' }).click();
      await page.evaluate(() => { const b = document.querySelector('.barre-laterale.ouverte'); if (b) b.scrollTop = b.scrollHeight; });
      await page.waitForTimeout(150);
      expect.soft(await chevauchements(page, profil), 'menu en texte très grand, défilé jusqu’en bas').toEqual([]);
      await page.getByRole('radio', { name: /Texte normal/ }).click();
      if (ecran) await page.setViewportSize(ecran);
      await page.keyboard.press('Escape');
      await allerA(page, 'cockpit');
      await barre.getByRole('button', { name: 'Ajouter' }).click();
      await expect(page.getByRole('dialog', { name: 'Ajouter' })).toBeVisible();
      await page.waitForTimeout(350);
      expect.soft(await chevauchements(page, profil), 'feuille Ajouter').toEqual([]);
      await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
      await page.waitForTimeout(350);
      expect.soft(await chevauchements(page, profil), 'feuille Note').toEqual([]);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^Rechercher/ }).click();
      await page.waitForTimeout(350);
      expect.soft(await chevauchements(page, profil), 'recherche').toEqual([]);
      await page.keyboard.press('Escape');
      await allerA(page, 'historique');
      await page.locator('main details.evenement summary').first().click();
      await page.locator('main details.evenement[open] button').first().click();
      await expect(page.getByRole('dialog').first()).toBeVisible();
      await page.waitForTimeout(350);
      expect.soft(await chevauchements(page, profil), 'fiche d’un document').toEqual([]);
    });

    test(`${profil} : « Relever le compteur », écran entier puis clavier ouvert`, async ({ page }) => {
      // Petit écran et texte agrandi : la feuille remplit toute la hauteur, c'est là qu'elle montait sous l'heure.
      await page.setViewportSize({ width: 320, height: 568 });
      await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%'; }));
      await entrerDemo(page);
      for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
      await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
      await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Relever le compteur/ }).click();
      const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
      await expect(feuille).toBeVisible();
      await page.waitForTimeout(350);
      expect.soft(await chevauchements(page, profil), 'relevé du compteur').toEqual([]);
      // Clavier ouvert : la page perd presque la moitié de sa hauteur, l'heure reste en haut. La feuille s'arrête dessous.
      const taille = page.viewportSize()!;
      await feuille.locator('input[inputmode=numeric]').focus();
      await page.setViewportSize({ width: taille.width, height: Math.round(taille.height * 0.55) });
      await page.waitForTimeout(400);
      const haut = await page.locator('.feuille').evaluate((e) => e.getBoundingClientRect().top);
      expect.soft(haut, 'relevé du compteur, clavier ouvert : la feuille passe sous l’heure').toBeGreaterThanOrEqual(TELEPHONES[profil].haut);
      await page.setViewportSize(taille);
    });

    test(`${profil} : « Écrire une note » et « Décrire ma voiture », clavier ouvert`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%'; }));
      const clavier = async (champ: ReturnType<Page['locator']>, bouton: ReturnType<Page['locator']>, nom: string) => {
        await champ.focus();
        await page.setViewportSize({ width: 320, height: 312 });
        await page.waitForTimeout(400);
        const haut = await page.locator('.feuille').last().evaluate((e) => e.getBoundingClientRect().top);
        expect.soft(haut, `${nom}, clavier ouvert : la feuille passe sous l’heure`).toBeGreaterThanOrEqual(TELEPHONES[profil].haut);
        await expect.soft(champ, `${nom} : le champ reste visible`).toBeInViewport();
        await bouton.scrollIntoViewIfNeeded();
        await expect.soft(bouton, `${nom} : le bouton se rejoint`).toBeInViewport();
        await page.setViewportSize({ width: 320, height: 568 });
        await page.waitForTimeout(300);
      };
      await ouvrir(page);
      await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
      const decrire = page.getByRole('dialog', { name: 'Décrire ma voiture' });
      await expect(decrire).toBeVisible();
      await clavier(decrire.getByRole('textbox').first(), decrire.getByRole('button', { name: 'Créer ma voiture' }), 'Décrire ma voiture');
      await page.keyboard.press('Escape');
      await entrerDemo(page);
      for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
      await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
      await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Écrire une note/ }).click();
      const note = page.getByRole('dialog', { name: 'Écrire une note' });
      await expect(note).toBeVisible();
      await clavier(note.getByRole('textbox').first(), note.getByRole('button', { name: /^Noter/ }), 'Écrire une note');
    });
  });
}
