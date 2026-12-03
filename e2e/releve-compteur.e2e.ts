import { test, expect, entrerDemo, ouvrir, photo } from './outils.js';

/** Demande de Ben (16/11) : relever le compteur vite, de partout. Le raccourci de l'icône ouvre directement la feuille. */
test.describe('relever le compteur', () => {
  test.beforeEach(async ({ page }) => {
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
  });

  test('le raccourci « #/compteur » ouvre la feuille ; un chiffre, Entrée, c’est enregistré', async ({ page }) => {
    await page.goto('/#/compteur');
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    await expect(feuille).toContainText(/Dernier relevé : 96.044 km/);
    await expect(page).toHaveURL(/#\/cockpit$/);
    // Sans lecture photo, le clavier s'ouvre aussitôt ; avec elle, le bouton photo reste visible au-dessus.
    const champ = feuille.getByLabel(/Kilométrage affiché/);
    if (await feuille.getByRole('button', { name: /Photographier/ }).count() === 0) await expect(champ).toBeFocused();
    else await champ.click();
    await champ.fill('96000');
    await champ.press('Enter');
    await expect(feuille.getByRole('alert')).toContainText('C’est moins que votre dernier relevé');
    await champ.fill('97 200');
    await champ.press('Enter');
    await expect(feuille).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Compteur.*mettre à jour$/ })).toContainText(/97.200/);
  });

  test('un bond inhabituel (le compteur d’une autre voiture ?) se fait confirmer avant d’être gardé', async ({ page }) => {
    await page.goto('/#/compteur');
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    await expect(feuille).toContainText(/Dernier relevé : 96.044 km/);
    const champ = feuille.getByLabel(/Kilométrage affiché/);
    await champ.fill('130000');
    await champ.press('Enter');
    await expect(feuille.getByRole('alert')).toContainText(/km de plus en \d+ jours?.*est-ce bien le compteur de cette voiture/);
    await expect(feuille.getByRole('button', { name: /remplacer l’ancien relevé/ })).toHaveCount(0);
    await expect(feuille).toBeVisible();
  });

  test('la feuille s’ouvre aussi depuis la tuile du cockpit', async ({ page }) => {
    await page.getByRole('button', { name: /^Compteur.*mettre à jour$/ }).click();
    await expect(page.getByRole('dialog', { name: 'Relever le compteur' })).toBeVisible();
  });

  // La lecture photo vient du fil lecture (PR 124) : sans elle, pas de bouton, et ce parcours attend la fusion.
  test('une photo du compteur remplit le champ ; rien n’est enregistré sans « Enregistrer », un bond est refusé, des miles ne sont convertis que sur demande', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/#/compteur');
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    const bouton = feuille.getByRole('button', { name: 'Photographier le compteur' });
    await expect(feuille).toContainText('Dernier relevé');
    test.skip(await bouton.count() === 0, 'lecture photo pas encore fusionnée');
    // Comme chez un vrai utilisateur : le moteur déjà enregistré par le service worker, la page rechargée sert ses fichiers depuis le cache (page isolée).
    await page.waitForFunction(async () => (await (await caches.open('cockpit-ocr-2')).keys()).some((r) => r.url.endsWith('.mjs')), null, { timeout: 120_000 }).catch(() => undefined);
    await page.goto('/#/compteur');
    await expect(feuille).toContainText('Dernier relevé');
    const donner = async (nom: string) => {
      const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), bouton.click()]);
      expect(await selecteur.element().getAttribute('capture')).toBe('environment');
      await selecteur.setFiles(photo(nom));
    };
    await donner('compteur-lcd.png');
    // Affirmé (« Lu sur la photo ») ou seulement proposé (libellé collé au chiffre) : dans les deux cas, un toucher au plus remplit le champ.
    await expect(feuille.getByRole('status')).toContainText(/Lu sur la photo : 173.033 km|compteur total/, { timeout: 120_000 });
    const puce = feuille.getByRole('button', { name: /^173.033 km$/ });
    if (await puce.count()) await puce.click();
    await expect(feuille.getByLabel(/Kilométrage affiché/)).toHaveValue(/173.033/);
    // 77 000 km de plus en trois semaines : refusé sur place, rien n'est gardé.
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('alert')).toContainText(/incohérent|vérif/i);
    await donner('compteur-miles.png');
    await expect(feuille.getByRole('status')).toContainText('miles', { timeout: 120_000 });
    await expect(feuille.getByLabel(/Kilométrage affiché/)).toHaveValue('');
    // La conversion ne se fait que sur demande, d'un toucher : le chiffre tapé (en miles) devient des kilomètres.
    await feuille.getByLabel(/Kilométrage affiché/).fill('60000');
    await feuille.getByRole('button', { name: /^Convertir 60.000 miles : ≈ 96.561 km$/ }).click();
    await expect(feuille.getByLabel(/Kilométrage affiché/)).toHaveValue(/96.561/);
  });
});

test.describe('relever le compteur : voiture décrite avec un zéro de trop', () => {
  test('960 000 tapé à la création pour 96 000 : l’appli le dit et propose de remplacer le relevé', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const nouvelle = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await nouvelle.getByRole('textbox', { name: 'Marque' }).fill('Peugeot');
    await nouvelle.getByRole('textbox', { name: 'Modèle' }).fill('206');
    await nouvelle.getByLabel('Kilométrage au compteur').fill('960 000');
    await nouvelle.getByRole('button', { name: 'Créer ma voiture' }).click();
    // Les questions de l'essentiel s'ouvrent d'elles-mêmes : on les ferme.
    await page.getByRole('dialog', { name: 'Vidange' }).getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto('/#/compteur');
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    const champ = feuille.getByLabel(/Kilométrage affiché/);
    await champ.fill('96000');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('alert')).toContainText(/Dix fois moins que votre dernier relevé \(960.000 km\) : un chiffre oublié \?/);
    await feuille.getByRole('button', { name: /remplacer l’ancien relevé de 960.000 km/ }).click();
    await expect(feuille).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Compteur.*mettre à jour$/ })).toContainText(/96.000/);
  });
});
