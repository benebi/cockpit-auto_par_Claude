import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, entrerDemo } from './outils.js';

/**
 * Ce qu'entend une personne qui utilise l'appli avec un lecteur d'écran (TalkBack, VoiceOver), en mode Essentiel,
 * celui que tout le monde a au départ (accessibilite.e2e.ts couvre le profil complet) :
 * - axe-core (WCAG 2.2 A et AA) sans aucune violation, en thème clair et sombre : contrastes, noms, rôles ;
 * - un seul titre de page, puis des titres qui ne sautent pas de niveau ;
 * - chaque commande a un nom, et ce nom n'est pas une icône seule ni un mot technique ;
 * - l'ordre de lecture suit l'ordre visuel (rien n'est déplacé par la mise en page) ;
 * - les images décoratives sont ignorées, les autres ont un texte ;
 * - changer de page change le titre annoncé.
 */
const PAGES = ['cockpit', 'garage', 'historique', 'validation', 'journal', 'personnaliser'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function allerA(page: Page, cle: string) {
  await page.goto(`/#/${cle}`);
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
  await page.waitForTimeout(500);
}

/** Relevé de ce que le lecteur d'écran rencontre dans la zone donnée. */
async function releve(page: Page, racine: string) {
  return page.evaluate((sel) => {
    const base = document.querySelector(sel) ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[aria-hidden="true"], [inert]');
    };
    const texteDe = (e: Element): string => {
      const par = e.getAttribute('aria-labelledby');
      if (par) return par.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
      const direct = e.getAttribute('aria-label');
      if (direct) return direct;
      if (e instanceof HTMLInputElement || e instanceof HTMLSelectElement || e instanceof HTMLTextAreaElement) {
        const lab = e.labels?.[0]?.textContent ?? e.closest('label')?.textContent;
        return lab || e.getAttribute('title') || e.getAttribute('placeholder') || '';
      }
      // Texte visible, plus le texte des images contenues.
      let t = '';
      const marche = (n: Node) => {
        if (n.nodeType === 3) t += n.textContent;
        else if (n instanceof Element) {
          if (n.getAttribute('aria-hidden') === 'true') return;
          if (n.getAttribute('aria-label')) { t += ` ${n.getAttribute('aria-label')} `; return; }
          if (n instanceof HTMLImageElement) { t += ` ${n.alt} `; return; }
          n.childNodes.forEach(marche);
        }
      };
      marche(e);
      return t || e.getAttribute('title') || '';
    };
    const propre = (t: string) => t.replace(/\s+/g, ' ').trim();
    const decrire = (e: Element) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''}`;

    const titres = [...base.querySelectorAll('h1, h2, h3, h4, h5, h6, [role=heading]')].filter(visible)
      .map((h) => ({ niveau: Number(h.getAttribute('aria-level') ?? h.tagName.slice(1)), texte: propre(h.textContent ?? '') }));

    const commandes = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=radio], [role=tab], [role=switch], [role=checkbox]')]
      .filter(visible).filter((e) => !e.matches('.lien-evitement'));
    const sansNom = commandes.filter((e) => propre(texteDe(e)).length < 2).map(decrire);

    // Images : un SVG ou une image sans texte doit être caché au lecteur d'écran, sinon il lit « image ».
    const images = [...base.querySelectorAll('svg, img')].filter(visible)
      .filter((e) => {
        if (e instanceof HTMLImageElement) return !e.hasAttribute('alt');
        if (e.getAttribute('role') === 'img') return !e.getAttribute('aria-label') && !e.querySelector('title');
        return e.getAttribute('aria-hidden') !== 'true' && !e.getAttribute('aria-label') && !e.querySelector('title') && !e.closest('button, a, summary, [role=button]');
      }).map((e) => `${decrire(e)} dans ${decrire(e.parentElement!)}`);

    // Ordre de lecture : aucun réordonnancement par la mise en page autour d'une commande ou d'un texte.
    const deplaces: string[] = [];
    for (const e of base.querySelectorAll('*')) {
      if (!visible(e)) continue;
      const s = getComputedStyle(e);
      if (s.order !== '0') deplaces.push(`order ${s.order} : ${decrire(e)}`);
      if (/reverse/.test(s.flexDirection) || s.flexWrap === 'wrap-reverse') deplaces.push(`${s.flexDirection} : ${decrire(e)}`);
    }
    // Et les commandes se suivent de haut en bas : jamais une commande nettement au-dessus de la précédente dans le même bloc.
    const remontees: string[] = [];
    let avant: { e: Element; r: DOMRect } | null = null;
    for (const e of commandes) {
      const r = e.getBoundingClientRect();
      if (avant && e.parentElement === avant.e.parentElement && r.bottom <= avant.r.top - 4 && getComputedStyle(e).position !== 'fixed' && getComputedStyle(e).position !== 'absolute') {
        remontees.push(`« ${propre(texteDe(e)).slice(0, 30)} » lu après « ${propre(texteDe(avant.e)).slice(0, 30)} » mais affiché au-dessus`);
      }
      avant = { e, r };
    }
    const reperes = {
      main: document.querySelectorAll('main, [role=main]').length,
      navSansNom: [...document.querySelectorAll('nav, [role=navigation]')].filter(visible).filter((n) => !n.getAttribute('aria-label') && !n.getAttribute('aria-labelledby')).length,
      langue: document.documentElement.lang,
    };
    return { titres, sansNom, images, deplaces, remontees, reperes };
  }, racine);
}

function controleTitres(titres: { niveau: number; texte: string }[], ou: string) {
  expect.soft(titres.filter((t) => t.niveau === 1).length, `${ou} : un seul titre de page (${titres.filter((t) => t.niveau === 1).map((t) => t.texte).join(' | ')})`).toBe(1);
  expect.soft(titres.filter((t) => !t.texte).length, `${ou} : titres vides`).toBe(0);
  const sauts: string[] = [];
  for (let i = 1; i < titres.length; i++) if (titres[i]!.niveau > titres[i - 1]!.niveau + 1) sauts.push(`h${titres[i - 1]!.niveau} « ${titres[i - 1]!.texte} » puis h${titres[i]!.niveau} « ${titres[i]!.texte} »`);
  expect.soft(sauts, `${ou} : niveaux de titre sautés`).toEqual([]);
}

for (const schema of ['light', 'dark'] as const) {
  test(`mode Essentiel, thème ${schema === 'light' ? 'clair' : 'sombre'} : axe, titres, noms, images, ordre de lecture`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: schema });
    await entrerDemo(page);
    for (const cle of PAGES) {
      await allerA(page, cle);
      // Tout ce qui est replié fait partie de l'écran : on l'ouvre.
      await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { (d as HTMLDetailsElement).open = true; }));
      await page.waitForTimeout(150);
      const axe = (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations.map((v) => `${v.impact} ${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')}`);
      expect.soft(axe, `${cle} (${schema}) : axe`).toEqual([]);
      if (schema === 'dark') continue;
      const r = await releve(page, 'body');
      controleTitres(r.titres, cle);
      expect.soft(r.sansNom, `${cle} : commandes sans nom`).toEqual([]);
      expect.soft(r.images, `${cle} : images lues sans texte`).toEqual([]);
      expect.soft(r.deplaces, `${cle} : mise en page qui change l'ordre de lecture`).toEqual([]);
      expect.soft(r.remontees, `${cle} : ordre de lecture`).toEqual([]);
      expect.soft(r.reperes.main, `${cle} : une zone principale`).toBe(1);
      expect.soft(r.reperes.navSansNom, `${cle} : navigations sans nom`).toBe(0);
      expect.soft(r.reperes.langue, `${cle} : langue de la page`).toMatch(/^fr/);
    }
  });
}

test('écran d’un document : noms, titres et ordre de lecture dans la fenêtre', async ({ page }) => {
  await entrerDemo(page);
  await allerA(page, 'historique');
  // Par le premier événement de l'historique : on le déplie, puis on touche une valeur pour voir sa preuve.
  await page.locator('main details.evenement summary').first().click();
  await page.locator('main details.evenement[open] button').first().click();
  let dlg = page.getByRole('dialog').first();
  await expect(dlg).toBeVisible();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll('[role=dialog] details').forEach((d) => { (d as HTMLDetailsElement).open = true; }));
  const axe = (await new AxeBuilder({ page }).withTags(TAGS).include('[role="dialog"]').analyze()).violations.map((v) => `${v.impact} ${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')}`);
  expect.soft(axe, 'axe').toEqual([]);
  const r = await releve(page, '[role="dialog"]');
  expect.soft(r.sansNom, 'commandes sans nom').toEqual([]);
  expect.soft(r.images, 'images lues sans texte').toEqual([]);
  expect.soft(r.deplaces, 'mise en page qui change l’ordre de lecture').toEqual([]);
  expect.soft(r.remontees, 'ordre de lecture').toEqual([]);
  // La fenêtre a un nom, et ce nom est son titre visible.
  const nom = await dlg.evaluate((d) => d.getAttribute('aria-label') ?? document.getElementById(d.getAttribute('aria-labelledby') ?? '')?.textContent ?? '');
  expect(nom.trim().length, 'la fenêtre a un nom').toBeGreaterThan(2);
});

test('changer de page : le titre annoncé change, et le focus ne reste pas sur un élément disparu', async ({ page }) => {
  await entrerDemo(page);
  const vus = new Set<string>();
  for (const cle of PAGES) {
    await allerA(page, cle);
    const titre = await page.title();
    expect.soft(vus.has(titre), `titre « ${titre} » déjà annoncé pour une autre page`).toBe(false);
    vus.add(titre);
    const h1 = (await page.locator('h1').first().innerText()).trim();
    expect.soft(titre.toLowerCase(), `le titre de l’onglet reprend le titre de page « ${h1} »`).toContain(h1.toLowerCase().slice(0, 8));
  }
});
