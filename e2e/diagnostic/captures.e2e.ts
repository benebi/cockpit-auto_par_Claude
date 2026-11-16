import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, zonesSysteme } from '../outils.js';

/**
 * Captures de tous les écrans, avec l'heure, l'encoche et la barre de gestes du téléphone dessinées par-dessus,
 * pour juger le rendu comme sur un vrai appareil. Ce n'est pas un test : il ne tourne que sur demande.
 *   DIAGNOSTIC=1 DOSSIER=/chemin PROJETS=android playwright test e2e/diagnostic/captures.e2e.ts
 * DIRECTION=a, b ou c choisit une direction de thème (aperçu). PROFIL=complet capture aussi les écrans du mode avancé ; TELEPHONE=android change le dessin (iphone par défaut).
 */
const DOSSIER = process.env.DOSSIER ?? 'e2e/resultats/captures';
const PROFIL = process.env.PROFIL === 'complet' ? 'complet' : 'simple';
const TELEPHONE = process.env.TELEPHONE === 'android' ? 'android' : 'iphone';
const SIMPLES: [string, string][] = [['cockpit', 'cockpit'], ['garage', 'garage'], ['agenda', 'agenda'], ['historique', 'historique'], ['sauvegarde', 'journal'], ['plus-de-fonctions', 'personnaliser'], ['a-valider', 'validation']];
const AVANCES: [string, string][] = [['entretien', 'entretien'], ['couts', 'couts'], ['energie', 'energie'], ['dossier', 'dossier'], ['demarches', 'demarches'], ['achat', 'achat'], ['comparer', 'comparer'], ['ateliers', 'ateliers'], ['decouvrir', 'decouvrir']];

test.use({ deviceScaleFactor: 2 });

for (const theme of ['light', 'dark'] as const) {
  test(`captures ${PROFIL} ${theme}`, async ({ page }) => {
    test.setTimeout(300_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    await page.emulateMedia({ colorScheme: theme });
    await zonesSysteme(page, TELEPHONE, true);
    if (PROFIL === 'complet') await page.addInitScript(() => { try { localStorage.setItem('cockpit.modules', JSON.stringify({ profil: 'complet', actifs: [] })); } catch { /* stockage indisponible */ } });
    const nom = `${PROFIL === 'complet' ? 'avance-' : ''}${theme === 'light' ? 'clair' : 'sombre'}`;
    let n = 0;
    const cap = async (ecran: string, entier = false) => {
      await page.waitForTimeout(600);
      n += 1;
      // Page entière : les barres fixes (système, onglets) se retrouveraient au milieu de l'image, on les masque.
      const masque = entier ? await page.addStyleTag({ content: '#zones-systeme, .barre-mobile { display: none !important; }' }) : null;
      await page.screenshot({ path: `${DOSSIER}/${nom}-${String(n).padStart(2, '0')}-${ecran}.png`, fullPage: entier });
      await masque?.evaluate((e) => (e as Element).remove());
    };
    const attendre = async (p: Page) => { await expect(p.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 }); };
    await page.goto(process.env.DIRECTION ? `/?theme=${process.env.DIRECTION}` : '/'); await attendre(page);
    if (PROFIL === 'simple') await cap('accueil');
    await page.getByRole('button', { name: /voiture de démo/i }).click();
    await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    for (const [ecran, cle] of PROFIL === 'complet' ? [...SIMPLES.slice(0, 2), ...AVANCES] : SIMPLES) {
      await page.goto(`/#/${cle}`); await attendre(page); await cap(ecran);
      if (cle === 'cockpit' || PROFIL === 'complet') await cap(`${ecran}-entier`, true);
    }
    await page.goto('/#/cockpit'); await attendre(page);
    const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
    await barre.getByRole('button', { name: /^Menu/ }).click(); await cap('menu');
    await page.keyboard.press('Escape');
    if (PROFIL === 'complet') return;
    await page.goto('/#/cockpit'); await attendre(page);
    // Les questions de l'essentiel : la première ligne ouvre sa feuille.
    await page.locator('.essentiel-ligne').first().click().catch(() => undefined); await cap('essentiel-question');
    await page.keyboard.press('Escape');
    await barre.getByRole('button', { name: 'Ajouter' }).click(); await cap('ajouter');
    await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click().catch(() => undefined); await cap('note');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Rechercher/ }).click(); await cap('recherche');
    await page.keyboard.press('Escape');
    await page.goto('/#/historique'); await attendre(page);
    await page.locator('main details.evenement summary').first().click().catch(() => undefined); await cap('historique-ouvert');
    await page.locator('main details.evenement[open] button').first().click().catch(() => undefined); await cap('document');
  });
}
