import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix } from './outils.js';

/**
 * Étiquette « Prochaine vidange » collée par l'atelier : nommée en clair (jamais « etiquette_entretien »), dite en une phrase,
 * et « Oui, c'est ça » confirme d'un geste ce qui était seulement proposé : la vidange de « L'essentiel » prend l'échéance annoncée.
 */
test('étiquette d’entretien : une phrase, confirmée d’un geste, et l’essentiel suit', async ({ page }) => {
  test.setTimeout(180_000);
  const f = page.getByRole('dialog');
  await ouvrir(page);
  const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (sel) await sel.setFiles(texte('carte-grise.txt')); else await choisirFichier(page, f.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  await f.getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ }).click({ timeout: 60_000 });
  await f.getByRole('button', { name: 'Aller à l’accueil' }).click();
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('etiquette-vidange.txt'));
  await expect(f.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await expect(f).toContainText('Étiquette d’entretien');
  await expect(f).not.toContainText('etiquette_entretien');
  await expect(f).toContainText('Prochaine vidange à 103 120 km ou en mars 2027.');
  await f.getByRole('button', { name: 'Oui, c’est ça' }).click();
  await expect(f).toHaveCount(0);
  await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/À 103\s120 km ou en mars 2027/);
  await page.goto('/#/validation');
  await expect(page.getByText('Rien à valider')).toBeVisible();
});
