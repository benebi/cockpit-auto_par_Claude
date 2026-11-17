import { readFileSync } from 'node:fs';
import { test, expect, ouvrir, entrerDemo, contenuBase, allerPage, texte, photo, valider, ouvrirMenu } from './outils.js';
import type { Page } from '@playwright/test';

/**
 * Comportements propres aux téléphones (revue Android / iOS / PWA) : hors ligne après une seule visite,
 * cache du service worker sans aucune donnée, bouton Retour qui ferme les calques, deux fenêtres ouvertes,
 * fichiers HEIC ou sans extension, clavier virtuel, partage des fichiers sur iPhone.
 */

/** Attend que le moteur de lecture, téléchargé en arrière-plan après l'ouverture, soit entièrement sur le téléphone. */
async function attendreMoteurLecture(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    const cles = (await (await caches.open('cockpit-ocr-2')).keys()).map((r) => new URL(r.url).pathname);
    return cles.includes('/ocr/fra.traineddata.gz') && cles.includes('/ocr/paddle/reconnaissance-latin.onnx');
  }), { timeout: 60_000 }).toBe(true);
}

/** Attend que le service worker ait fini son précache (l'interface) et contrôle la page. */
async function attendreServiceWorker(page: Page) {
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
}

/** Dépose des fichiers sur la page, comme un glisser-déposer (indépendant des boutons et sélecteurs). */
async function deposer(page: Page, fichiers: { nom: string; type: string; contenu: Buffer }[]) {
  const dt = await page.evaluateHandle((liste) => {
    const dt = new DataTransfer();
    for (const f of liste) dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.nom, { type: f.type }));
    return dt;
  }, fichiers.map((f) => ({ nom: f.nom, type: f.type, b64: f.contenu.toString('base64') })));
  await page.dispatchEvent('body', 'drop', { dataTransfer: dt });
}

test.describe('Hors ligne et service worker', () => {
  test('après une seule visite, l’application s’ouvre sans réseau, avec ses données', async ({ page, context, browserName }) => {
    await entrerDemo(page);
    await attendreServiceWorker(page);
    if (browserName === 'webkit') {
      // Le WebKit de Playwright coupe aussi les réponses du service worker en mode hors ligne (« internal error ») :
      // on vérifie à la place que tout ce que la page a chargé (page, scripts, styles) est bien dans le cache du téléphone.
      // Le script du service worker lui-même n'a pas à y être : le navigateur le garde à part.
      const manquants = await page.evaluate(async () => {
        const dans = async (u: string) => !!(await caches.match(u));
        const besoins = ['/', ...performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && /\.(js|css)$/.test(u.pathname) && u.pathname !== '/sw.js').map((u) => u.pathname)];
        const res: string[] = [];
        for (const b of new Set(besoins)) if (!(await dans(b))) res.push(b);
        return res;
      });
      expect(manquants, 'fichiers de l’interface absents du cache hors ligne').toEqual([]);
    } else {
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
      await page.goto('/#/agenda');
      await expect(page.getByRole('heading', { name: /Agenda/ })).toBeVisible();
    }
    // Le lecteur OCR (téléchargé en arrière-plan) et pdf.js sont gardés : un import hors ligne ne casse pas sur un fichier absent.
    await context.setOffline(false);
    await attendreMoteurLecture(page);
    const ocr = await page.evaluate(async () => {
      const cles = (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat();
      return { coeur: cles.some((c) => /tesseract-core-.*\.wasm\.js$/.test(c)), modele: cles.includes('/ocr/fra.traineddata.gz'), paddle: ['detection.onnx', 'reconnaissance-latin.onnx', 'dictionnaire-latin.txt', 'ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs'].every((f) => cles.includes(`/ocr/paddle/${f}`)), pdf: cles.some((c) => /\/assets\/pdf-.*\.js$/.test(c)) };
    });
    expect(ocr).toEqual({ coeur: true, modele: true, paddle: true, pdf: true });
    await context.setOffline(false);
  });

  test('le cache ne contient que l’interface : aucune donnée, aucun HTML à la place d’un script', async ({ page, context }) => {
    await entrerDemo(page);
    await attendreServiceWorker(page);
    await page.goto('/#/dossier');
    await page.goto('/#/journal');
    await expect(page.getByRole('heading', { name: 'Sauvegarde' })).toBeVisible();
    // Un script absent après un déploiement : 404, et rien n'est gardé sous son nom (fenêtre à part : l'erreur 404
    // attendue n'y est pas comptée comme un défaut).
    const autre = await context.newPage();
    await autre.goto('/#/garage');
    const statutAbsent = await autre.evaluate(async () => (await fetch('/assets/ancien-inexistant.js')).status);
    await autre.close();
    const rapport = await page.evaluate(async () => {
      await new Promise((ok) => setTimeout(ok, 300));
      const noms = await caches.keys();
      const entrees: { cache: string; chemin: string; type: string }[] = [];
      for (const n of noms) {
        const c = await caches.open(n);
        for (const r of await c.keys()) entrees.push({ cache: n, chemin: new URL(r.url).pathname, type: (await c.match(r))?.headers.get('content-type') ?? '' });
      }
      return { noms, entrees };
    });
    expect(statutAbsent).toBe(404);
    // Deux caches au plus : l'interface de cette version, et le moteur de lecture (commun à toutes les versions).
    const interfaces = rapport.noms.filter((n) => n !== 'cockpit-ocr-2');
    expect(interfaces).toHaveLength(1);
    expect(interfaces[0]).toMatch(/^cockpit-local-[0-9a-f]{12}$/);
    expect(rapport.entrees.filter((e) => (e.cache === 'cockpit-ocr-2') !== e.chemin.startsWith('/ocr/'))).toEqual([]);
    expect(rapport.entrees.filter((e) => e.chemin.startsWith('/api/') || e.chemin.startsWith('/partage/'))).toEqual([]);
    expect(rapport.entrees.find((e) => e.chemin === '/assets/ancien-inexistant.js')).toBeUndefined();
    expect(rapport.entrees.filter((e) => e.chemin !== '/' && e.type.includes('text/html'))).toEqual([]);
  });

  test('réseau très lent : l’application est utilisable et s’ouvre hors ligne sans attendre le moteur de lecture', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'Le WebKit de Playwright ne laisse ni ralentir ni couper le réseau du service worker.');
    // Le moteur de lecture (24 Mo) n'arrive jamais : chaque fichier reste en suspens, comme sur un réseau à bout de souffle.
    await context.route('**/ocr/**', () => new Promise(() => undefined));
    const debut = Date.now();
    await entrerDemo(page);
    await attendreServiceWorker(page);
    expect(Date.now() - debut, 'prise en charge hors ligne sans attendre le moteur').toBeLessThan(20_000);
    // Saisie à la main pendant que le moteur se télécharge : rien n'est bloqué.
    await page.getByRole('button', { name: /^Compteur.*mettre à jour$/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    await context.setOffline(false);
  });

  test('première ouverture sur un réseau lent : un écran de démarrage tout de suite, puis l’accueil sans attendre le moteur de données', async ({ page, context, request }) => {
    // La page seule (3 Ko) suffit à dire où l'on est : nom, phrase, et ce qui se passe si l'attente dure.
    const html = await (await request.get('/')).text();
    expect(html).toMatch(/<style>[^<]*\.demarrage/);
    expect(html).toContain('Votre voiture vous prévient à temps.');
    expect(html).toContain('Première ouverture : l’appli s’installe sur cet appareil.');
    // Le script principal traîne : l'écran de démarrage est affiché, lisible, et annonce le chargement.
    let lacherScript = () => {};
    const scriptRetenu = new Promise<void>((r) => { lacherScript = r; });
    await context.route(/\/assets\/index-[^/]+\.js$/, async (route) => { await scriptRetenu; await route.continue(); });
    // Le moteur de données (le plus gros morceau après l'interface) n'arrive pas encore.
    let lacherMoteur = () => {};
    const moteurRetenu = new Promise<void>((r) => { lacherMoteur = r; });
    await context.route(/\/assets\/moteur-[^/]+\.js$/, async (route) => { await moteurRetenu; await route.continue(); });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('.demarrage-nom')).toHaveText('Cockpit auto');
    await expect(page.locator('.demarrage').getByRole('status')).toHaveText('Chargement…');
    await expect(page.locator('.demarrage-lent')).toHaveCSS('opacity', '1', { timeout: 10_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    lacherScript();
    // L'interface est là, pas encore le moteur : l'accueil s'affiche, et l'on peut déjà décrire sa voiture.
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Votre voiture', { timeout: 30_000 });
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    // La création attend le moteur sans rien perdre : le bouton patiente, puis les questions arrivent.
    await expect(feuille.getByRole('button', { name: 'Créer ma voiture' })).toBeDisabled();
    await page.waitForTimeout(500);
    await expect(page.getByRole('dialog', { name: 'Vidange' })).toHaveCount(0);
    lacherMoteur();
    await expect(page.getByRole('dialog', { name: 'Vidange' })).toBeVisible({ timeout: 30_000 });
    await valider(page.getByRole('dialog', { name: 'Vidange' }));
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/dans 1 an|dans 12 mois/);
  });

  test('ouverture suivante sur un réseau lent : l’accueil vide n’est jamais montré à qui a déjà une voiture', async ({ page, context }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    let lacher = () => {};
    const retenu = new Promise<void>((r) => { lacher = r; });
    await context.route(/\/assets\/moteur-[^/]+\.js$/, async (route) => { await retenu; await route.continue(); });
    await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); });
    await page.reload({ waitUntil: 'commit' });
    await expect(page.locator('#racine .vide', { hasText: 'Chargement…' })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);
    await expect(page.getByRole('button', { name: /Décrire ma voiture/ })).toHaveCount(0);
    lacher();
    await expect(page.locator('.carte-essentiel')).toBeVisible({ timeout: 30_000 });
  });

  test('sans réseau et sans moteur de lecture, une photo est refusée avec une explication claire', async ({ page, context, browserName, erreurs }) => {
    test.skip(browserName === 'webkit', 'Le WebKit de Playwright ne laisse pas couper le réseau du service worker.');
    await context.route('**/ocr/**', (r) => r.abort());
    await entrerDemo(page);
    await attendreServiceWorker(page);
    await context.setOffline(true);
    await deposer(page, [{ nom: 'ct.jpg', type: 'image/jpeg', contenu: readFileSync(photo('controle-technique--net.jpg')) }]);
    await expect(page.getByText(/outil de lecture n’est pas encore sur ce téléphone/).first()).toBeVisible({ timeout: 60_000 });
    await context.setOffline(false);
    // Les fichiers du moteur refusés par le réseau sont l'objet du test, pas un défaut.
    await page.waitForTimeout(500);
    erreurs.length = 0;
  });

  test('une adresse /api/ ouverte sans le service worker reçoit une page 404, jamais l’application', async ({ request }) => {
    const r = await request.get('/api/sauvegarde');
    expect(r.status()).toBe(404);
    expect(await r.text()).not.toContain('id="racine"');
  });
});

test('navigateur trop ancien : une explication remplace le « Chargement… » sans fin', async ({ page, erreurs }) => {
  // Comme un iPhone resté avant iOS 16.4 : une fonction dont l'application a besoin manque.
  await page.addInitScript(() => { (Array.prototype as { findLastIndex?: unknown }).findLastIndex = undefined; });
  await page.goto('/');
  await expect(page.getByRole('alert').filter({ hasText: 'Ce téléphone a besoin d’une mise à jour' })).toBeVisible();
  await expect(page.locator('#racine')).toBeHidden();
  erreurs.length = 0;
});

test('navigateur à jour : aucun message de mise à jour', async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator('#navigateur-ancien')).toHaveCount(0);
});

test.describe('Bouton Retour d’Android', () => {
  test('ferme la feuille, puis le menu, sans changer la page ; une fermeture par × ne laisse pas d’entrée fantôme', async ({ page }) => {
    await entrerDemo(page);
    await page.goto('/#/garage');
    await page.goto('/#/cockpit');
    await expect(page).toHaveURL(/#\/cockpit$/);
    const barre = page.getByRole('navigation', { name: 'Navigation rapide' });

    await barre.getByRole('button', { name: 'Scanner' }).click();
    const feuille = page.getByRole('dialog', { name: 'Scanner' });
    await expect(feuille).toBeVisible();
    await page.goBack();
    await expect(feuille).toHaveCount(0);
    expect(page.url()).toMatch(/#\/cockpit$/);

    await ouvrirMenu(page);
    const menu = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(menu).toHaveClass(/ouverte/);
    await page.goBack();
    await expect(page.locator('#navigation-principale')).not.toHaveClass(/ouverte/);
    // Le menu s'ouvre depuis Réglages : Retour le referme et laisse sur Réglages.
    expect(page.url()).toMatch(/#\/reglages$/);

    // Fermée par le bouton ×, la feuille retire son entrée : Retour revient alors à la page d'avant.
    await barre.getByRole('button', { name: 'Scanner' }).click();
    await expect(feuille).toBeVisible();
    await feuille.getByRole('button', { name: 'Fermer' }).click();
    await expect(feuille).toHaveCount(0);
    await page.waitForTimeout(200);
    await page.goBack();
    await expect(page).toHaveURL(/#\/cockpit$/);
  });

  test('une page choisie dans le menu remplace l’entrée du menu : Retour ramène à la page d’avant', async ({ page }) => {
    await entrerDemo(page);
    await page.goto('/#/cockpit');
    await allerPage(page, 'Agenda');
    await expect(page).toHaveURL(/#\/agenda$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/reglages$/);
    await expect(page.locator('#navigation-principale')).not.toHaveClass(/ouverte/);
  });
});

test.describe('Deux fenêtres ouvertes', () => {
  test('une seule écrit, l’autre l’explique ; « Utiliser ici » passe la main sans perdre d’écriture', async ({ page, context }) => {
    await entrerDemo(page);
    const b = await context.newPage();
    await b.goto('/#/cockpit');
    await expect(b.getByRole('heading', { name: 'Déjà ouverte ailleurs' })).toBeVisible({ timeout: 30_000 });
    const avant = (await contenuBase(page)).journal.length;

    await b.getByRole('button', { name: 'Utiliser ici' }).click();
    await expect(b.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Déjà ouverte ailleurs' })).toBeVisible();

    // B écrit : l'écriture est confirmée et réellement enregistrée.
    await b.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
    await b.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
    const noter = b.getByRole('dialog', { name: /^(Noter|Écrire une note)$/ });
    await noter.getByRole('textbox').fill('91 300 km');
    await noter.getByRole('button', { name: 'Noter' }).click();
    await expect(b.locator('.toast').first()).toContainText(/Ajouté|En attente/);
    await expect(b.locator('.toast.danger')).toHaveCount(0);

    // B se ferme : A reprend la main d'elle-même et relit la base, écriture de B comprise.
    await b.close();
    await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    const { journal } = await contenuBase(page);
    expect(journal.length).toBeGreaterThan(avant);
    expect(journal.map((e) => e.seq)).toEqual(journal.map((_, i) => i + 1)); // numérotation continue, sans doublon
  });
});

test.describe('Fichiers venus du téléphone', () => {
  test('un fichier sans extension est lu d’après son type ; une photo HEIC n’est jamais « ignorée » sans explication', async ({ page }) => {
    await ouvrir(page);
    await deposer(page, [{ nom: 'IMG_0042.HEIC', type: 'image/heic', contenu: Buffer.from('ftypheic-pas-une-vraie-image') }]);
    const suivi = page.getByRole('dialog');
    await expect(suivi).toContainText('IMG_0042.HEIC');
    await expect(suivi).toContainText(/HEIC/, { timeout: 30_000 });
    await expect(suivi.getByText('Ignoré', { exact: true })).toHaveCount(0);
    await expect(suivi.getByText('Non importé', { exact: true })).toBeVisible();
    await suivi.getByRole('button', { name: 'Terminé' }).click();

    // Nom sans extension (Drive, WhatsApp, galerie Android) : lu comme du texte d'après son type.
    await deposer(page, [{ nom: 'document:1000012345', type: 'text/plain', contenu: readFileSync(texte('carte-grise.txt')) }]);
    await expect(page.getByRole('dialog').getByRole('heading', { name: /Votre voiture est trouvée/ })).toBeVisible({ timeout: 60_000 });
    const { originaux } = await contenuBase(page);
    expect(originaux.some((n) => n.endsWith('.txt'))).toBe(true);
  });
});

test.describe('Clavier virtuel et partage', () => {
  test('la feuille « Noter » reste au-dessus du clavier (visualViewport réduit)', async ({ page }) => {
    await entrerDemo(page);
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
    await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
    const feuille = page.locator('.feuille');
    await expect(feuille).toBeVisible();
    const hauteurVisible = await page.evaluate(() => {
      const vv = window.visualViewport!;
      const h = Math.round(window.innerHeight - 320);
      Object.defineProperty(vv, 'height', { configurable: true, get: () => h });
      Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => 0 });
      vv.dispatchEvent(new Event('resize'));
      return h;
    });
    await expect.poll(async () => (await feuille.boundingBox())!.y + (await feuille.boundingBox())!.height).toBeLessThanOrEqual(hauteurVisible + 1);
    await expect(page.locator('html')).toHaveClass(/clavier-ouvert/);
    await expect(page.getByRole('navigation', { name: 'Navigation rapide' })).toBeHidden();
  });

  test('sauvegarde : téléchargée sur Android, date notée seulement une fois le fichier produit', async ({ page }) => {
    await entrerDemo(page);
    await page.goto('/#/journal');
    await expect(page.getByText(/Aucune sauvegarde pour l’instant/)).toBeVisible();
    const [fichier] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Enregistrer une sauvegarde/ }).click()]);
    expect(fichier.suggestedFilename()).toMatch(/^cockpit-sauvegarde-\d{4}-\d{2}-\d{2}\.zip$/);
    await expect(page.getByText(/Dernière sauvegarde aujourd’hui/)).toBeVisible();
    // Protection des données : l'état réel du navigateur est affiché.
    await expect(page.locator('.protection-donnees')).toBeVisible();
  });

  test('sauvegarde sur iPhone : proposée par la feuille de partage du système', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1' });
      const nav = navigator as Navigator & { canShare: (d: ShareData) => boolean };
      nav.canShare = (d) => !!d?.files?.length;
      nav.share = async (d?: ShareData) => { (window as unknown as { partage: unknown }).partage = (d?.files ?? []).map((f) => ({ nom: f.name, taille: f.size, type: f.type })); };
    });
    await entrerDemo(page);
    await page.goto('/#/journal');
    await page.getByRole('link', { name: /Enregistrer une sauvegarde/ }).click();
    const partage = await page.waitForFunction(() => (window as unknown as { partage?: unknown }).partage).then((h) => h.jsonValue()) as { nom: string; taille: number; type: string }[];
    expect(partage).toHaveLength(1);
    expect(partage[0]!.nom).toMatch(/^cockpit-sauvegarde-.*\.zip$/);
    expect(partage[0]!.taille).toBeGreaterThan(1000);
    expect(partage[0]!.type).toBe('application/zip');
    // Hors écran d'accueil sur iPhone : la règle des 7 jours de Safari est dite.
    await expect(page.locator('.protection-donnees')).toContainText(/7 jours/);
  });
});
