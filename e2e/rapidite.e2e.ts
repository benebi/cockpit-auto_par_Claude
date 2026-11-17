import type { CDPSession, Page } from '@playwright/test';
import { test, expect, entrerDemo, allerPage } from './outils.js';

/**
 * Rapidité ressentie sur un téléphone Android d'entrée de gamme : processeur ralenti 4 fois, réseau 3G
 * (1,6 Mbit/s, 300 ms d'aller-retour). Le serveur de test compresse comme l'hébergeur, les octets comptés sont ceux transférés.
 * Seuils choisis avec de la marge au-dessus des mesures du 17/11/2026 ; ils protègent contre un retour en arrière
 * (moteur de lecture rechargé au démarrage, gros module ajouté à l'écran d'accueil, feuille qui fige l'écran).
 * Mesures détaillées : MESURES=1 les affiche.
 */

const RESEAU_3G = { offline: false, latency: 300, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 };

async function telephoneLent(page: Page, reseau = true): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  if (reseau) await cdp.send('Network.emulateNetworkConditions', RESEAU_3G);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return cdp;
}

const noter = (quoi: string, valeur: number | string) => { if (process.env.MESURES) console.log(`[rapidité] ${quoi} : ${valeur}`); };

/** Images consécutives : la plus longue, et le nombre d'images de plus de 100 ms (saccade visible). */
async function images(page: Page, geste: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __images: number[]; __arret: boolean };
    w.__images = []; w.__arret = false;
    let avant = performance.now();
    const boucle = (t: number) => { w.__images.push(t - avant); avant = t; if (!w.__arret) requestAnimationFrame(boucle); };
    requestAnimationFrame(boucle);
  });
  await geste();
  const d = await page.evaluate(() => { const w = window as unknown as { __images: number[]; __arret: boolean }; w.__arret = true; return w.__images.slice(1); });
  return { pire: Math.round(Math.max(0, ...d)), saccades: d.filter((x) => x > 100).length, n: d.length };
}

test.describe('rapidité sur un téléphone d’entrée de gamme', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'ralentissement du processeur et du réseau : Chromium seulement');
  test.describe.configure({ timeout: 180_000 });

  test('première ouverture en 3G : accueil vite affiché, moteur de lecture pas sur le chemin', async ({ page }) => {
    await telephoneLent(page);
    const fichiers: { url: string; debut: number }[] = [];
    const t0 = Date.now();
    page.on('request', (r) => fichiers.push({ url: new URL(r.url()).pathname, debut: Date.now() - t0 }));
    await page.goto('/');
    await expect(page.getByRole('button', { name: /voiture de démo/i })).toBeVisible({ timeout: 60_000 });
    const affiche = Date.now() - t0;
    const peint = await page.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0));
    noter('premier affichage (ms)', peint);
    noter('accueil utilisable (ms)', affiche);
    const avant = fichiers.filter((f) => f.debut <= affiche).map((f) => f.url);
    noter('fichiers avant l’accueil', avant.join(' '));
    expect(avant.filter((f) => f.startsWith('/ocr/') || /\/assets\/(lecteur|pdf)-/.test(f)), 'moteur de lecture pas chargé avant l’accueil').toEqual([]);
    expect(peint, 'premier affichage').toBeLessThan(2_000);
    expect(affiche, 'accueil utilisable').toBeLessThan(3_500);
  });

  test('réouverture (appli déjà chargée) : accueil avec la voiture vite affiché', async ({ page }) => {
    await entrerDemo(page);
    // Le service worker a pris la main et mis l'interface en cache.
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 30_000 });
    await telephoneLent(page);
    const t0 = Date.now();
    await page.reload();
    await expect(page.locator('main h1, main h2').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
    const affiche = Date.now() - t0;
    noter('réouverture, accueil avec voiture (ms)', affiche);
    expect(affiche, 'réouverture').toBeLessThan(1_500);
  });

  test('défilement de l’accueil et ouverture des feuilles sans saccade', async ({ page }) => {
    await entrerDemo(page);
    await telephoneLent(page, false);
    const defile = await images(page, async () => {
      for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 250); await page.waitForTimeout(60); }
      for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -250); await page.waitForTimeout(60); }
    });
    noter('défilement accueil (pire image ms / saccades / images)', `${defile.pire} / ${defile.saccades} / ${defile.n}`);
    expect(defile.pire, 'défilement : pire image').toBeLessThan(250);

    const bouton = page.getByRole('button', { name: 'Ajouter', exact: true }).last();
    let ouverture = 0;
    const feuille = await images(page, async () => {
      const t0 = Date.now();
      await bouton.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      ouverture = Date.now() - t0;
      await page.waitForTimeout(400);
    });
    noter('feuille « Ajouter » (ms jusqu’à visible / pire image)', `${ouverture} / ${feuille.pire}`);
    expect(ouverture, 'feuille Ajouter').toBeLessThan(600);
    expect(feuille.pire, 'feuille Ajouter : pire image').toBeLessThan(250);
  });

  test('historique : ouverture et défilement d’une longue liste', async ({ page }) => {
    await entrerDemo(page);
    await telephoneLent(page, false);
    const t0 = Date.now();
    await allerPage(page, 'Historique');
    await expect(page.getByRole('heading', { level: 1, name: 'Historique' })).toBeVisible();
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
    const ouverture = Date.now() - t0;
    const defile = await images(page, async () => {
      for (let i = 0; i < 15; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(60); }
    });
    noter('historique (ms jusqu’à la liste / pire image en défilant)', `${ouverture} / ${defile.pire}`);
    expect(ouverture, 'ouverture de l’historique (menu compris)').toBeLessThan(2_000);
    expect(defile.pire, 'historique : pire image').toBeLessThan(250);
  });
});
