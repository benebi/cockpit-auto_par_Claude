import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, ouvrir } from './outils.js';

/**
 * Accessibilité de la version téléphone (revue RGAA 4.1 / WCAG 2.2) :
 * - axe-core sur chaque page de la démo et sur chaque feuille ou dialogue ouvert, en thème clair et sombre :
 *   aucune violation « serious » ni « critical » ;
 * - la recherche se ferme au doigt et par Échap, même focus sur un résultat ;
 * - la feuille « Noter » s'ouvre sur son champ, et ses notifications ne le recouvrent pas ;
 * - le menu plein écran rend le fond inerte et se referme sur la page déjà affichée ;
 * - aucune page ne défile horizontalement à 320 px de large.
 */

const PAGES = ['garage', 'cockpit', 'agenda', 'historique', 'entretien', 'couts', 'energie', 'dossier', 'demarches', 'achat', 'comparer', 'ateliers', 'validation', 'journal', 'personnaliser', 'decouvrir'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Toutes les pages existent en profil « Complet » (certaines sont masquées en « Simple »). */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('cockpit.modules', JSON.stringify({ profil: 'complet', actifs: [] })); } catch { /* stockage indisponible */ }
  });
});

/** Violations graves seulement, décrites lisiblement (règle, nombre, premier élément fautif). */
async function violationsGraves(page: Page, inclure?: string) {
  let b = new AxeBuilder({ page }).withTags(TAGS);
  if (inclure) b = b.include(inclure);
  const r = await b.analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')} — ${v.nodes[0]?.failureSummary?.split('\n')[1]?.trim() ?? v.help}`);
}

async function allerA(page: Page, cle: string) {
  await page.goto(`/#/${cle}`);
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
  // Laisse les cartes chargées en différé s'afficher et les animations d'entrée se terminer.
  await page.waitForTimeout(500);
}

const barre = (page: Page) => page.getByRole('navigation', { name: 'Navigation rapide' });

/** Feuilles et dialogues : comment les ouvrir depuis la démo. */
const DIALOGUES: [string, (p: Page) => Promise<void>][] = [
  ['Ajouter', async (p) => { await barre(p).getByRole('button', { name: 'Ajouter' }).click(); }],
  ['Écrire une note', async (p) => { await barre(p).getByRole('button', { name: 'Ajouter' }).click(); await p.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click(); }],
  ['Rechercher', async (p) => { await p.getByRole('button', { name: /^Rechercher/ }).click(); }],
  ['Quitter la démo ?', async (p) => { await p.getByRole('button', { name: 'Quitter la démo' }).click(); }],
  ['Supprimer', async (p) => { await allerA(p, 'garage'); await p.getByRole('button', { name: /^Supprimer/ }).first().click(); }],
  ['Document et preuves', async (p) => { await allerA(p, 'ateliers'); await p.locator('.ligne-visite').first().click(); }],
];

for (const schema of ['light', 'dark'] as const) {
  test.describe(`thème ${schema === 'light' ? 'clair' : 'sombre'}`, () => {
    test.use({ colorScheme: schema });

    test(`axe : chaque page de la démo (${schema})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ colorScheme: schema });
      await entrerDemo(page);
      for (const cle of PAGES) {
        await allerA(page, cle);
        expect.soft(await violationsGraves(page), `page ${cle} (${schema})`).toEqual([]);
      }
    });

    test(`axe : menu plein écran (${schema})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: schema });
      await entrerDemo(page);
      await barre(page).getByRole('button', { name: /^Menu/ }).click();
      await expect(page.locator('.barre-laterale.ouverte')).toBeVisible();
      expect(await violationsGraves(page, '#navigation-principale')).toEqual([]);
    });

    for (const [nom, ouvrirDialogue] of DIALOGUES) {
      test(`axe : feuille « ${nom} » (${schema})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: schema });
        await entrerDemo(page);
        await ouvrirDialogue(page);
        const dlg = page.getByRole('dialog', { name: nom });
        await expect(dlg).toBeVisible();
        await page.waitForTimeout(400);
        expect(await violationsGraves(page, '[role="dialog"]')).toEqual([]);
        // Le focus est dans la boîte, et la boîte a un bouton Fermer assez grand pour le doigt.
        await expect(dlg.locator(':focus')).toHaveCount(1);
        const fermer = dlg.getByRole('button', { name: /^Fermer/ }).first();
        if (nom !== 'Supprimer' && nom !== 'Quitter la démo ?') {
          await expect(fermer).toBeVisible();
          const b = (await fermer.boundingBox())!;
          expect(Math.min(b.width, b.height), 'bouton Fermer ≥ 44 px').toBeGreaterThanOrEqual(44);
        }
      });
    }
  });
}

test('recherche : bouton Fermer visible au doigt, et Échap ferme même focus sur un résultat', async ({ page }) => {
  await entrerDemo(page);
  const loupe = page.getByRole('button', { name: /^Rechercher/ });
  await loupe.click();
  const dlg = page.getByRole('dialog', { name: 'Rechercher' });
  await expect(dlg.getByRole('combobox')).toBeFocused();
  await dlg.getByRole('button', { name: 'Fermer la recherche' }).tap();
  await expect(dlg).toBeHidden();

  await loupe.click();
  await expect(dlg).toBeVisible();
  await dlg.getByRole('option').first().focus();
  await expect(dlg.getByRole('option').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(loupe).toBeFocused();
});

test('feuille « Noter » : le focus va sur le champ, et un toast ne recouvre ni le champ ni le bouton', async ({ page }) => {
  await entrerDemo(page);
  await barre(page).getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
  const dlg = page.getByRole('dialog', { name: /^(Noter|Écrire une note)$/ });
  const champ = dlg.getByRole('textbox');
  await expect(champ).toBeFocused();
  await dlg.getByRole('button', { name: 'Noter', exact: true }).click();
  const toast = page.locator('.toast').last();
  await expect(toast).toBeVisible();
  const t = (await toast.boundingBox())!;
  for (const cible of [champ, dlg.getByRole('button', { name: 'Noter', exact: true })]) {
    const c = (await cible.boundingBox())!;
    expect(t.y + t.height <= c.y || t.y >= c.y + c.height, 'le toast recouvre la feuille').toBe(true);
  }
  // Le toast se ferme au doigt.
  const fermer = toast.getByRole('button', { name: 'Fermer la notification' });
  const b = (await fermer.boundingBox())!;
  expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
  // Sous Safari émulé, Playwright jugeait ce bouton jamais « stable » : on vérifie nous-mêmes qu'il ne bouge pas sous le doigt.
  const positions: string[] = [];
  for (let i = 0; i < 5; i++) { const p = await fermer.boundingBox(); positions.push(p ? `${Math.round(p.x)},${Math.round(p.y)}` : 'absent'); await page.waitForTimeout(200); }
  expect.soft(new Set(positions).size, `le bouton Fermer du toast bouge : ${positions.join(' → ')}`).toBe(1);
  await fermer.click({ force: true });
  await expect(toast).toBeHidden();
});

test('erreurs annoncées en role=alert, notifications ordinaires en aria-live polite', async ({ page }) => {
  await entrerDemo(page);
  await expect(page.locator('.toasts [role="alert"]')).toHaveCount(1);
  await expect(page.locator('.toasts [aria-live="polite"] .toast').first()).toBeVisible();
});

test('menu plein écran : fond inerte, et toucher la page déjà affichée le referme', async ({ page }) => {
  await entrerDemo(page);
  const bouton = barre(page).getByRole('button', { name: /^Menu/ });
  await bouton.click();
  const menu = page.locator('#navigation-principale');
  await expect(menu).toHaveClass(/ouverte/);
  expect(await page.locator('#contenu-principal').evaluate((m) => (m as HTMLElement).inert)).toBe(true);
  await menu.getByRole('button', { name: 'Cockpit', exact: true }).click();
  await expect(menu).not.toHaveClass(/ouverte/);
  expect(await page.locator('#contenu-principal').evaluate((m) => (m as HTMLElement).inert)).toBe(false);
  await expect(bouton).toBeFocused();
});

test('groupes d’onglets et de boutons radio : navigation aux flèches', async ({ page }) => {
  await entrerDemo(page);
  await allerA(page, 'personnaliser');
  const groupe = page.getByRole('radiogroup', { name: 'Affichage' });
  await groupe.getByRole('radio', { name: /Complet|Avancé/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(groupe.getByRole('radio', { name: /Simple|Essentiel/ })).toBeFocused();
  await expect(groupe.getByRole('radio', { name: /Simple|Essentiel/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(groupe.getByRole('radio', { name: /Complet|Avancé/ })).toHaveAttribute('aria-checked', 'true');

  await allerA(page, 'couts');
  const onglets = page.getByRole('tablist', { name: 'Vues des coûts' }).getByRole('tab');
  await onglets.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(onglets.nth(1)).toBeFocused();
  await expect(onglets.nth(1)).toHaveAttribute('aria-selected', 'true');
});

test('panneau document : retirer les informations demande une confirmation, loin du bouton Fermer', async ({ page }) => {
  await entrerDemo(page);
  await allerA(page, 'ateliers');
  await page.locator('.ligne-visite').first().click();
  const dlg = page.getByRole('dialog', { name: 'Document et preuves' });
  await expect(dlg.locator('.panneau-entete').getByRole('button', { name: /Annuler|Retirer/ })).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Retirer ce que ce document a ajouté' }).click();
  await expect(dlg.getByRole('button', { name: 'Oui, retirer ces informations' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Garder les informations' }).click();
  await expect(dlg.getByRole('button', { name: 'Retirer ce que ce document a ajouté' })).toBeVisible();
});

// 320 px : WCAG 1.4.10 ; 206 px : un Pixel 7 (412 px) zoomé à 200 %.
for (const largeur of [320, 206]) test(`aucune page ne défile horizontalement à ${largeur} px`, async ({ page }) => {
  // Le zoom de Safari iPhone agrandit la page sans changer sa largeur de mise en page (pas de « reflow ») :
  // la largeur de 206 px, qui simule un Android zoomé à 200 %, n'a pas d'équivalent sur iPhone.
  test.skip(largeur < 320 && test.info().project.name === 'iphone', 'pas de reflow au zoom sur Safari iPhone');
  test.setTimeout(180_000);
  await page.setViewportSize({ width: largeur, height: 640 });
  await entrerDemo(page);
  for (const cle of PAGES) {
    await allerA(page, cle);
    const m = await page.evaluate(() => ({
      defilement: document.documentElement.scrollWidth,
      barre: [...document.querySelectorAll('.barre-mobile button')].map((b) => Math.round(b.getBoundingClientRect().right)),
      // Les éléments qui dépassent à droite (hors parents qui rognent), pour savoir quoi corriger.
      fautifs: [...document.querySelectorAll('body *')].filter((e) => {
        if (e.getBoundingClientRect().right <= innerWidth + 1) return false;
        for (let a = e.parentElement; a; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return false;
        return true;
      }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} « ${(e.textContent ?? '').trim().slice(0, 30)} »`).join(' ; '),
    }));
    expect.soft(m.defilement, `${cle} : largeur de la page à ${largeur} px (${m.fautifs})`).toBeLessThanOrEqual(largeur + 1);
    expect.soft(Math.max(...m.barre), `${cle} : barre du bas entièrement visible`).toBeLessThanOrEqual(largeur + 1);
  }
});

test('accueil vierge : axe sans violation grave, en clair et en sombre', async ({ page }) => {
  for (const schema of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: schema });
    await ouvrir(page);
    // Les étapes de l'accueil apparaissent en fondu : on juge les couleurs finales.
    await page.waitForTimeout(1500);
    expect.soft(await violationsGraves(page), `accueil (${schema})`).toEqual([]);
  }
});

test('feuille « Noter » : une note enregistrée ne revient pas dans le champ la fois suivante', async ({ page }) => {
  // Essai à froid du 17/11 : le texte enregistré revenait, invisible dans le champ étroit, et se collait devant la note suivante.
  await entrerDemo(page);
  const ouvrir = async () => {
    await barre(page).getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
    return page.getByRole('dialog', { name: /^(Noter|Écrire une note)$/ });
  };
  let dlg = await ouvrir();
  await dlg.getByRole('textbox').fill('bruit à l’avant en freinant');
  await dlg.getByRole('button', { name: 'Noter', exact: true }).click();
  // Enregistrée : la feuille se ferme d'elle-même.
  await expect(dlg).toBeHidden({ timeout: 15_000 });
  // La page peut encore naviguer après l'enregistrement (retour au cockpit) : on attend qu'elle se pose avant de recharger.
  await page.waitForLoadState('networkidle');
  await page.reload().catch(() => page.reload());
  dlg = await ouvrir();
  await expect(dlg.getByRole('textbox')).toHaveValue('');
});

test('double touche : la seconde touche ne déclenche pas le bouton apparu sous le doigt', async ({ page }) => {
  // Essai à froid du 17/11 : une ligne retirée laissait remonter la suivante, un « Enregistrer » laissait place au « + » ;
  // la seconde touche les déclenchait. Ici, le premier bouton se remplace par un autre au même endroit.
  await entrerDemo(page);
  await page.evaluate(() => {
    const w = window as unknown as { __b: number; __sansGardeDoubleTouche?: boolean };
    delete w.__sansGardeDoubleTouche;
    w.__b = 0;
    const a = document.createElement('button');
    a.textContent = 'A';
    a.style.cssText = 'position:fixed;left:100px;top:200px;width:120px;height:48px;z-index:99999';
    a.addEventListener('click', () => {
      const b = document.createElement('button');
      b.textContent = 'B';
      b.style.cssText = a.style.cssText;
      b.addEventListener('click', () => { w.__b += 1; });
      a.replaceWith(b);
    });
    document.body.append(a);
  });
  await page.mouse.click(160, 224);
  await page.waitForTimeout(100);
  await page.mouse.click(160, 224);
  expect(await page.evaluate(() => (window as unknown as { __b: number }).__b)).toBe(0);
  // Une vraie touche, un peu plus tard, passe.
  await page.waitForTimeout(500);
  await page.mouse.click(160, 224);
  expect(await page.evaluate(() => (window as unknown as { __b: number }).__b)).toBe(1);
});

test('retirer un ajout : le message nomme ce qui est retiré', async ({ page }) => {
  await entrerDemo(page);
  const ajouts = page.locator('details.derniers-ajouts');
  if (!(await ajouts.evaluate((d) => (d as HTMLDetailsElement).open))) await ajouts.locator('summary').click();
  const premier = ajouts.getByRole('button', { name: /^Retirer : Note/ }).first();
  await premier.click();
  await expect(page.locator('.toasts').getByText(/^Retiré : Note/)).toHaveCount(1);
  await expect(page.locator('.toasts')).not.toContainText('Le document reste gardé');
});

test('feuille « Noter » : un brouillon repris se dit, et s’efface d’un toucher', async ({ page }) => {
  // Essai à froid du 17/11 : un brouillon resté dans le champ étroit se collait devant la note suivante.
  await entrerDemo(page);
  const ouvrir = async () => {
    await barre(page).getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
    return page.getByRole('dialog', { name: /^(Noter|Écrire une note)$/ });
  };
  let dlg = await ouvrir();
  await dlg.getByRole('textbox').fill('ctrl polution');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  dlg = await ouvrir();
  await expect(dlg.getByRole('textbox')).toHaveValue('ctrl polution');
  await dlg.getByRole('button', { name: 'Brouillon repris : l’effacer' }).click();
  await expect(dlg.getByRole('textbox')).toHaveValue('');
});
