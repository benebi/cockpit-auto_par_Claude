import { test, expect, ouvrir, choisirFichier, texte } from './outils.js';
import type { Page } from '@playwright/test';

/**
 * La confiance dans les données : tout vit sur le téléphone, donc la sauvegarde doit vraiment tout rendre.
 * - changement de téléphone : sauvegarde sur l'ancien, restauration sur un appareil vierge, tout revient ;
 * - rappel calme de sauvegarde sur le cockpit, jamais les premiers jours, refusable d'un geste ;
 * - la page Sauvegarde explique simplement quoi faire (nouveau téléphone, téléphone perdu, appli vidée).
 */
async function creerMaVoiture(page: Page) {
  await ouvrir(page);
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
  await feuille.getByRole('button', { name: 'Renault' }).click();
  await feuille.getByRole('button', { name: 'Clio' }).click();
  await feuille.getByLabel('Plaque d’immatriculation').fill('GH-482-KT');
  await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
  const vidange = page.getByRole('dialog', { name: 'Vidange' });
  await vidange.getByRole('button', { name: 'Il y a 6 mois' }).click();
  await vidange.getByRole('button', { name: 'C’est fait' }).click();
  await page.getByRole('dialog', { name: 'Contrôle technique' }).getByRole('button', { name: 'Fermer' }).click();
}

test('changement de téléphone : la sauvegarde de l’ancien rend tout sur le nouveau', async ({ page, browser }, info) => {
  test.skip(info.project.name === 'iphone', 'Sur iPhone la sauvegarde passe par la feuille de partage (testée dans plateformes) : pas de fichier téléchargé ici.');
  await creerMaVoiture(page);
  // Une facture photographiée en plus : la sauvegarde doit rendre aussi les documents.
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await page.getByRole('dialog').getByRole('button', { name: 'Oui, c’est ça' }).click({ timeout: 60_000 });
  const vidangeAvant = (await page.locator('.essentiel-ligne', { hasText: 'Vidange' }).innerText()).replace(/\s+/g, ' ');

  await page.goto('/#/journal');
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Enregistrer une sauvegarde/ }).click()]);
  const chemin = info.outputPath('sauvegarde.zip');
  await fichier.saveAs(chemin);

  // Le nouveau téléphone : un appareil vierge, qui n'a jamais ouvert l'application.
  const nouveau = await browser.newContext({ ...info.project.use });
  const p2 = await nouveau.newPage();
  await ouvrir(p2);
  await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer une sauvegarde/ }).first(), chemin);
  await expect(p2.getByText('Sauvegarde restaurée')).toBeVisible({ timeout: 30_000 });
  await expect(p2.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
  expect((await p2.locator('.essentiel-ligne', { hasText: 'Vidange' }).innerText()).replace(/\s+/g, ' ')).toBe(vidangeAvant);
  // Le document original est revenu lui aussi.
  await p2.goto('/#/historique');
  await expect(p2.getByText(/Vidange/).first()).toBeVisible();
  await nouveau.close();
});

test('rappel de sauvegarde : absent les premiers jours, calme ensuite, « Plus tard » le fait taire', async ({ page }) => {
  await creerMaVoiture(page);
  const rappel = page.getByRole('complementary', { name: 'Mettre mes données à l’abri' });
  await expect(page.locator('.essentiel-ligne').first()).toBeVisible();
  await expect(rappel).toHaveCount(0);
  // Quatre jours plus tard, sans aucune sauvegarde.
  await page.evaluate(() => localStorage.setItem('cockpit.debut', new Date(Date.now() - 4 * 86_400_000).toISOString()));
  await page.reload();
  await expect(rappel).toBeVisible();
  await expect(rappel).toContainText('Vos données ne sont que sur ce téléphone');
  await rappel.getByRole('button', { name: 'Plus tard' }).click();
  await expect(rappel).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.essentiel-ligne').first()).toBeVisible();
  await expect(rappel).toHaveCount(0);
  // Un mois après le refus, il revient ; « Mettre à l'abri » mène à la sauvegarde, qui explique le changement de téléphone.
  await page.evaluate(() => localStorage.setItem('cockpit.sauvegarde-plus-tard', new Date(Date.now() - 31 * 86_400_000).toISOString()));
  await page.reload();
  await rappel.getByRole('button', { name: 'Mettre à l’abri' }).click();
  await expect(page.getByRole('heading', { name: 'Mettez vos données à l’abri' })).toBeVisible();
  await page.getByText('Changer de téléphone, téléphone perdu : comment faire').click();
  await expect(page.getByRole('heading', { name: 'Je change de téléphone' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'L’application s’est vidée toute seule' })).toBeVisible();
  // Une sauvegarde faite : plus de rappel.
  await page.evaluate(() => localStorage.setItem('derniere-sauvegarde', new Date().toISOString()));
  await page.evaluate(() => localStorage.removeItem('cockpit.sauvegarde-plus-tard'));
  await page.goto('/#/cockpit');
  await page.reload();
  await expect(page.locator('.essentiel-ligne').first()).toBeVisible();
  await expect(rappel).toHaveCount(0);
});

test('la démo ne réclame jamais de sauvegarde', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('cockpit.debut', new Date(Date.now() - 10 * 86_400_000).toISOString()); } catch { /* */ } });
  await ouvrir(page);
  await page.getByRole('button', { name: /voiture de démo/i }).click();
  await expect(page.locator('.essentiel-ligne').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('complementary', { name: 'Mettre mes données à l’abri' })).toHaveCount(0);
});

test('stockage persistant : redemandé au navigateur à chaque ouverture tant qu’il n’est pas accordé, jamais sur un appareil vierge', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { demandes: number };
    w.demandes = 0;
    Object.defineProperty(navigator.storage, 'persisted', { value: async () => false, configurable: true });
    Object.defineProperty(navigator.storage, 'persist', { value: async () => { w.demandes++; return false; }, configurable: true });
  });
  const demandes = () => page.evaluate(() => (window as unknown as { demandes: number }).demandes);
  // Appareil vierge : rien à protéger, rien n'est demandé.
  await ouvrir(page);
  await page.waitForTimeout(800);
  expect(await demandes()).toBe(0);
  // Première voiture : demandé à la première écriture.
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
  await feuille.getByRole('button', { name: 'Renault' }).click();
  await feuille.getByRole('button', { name: 'Clio' }).click();
  await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
  await expect(page.getByRole('dialog', { name: 'Vidange' })).toBeVisible();
  await expect.poll(demandes).toBeGreaterThanOrEqual(1);
  // Réouverture, toujours pas accordé : redemandé sans rien afficher.
  await page.reload();
  await expect(page.locator('.essentiel-ligne').first()).toBeVisible();
  await expect.poll(demandes).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
