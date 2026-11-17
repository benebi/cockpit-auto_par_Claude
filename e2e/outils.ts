import { test as base, expect, type Page, type Locator } from '@playwright/test';
import path from 'node:path';

export const FIXTURES = path.resolve(import.meta.dirname, '../tests/fixtures');
export const photo = (nom: string) => path.join(FIXTURES, 'photos', nom);
export const texte = (nom: string) => path.join(FIXTURES, nom);

/**
 * Chaque test démarre sur un appareil vierge (contexte de navigateur neuf) et échoue
 * dès qu'une exception JavaScript ou une erreur console survient : un bug silencieux reste un bug.
 */
export const test = base.extend<{ erreurs: string[] }>({
  erreurs: [async ({ page }, utiliser) => {
    const erreurs: string[] = [];
    // Les tests touchent vite, et parfois au même endroit sur un bouton à peine apparu : ce n'est pas une double touche humaine.
    // Le filtre des doubles touches est vérifié à part (accessibilite.e2e.ts), où il est remis en marche.
    await page.addInitScript(() => { (window as unknown as { __sansGardeDoubleTouche?: boolean }).__sansGardeDoubleTouche = true; });
    page.on('pageerror', (e) => erreurs.push(`exception : ${e.message}`));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      // Bruit connu et sans effet : favicon absent en preview, téléchargement annulé.
      // Tesseract écrit ses messages d'information sur la sortie d'erreur (Safari les rapporte en « error »).
      // Safari ignore la clé de viewport « interactive-widget » (propre à Chrome Android) et le signale : sans effet.
      if (/favicon|net::ERR_ABORTED|interactive-widget|Estimating resolution|Detected \d+ diacritics|Warning: Invalid resolution/.test(t)) return;
      erreurs.push(`console : ${t}`);
    });
    await utiliser(erreurs);
    expect(erreurs, 'aucune erreur JavaScript pendant le test').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Ouvre l'application et attend la fin du chargement. */
export async function ouvrir(page: Page, chemin = '/') {
  await page.goto(chemin);
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
}

/** Entre dans la démo depuis l'accueil. */
export async function entrerDemo(page: Page) {
  await ouvrir(page);
  await page.getByRole('button', { name: /voiture de démo/i }).click();
  await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
}

/**
 * Touche un bouton et donne le fichier au sélecteur qu'il ouvre, comme le ferait l'utilisateur.
 * Renvoie le champ <input type=file> réellement ouvert, pour en vérifier les attributs.
 */
export async function choisirFichier(page: Page, bouton: Locator, fichiers: string | string[]) {
  const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), bouton.click()]);
  await selecteur.setFiles(fichiers);
  return selecteur;
}

/** Attributs du sélecteur de fichiers ouvert par un bouton (sans choisir de fichier). */
export async function attributsSelecteur(page: Page, bouton: Locator) {
  const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), bouton.click()]);
  const attributs = await selecteur.element().evaluate((e: HTMLInputElement) => ({
    accept: e.getAttribute('accept') ?? '',
    capture: e.getAttribute('capture'),
    multiple: e.multiple,
    dossier: e.hasAttribute('webkitdirectory'),
  }));
  await selecteur.setFiles([]);
  return attributs;
}

/** Contenu brut de la base IndexedDB de l'appareil : ce qui reste vraiment après un effacement. */
export async function contenuBase(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open('cockpit-automobile'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const lire = (magasin: string, cles = false) => new Promise<unknown[]>((ok) => {
      if (!db.objectStoreNames.contains(magasin)) return ok([]);
      const m = db.transaction(magasin).objectStore(magasin);
      const r = cles ? m.getAllKeys() : m.getAll();
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok([]);
    });
    const [journal, cles] = await Promise.all([lire('journal'), lire('fichiers', true)]);
    db.close();
    const noms = cles.map(String);
    // « coffre/ » : originaux des documents. Les instantanés et données annexes sont à part.
    return { journal: journal as { type?: string; [k: string]: unknown }[], noms, originaux: noms.filter((n) => n.startsWith('coffre/')) };
  });
}

/** Ouvre une page par le menu du bas, comme sur un téléphone. */
export async function allerPage(page: Page, libelle: string | RegExp) {
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Menu/ }).click();
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await menu.getByRole('button', { name: libelle }).click();
  // Menu refermé : il sort de l'arbre d'accessibilité, on le retrouve par son identifiant.
  await expect(page.locator('#navigation-principale')).not.toHaveClass(/ouverte/);
}

/** Pages du menu (libellé du menu → titre affiché). */
export const PAGES_MENU: [string, RegExp][] = [
  ['Mon garage', /Mon garage/], ['Cockpit', /Cockpit/], ['Agenda', /Agenda/],
  ['Historique', /Historique/], ['Entretien', /Entretien/], ['Coûts', /Coûts/], ['Énergie', /Énergie/], ['Dossier', /Dossier/],
  ['Démarches', /Démarches/], ["Achat d'occasion", /Achat/], ['Comparer', /Comparer/], ['Ateliers', /ateliers/i],
  ['À valider', /À valider/], ['Sauvegarde', /Sauvegarde/], ['Personnaliser', /Personnaliser/], ['Découvrir', /Découvrir/],
];

/**
 * Touche un bouton qui ouvre soit directement un sélecteur de fichiers, soit d'abord une fenêtre de choix.
 * Attend le premier des deux (Safari émulé peut mettre plusieurs secondes) ; renvoie le sélecteur ou null.
 */
export async function selecteurOuChoix(page: Page, bouton: Locator) {
  const selecteur = page.waitForEvent('filechooser', { timeout: 20_000 }).catch(() => null);
  const dialogue = page.getByRole('dialog').first().waitFor({ timeout: 20_000 }).then(() => null).catch(() => null);
  await bouton.click();
  return Promise.race([selecteur, dialogue.then(async () => { await page.waitForTimeout(500); return null; })]);
}

/** Ce que fait Android quand on choisit « Partager → Cockpit » : un formulaire envoyé à l'adresse déclarée dans le manifeste. */
export async function partager(page: Page, fichiers: { nom: string; type: string; contenu: string | Buffer }[]) {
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


/**
 * Valide une feuille de « L'essentiel ». À la première réponse rien n'est présélectionné (un doigt pressé n'enregistre pas
 * un entretien du jour jamais fait) : sans date choisie, on donne celle du jour, comme le ferait l'utilisateur.
 */
export async function valider(feuille: Locator) {
  await expect(feuille).toBeVisible();
  const date = feuille.locator('input[type=date]');
  if (await date.count() && !(await date.first().inputValue())) {
    const jour = await feuille.page().evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    await date.first().fill(jour);
  }
  await feuille.getByRole('button', { name: /^(C’est fait|Enregistrer)$/ }).click();
}
