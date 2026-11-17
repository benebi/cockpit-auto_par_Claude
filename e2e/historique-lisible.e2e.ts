import { test, expect, entrerDemo, allerPage } from './outils.js';

test.describe('Historique : chaque ligne se lit sans l’ouvrir', () => {
  test('aucune valeur nue, les documents disent l’essentiel', async ({ page }) => {
    await entrerDemo(page);
    await allerPage(page, /Historique/);
    const lignes = page.locator('.evenement summary');
    await expect(lignes.first()).toBeVisible();
    const sous = await page.locator('.evenement .ligne-liste-sous').allTextContents();
    expect(sous.length).toBeGreaterThan(10);
    // Après la date de la ligne : jamais une date sans libellé (le montant seul n’apparaît que sous un titre qui le nomme).
    for (const s of sous) {
      const morceaux = s.split(' · ').slice(1);
      for (const morceau of morceaux) expect(morceau, s).not.toMatch(/^\d{2}\/\d{2}\/\d{4}$/u);
    }
    await expect(lignes.filter({ hasText: /Attestation d['’]assurance/ }).first()).toContainText(/valable jusqu’au \d{2}\/\d{2}\/\d{4}/);
    const amende = lignes.filter({ hasText: 'Avis de contravention' }).first();
    await expect(amende).toContainText('amende indiquée de 135,00 €');
    await expect(amende).not.toContainText(/payée/i);
    await expect(lignes.filter({ hasText: 'Achat du véhicule' })).toContainText('Prix d’achat : 14 500,00 €');
    await expect(lignes.filter({ hasText: 'Vidange huile moteur' })).toContainText('189,90 €');
  });
});
