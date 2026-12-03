import { test, expect, ouvrir, texte, selecteurOuChoix, choisirFichier } from './outils.js';

/** Veille du 30/11 : un utilisateur qui quitte Fuelio arrive avec son fichier ; tout est montré avant d'enregistrer, puis s'annule d'un geste. */
test('reprendre l’historique Fuelio dès l’accueil : aperçu, enregistrement, annulation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ouvrir(page);
  await expect(page.getByText(/l’export de Drivvo, Fuelio et Simply Auto/)).toBeVisible();
  const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (sel) await sel.setFiles(texte('exports/fuelio.csv'));
  else await choisirFichier(page, page.getByRole('dialog').getByRole('button', { name: /PDF|fichier/i }).first(), texte('exports/fuelio.csv'));
  const feuille = page.getByRole('dialog', { name: 'Reprendre l’historique de Fuelio' });
  await expect(feuille).toContainText('Renault Clio · AB-123-CD (nouvelle)');
  await expect(feuille).toContainText('3 pleins');
  await expect(feuille).toContainText('1 entretien, dont vidange + filtre à huile le 20/01/2025');
  await expect(feuille).toContainText('89 350 km le 20/02/2025'.replace(' ', ' '));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await feuille.getByRole('button', { name: 'Oui, enregistrer' }).click();
  await expect(page.getByText('Historique de Fuelio repris : 3 pleins, 1 entretien, 2 dépenses.')).toBeVisible();
  await expect(page.locator('.carte-essentiel')).toBeVisible();
  await expect(page.locator('.essentiel-ligne', { hasText: /^\s*Vidange/ })).not.toContainText('À renseigner');
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('button', { name: /Charger un document/ })).toBeVisible();
});

test('Réglages : un fichier qui n’est pas un export, rien n’est enregistré et le message le dit', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  await page.getByRole('dialog').locator('input').nth(0).fill('Renault');
  await page.getByRole('dialog').locator('input').nth(1).fill('Clio');
  await page.getByRole('dialog').getByRole('button', { name: /Créer/ }).first().click();
  await expect(page.getByText('Voiture créée')).toBeVisible();
  await page.goto(page.url().replace(/#.*$/, '') + '#/reglages');
  await page.reload();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const choix = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Reprendre l’historique d’une autre appli/ }).click();
  await (await choix).setFiles({ name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from('Date,Libellé,Débit\n12/01/2025,CB,7\n') });
  await expect(page.getByText(/pas un export reconnu de Drivvo, Fuelio ou Simply Auto/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('l’export chargé comme un document : la reprise le montre au lieu de le lire comme un relevé', async ({ page }) => {
  await ouvrir(page);
  const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (sel) await sel.setFiles(texte('exports/drivvo.csv'));
  else await choisirFichier(page, page.getByRole('dialog').getByRole('button', { name: /PDF|fichier/i }).first(), texte('exports/drivvo.csv'));
  await expect(page.getByRole('dialog', { name: 'Reprendre l’historique de Drivvo' })).toContainText('3 pleins');
});
