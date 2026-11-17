import { readFileSync } from 'node:fs';
import { test, expect, ouvrir, choisirFichier, partager, texte } from './outils.js';
import type { Page } from '@playwright/test';

/**
 * Plusieurs voitures sur le même téléphone : chaque geste (note, document scanné, document partagé, calendrier,
 * suppression) touche la bonne voiture, et seulement elle.
 */
const choix = (page: Page) => page.getByRole('combobox', { name: 'Véhicule' });
const ligne = (page: Page, nom: string) => page.locator('.essentiel-ligne', { hasText: new RegExp(`^\\s*${nom}`) });
const essentiel = async (page: Page) => (await page.locator('.carte-essentiel').innerText()).replace(/\s+/g, ' ').trim();

async function decrire(page: Page, marque: string, modele: string, plaque?: string) {
  const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
  await feuille.getByRole('textbox', { name: 'Marque' }).fill(marque);
  await feuille.getByRole('textbox', { name: 'Modèle' }).fill(modele);
  if (plaque) await feuille.getByLabel('Plaque d’immatriculation').fill(plaque);
  await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
  await expect(feuille).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
async function ajouterAuGarage(page: Page, marque: string, modele: string, plaque?: string) {
  await page.goto('/#/garage');
  await page.getByRole('button', { name: /Ajouter un véhicule/ }).click();
  await page.getByRole('dialog', { name: 'Ajouter un véhicule' }).getByRole('button', { name: /Décrire la voiture à la main/ }).click();
  await decrire(page, marque, modele, plaque);
}
async function voir(page: Page, nom: RegExp) {
  await page.goto('/#/cockpit');
  const option = await choix(page).locator('option').evaluateAll((l, source) => l.find((o) => new RegExp(source).test(o.textContent ?? ''))?.getAttribute('value') ?? null, nom.source);
  await choix(page).selectOption(option!);
  await expect(page.locator('.carte-essentiel')).toBeVisible();
  await page.waitForTimeout(300);
}
async function ecrire(page: Page, phrase: string) {
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Écrire une note/ }).click();
  const note = page.getByRole('dialog', { name: 'Écrire une note' });
  await note.getByRole('textbox').fill(phrase);
  await note.getByRole('textbox').press('Enter');
  await expect(note).toHaveCount(0);
}

test('trois voitures : note, facture scannée, facture partagée, calendrier et suppression touchent la bonne', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Téléchargement du calendrier et partage : Android seulement.');
  test.setTimeout(180_000);
  await ouvrir(page);
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  await decrire(page, 'Renault', 'Clio', 'GH-482-KT');
  await ajouterAuGarage(page, 'Peugeot', '208', 'FR-208-ZE');
  await ajouterAuGarage(page, 'Tesla', 'Model Y');
  await expect(choix(page).locator('option')).toHaveCount(3);

  await voir(page, /CLIO/);
  const clioVide = await essentiel(page);
  await voir(page, /TESLA/);
  const teslaVide = await essentiel(page);
  expect(teslaVide).not.toContain('Vidange');

  // Une note écrite en regardant la 208 met à jour la 208, et elle seule.
  await voir(page, /208/);
  const p208Vide = await essentiel(page);
  await ecrire(page, 'vidange faite hier');
  await expect(page.locator('.toast', { hasText: 'Vidange : c’est noté' })).toBeVisible();
  await expect(ligne(page, 'Vidange')).toContainText(/dans 1 an|dans 12 mois/);
  const p208 = await essentiel(page);
  expect(p208).not.toBe(p208Vide);
  await voir(page, /CLIO/);
  expect(await essentiel(page)).toBe(clioVide);
  await voir(page, /TESLA/);
  expect(await essentiel(page)).toBe(teslaVide);
  // Sur l'électrique, « vidange faite hier » reste une simple note.
  await ecrire(page, 'vidange faite hier');
  await expect(page.locator('.toast', { hasText: 'Ajouté à vos notes' })).toBeVisible();
  expect(await essentiel(page)).toBe(teslaVide);

  // Une facture de la Clio (sa plaque est dessus) scannée en regardant la 208 va à la Clio.
  await voir(page, /208/);
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  const bilan = page.getByRole('dialog');
  await expect(bilan.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await expect(bilan).toContainText(/CLIO|GH-482-KT/);
  await bilan.getByRole('button', { name: 'Oui, c’est ça' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await voir(page, /208/);
  expect(await essentiel(page)).toBe(p208);
  await voir(page, /CLIO/);
  await expect(ligne(page, 'Vidange')).toContainText(/2027|88 120|103 120/);
  expect(await essentiel(page)).not.toBe(clioVide);

  // Une autre facture de la Clio, partagée depuis une autre appli pendant que la 208 est affichée : elle va à la Clio.
  await voir(page, /208/);
  await partager(page, [{ nom: 'facture-freins.txt', type: 'text/plain', contenu: readFileSync(texte('facture-freins.txt'), 'utf8') }]);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('dialog')).toContainText(/CLIO|GH-482-KT/);
  await page.getByRole('dialog').getByRole('button', { name: 'Oui, c’est ça' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await voir(page, /208/);
  expect(await essentiel(page)).toBe(p208);
  await voir(page, /CLIO/);
  await expect(ligne(page, 'Plaquettes')).not.toContainText('À renseigner');

  // « Me prévenir » : le calendrier de la voiture regardée, sans les échéances des autres.
  await voir(page, /208/);
  const [ics] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Me prévenir/ }).click()]);
  const agenda = readFileSync(await ics.path(), 'utf8').replace(/\r\n /g, '');
  expect(agenda).toContain('PEUGEOT 208');
  expect(agenda).not.toContain('CLIO');
  await voir(page, /CLIO/);
  const clioFacture = await essentiel(page);
  const [icsClio] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Me prévenir/ }).click()]);
  const agendaClio = readFileSync(await icsClio.path(), 'utf8').replace(/\r\n /g, '');
  expect(agendaClio).toContain('RENAULT CLIO');
  expect(agendaClio).not.toContain('PEUGEOT');

  // Le garage montre les trois, chacune avec sa prochaine échéance.
  await page.goto('/#/garage');
  const garage = page.locator('#contenu-principal');
  await expect(garage).toContainText('RENAULT CLIO');
  await expect(garage).toContainText('PEUGEOT 208');
  await expect(garage).toContainText('TESLA MODEL Y');

  // Supprimer la 208 : les deux autres restent telles quelles, et la voiture affichée n'est plus la 208.
  await page.getByRole('button', { name: /^Supprimer PEUGEOT 208/ }).click();
  await page.getByRole('dialog', { name: /Supprimer PEUGEOT 208/ }).getByRole('button', { name: 'Supprimer définitivement' }).click();
  await expect(page.locator('.toast', { hasText: /PEUGEOT 208.*supprimé/ })).toBeVisible({ timeout: 30_000 });
  await expect(choix(page).locator('option')).toHaveCount(2);
  await expect(choix(page)).not.toContainText('208');
  await voir(page, /CLIO/);
  expect(await essentiel(page)).toBe(clioFacture);
  await voir(page, /TESLA/);
  expect(await essentiel(page)).toBe(teslaVide);
  // Une note sur une voiture supprimée n'existe plus nulle part : l'historique de la Clio ne parle que d'elle.
  await voir(page, /CLIO/);
  await page.goto('/#/historique');
  await expect(page.locator('#contenu-principal')).not.toContainText('208');
});

test('la même voiture décrite deux fois sans plaque : averti avant d’en créer une seconde', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  await decrire(page, 'Renault', 'Clio');
  await page.goto('/#/garage');
  await page.getByRole('button', { name: /Ajouter un véhicule/ }).click();
  await page.getByRole('dialog', { name: 'Ajouter un véhicule' }).getByRole('button', { name: /Décrire la voiture à la main/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
  await feuille.getByRole('textbox', { name: 'Marque' }).fill('Renault');
  await feuille.getByRole('textbox', { name: 'Modèle' }).fill('clio');
  await expect(feuille.getByText(/Vous avez déjà une RENAULT CLIO/i)).toBeVisible();
  await expect(feuille.getByRole('button', { name: 'Créer ma voiture' })).toBeDisabled();
  // Une plaque les distingue : plus d'avertissement.
  await feuille.getByLabel('Plaque d’immatriculation').fill('AB-123-CD');
  await expect(feuille.getByText(/Vous avez déjà une/)).toHaveCount(0);
  await feuille.getByLabel('Plaque d’immatriculation').fill('');
  await feuille.getByRole('button', { name: 'C’est une autre voiture' }).click();
  await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
  await expect(feuille).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(choix(page).locator('option')).toHaveCount(2);
  // Deux voitures : la confirmation d'une note dit laquelle l'a reçue.
  await page.goto('/#/cockpit');
  await ecrire(page, 'bruit en freinant');
  await expect(page.locator('.toast', { hasText: /Noté pour la RENAULT CLIO/i })).toBeVisible();
});
