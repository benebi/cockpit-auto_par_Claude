import { test, expect, entrerDemo } from './outils.js';

/** Idées de la veille du 16/11 : rappel airbag dans la fiche du contrôle technique, « À dire au garage » depuis les notes. */
test.describe('rappel airbag et « À dire au garage »', () => {
  test.beforeEach(async ({ page }) => {
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
  });

  test('la fiche du contrôle technique renvoie à la page officielle du rappel Takata, sans rien affirmer', async ({ page }, info) => {
    await page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click();
    const feuille = page.getByRole('dialog', { name: 'Contrôle technique' });
    const repli = feuille.locator('details.rappel-airbag');
    await repli.locator('summary').click();
    await expect(repli).toContainText('Seul le constructeur sait si votre voiture est concernée');
    await expect(repli.getByRole('link', { name: 'Vérifier sur la page officielle' })).toHaveAttribute('href', 'https://www.ecologie.gouv.fr/rappel-airbag-takata');
    await expect(repli).not.toContainText('non concernée');
    await repli.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('airbag.png') });
  });

  test('« À dire au garage » réunit les remarques, et se partage en texte', async ({ page }, info) => {
    const notes = page.locator('.carte-notes');
    await notes.getByRole('button', { name: 'Ajouter un rappel' }).click();
    await notes.getByLabel('Votre note').fill('bruit à l’avant en freinant');
    await notes.getByRole('button', { name: 'Enregistrer' }).click();
    await notes.getByRole('button', { name: 'À dire au garage' }).click();
    const feuille = page.getByRole('dialog', { name: 'À dire au garage' });
    await expect(feuille).toContainText('Ce que j’ai remarqué');
    await expect(feuille).toContainText('bruit à l’avant en freinant');
    await expect(feuille.getByRole('button', { name: /Envoyer au garage|Copier le texte/ })).toBeVisible();
    await page.screenshot({ path: info.outputPath('a-dire.png') });
  });
});
