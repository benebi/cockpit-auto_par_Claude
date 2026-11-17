import { test, expect, ouvrir, choisirFichier, texte, valider } from './outils.js';
import type { Page, TestInfo } from '@playwright/test';
import { tmpdir } from 'node:os';
import path from 'node:path';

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
  await page.getByRole('dialog', { name: 'Contrôle technique' }).getByRole('button', { name: 'Fermer' }).click();
}

test('changement de téléphone : la sauvegarde de l’ancien rend tout sur le nouveau', async ({ page, browser }, info) => {
  test.skip(info.project.name === 'iphone', 'Sur iPhone la sauvegarde passe par la feuille de partage (testée dans plateformes) : pas de fichier téléchargé ici.');
  await creerMaVoiture(page);
  // Une facture photographiée en plus : la sauvegarde doit rendre aussi les documents.
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await page.getByRole('dialog').getByRole('button', { name: 'Oui, c’est ça' }).click({ timeout: 60_000 });
  const vidangeAvant = (await page.locator('.essentiel-ligne', { hasText: /^\s*Vidange/ }).innerText()).replace(/\s+/g, ' ');

  await page.goto('/#/journal');
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Enregistrer une sauvegarde/ }).click()]);
  const chemin = info.outputPath('sauvegarde.zip');
  await fichier.saveAs(chemin);

  // Le nouveau téléphone : un appareil vierge, qui n'a jamais ouvert l'application.
  const nouveau = await browser.newContext({ ...info.project.use });
  const p2 = await nouveau.newPage();
  await ouvrir(p2);
  await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer (une|ma) sauvegarde/ }).first(), chemin);
  await expect(p2.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
  await expect(p2.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
  expect((await p2.locator('.essentiel-ligne', { hasText: /^\s*Vidange/ }).innerText()).replace(/\s+/g, ' ')).toBe(vidangeAvant);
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

/** Ce qu'une voiture montre : sa carte de l'essentiel, sans les espaces. */
const essentielDe = async (p: Page) => (await p.locator('.carte-essentiel').innerText()).replace(/\s+/g, ' ').trim();

test('changement de téléphone, parcours complet : deux voitures, réglage de vidange, réponses, note, facture et mot de passe', async ({ page, browser }, info) => {
  test.skip(info.project.name === 'iphone', 'Sur iPhone la sauvegarde passe par la feuille de partage (testée dans plateformes) : pas de fichier téléchargé ici.');
  test.setTimeout(180_000);
  await creerMaVoiture(page);
  const ligne = (p: Page, nom: string) => p.locator('.essentiel-ligne', { hasText: new RegExp(`^\\s*${nom}`) });
  // Le rappel de vidange réglé à la main, une mesure de plaquettes, un « Je ne sais pas » pour les pneus.
  await ligne(page, 'Vidange').click();
  const vidange = page.getByRole('dialog', { name: 'Vidange' });
  await vidange.locator('.essentiel-rappel summary').click();
  await vidange.getByRole('radio', { name: /30.000 km/ }).click();
  await vidange.getByRole('button', { name: 'Fermer' }).click();
  await ligne(page, 'Plaquettes').click();
  const plaquettes = page.getByRole('dialog', { name: 'Plaquettes de frein' });
  await plaquettes.getByRole('radio', { name: 'Mesurées' }).click();
  await plaquettes.getByLabel(/Épaisseur/).fill('2,5');
  await plaquettes.getByRole('button', { name: 'Aujourd’hui' }).click();
  await plaquettes.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  await ligne(page, 'Pneus').click();
  await page.getByRole('dialog', { name: 'Pneus' }).getByRole('button', { name: 'Je ne sais pas' }).click();
  // Une note libre et une facture.
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Écrire une note/ }).click();
  const note = page.getByRole('dialog', { name: 'Écrire une note' });
  await note.getByRole('textbox').fill('Bruit de roulement à l’arrière droit');
  await note.getByRole('textbox').press('Enter');
  await expect(note).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await page.getByRole('dialog').getByRole('button', { name: 'Oui, c’est ça' }).click({ timeout: 60_000 });
  // Une seconde voiture, électrique, décrite à la main.
  await page.goto('/#/garage');
  await page.getByRole('button', { name: /Ajouter un véhicule/ }).click();
  await page.getByRole('dialog', { name: 'Ajouter un véhicule' }).getByRole('button', { name: /Décrire la voiture à la main/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
  await feuille.getByRole('button', { name: 'Peugeot' }).click();
  await feuille.getByRole('button', { name: '208', exact: true }).click();
  await feuille.getByLabel('Plaque d’immatriculation').fill('FR-208-ZE');
  await feuille.getByLabel('Kilométrage au compteur').fill('42000');
  await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const choix = (p: Page) => p.getByRole('combobox', { name: 'Véhicule' });
  const releve = async (p: Page) => {
    const vues: Record<string, string> = {};
    const options = await choix(p).locator('option').evaluateAll((l) => l.map((o) => [(o as HTMLOptionElement).value, o.textContent ?? ''] as [string, string]));
    for (const [valeur, nom] of options) {
      await p.goto('/#/cockpit');
      await choix(p).selectOption(valeur);
      await expect(p.locator('.carte-essentiel')).toBeVisible();
      await p.waitForTimeout(300);
      vues[nom] = await essentielDe(p);
      await p.goto('/#/historique');
      await p.waitForTimeout(500);
      vues[`${nom} : historique`] = (await p.locator('main').innerText()).replace(/\s+/g, ' ').trim();
    }
    await p.goto('/#/garage');
    await p.waitForTimeout(500);
    vues.garage = (await p.locator('main').innerText()).replace(/\s+/g, ' ').trim();
    return vues;
  };
  await page.goto('/#/cockpit');
  const avant = await releve(page);
  expect(Object.keys(avant)).toHaveLength(5);
  expect(JSON.stringify(avant)).toContain('Bruit de roulement');

  // Sauvegarde protégée par un mot de passe.
  await page.goto('/#/journal');
  await page.getByRole('button', { name: 'Avec un mot de passe' }).click();
  const proteger = page.getByRole('dialog', { name: 'Protéger par un mot de passe' });
  await proteger.getByLabel(/^Mot de passe/).fill('garage-clio-2026');
  await proteger.getByLabel('Le même, encore une fois').fill('garage-clio-2026');
  await proteger.getByRole('checkbox').check();
  const [fichier] = await Promise.all([page.waitForEvent('download'), proteger.getByRole('button', { name: /Enregistrer la sauvegarde protégée/ }).click()]);
  const chemin = info.outputPath(fichier.suggestedFilename());
  await fichier.saveAs(chemin);

  // Le nouveau téléphone.
  const nouveau = await browser.newContext({ ...info.project.use });
  const p2 = await nouveau.newPage();
  await ouvrir(p2);
  await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer (une|ma) sauvegarde/ }).first(), chemin);
  const ouvrirFeuille = p2.getByRole('dialog', { name: 'Sauvegarde protégée' });
  await ouvrirFeuille.locator('#mdp-ouvrir').fill('mauvais-mot-de-passe');
  await ouvrirFeuille.getByRole('button', { name: 'Ouvrir et restaurer' }).click();
  await expect(ouvrirFeuille.getByRole('alert')).toBeVisible();
  await ouvrirFeuille.locator('#mdp-ouvrir').fill('garage-clio-2026');
  await ouvrirFeuille.getByRole('button', { name: 'Ouvrir et restaurer' }).click();
  await expect(p2.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
  await expect(choix(p2).locator('option')).toHaveCount(2);
  await expect(p2.getByRole('dialog')).toHaveCount(0);
  const apres = await releve(p2);
  expect(apres).toEqual(avant);
  // Le réglage de vidange est revenu, dit comme « Votre réglage ».
  await p2.goto('/#/cockpit');
  await choix(p2).selectOption({ label: Object.keys(avant).find((n) => n.includes('GH-482-KT'))! });
  await ligne(p2, 'Vidange').click();
  await expect(p2.getByRole('dialog', { name: 'Vidange' }).locator('.essentiel-rappel summary')).toContainText(/30.000 km/);
  await expect(p2.getByRole('dialog', { name: 'Vidange' }).locator('.essentiel-rappel summary')).toContainText('Votre réglage');
  await p2.screenshot({ path: info.outputPath('apres-restauration.png') });
  await nouveau.close();
});

/** Chemin sans apostrophe ni accent : Chromium ne lit pas un fichier choisi dans le dossier d'un test au titre accentué. */
const cheminSimple = (info: TestInfo, nom: string) => path.join(tmpdir(), `cockpit-${info.testId}-${info.retry}-${nom}`);

/** Une sauvegarde d'un téléphone qui a une Clio (GH-482-KT), enregistrée sur le disque. */
async function sauvegardeClio(page: Page, chemin: string) {
  await creerMaVoiture(page);
  await page.goto('/#/journal');
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Enregistrer une sauvegarde/ }).click()]);
  await fichier.saveAs(chemin);
}

test.describe('restaurer sur un téléphone qui n’est plus tout à fait neuf', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name === 'iphone', 'La sauvegarde se télécharge sur Android seulement.'); });

  test('démo essayée : la sauvegarde s’installe sans question ; voiture créée puis annulée : un accord suffit', async ({ page, browser }, info) => {
    const chemin = cheminSimple(info, 'sauvegarde.zip');
    await sauvegardeClio(page, chemin);
    // Nouveau téléphone, où l'on a d'abord essayé la démo.
    const demo = await browser.newContext({ ...info.project.use });
    const p2 = await demo.newPage();
    await ouvrir(p2);
    await p2.getByRole('button', { name: /voiture de démo/i }).click();
    await expect(p2.locator('.essentiel-ligne').first()).toBeVisible({ timeout: 30_000 });
    await p2.goto('/#/journal');
    await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer (une|ma) sauvegarde/ }).first(), chemin);
    await expect(p2.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(p2.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    await expect(p2.getByRole('combobox', { name: 'Véhicule' }).locator('option')).toHaveCount(1);
    await expect(p2.getByText('Démo', { exact: true })).toHaveCount(0);
    await demo.close();
    // Nouveau téléphone, où l'on a décrit une voiture avant de l'annuler : l'accueil est vide, le journal ne l'est plus.
    const annule = await browser.newContext({ ...info.project.use });
    const p3 = await annule.newPage();
    await ouvrir(p3);
    await p3.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = p3.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Peugeot' }).click();
    await feuille.getByRole('button', { name: '208', exact: true }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await p3.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await p3.locator('.toast', { hasText: 'Voiture créée' }).getByRole('button', { name: 'Annuler' }).click();
    const restaurer = p3.getByRole('button', { name: /Restaurer ma sauvegarde/ });
    await expect(restaurer).toBeVisible();
    await choisirFichier(p3, restaurer, chemin);
    // La voiture annulée a laissé une trace dans les documents : par prudence, la question est posée.
    await p3.getByRole('dialog', { name: 'Remplacer ce qui est sur ce téléphone ?' }).getByRole('button', { name: 'Remplacer par la sauvegarde' }).click();
    await expect(p3.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(p3.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    // La page Sauvegarde ne prétend pas qu'aucune sauvegarde n'existe : celle qui vient de servir compte.
    await p3.goto('/#/journal');
    await expect(p3.getByText(/Dernière sauvegarde aujourd’hui/)).toBeVisible();
    await annule.close();
  });

  test('une voiture à soi déjà là : rien n’est remplacé sans accord, et l’accord remplace tout', async ({ page, browser }, info) => {
    const chemin = cheminSimple(info, 'sauvegarde.zip');
    await sauvegardeClio(page, chemin);
    const autre = await browser.newContext({ ...info.project.use });
    const p2 = await autre.newPage();
    await ouvrir(p2);
    await p2.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = p2.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Peugeot' }).click();
    await feuille.getByRole('button', { name: '208', exact: true }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await p2.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await p2.goto('/#/journal');
    await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer (une|ma) sauvegarde/ }).first(), chemin);
    const question = p2.getByRole('dialog', { name: 'Remplacer ce qui est sur ce téléphone ?' });
    await expect(question).toContainText('PEUGEOT 208');
    await question.getByRole('button', { name: 'Garder ce qui est là' }).click();
    await expect(p2.getByRole('combobox', { name: 'Véhicule' })).toContainText('208');
    await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer (une|ma) sauvegarde/ }).first(), chemin);
    await question.getByRole('button', { name: 'Remplacer par la sauvegarde' }).click();
    await expect(p2.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(p2.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    await expect(p2.getByRole('combobox', { name: 'Véhicule' }).locator('option')).toHaveCount(1);
    await expect(p2.locator('.essentiel-ligne', { hasText: /^\s*Vidange/ })).toContainText(/dans environ 6 mois/);
    await autre.close();
  });

  test('la sauvegarde choisie par « Charger un document » est comprise comme une restauration', async ({ page, browser }, info) => {
    const chemin = cheminSimple(info, 'cockpit-sauvegarde-2026-11-15.zip');
    await sauvegardeClio(page, chemin);
    const neuf = await browser.newContext({ ...info.project.use });
    const p2 = await neuf.newPage();
    await ouvrir(p2);
    await p2.getByRole('button', { name: /Charger un document/ }).click();
    await choisirFichier(p2, p2.getByRole('dialog').getByRole('button', { name: /Choisir/ }).first(), chemin);
    await expect(p2.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(p2.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    await neuf.close();
  });

  test('un document gardé sans véhicule n’est jamais effacé sans accord', async ({ page, browser }, info) => {
    const chemin = cheminSimple(info, 'sauvegarde.zip');
    await sauvegardeClio(page, chemin);
    const autre = await browser.newContext({ ...info.project.use });
    const p2 = await autre.newPage();
    await ouvrir(p2);
    await p2.getByRole('button', { name: /Charger un document/ }).click();
    await choisirFichier(p2, p2.getByRole('dialog').getByRole('button', { name: /Choisir/ }).first(), texte('carte-grise.txt'));
    await p2.getByRole('dialog').getByRole('button', { name: /Garder le document sans voiture/ }).click({ timeout: 60_000 });
    await expect(p2.getByRole('dialog')).toHaveCount(0);
    await choisirFichier(p2, p2.getByRole('button', { name: /Restaurer ma sauvegarde/ }), chemin);
    const question = p2.getByRole('dialog', { name: 'Remplacer ce qui est sur ce téléphone ?' });
    await expect(question).toContainText('un document ou une note');
    await question.getByRole('button', { name: 'Garder ce qui est là' }).click();
    await expect(p2.getByText('Tout est revenu')).toHaveCount(0);
    await autre.close();
  });

  test('un fichier qui n’est pas une sauvegarde est refusé sans jamais proposer d’effacer', async ({ page }) => {
    await creerMaVoiture(page);
    await page.goto('/#/journal');
    await choisirFichier(page, page.getByRole('button', { name: /Restaurer une sauvegarde/ }), texte('securite/xss.zip'));
    await expect(page.getByText('Restauration refusée')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    // Sauvegarde protégée par mot de passe sur un téléphone qui a déjà une voiture : le mot de passe, puis la question.
    await page.getByRole('button', { name: 'Avec un mot de passe' }).click();
    const proteger = page.getByRole('dialog', { name: 'Protéger par un mot de passe' });
    await proteger.locator('#mdp-nouveau').fill('garage-clio-2026');
    await proteger.locator('#mdp-confirmation').fill('garage-clio-2026');
    await proteger.getByRole('checkbox').check();
    const [fichier] = await Promise.all([page.waitForEvent('download'), proteger.getByRole('button', { name: /Enregistrer la sauvegarde protégée/ }).click()]);
    const chemin = path.join(tmpdir(), `cockpit-protegee-${Date.now()}.cockpit`);
    await fichier.saveAs(chemin);
    await expect(proteger).toHaveCount(0);
    await choisirFichier(page, page.getByRole('button', { name: /Restaurer une sauvegarde/ }), chemin);
    await page.getByRole('dialog', { name: 'Sauvegarde protégée' }).locator('#mdp-ouvrir').fill('garage-clio-2026');
    await page.getByRole('dialog', { name: 'Sauvegarde protégée' }).getByRole('button', { name: 'Ouvrir et restaurer' }).click();
    const question = page.getByRole('dialog', { name: 'Remplacer ce qui est sur ce téléphone ?' });
    await expect(question).toContainText('RENAULT CLIO');
    await question.getByRole('button', { name: 'Remplacer par la sauvegarde' }).click();
    await expect(page.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
  });
});
