import { test, expect, ouvrir, valider, enregistrerPuis, deplier } from './outils.js';

/** Ce que voit l'utilisateur à l'ouverture quand quelque chose est en retard, et après « C'est fait ». */
test('en retard : la sécurité d’abord sur la tuile, puis tout rentre dans l’ordre après « C’est fait »', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Renault');
  await feuille.locator('input').nth(1).fill('Clio');
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  await expect(page.getByText('Voiture créée')).toBeVisible();

  // Vidange il y a deux ans : la première réponse remplace le message « Voiture créée » et son bouton « Annuler ».
  await feuille.getByRole('button', { name: 'Il y a 2 ans' }).click();
  await expect(page.getByText('Voiture créée')).toHaveCount(0);
  // Contrôle technique : date limite dans dix jours.
  await expect(feuille.getByRole('heading', { name: 'Contrôle technique' })).toBeVisible();
  await deplier(feuille); await feuille.locator('input[type=date]').fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10));
  await enregistrerPuis(feuille, 'Plaquettes de frein');
  await feuille.getByRole('button', { name: 'Je ne sais pas' }).click();
  // Pneus mesurés sous le minimum légal.
  await expect(feuille.getByRole('heading', { name: 'Pneus' })).toBeVisible();
  await deplier(feuille); await feuille.getByRole('radio', { name: 'Mesurés' }).click();
  await deplier(feuille); await feuille.locator('input[inputmode=decimal]').fill('1,5');
  await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
  await feuille.locator('button[type=submit]').click();
  await expect(feuille).toHaveCount(0);

  const tuile = page.locator('.carte-voiture-chiffres');
  const essentiel = page.locator('.carte-essentiel');
  // Deux retards : les pneus (sécurité) passent avant la vidange, comme dans « À faire en premier ».
  await expect(tuile).toContainText(/En retard\s*Pneus/);
  await expect(essentiel).toContainText('2 en retard, 2 à prévoir');
  await expect(essentiel.getByRole('button', { name: /Vidange/ })).toContainText(/À faire maintenant.*en retard d’environ 12 mois/s);
  await expect(essentiel.getByRole('button', { name: /Contrôle technique/ })).toContainText(/dans (9|10) jours/);
  await expect(page.locator('.action-principale')).toContainText('Les 4 pneus sous le minimum légal');
  await expect(page.locator('.action-principale')).toContainText(/Votre mesure : 1,5 mm \(\d{2}\/\d{2}\/\d{4}\)\./);

  // Pneus changés : il reste la vidange en retard.
  await essentiel.getByRole('button', { name: /Pneus/ }).click();
  await valider(feuille);
  await expect(feuille).toHaveCount(0);
  await expect(tuile).toContainText(/En retard\s*Vidange/);
  await expect(page.getByText('Les 4 pneus sous le minimum légal')).toHaveCount(0);

  // Vidange faite : plus rien « en retard », la prochaine est dans un an.
  await essentiel.getByRole('button', { name: /Vidange/ }).click();
  await valider(feuille);
  await expect(feuille).toHaveCount(0);
  await expect(tuile).not.toContainText('En retard');
  await expect(essentiel.getByRole('button', { name: /Vidange/ })).toContainText(/dans 12 mois/);
});

/** Retour après des mois : le compteur a vieilli, les échéances sont passées. L'horloge du téléphone est avancée, les données restent. */
test('retour après six mois puis un an : le compteur dit son âge, la date dépassée passe avant un kilométrage estimé', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Renault');
  await feuille.locator('input').nth(1).fill('Clio');
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  // Vidange il y a six mois à 90 000 km, contrôle technique valable encore quarante jours, compteur du jour 97 000 km.
  // Le compteur d'abord : la puce de date enregistre la réponse d'un toucher.
  // Replié sur une ligne au-dessus des réponses : il se déplie d'un toucher.
  await deplier(feuille); // Essai du 4/12 : le compteur est derrière « Plus précis ».
  await deplier(feuille); await feuille.getByLabel(/Compteur/).fill('90000');
  await feuille.getByRole('button', { name: 'Il y a 6 mois' }).click();
  await expect(feuille.getByRole('heading', { name: 'Contrôle technique', level: 2 })).toBeVisible();
  await deplier(feuille); await feuille.locator('input[type=date]').fill(new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10));
  await enregistrerPuis(feuille, 'Plaquettes de frein');
  await page.keyboard.press('Escape');
  await expect(feuille).toHaveCount(0);
  const tuiles = page.locator('.carte-voiture-chiffres');
  await tuiles.locator('.tuile-compteur').click();
  await feuille.getByLabel(/Kilométrage affiché/).fill('97000');
  await feuille.locator('button[type=submit]').click();
  await expect(feuille).toHaveCount(0);
  await expect(tuiles.locator('.tuile-compteur')).toContainText(/97\s000\s*km · mettre à jour/);
  const essentiel = page.locator('.carte-essentiel');
  const depart = Date.now();

  // Six mois plus tard.
  await page.clock.install({ time: new Date(depart + 183 * 86_400_000) });
  await page.reload();
  await expect(tuiles).toContainText(/En retard\s*Contrôle technique/, { timeout: 30_000 });
  await expect(tuiles.locator('.tuile-compteur')).toContainText(/≈\s*\d{2,3}\s\d00\s*km estimés \(relevé 97\s000, il y a 6 mois\) · mettre à jour/);
  await expect(essentiel.getByRole('button', { name: /Contrôle technique/ })).toContainText(/À refaire maintenant.*en retard de (?:plus de )?[45] mois/s);
  // Le garage dit la même chose que le cockpit.
  await page.goto('/#/garage');
  await expect(page.locator('#contenu-principal')).toContainText(/Repasser le contrôle technique/);
  await page.goto('/#/cockpit');

  // Un an plus tard : la vidange est dépassée à la date (sûre) ; le kilométrage, seulement estimé, n'est pas affirmé.
  await page.clock.install({ time: new Date(depart + 366 * 86_400_000) });
  await page.reload();
  const vidange = essentiel.getByRole('button', { name: /Vidange/ });
  await expect(vidange).toContainText(/À faire maintenant.*en retard d’environ \d+ mois/s, { timeout: 30_000 });
  await expect(vidange).not.toContainText(/en retard d.* km/);
  await expect(tuiles.locator('.tuile-compteur')).toContainText(/il y a 12 mois/);
});

test('double toucher sur une réponse : la question suivante ne reçoit pas le second toucher', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Peugeot');
  await feuille.locator('input').nth(1).fill('206');
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  await expect(feuille.getByRole('heading', { name: 'Vidange', level: 2 })).toBeVisible();
  // Deux touchers coup sur coup au même endroit : le second tombe sur la feuille suivante, qui ne doit rien enregistrer.
  const puce = feuille.getByRole('button', { name: 'Il y a 6 mois' });
  await puce.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const boite = (await puce.boundingBox())!;
  await puce.click();
  await expect(feuille.getByRole('heading', { name: 'Contrôle technique', level: 2 })).toBeVisible();
  await page.touchscreen.tap(boite.x + boite.width / 2, boite.y + boite.height / 2);
  await page.waitForTimeout(700);
  await expect(feuille.getByRole('heading', { name: 'Contrôle technique', level: 2 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(feuille).toHaveCount(0);
  await expect(page.locator('.carte-essentiel').getByRole('button', { name: /Contrôle technique/ })).toContainText('À renseigner');
  await expect(page.locator('.carte-essentiel').getByRole('button', { name: /Pneus/ })).toContainText('À renseigner');
});

test('compteur mal tapé : le relevé faux se corrige sur place, sans chercher l’historique', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Renault');
  await feuille.locator('input').nth(1).fill('Clio');
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  await expect(feuille.getByRole('heading', { name: 'Vidange', level: 2 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(feuille).toHaveCount(0);
  const tuile = page.locator('.carte-voiture-chiffres .tuile-compteur');
  await tuile.click();
  await feuille.getByLabel(/Kilométrage affiché/).fill('86000');
  await feuille.locator('button[type=submit]').click();
  await expect(feuille).toHaveCount(0);
  await expect(tuile).toContainText(/86.000/);
  // Elle voulait écrire 68 000.
  await tuile.click();
  await feuille.getByLabel(/Kilométrage affiché/).fill('68000');
  await feuille.locator('button[type=submit]').click();
  await expect(feuille.getByRole('alert')).toContainText('C’est moins que votre dernier relevé');
  await feuille.getByRole('button', { name: /remplacer l’ancien relevé de 86.000 km/ }).click();
  await expect(feuille).toHaveCount(0);
  await expect(page.locator('.toast', { hasText: 'Relevé corrigé' })).toBeVisible();
  await expect(tuile).toContainText(/68.000/);
});

/** Électrique (veille du 23/11) : pas de vidange, mais les quatre points qui restent, lisibles sur un petit téléphone. */
test('électrique : la carte dit ce qui reste à entretenir, sans vidange, à 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ouvrir(page);
  await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
  const feuille = page.getByRole('dialog');
  await feuille.locator('input').nth(0).fill('Renault');
  await feuille.locator('input').nth(1).fill('Zoé');
  await feuille.getByRole('button', { name: /Créer/ }).first().click();
  await expect(feuille.getByRole('heading', { name: 'Contrôle technique', level: 2 })).toBeVisible();
  await expect(async () => {
    if (await feuille.count()) await feuille.getByRole('button', { name: 'Fermer' }).first().click({ timeout: 2_000 });
    await expect(feuille).toHaveCount(0, { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  const bloc = page.locator('.essentiel-electrique');
  await expect(bloc.getByRole('heading', { name: 'Sur une électrique, il reste aussi' })).toBeVisible();
  await expect(bloc.locator('li')).toHaveCount(4);
  await expect(bloc).toContainText('Batterie 12 V');
  await expect(bloc).toContainText('Le carnet du constructeur fait foi.');
  await expect(page.locator('.essentiel-ligne', { hasText: /^\s*Vidange/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (process.env.CAPTURE_EV) await page.locator('.carte-essentiel').screenshot({ path: process.env.CAPTURE_EV });
});
