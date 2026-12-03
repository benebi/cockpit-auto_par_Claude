import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix } from './outils.js';

/**
 * Première minute : du premier écran à la première échéance affichée, trois touchers
 * (choisir le document, le fichier, « Oui, enregistrer »). L'échéance montrée a été lue sur le document, jamais devinée.
 */
test('un procès-verbal de contrôle technique : l’échéance du contrôle s’affiche dès « C’est prêt ! »', async ({ page }) => {
  await ouvrir(page);
  let touchers = 0;
  const tuile = page.getByRole('button', { name: /Charger un document/ });
  const selecteur = await selecteurOuChoix(page, tuile); touchers++;
  if (selecteur) await selecteur.setFiles(texte('pv-ct-2025.txt'));
  else await choisirFichier(page, page.getByRole('dialog').getByRole('button', { name: /PDF|fichier/i }).first(), texte('pv-ct-2025.txt'));
  touchers++;
  await page.getByRole('dialog').getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 }); touchers++;
  const pret = page.getByRole('dialog');
  await expect(pret.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
  const connu = pret.locator('.suite-doc-connu:not(.suite-doc-marque)');
  await expect(connu).toContainText('Contrôle technique');
  // Selon le jour du test, le contrôle lu est encore valable (« Jusqu’au … ») ou déjà à refaire : dans les deux cas c'est dit.
  await expect(connu).toContainText(/Jusqu’au \d{1,2} \S+ \d{4}|À refaire maintenant|Contrôle complet à refaire/);
  // Rien d'inventé : ni vidange, ni plaquettes, ni pneus ne sont annoncés à partir d'un procès-verbal.
  for (const absent of ['Vidange', 'Plaquettes', 'Pneus']) await expect(connu.getByText(absent)).toHaveCount(0);
  await expect(connu).toContainText('Pour le reste, répondez quand vous voulez');
  expect(touchers).toBe(3);
  // Les questions restent proposées, sans être un passage obligé.
  await expect(pret.getByRole('button', { name: /Régler mes rappels/ })).toBeVisible();
  await expect(pret.getByRole('button', { name: /Aller à l’accueil/ })).toBeVisible();
});

test('une carte grise seule n’apprend aucune échéance sûre… ou seulement celle qu’elle permet de calculer', async ({ page }) => {
  await ouvrir(page);
  const selecteur = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (selecteur) await selecteur.setFiles(texte('carte-grise.txt'));
  else await choisirFichier(page, page.getByRole('dialog').getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  await page.getByRole('dialog').getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
  const pret = page.getByRole('dialog');
  await expect(pret.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
  await page.waitForTimeout(600);
  // Jamais d'entretien annoncé sans facture.
  for (const absent of ['Vidange', 'Plaquettes', 'Pneus']) await expect(pret.locator('.suite-doc-connu:not(.suite-doc-marque)').getByText(absent)).toHaveCount(0);
  await expect(pret.getByRole('button', { name: /Régler mes rappels/ })).toBeVisible();
});
