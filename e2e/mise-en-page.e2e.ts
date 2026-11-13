import { test, expect, entrerDemo, ouvrir } from './outils.js';
import type { Page } from '@playwright/test';

const PAGES = ['garage', 'cockpit', 'agenda', 'historique', 'entretien', 'couts', 'energie', 'dossier', 'demarches', 'achat', 'comparer', 'ateliers', 'validation', 'journal', 'personnaliser', 'decouvrir'];

/** Mesures prises dans la page : débordement horizontal, cibles tactiles, textes minuscules, champs qui font zoomer iOS. */
async function mesurer(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[aria-hidden="true"], .visuellement-cache');
    };
    const nom = (e: Element) => ((e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.getAttribute('title') || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 50));
    const debordement = document.documentElement.scrollWidth - vw;
    const horsEcran = [...document.querySelectorAll('button, a, input, select, textarea, h1, h2, p, li')]
      .filter(visible)
      .filter((e) => {
        if (e.getBoundingClientRect().right <= vw + 1) return false;
        // Un ruban qui défile volontairement (onglets, tableau large) n'est pas un débordement.
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflowX)) return false;
        return true;
      })
      .map(nom);
    const petitesCibles = [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"], select, input:not([type="hidden"])')]
      .filter(visible)
      .filter((e) => !e.closest('p, li > span, .petit-texte'))
      // Un champ dans son <label> se touche par toute l'étiquette.
      .map((e) => (e.matches('input') && e.closest('label')) || e)
      .filter((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) < 32; })
      .map((e) => `${nom(e)} (${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)})`);
    const minuscules = [...document.querySelectorAll('body *')]
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
      .filter(visible)
      .filter((e) => !e.closest('[role="img"]'))
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11)
      .map((e) => `${nom(e)} (${getComputedStyle(e).fontSize})`);
    const zoomIos = [...document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), select, textarea')]
      .filter(visible)
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
      .map((e) => `${e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.tagName} (${getComputedStyle(e).fontSize})`);
    return { debordement, horsEcran, petitesCibles, minuscules, zoomIos };
  });
}

function verifier(m: Awaited<ReturnType<typeof mesurer>>, ou: string) {
  expect.soft(m.debordement, `${ou} : la page défile horizontalement`).toBeLessThanOrEqual(1);
  expect.soft(m.horsEcran, `${ou} : éléments coupés par le bord droit`).toEqual([]);
  // Cible minimale 32 px (WCAG 2.2 AA demande 24 px ; 44 px est l'objectif des pages téléphone).
  expect.soft(m.petitesCibles, `${ou} : cibles tactiles trop petites`).toEqual([]);
  expect.soft(m.minuscules, `${ou} : textes de moins de 11 px`).toEqual([]);
  expect.soft(m.zoomIos, `${ou} : champs < 16 px (Safari iOS zoome en les touchant)`).toEqual([]);
}

test('accueil vierge : mise en page téléphone', async ({ page }) => {
  await ouvrir(page);
  verifier(await mesurer(page), 'accueil');
});

for (const cle of PAGES) {
  test(`page ${cle} : mise en page téléphone`, async ({ page }) => {
    await entrerDemo(page);
    await page.goto(`/#/${cle}`);
    await page.waitForTimeout(600);
    verifier(await mesurer(page), cle);
  });
}

test('menu et feuille « Ajouter » : mise en page téléphone', async ({ page }) => {
  await entrerDemo(page);
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Menu/ }).click();
  verifier(await mesurer(page), 'menu');
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByRole('dialog', { name: 'Ajouter' })).toBeVisible();
  verifier(await mesurer(page), 'feuille Ajouter');
});

test('les notifications ne sont pas cachées par la barre du bas', async ({ page }) => {
  await entrerDemo(page);
  const toast = page.locator('.toast').first();
  await expect(toast).toBeVisible();
  const [t, barre] = await Promise.all([toast.boundingBox(), page.locator('.barre-mobile').boundingBox()]);
  if (t && barre) expect(t.y + t.height, 'la notification passe sous la barre du bas').toBeLessThanOrEqual(barre.y + 1);
});

for (const cle of ['cockpit', 'couts', 'historique', 'dossier', 'garage']) {
  test(`page ${cle} : la fin de la page reste accessible au-dessus de la barre du bas`, async ({ page }) => {
    await entrerDemo(page);
    await page.goto(`/#/${cle}`);
    await page.waitForTimeout(600);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const cache = await page.evaluate(() => {
      const barre = document.querySelector('.barre-mobile')?.getBoundingClientRect();
      if (!barre) return [];
      // Recouvert = le point touché au centre du bouton appartient à la barre du bas.
      const cibles = [...document.querySelectorAll('#contenu-principal button, #contenu-principal a[href]')].filter((e) => {
        const r = e.getBoundingClientRect();
        const y = r.top + r.height / 2;
        if (r.height === 0 || y < barre.top || y > innerHeight) return false;
        if (e.closest('details:not([open])') && !e.closest('summary')) return false;
        // Contenu replié (accordéon fermé) : rogné par un parent, donc invisible et non concerné.
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
          if (getComputedStyle(a).overflowY === 'visible') continue;
          const ra = a.getBoundingClientRect();
          if (y < ra.top || y > ra.bottom) return false;
        }
        return !!document.elementFromPoint(r.left + r.width / 2, y)?.closest('.barre-mobile');
      });
      return cibles.map((e) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText).trim().slice(0, 50));
    });
    expect(cache, 'boutons coincés sous la barre du bas même tout en bas de la page').toEqual([]);
  });
}
