import { readFileSync } from 'node:fs';
import { test, expect, ouvrir, texte } from './outils.js';
import type { Page } from '@playwright/test';

/** Ce que fait Android quand on choisit « Partager → Cockpit » : un formulaire envoyé à l'adresse déclarée dans le manifeste. */
async function partager(page: Page, fichiers: { nom: string; type: string; contenu: string | Buffer }[]) {
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await ouvrir(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const cible = await page.evaluate(async () => (await (await fetch('/manifest.webmanifest')).json()).share_target);
  expect(cible).toMatchObject({ action: '/recevoir', method: 'POST', enctype: 'multipart/form-data' });
  // La page de l'application interdit tout envoi de formulaire (règle de sécurité gardée telle quelle) : le partage
  // vient d'ailleurs, comme sur le téléphone, ici depuis une page vierge.
  // L'application n'est pas ouverte en double : la même fenêtre quitte l'application, puis y revient par le partage.
  const origine = new URL(page.url()).origin;
  const ailleurs = page;
  await ailleurs.goto('about:blank');
  await ailleurs.setContent(`<form method="${cible.method}" action="${origine}${cible.action}" enctype="${cible.enctype}"><input type="file" multiple name="${cible.params.files[0].name}"></form>`);
  await ailleurs.locator('input').setInputFiles(fichiers.map((f) => ({ name: f.nom, mimeType: f.type, buffer: Buffer.from(f.contenu) })));
  await Promise.all([ailleurs.waitForURL(/#\/cockpit/), ailleurs.evaluate(() => document.querySelector('form')!.submit())]);
  return ailleurs;
}

test.describe('Partager un document vers l’application', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'le partage vers une application installée n’existe que sur Android');

  test('une carte grise partagée depuis une autre application est lue à l’ouverture, une seule fois', async ({ page }) => {
    await ouvrir(page);
    const recue = await partager(page, [{ nom: 'carte-grise.txt', type: 'text/plain', contenu: readFileSync(texte('carte-grise.txt'), 'utf8') }]);
    const dialogue = recue.getByRole('dialog');
    await expect(dialogue.getByRole('heading', { name: /Votre véhicule est trouvé/ })).toBeVisible({ timeout: 60_000 });
    await expect(dialogue.getByLabel('Plaque d’immatriculation')).toHaveValue('GH-482-KT');
    // L'adresse est nettoyée et la file d'attente vidée : recharger ne relit rien.
    expect(new URL(recue.url()).search).toBe('');
    await expect.poll(() => recue.evaluate(() => caches.has('cockpit-recus'))).toBe(false);
  });

  test('un partage dont rien n’arrive le dit, au lieu d’ouvrir l’application comme si de rien n’était', async ({ page }) => {
    await ouvrir(page);
    const recue = await partager(page, []);
    await expect(recue.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
    await expect(recue.getByText('Document partagé non reçu')).toBeVisible();
    await expect(recue.getByRole('dialog')).toHaveCount(0);
    await expect(recue.getByRole('button', { name: /Charger un document/ })).toBeVisible();
    expect(new URL(recue.url()).search).toBe('');
  });

  test('le document reste dans la file tant que sa lecture n’est pas finie : un rechargement ne le perd pas', async ({ page }) => {
    await ouvrir(page);
    // Un document déposé dans la file comme le fait le service worker, sans que la page l'ait encore repris.
    await page.evaluate(async (contenu) => {
      const cache = await caches.open('cockpit-recus');
      await cache.put(`/recus/${Date.now()}-0`, new Response(new Blob([contenu], { type: 'text/plain' }), { headers: { 'Content-Type': 'text/plain', 'X-Nom': encodeURIComponent('carte-grise.txt') } }));
      // Et un reste de plus d'un jour, qui ne doit pas ressortir.
      await cache.put(`/recus/${Date.now() - 2 * 86_400_000}-0`, new Response(new Blob(['vieux document'], { type: 'text/plain' }), { headers: { 'Content-Type': 'text/plain', 'X-Nom': 'ancien.txt' } }));
    }, readFileSync(texte('carte-grise.txt'), 'utf8'));
    await page.reload();
    const dialogue = page.getByRole('dialog');
    await expect(dialogue.getByRole('heading', { name: /Votre véhicule est trouvé/ })).toBeVisible({ timeout: 60_000 });
    await expect(dialogue.getByLabel('Plaque d’immatriculation')).toHaveValue('GH-482-KT');
    await expect(page.getByText('ancien.txt')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => caches.has('cockpit-recus'))).toBe(false);
  });

  test('une sauvegarde reçue par courriel et partagée vers l’application se restaure', async ({ page }) => {
    await ouvrir(page);
    const recue = await partager(page, [{ nom: 'cockpit-sauvegarde-2026-11-12.zip', type: 'application/zip', contenu: readFileSync(texte('securite/demo.zip')) }]);
    await expect(recue.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(recue.getByRole('combobox', { name: 'Véhicule' }).locator('option')).toHaveCount(3);
    await expect.poll(() => recue.evaluate(() => caches.has('cockpit-recus'))).toBe(false);
  });
});
