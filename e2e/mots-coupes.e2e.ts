import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, ouvrir, choisirFichier, texte, selecteurOuChoix } from './outils.js';

/**
 * Petit écran et texte agrandi (jusqu'à 200 %, le maximum d'Android) : aucun mot ne se coupe en plein milieu (« Essenti / el »), sur aucune page du mode simple.
 * Un mot coupé vient d'une colonne trop étroite pour la taille du texte : la mise en page doit passer sur une colonne.
 */
const motsCoupes = (page: Page, racine: string) => page.evaluate((sel) => {
  const res: string[] = [];
  const marche = document.createTreeWalker(document.querySelector(sel) ?? document.body, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('details:not([open]) > :not(summary), [hidden], select, input, textarea, .plaque')) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const texte = n.textContent ?? '';
    for (const m of texte.matchAll(/[\p{L}’'-]{3,}|[\p{L}\p{N}’'-]{4,}|\p{N}{2,}/gu)) {
      r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      const lignes = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
      if (lignes.size > 1 && !m[0].includes('-')) res.push(m[0]);
    }
  }
    return res;
}, racine);

// L'agenda compte aussi le calendrier (masqué aux lecteurs d'écran, mais vu) : « LU / N. » ou « 1 / 6 » y étaient coupés.
const PAGES = ['cockpit', 'garage', 'agenda', 'historique', 'personnaliser', 'validation'];
for (const [largeur, taille] of [[280, 100], [320, 130], [320, 150], [375, 150], [360, 200], [412, 200]] as const) {
test(`${largeur} px, texte à ${taille} % : aucun mot coupé en deux`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: largeur, height: 640 });
  await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
  await entrerDemo(page);
  for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
  const coupes: string[] = [];
  for (const cle of PAGES) {
    await page.goto(`/#/${cle}`);
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
    await page.waitForTimeout(400);
    const trouves = await motsCoupes(page, 'main');
    coupes.push(...trouves.map((m) => `${cle} : « ${m} »`));
  }
  // Feuilles du mode simple : Ajouter, Écrire une note, Relever le compteur.
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  await page.goto('/#/cockpit');
  await barre.getByRole('button', { name: 'Scanner' }).click(); await page.waitForTimeout(350);
  coupes.push(...(await motsCoupes(page, '.feuille')).map((m) => `Ajouter : « ${m} »`));
  await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Relever le compteur/ }).click(); await page.waitForTimeout(350);
  coupes.push(...(await motsCoupes(page, '.feuille')).map((m) => `compteur : « ${m} »`));
  await page.keyboard.press('Escape');
  await barre.getByRole('button', { name: 'Scanner' }).click(); await page.waitForTimeout(350);
  await page.getByRole('button', { name: /Écrire une note/ }).click(); await page.waitForTimeout(350);
  coupes.push(...(await motsCoupes(page, '.feuille')).map((m) => `note : « ${m} »`));
  expect(coupes).toEqual([]);
});
}

/**
 * Parcours d'un nouvel utilisateur, thème sombre : « Décrire ma voiture », véhicule trouvé, « C'est prêt »,
 * les quatre questions de l'essentiel et la confirmation d'une facture. Sur chaque feuille : aucun mot coupé,
 * rien qui dépasse sur le côté, aucun bouton sous une notification restée d'avant.
 */
for (const [largeur, taille] of [[320, 150], [360, 130], [360, 200]] as const) {
test(`premier lancement, ${largeur} px, texte à ${taille} %, thème sombre : aucun mot coupé, rien ne dépasse`, async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: largeur, height: 568 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
  const fenetre = page.getByRole('dialog');
  const defauts: string[] = [];
  const controle = async (ecran: string) => {
    await page.waitForTimeout(350);
    defauts.push(...(await motsCoupes(page, '[role="dialog"]')).map((m) => `${ecran} : « ${m} »`));
    const trop = await page.evaluate(() => {
      const f = document.querySelector('[role="dialog"]');
      const deborde = f ? [...f.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1) && !e.closest('[aria-hidden="true"]'); }).length : 0;
      // Une notification d'avant ne recouvre aucun bouton de la feuille.
      const toasts = [...document.querySelectorAll('.toast')].map((t) => t.getBoundingClientRect());
      const caches = f ? [...f.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && toasts.some((t) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top); }).map((b) => (b.textContent ?? '').trim()) : [];
      return { page: document.documentElement.scrollWidth - window.innerWidth, deborde, caches };
    });
    if (trop.page > 1) defauts.push(`${ecran} : la page défile de côté (${trop.page} px)`);
    if (trop.deborde) defauts.push(`${ecran} : ${trop.deborde} élément(s) hors de l'écran`);
    if (trop.caches.length) defauts.push(`${ecran} : sous une notification : ${trop.caches.join(', ')}`);
  };
  await ouvrir(page);
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  await controle('décrire ma voiture');
  await fenetre.getByRole('button', { name: 'Peugeot' }).click();
  await fenetre.getByRole('button', { name: '208', exact: true }).click();
  await controle('décrire ma voiture, compléments');
  await fenetre.getByRole('button', { name: 'Fermer' }).click();
  const selecteur = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (selecteur) await selecteur.setFiles(texte('carte-grise.txt'));
  else await choisirFichier(page, fenetre.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  await expect(fenetre.getByRole('heading', { name: /C’est bien votre voiture|Ajoutons votre voiture/ })).toBeVisible({ timeout: 60_000 });
  await controle('véhicule trouvé');
  await fenetre.getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ }).click();
  await expect(fenetre.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
  await controle('c’est prêt');
  await fenetre.getByRole('button', { name: 'Régler mes rappels' }).click();
  await expect(page.getByRole('dialog', { name: 'Vidange' })).toBeVisible();
  await controle('question vidange');
  await fenetre.getByRole('button', { name: 'Il y a 6 mois' }).click();
  for (const q of ['Contrôle technique', 'Plaquettes de frein']) {
    await expect(page.getByRole('dialog', { name: q })).toBeVisible();
    await controle(`question ${q}`);
    await fenetre.getByRole('button', { name: /Passer/ }).click();
  }
  await expect(page.getByRole('dialog', { name: 'Pneus' })).toBeVisible();
  await controle('question pneus');
  await fenetre.getByRole('button', { name: 'Fermer' }).click();
  await expect(fenetre).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await expect(fenetre.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await controle('confirmation de la facture');
  expect(defauts).toEqual([]);
});
}

/** Mode avancé : ses pages ont plus de colonnes (trois tuiles, répartitions, onglets), à vérifier de même. */
const PAGES_AVANCEES = ['cockpit', 'historique', 'journal', 'demarches', 'entretien', 'couts', 'energie', 'dossier'];
for (const [largeur, taille] of [[280, 100], [280, 130], [320, 130], [320, 150]] as const) {
  test(`mode avancé, ${largeur} px, texte à ${taille} % : aucun mot coupé en deux`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: largeur, height: 640 });
    await page.addInitScript((t) => {
      try { localStorage.setItem('cockpit.modules', JSON.stringify({ profil: 'complet', actifs: [] })); } catch { /* stockage indisponible */ }
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; });
    }, taille);
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    const coupes: string[] = [];
    for (const cle of PAGES_AVANCEES) {
      await page.goto(`/#/${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
      await page.waitForTimeout(400);
      coupes.push(...(await motsCoupes(page, 'main')).map((m) => `${cle} : « ${m} »`));
    }
    expect(coupes).toEqual([]);
  });
}
