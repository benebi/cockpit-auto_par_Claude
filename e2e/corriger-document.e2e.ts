import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix, entrerDemo } from './outils.js';

// « Corriger » après un scan : ce qui a été lu d'abord, une correction en un geste, sans vocabulaire technique.
test('écran d’un document sur téléphone : valeurs lues en premier, correction d’un geste, jargon absent', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ouvrir(page);
  const tuile = page.getByRole('button', { name: /Charger un document/ });
  const selecteur = await selecteurOuChoix(page, tuile);
  if (selecteur) await selecteur.setFiles(texte('carte-grise.txt'));
  else await choisirFichier(page, page.getByRole('dialog').getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  await page.getByRole('dialog').getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ }).click({ timeout: 60_000 });
  await page.getByRole('dialog').getByRole('button', { name: /Ajouter un autre document/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Scanner' });
  await choisirFichier(page, feuille.getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await page.getByRole('dialog').getByRole('button', { name: 'Corriger' }).click({ timeout: 60_000 });

  const panneau = page.getByRole('dialog', { name: 'Document et preuves' });
  await expect(panneau.getByRole('heading', { name: 'Ce qui a été lu' })).toBeVisible();
  // Premier écran : la liste des valeurs, avant le document lui-même ; l'écran ne saute pas vers la preuve.
  const lu = await panneau.getByRole('heading', { name: 'Ce qui a été lu' }).boundingBox();
  const leDocument = await panneau.getByRole('heading', { name: 'Le document' }).boundingBox();
  expect(lu!.y).toBeLessThan(400);
  expect(leDocument!.y).toBeGreaterThan(lu!.y);
  // Pas de vocabulaire technique sur téléphone.
  for (const jargon of [/confiance \d+ %/, /Décision/, /Automatique/, /lecture optique/, /candidat/]) await expect(panneau.getByText(jargon).filter({ visible: true })).toHaveCount(0);

  // Corriger le kilométrage : un geste, champ et boutons assez grands, rien ne déborde.
  await panneau.getByRole('button', { name: 'Corriger : Kilométrage' }).click();
  const champ = panneau.getByRole('textbox', { name: 'Nouvelle valeur : Kilométrage' });
  for (const cible of [champ, panneau.getByRole('button', { name: 'Enregistrer' })]) {
    const b = (await cible.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.x + b.width).toBeLessThanOrEqual(360);
  }
  await champ.fill('88 210');
  await panneau.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(panneau.locator('.ligne-lue strong', { hasText: /88.210 km/ })).toBeVisible();
  // L'ancienne valeur reste pour mémoire, marquée « Corrigé », et ne se corrige plus : un seul bouton pour le kilométrage.
  const ancienne = panneau.locator('.ligne-lue.remplacee');
  await expect(ancienne).toHaveCount(1);
  await expect(ancienne.getByText('Corrigé')).toBeVisible();
  await expect(panneau.getByRole('button', { name: 'Corriger : Kilométrage' })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
});

// Une note écrite à la main n'est pas un document : on ne parle ni de « reçu », ni d'« original », ni de « version partagée ».
test('une note ouverte depuis l’historique se dit note, sans vocabulaire de document', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrerDemo(page);
  await page.goto('/#/historique');
  await page.locator('.evenement summary').filter({ hasText: 'Valeur estimée' }).first().click();
  await page.getByRole('button', { name: 'Voir la note' }).first().click();
  const panneau = page.getByRole('dialog');
  await expect(panneau.getByRole('heading', { name: 'Votre note' })).toBeVisible();
  await expect(panneau.getByRole('heading', { name: 'Ce qui a été compris' })).toBeVisible();
  await expect(panneau.getByRole('button', { name: 'Retirer cette note' })).toBeVisible();
  const lu = (await panneau.innerText()).replace(/\s+/g, ' ');
  expect(lu).toContain('Écrite le');
  expect(lu).not.toMatch(/reçu le|Original|Version partagée|ce document|coffre/);
});
