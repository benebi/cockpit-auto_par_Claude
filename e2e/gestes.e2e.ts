import { test, expect, entrerDemo, allerPage, contenuBase, ouvrirMenu } from './outils.js';
import type { Page } from '@playwright/test';

/**
 * Doigts et gestes : ce qu'un utilisateur fait sans y penser sur un téléphone.
 * Cibles assez grandes pour un doigt, bouton retour du téléphone, double toucher, rotation, changement d'appli.
 */
const PAGES = ['garage', 'cockpit', 'agenda', 'historique', 'journal', 'personnaliser', 'validation', 'entretien', 'couts', 'energie', 'dossier', 'demarches', 'achat', 'comparer', 'ateliers', 'decouvrir'];
const barre = (page: Page) => page.getByRole('navigation', { name: 'Navigation rapide' });
const ouvrirNote = async (page: Page) => {
  await barre(page).getByRole('button', { name: 'Scanner' }).click();
  await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
  return page.getByRole('dialog').last();
};

/** Boutons, liens et champs visibles plus petits que 44 px dans les deux sens (24 px au moins exigés par WCAG 2.5.8 ; 44 px est la règle du projet). */
const petites = (page: Page, racine = 'body') => page.evaluate((selecteur) => {
  const base = document.querySelector(selecteur) ?? document.body;
  const res: string[] = [];
  for (const e of base.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]):not([type="file"]), select, textarea, summary, [role="button"], [role="tab"], [role="radio"]')) {
    const s = getComputedStyle(e);
    if (!e.offsetParent || s.visibility === 'hidden' || e.closest('[aria-hidden="true"], [inert], details:not([open]) > :not(summary), .visuellement-cache, .lien-evitement')) continue;
    let r = e.getBoundingClientRect();
    // Case ou bouton radio : la cible est son étiquette entière.
    if (e.matches('input[type="checkbox"], input[type="radio"]')) { const l = e.closest('label'); if (l) r = l.getBoundingClientRect(); }
    // Lien dans une phrase : exception prévue par WCAG.
    if (e.matches('a[href]') && s.display === 'inline') continue;
    if (r.width === 0 || r.height === 0) continue;
    if (r.height < 43.5 || r.width < 43.5) {
      const nom = (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || e.getAttribute('title') || e.tagName).replace(/\s+/g, ' ').replace(/\d+([.,/]\d+)*/g, '#').trim().slice(0, 40);
      res.push(`${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ''} « ${nom} » ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
  }
  return [...new Set(res)];
}, racine);

test.describe('cibles tactiles', () => {
  test('chaque bouton, lien ou champ fait au moins 44 px', async ({ page }) => {
    test.setTimeout(240_000);
    await entrerDemo(page);
    for (const cle of PAGES) {
      await page.goto(`/#/${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
      await page.waitForTimeout(300);
      expect.soft(await petites(page), `page ${cle}`).toEqual([]);
    }
    await page.goto('/#/cockpit');
    await ouvrirMenu(page);
    await page.waitForTimeout(300);
    expect.soft(await petites(page, '#navigation-principale'), 'menu').toEqual([]);
    await page.keyboard.press('Escape');
    const feuille = await ouvrirNote(page);
    await expect(feuille).toBeVisible();
    expect.soft(await petites(page, '[role="dialog"]'), 'feuille Écrire une note').toEqual([]);
  });
});

test.describe('bouton retour du téléphone', () => {
  test('revient à la page précédente, sans quitter l’appli', async ({ page }) => {
    await entrerDemo(page);
    await allerPage(page, /Historique/);
    await expect(page).toHaveURL(/#\/historique$/);
    await allerPage(page, /Sauvegarde/);
    // Le menu s'ouvre depuis Réglages : c'est la page d'avant, puis l'historique.
    await page.goBack();
    await expect(page).toHaveURL(/#\/reglages$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/historique$/);
    await expect(page.locator('.evenement').first()).toBeVisible();
  });

  for (const [nom, ouvrir, fenetre] of [
    ['le menu', async (page: Page) => { await ouvrirMenu(page); }, '#navigation-principale.ouverte'],
    ['la feuille Ajouter', async (page: Page) => { await barre(page).getByRole('button', { name: 'Scanner' }).click(); }, '[role="dialog"]'],
    ['la recherche', async (page: Page) => { await page.getByRole('button', { name: /^Rechercher/ }).first().click(); }, '[role="dialog"]'],
    ['le panneau d’un document', async (page: Page) => { await page.goto('/#/historique'); await page.locator('.evenement summary').filter({ hasText: 'Facture' }).first().click(); await page.getByRole('button', { name: /Voir le document/ }).first().click(); }, '[role="dialog"]'],
  ] as const) {
    test(`referme ${nom} et reste sur la même page`, async ({ page }) => {
      await entrerDemo(page);
      await allerPage(page, /Agenda/);
      await page.goto('/#/cockpit');
      await ouvrir(page);
      await expect(page.locator(fenetre).first()).toBeVisible();
      const avant = page.url();
      await page.goBack();
      await expect(page.locator(fenetre)).toHaveCount(0);
      expect(page.url()).toBe(avant);
      // Un second retour navigue normalement.
      await page.goBack();
      await expect(page).not.toHaveURL(avant);
    });
  }
});

test.describe('double toucher', () => {
  test('« Noter » touché deux fois n’enregistre qu’une note', async ({ page }) => {
    await entrerDemo(page);
    const avant = (await contenuBase(page)).journal.length;
    const feuille = await ouvrirNote(page);
    await feuille.getByRole('textbox').first().fill('penser à vérifier la roue de secours');
    await feuille.getByRole('button', { name: 'Noter', exact: true }).dblclick();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.waitForTimeout(800);
    const { journal } = await contenuBase(page);
    const notes = journal.slice(avant).filter((e) => JSON.stringify(e).includes('roue de secours') && e.type === 'document');
    expect(notes.length, 'une seule note enregistrée').toBe(1);
  });

  test('« Ignorer » touché deux fois ne retire qu’un document et n’affiche pas d’erreur', async ({ page }) => {
    await entrerDemo(page);
    await page.goto('/#/validation');
    const ignorer = page.getByRole('button', { name: 'Ignorer', exact: true });
    test.skip(!(await ignorer.count()), 'rien à valider dans la démo');
    const nb = await ignorer.count();
    await ignorer.first().dblclick();
    await page.waitForTimeout(800);
    await expect(page.locator('.toast.danger')).toHaveCount(0);
    expect(await ignorer.count()).toBeGreaterThanOrEqual(nb - 1);
  });
});

test.describe('rotation et changement d’appli', () => {
  test('tourner le téléphone garde le texte en cours et la feuille utilisable', async ({ page }) => {
    await entrerDemo(page);
    const feuille = await ouvrirNote(page);
    const champ = feuille.getByRole('textbox').first();
    await champ.fill('plein 42 L à 71 €');
    const { width, height } = page.viewportSize()!;
    await page.setViewportSize({ width: height, height: width });
    await page.waitForTimeout(400);
    await expect(champ).toHaveValue('plein 42 L à 71 €');
    const b = (await feuille.getByRole('button', { name: 'Noter', exact: true }).boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(width + 1);
    await page.setViewportSize({ width, height });
    await expect(champ).toHaveValue('plein 42 L à 71 €');
  });

  test('une note commencée survit à un passage par une autre appli, même si le téléphone recharge la page', async ({ page }) => {
    await entrerDemo(page);
    let feuille = await ouvrirNote(page);
    await feuille.getByRole('textbox').first().fill('bruit à l’arrière gauche');
    // L'appli passe en arrière-plan, puis Android la décharge : au retour la page est rechargée.
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
    await page.reload();
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
    feuille = await ouvrirNote(page);
    await expect(feuille.getByRole('textbox').first()).toHaveValue('bruit à l’arrière gauche');
    // Une fois la note enregistrée, le brouillon disparaît.
    await feuille.getByRole('button', { name: 'Noter', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    feuille = await ouvrirNote(page);
    await expect(feuille.getByRole('textbox').first()).toHaveValue('');
  });
});
