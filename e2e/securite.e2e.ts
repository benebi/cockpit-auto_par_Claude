import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { strToU8, unzipSync, zipSync } from 'fflate';
import type { Page } from '@playwright/test';
import { test, expect, ouvrir, choisirFichier, entrerDemo, texte } from './outils.js';

/**
 * Revue sécurité : sauvegardes piégées (XSS, journal, zip bomb), en-têtes des réponses relayées par le service worker,
 * mode secours d'une base illisible, et « Quitter la démo » qui ne touche jamais aux vraies données.
 */
// Archives piégées de la revue sécurité, versionnées pour que ces tests tournent aussi en CI.
const REVUE = path.resolve(import.meta.dirname, '../tests/fixtures/securite');
const sha = (o: Uint8Array) => createHash('sha256').update(o).digest('hex');

/** Sauvegarde valide fabriquée ici : un document texte, son original, un manifest juste. */
function sauvegarde(entrees: unknown[], fichiers: Record<string, Uint8Array> = {}) {
  const journal = strToU8(entrees.map((e) => JSON.stringify(e)).join('\n'));
  const manifest = {
    format: 'cockpit-automobile/sauvegarde@1', creeLe: '2026-11-12', versionCatalogue: 'x', nbEntrees: entrees.length,
    fichiers: [{ chemin: 'journal.jsonl', sha256: sha(journal), octets: journal.length }, ...Object.entries(fichiers).map(([chemin, o]) => ({ chemin, sha256: sha(o), octets: o.length }))],
  };
  return zipSync({ 'journal.jsonl': journal, ...fichiers, 'manifest.json': strToU8(JSON.stringify(manifest)) });
}

async function restaurer(page: Page, chemin: string) {
  await choisirFichier(page, page.getByRole('button', { name: /Restaurer (une|ma) sauvegarde/ }).first(), chemin);
}

/** Le service worker contrôle la page : les liens /api/ (originaux, exports) passent par son relais. */
async function relaisActif(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await ouvrir(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

const lienRelaye = (page: Page, chemin: string) => page.evaluate(async (c) => {
  const r = await fetch(c);
  return { statut: r.status, type: r.headers.get('content-type'), csp: r.headers.get('content-security-policy'), nosniff: r.headers.get('x-content-type-options') };
}, chemin);

test.describe('Sauvegardes piégées et relais du service worker', () => {
  test('xss.zip (original HTML) est refusé, et aucun original HTML n’est servi', async ({ page, erreurs }) => {
    test.skip(!existsSync(`${REVUE}/xss.zip`), 'fichier de la revue absent');
    await ouvrir(page);
    await restaurer(page, `${REVUE}/xss.zip`);
    await expect(page.getByText('Restauration refusée')).toBeVisible();
    await expect(page.getByText(/Fichier inattendu/)).toBeVisible();
    await relaisActif(page);
    const html = Object.keys(unzipSync(new Uint8Array(readFileSync(`${REVUE}/xss.zip`)))).find((k) => k.endsWith('.html'))!;
    const r = await lienRelaye(page, `/api/${html}`);
    expect(r.statut).toBe(404);
    expect(r.csp).toMatch(/sandbox/);
    expect(r.nosniff).toBe('nosniff');
    // Le 404 attendu est signalé par la console du navigateur : ce n'est pas une erreur de l'application.
    erreurs.splice(0, erreurs.length, ...erreurs.filter((e) => !/status of 404/.test(e)));
  });

  test('une sauvegarde saine se restaure ; ses originaux sont servis avec une CSP stricte et nosniff', async ({ page }, info) => {
    const original = strToU8("CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nD.1 RENAULT\nD.3 CLIO\nE. VF1RH000123456789");
    const h = sha(original);
    const le = '2026-11-12T10:00:00.000Z';
    const zip = sauvegarde([{ seq: 1, le, type: 'document', document: { id: 'doc_1', empreinte: h, nomOriginal: 'cg.txt', typeMime: 'text/plain', type: 'carte_grise', confianceType: 0.9, pages: [new TextDecoder().decode(original)], recuLe: le, extension: '.txt' } }], { [`coffre/${h}.txt`]: original });
    const chemin = info.outputPath('saine.zip');
    writeFileSync(chemin, zip);
    await ouvrir(page);
    await restaurer(page, chemin);
    await expect(page.getByText('Tout est revenu')).toBeVisible();
    await relaisActif(page);
    const r = await lienRelaye(page, `/api/coffre/${h}.txt`);
    expect(r.statut).toBe(200);
    expect(r.type).toBe('text/plain; charset=utf-8');
    expect(r.csp).toMatch(/default-src 'none'/);
    expect(r.csp).toMatch(/sandbox/);
    expect(r.nosniff).toBe('nosniff');
  });

  test('un journal piégé est refusé, et l’application reste utilisable (pas de 500, une bonne sauvegarde passe ensuite)', async ({ page }, info) => {
    const piege = info.outputPath('piege.zip');
    writeFileSync(piege, sauvegarde([{ seq: 1, le: '2026-11-12T10:00:00.000Z', type: 'document' }]));
    await ouvrir(page);
    await restaurer(page, piege);
    await expect(page.getByText(/Journal refusé/)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible({ timeout: 30_000 });
    test.skip(!existsSync(`${REVUE}/demo.zip`), 'fichier de la revue absent');
    await restaurer(page, `${REVUE}/demo.zip`);
    await expect(page.getByText('Tout est revenu')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toBeVisible();
  });

  test('zip bomb : refusée vite, sans geler la page', async ({ page }) => {
    test.skip(!existsSync(`${REVUE}/bombe.zip`), 'fichier de la revue absent');
    await ouvrir(page);
    const debut = Date.now();
    await restaurer(page, `${REVUE}/bombe.zip`);
    await expect(page.getByText(/trop volumineuse une fois décompressée/)).toBeVisible();
    expect(Date.now() - debut).toBeLessThan(5_000);
  });
});

test.describe('Mode secours', () => {
  test('base illisible : écran de secours, export de ce qui est lisible, puis tout effacer', async ({ page, erreurs }) => {
    await ouvrir(page);
    // La base n'existe qu'une fois l'appli démarrée : l'ouvrir avant créerait une base vide, sans « journal ».
    await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'cockpit-automobile' && (d.version ?? 0) > 0)), { timeout: 15_000 }).toBe(true);
    // Une entrée abîmée écrite directement dans la base de l'appareil (écriture interrompue, ancienne version…).
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open('cockpit-automobile'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      await new Promise<void>((ok, ko) => {
        const tx = db.transaction('journal', 'readwrite');
        tx.objectStore('journal').put({ seq: 1, le: '2026-11-12T10:00:00.000Z', type: 'document' });
        tx.oncomplete = () => ok();
        tx.onerror = () => ko(tx.error);
      });
      db.close();
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: /Données illisibles/ })).toBeVisible({ timeout: 30_000 });
    await relaisActif(page);
    await expect(page.getByRole('heading', { name: /Données illisibles/ })).toBeVisible({ timeout: 30_000 });
    const [telechargement] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exporter ce qui est lisible/ }).click()]);
    expect(telechargement.suggestedFilename()).toMatch(/^cockpit-secours-.*\.zip$/);
    const exporte = unzipSync(new Uint8Array(readFileSync((await telechargement.path())!)));
    expect(new TextDecoder().decode(exporte['journal-brut.jsonl'])).toContain('"type":"document"');
    // Toute autre route répond « corrompu » (503) au lieu d'une erreur 500 en boucle.
    expect((await lienRelaye(page, '/api/vehicules')).statut).toBe(503);
    erreurs.splice(0, erreurs.length, ...erreurs.filter((e) => !/status of 503/.test(e)));
    await page.getByRole('button', { name: /Tout effacer…/ }).click();
    await page.getByRole('button', { name: /Confirmer : tout effacer/ }).click();
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible({ timeout: 30_000 });
  });
});

test.describe('Quitter la démo', () => {
  test('démo seule : tout est effacé et l’on revient à l’accueil', async ({ page }) => {
    await entrerDemo(page);
    await page.getByRole('button', { name: /Quitter la démo/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Quitter la démo et commencer/ }).click();
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible({ timeout: 30_000 });
  });

  test('vraie voiture ajoutée pendant la démo : elle n’est jamais effacée, seules les voitures de démo partent', async ({ page }) => {
    await entrerDemo(page);
    // Dépôt d'une vraie carte grise (glisser-déposer, comme depuis le gestionnaire de fichiers).
    const contenu = readFileSync(texte('carte-grise.txt'), 'utf8');
    await page.evaluate((t) => {
      const dt = new DataTransfer();
      dt.items.add(new File([t], 'carte-grise.txt', { type: 'text/plain' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, contenu);
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT', { timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: /Fermer|Terminé|Plus tard/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    await page.getByRole('button', { name: /Quitter la démo/ }).click();
    const feuille = page.getByRole('dialog', { name: /Retirer les voitures de démo/ });
    await expect(feuille).toBeVisible();
    await expect(feuille.getByRole('link', { name: /sauvegarde complète/ })).toBeVisible();
    const retirer = feuille.getByRole('button', { name: /Retirer les voitures de démo/ });
    await expect(retirer).toBeDisabled();
    await feuille.getByRole('checkbox').check();
    await retirer.click();
    await expect(page.getByText('Voitures de démo retirées')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Démo', { exact: true })).toHaveCount(0);
    const options = await page.getByRole('combobox', { name: 'Véhicule' }).locator('option').allTextContents();
    expect(options.length).toBe(1);
    expect(options[0]).toContain('GH-482-KT');
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT', { timeout: 30_000 });
    await expect(page.getByText('Démo', { exact: true })).toHaveCount(0);
  });
});
