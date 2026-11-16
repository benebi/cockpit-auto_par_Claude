import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, ouvrir, entrerDemo, choisirFichier, texte, selecteurOuChoix, valider } from './outils.js';

/**
 * Accessibilité du mode simple, sur le parcours d'un nouvel utilisateur (les pages de la démo en profil complet
 * sont couvertes par accessibilite.e2e.ts) : accueil vide, premier document, « C'est prêt », questions de l'essentiel,
 * cockpit simple, compteur, ajout, note, confirmation d'une facture, menu, agenda, garage.
 * Sur chaque écran, en thème clair et sombre :
 * - axe-core (WCAG 2.2 A et AA) : aucune violation, quel que soit son niveau (contrastes, noms lus par les lecteurs d'écran) ;
 * - zones tactiles : au moins 44 px de côté ;
 * - texte : jamais sous 12 px (11 px pour les libellés de la barre du bas, sous leur icône).
 * Et avec le texte agrandi à 150 % dans les réglages du téléphone : le parcours se fait jusqu'au bout,
 * sans défilement de côté ni bouton hors d'atteinte.
 */
type Controle = (page: Page, ecran: string) => Promise<void>;

async function controleComplet(page: Page, ecran: string) {
  await page.waitForTimeout(450); // fin des animations d'entrée
  const fenetre = (await page.getByRole('dialog').count()) > 0;
  let axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  if (fenetre) axe = axe.include('[role="dialog"]');
  const violations = (await axe.analyze()).violations.map((v) => `${v.impact} ${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')}`);
  expect.soft(violations, `${ecran} : axe`).toEqual([]);
  const m = await page.evaluate((racine) => {
    const base = document.querySelector(racine) ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'
        && !e.closest('[aria-hidden="true"], .visuellement-cache, [inert], details:not([open]) > :not(summary)');
    };
    const nom = (e: Element) => `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)} »`;
    const cibles = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=radio], [role=tab]')]
      // Lien d'évitement : au clavier seulement. Case à cocher : c'est son libellé entier qui se touche.
      .filter((e) => visible(e) && !e.matches('.lien-evitement'))
      .map((e) => (e.matches('input[type=checkbox], input[type=radio]') ? e.closest('label') ?? e : e))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
      .map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}×${Math.round(r.height)} ${nom(e)}`; });
    const petits: string[] = [];
    for (const e of base.querySelectorAll('*')) {
      if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1)) continue;
      const taille = parseFloat(getComputedStyle(e).fontSize);
      if (taille < (e.closest('.barre-mobile') ? 11 : 12)) petits.push(`${taille}px ${nom(e)}`);
    }
    return { cibles, petits };
  }, fenetre ? '[role="dialog"]' : 'body');
  expect.soft(m.cibles, `${ecran} : zones tactiles sous 44 px`).toEqual([]);
  expect.soft(m.petits, `${ecran} : textes trop petits`).toEqual([]);
}

async function controleTexteAgrandi(page: Page, ecran: string) {
  await page.waitForTimeout(300);
  const trop = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect.soft(trop, `${ecran} : la page défile de côté`).toBeLessThanOrEqual(1);
}

/** Le parcours d'un nouvel utilisateur en mode simple ; `controle` est appelé sur chaque écran. */
async function parcours(page: Page, controle: Controle) {
  const fenetre = page.getByRole('dialog');
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  await ouvrir(page);
  await controle(page, 'accueil vide');

  // Sans document : la feuille « Décrire ma voiture », compléments facultatifs dépliés.
  await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
  await expect(page.getByRole('dialog', { name: 'Décrire ma voiture' })).toBeVisible();
  await controle(page, 'décrire ma voiture');
  await fenetre.getByRole('button', { name: 'Peugeot' }).click();
  await fenetre.getByRole('button', { name: '208', exact: true }).click();
  await controle(page, 'décrire ma voiture, compléments');
  await fenetre.getByRole('button', { name: 'Fermer' }).click();
  await expect(fenetre).toHaveCount(0);

  const tuile = page.getByRole('button', { name: /Charger un document/ });
  const selecteur = await selecteurOuChoix(page, tuile);
  if (selecteur) await selecteur.setFiles(texte('carte-grise.txt'));
  else {
    await controle(page, 'feuille « Charger »');
    await choisirFichier(page, fenetre.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  }
  await expect(fenetre.getByRole('heading', { name: /Votre véhicule est trouvé/ })).toBeVisible({ timeout: 60_000 });
  await controle(page, 'véhicule trouvé');
  await fenetre.getByRole('button', { name: 'Créer mon véhicule' }).click();
  await expect(fenetre.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
  await controle(page, 'c’est prêt');

  await fenetre.getByRole('button', { name: 'Régler mes rappels' }).click();
  const vidange = page.getByRole('dialog', { name: 'Vidange' });
  await expect(vidange).toBeVisible();
  await controle(page, 'question vidange');
  await vidange.getByRole('button', { name: 'Il y a 6 mois' }).click();
  await expect(page.getByRole('dialog', { name: 'Contrôle technique' })).toBeVisible();
  await controle(page, 'question contrôle technique');
  await fenetre.getByRole('button', { name: /Passer/ }).click();
  await expect(page.getByRole('dialog', { name: 'Plaquettes de frein' })).toBeVisible();
  await controle(page, 'question plaquettes');
  await fenetre.getByRole('button', { name: /Passer/ }).click();
  await expect(page.getByRole('dialog', { name: 'Pneus' })).toBeVisible();
  await controle(page, 'question pneus');
  await fenetre.getByRole('button', { name: 'Fermer' }).click();
  await expect(fenetre).toHaveCount(0);
  await controle(page, 'cockpit simple');

  await page.getByRole('button', { name: /^Compteur/ }).click();
  await expect(fenetre).toBeVisible();
  await controle(page, 'feuille compteur');
  await page.keyboard.press('Escape');
  await barre.getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByRole('dialog', { name: 'Ajouter' })).toBeVisible();
  await controle(page, 'feuille « Ajouter »');
  await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
  await expect(fenetre.getByRole('textbox')).toBeVisible();
  await controle(page, 'feuille note');
  await page.keyboard.press('Escape');

  await barre.getByRole('button', { name: 'Ajouter' }).click();
  await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await expect(fenetre.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await controle(page, 'confirmation de la facture');
  await fenetre.getByRole('button', { name: 'Oui, c’est ça' }).click();
  await expect(fenetre).toHaveCount(0);

  await barre.getByRole('button', { name: /^Menu/ }).click();
  await expect(page.locator('.barre-laterale.ouverte')).toBeVisible();
  await controle(page, 'menu');
  await page.keyboard.press('Escape');
  for (const cle of ['agenda', 'garage']) {
    await page.goto(`/#/${cle}`);
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
    await controle(page, `page ${cle}`);
  }
}

for (const schema of ['light', 'dark'] as const) {
  test(`mode simple, thème ${schema === 'light' ? 'clair' : 'sombre'} : contrastes, noms, zones tactiles et tailles de texte sur tout le parcours`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' }); // animations d'entrée coupées : on mesure l'écran posé
    await parcours(page, controleComplet);
  });
}

test('mode simple, texte agrandi à 150 % : le parcours se fait jusqu’au bout, sans défilement de côté', async ({ page }) => {
  test.setTimeout(240_000);
  // Texte agrandi dans les réglages du téléphone : Chrome Android grossit tout le texte de la page.
  await page.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:150%;text-size-adjust:150%}'; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); });
  await parcours(page, controleTexteAgrandi);
});

/**
 * Ordre de lecture : un lecteur d'écran suit l'ordre du document. Ce qui se touche doit y venir dans l'ordre où on le voit,
 * de haut en bas (deux éléments d'une même rangée peuvent s'y suivre dans un sens ou dans l'autre).
 */
async function controleOrdre(page: Page, ecran: string) {
  const inversions = await page.evaluate((racine) => {
    const base = document.querySelector(racine)!;
    const vus = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, h1, h2, h3')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).position !== 'fixed' && !e.closest('[aria-hidden="true"], .visuellement-cache, [inert], .toasts, .barre-mobile, .entete, details:not([open]) > :not(summary)'); })
      .map((e) => ({ r: e.getBoundingClientRect(), nom: `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30)} »` }));
    const faux: string[] = [];
    for (let i = 1; i < vus.length; i++) if (vus[i]!.r.bottom <= vus[i - 1]!.r.top + 1) faux.push(`${vus[i]!.nom} est lu après ${vus[i - 1]!.nom}, affiché plus bas`);
    return faux;
  }, (await page.getByRole('dialog').count()) > 0 ? '[role="dialog"]' : '#contenu-principal');
  expect.soft(inversions, `${ecran} : ordre de lecture`).toEqual([]);
}

/** Les états de l'essentiel que le premier parcours ne montre pas : tout répondu, réglages ouverts, retard après un an, sauvegarde. */
for (const schema of ['light', 'dark'] as const) {
  test(`essentiel, thème ${schema === 'light' ? 'clair' : 'sombre'} : réponses données, réglages ouverts, retards, sauvegarde et restauration`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' });
    const controle = async (ecran: string) => { await controleComplet(page, ecran); await controleOrdre(page, ecran); };
    const fenetre = page.getByRole('dialog');
    const ligne = (nom: string) => page.locator('.essentiel-ligne', { hasText: nom });
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    await fenetre.getByRole('textbox', { name: 'Marque' }).fill('megan');
    await controle('décrire ma voiture, voitures proposées');
    await fenetre.getByRole('button', { name: 'Renault Mégane', exact: true }).click();
    await fenetre.getByLabel('Kilométrage au compteur').fill('97000');
    await fenetre.getByRole('button', { name: 'Créer ma voiture' }).click();
    // Vidange il y a six mois, réglage du rappel ouvert.
    const vidange = page.getByRole('dialog', { name: 'Vidange' });
    await vidange.getByRole('button', { name: 'Il y a 6 mois' }).click();
    await expect(page.getByRole('dialog', { name: 'Contrôle technique' })).toBeVisible();
    await fenetre.locator('input[type=date]').fill(new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10));
    await controle('contrôle technique, date saisie');
    await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
    const plaquettes = page.getByRole('dialog', { name: 'Plaquettes de frein' });
    await plaquettes.getByRole('radio', { name: 'Mesurées' }).click();
    await plaquettes.getByLabel(/Épaisseur/).fill('2,5');
    await plaquettes.getByRole('button', { name: 'Aujourd’hui' }).click();
    await controle('plaquettes, mesure');
    await plaquettes.getByRole('button', { name: 'Enregistrer la mesure' }).click();
    await valider(page.getByRole('dialog', { name: 'Pneus' }));
    await expect(fenetre).toHaveCount(0);
    await controle('cockpit, quatre réponses données');
    // Ce que lit un lecteur d'écran sur chaque ligne : le sujet, l'échéance, puis le délai ou l'état.
    await expect(ligne('Vidange')).toHaveAccessibleName(/^Vidange En \S+ \d{4} dans environ 6 mois$/);
    await expect(ligne('Contrôle technique')).toHaveAccessibleName(/^Contrôle technique .+ dans \d+ jours$/);
    await expect(ligne('Plaquettes')).toHaveAccessibleName(/^Plaquettes de frein À changer À prévoir$/);
    await ligne('Vidange').click();
    await vidange.locator('.essentiel-rappel summary').click();
    await controle('vidange, réglage du rappel ouvert');
    await page.keyboard.press('Escape');

    // Un an plus tard : retards, compteur ancien.
    await page.clock.install({ time: new Date(Date.now() + 366 * 86_400_000) });
    await page.reload();
    await expect(page.locator('.carte-voiture-chiffres')).toContainText(/En retard/, { timeout: 30_000 });
    await controle('cockpit, un an plus tard');
    await expect(ligne('Vidange')).toHaveAccessibleName(/^Vidange À faire maintenant en retard d’environ \d+ mois$/);
    await ligne('Contrôle technique').click();
    await controle('contrôle technique en retard');
    await page.keyboard.press('Escape');

    // Sauvegarde : la page, le mot de passe, puis le remplacement demandé sur un téléphone qui a déjà une voiture.
    await page.goto('/#/journal');
    await expect(page.getByRole('heading', { name: 'Mettez vos données à l’abri' })).toBeVisible();
    await page.getByText('Changer de téléphone, téléphone perdu : comment faire').click();
    await controle('page sauvegarde');
    await page.getByRole('button', { name: 'Avec un mot de passe' }).click();
    await controle('sauvegarde, mot de passe');
    await expect(fenetre.getByRole('textbox').first()).toHaveAccessibleName(/^Mot de passe \(\d+ caractères minimum\)$/);
    await page.keyboard.press('Escape');
    await choisirFichier(page, page.getByRole('button', { name: /Restaurer une sauvegarde/ }), texte('securite/demo.zip'));
    await expect(page.getByRole('dialog', { name: 'Remplacer ce qui est sur ce téléphone ?' })).toBeVisible();
    await controle('restauration, remplacement demandé');
  });
}

/**
 * La démo en mode simple : un garage rempli montre ce que le parcours d'un nouvel utilisateur ne montre pas
 * (contravention, notes, recommandations, trois voitures, historique long, agenda chargé).
 */
for (const schema of ['light', 'dark'] as const) {
  test(`démo en mode simple, thème ${schema === 'light' ? 'clair' : 'sombre'} : contrastes, noms, zones tactiles, tailles de texte et ordre de lecture`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' });
    const controle = async (ecran: string) => { await controleComplet(page, ecran); await controleOrdre(page, ecran); };
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    for (const cle of ['cockpit', 'garage', 'agenda', 'historique', 'validation', 'personnaliser']) {
      await page.goto(`/#/${cle}`);
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
      await controle(`démo, page ${cle}`);
    }
    // Contravention : « Déjà réglée » et le détail des montants ouverts.
    await page.goto('/#/cockpit');
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
    const pv = page.locator('.carte', { has: page.getByRole('heading', { name: /Contraventions/ }) }).first();
    await pv.getByRole('button', { name: 'Déjà réglée' }).click();
    await pv.getByText('Montants, délais, contester').click();
    await page.locator('.pourquoi-action summary').first().click();
    // Mesure sur l'écran posé, la carte au milieu : un bouton à moitié sous la barre du haut collante ne compte pas.
    await pv.getByRole('button', { name: 'Déjà réglée' }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await controle('démo, cockpit, détails ouverts');
  });
}
