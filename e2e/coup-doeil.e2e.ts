import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, ouvrir, zonesSysteme, selecteurOuChoix, choisirFichier, texte } from './outils.js';

/**
 * Lisible d'un coup d'œil, sur tout téléphone (barre d'état affichée, texte agrandi jusqu'à 200 %, clavier ouvert) :
 * - « Vos prochains rendez-vous » : ce qu'il faut faire prend la largeur de la ligne (jamais trois lignes à côté de
 *   « Fait »), aucun mot coupé en deux, « Fait » entier et touchable ;
 * - « C'est bien votre voiture ? » : la plaque se voit d'emblée (et la voiture jusqu'à 150 %), et la plaque en cours de
 *   saisie reste au-dessus de « Oui, enregistrer », clavier ouvert.
 */
const TELEPHONES = [[320, 568], [360, 740], [412, 915]] as const;
const TAILLES = [100, 150, 200] as const;

async function preparer(page: Page, largeur: number, hauteur: number, taille: number) {
  await page.setViewportSize({ width: largeur, height: hauteur });
  await zonesSysteme(page, 'android', true);
  await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
}

for (const [largeur, hauteur] of TELEPHONES) for (const taille of TAILLES) {
  test(`rendez-vous de l’accueil, ${largeur} px, texte à ${taille} %`, async ({ page }) => {
    await preparer(page, largeur, hauteur, taille);
    await entrerDemo(page);
    const lignes = page.locator('.essentiel-ligne');
    await expect(lignes.first()).toBeVisible();
    const defauts = await lignes.evaluateAll((els) => els.flatMap((l) => {
      const pb: string[] = [];
      const nom = (l.querySelector('.essentiel-nom')?.textContent ?? '?').trim();
      const ligne = l.getBoundingClientRect();
      const quand = l.querySelector<HTMLElement>('.essentiel-quand');
      if (quand && quand.getBoundingClientRect().width < ligne.width * 0.6) pb.push(`${nom} : « ${quand.textContent} » serré sur ${Math.round(quand.getBoundingClientRect().width)} px`);
      const fait = l.querySelector<HTMLElement>('.essentiel-fait');
      if (fait) {
        const f = fait.getBoundingClientRect();
        if (f.height < 40 || f.width < 44) pb.push(`${nom} : « Fait » trop petit (${Math.round(f.width)}×${Math.round(f.height)})`);
        if (f.right > ligne.right + 1 || f.left < ligne.left - 1) pb.push(`${nom} : « Fait » déborde`);
      }
      // Aucun mot coupé en deux (« envir / on »).
      const r = document.createRange();
      const marche = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
      for (let n = marche.nextNode(); n; n = marche.nextNode()) {
        for (const m of (n.textContent ?? '').matchAll(/[\p{L}’'-]{3,}|\p{N}{2,}/gu)) {
          r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
          if (new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size > 1) pb.push(`${nom} : « ${m[0]} » coupé`);
        }
      }
      return pb;
    }));
    expect(defauts).toEqual([]);
  });

  test(`« C’est bien votre voiture ? », ${largeur} px, texte à ${taille} %, puis clavier ouvert`, async ({ page }) => {
    await preparer(page, largeur, hauteur, taille);
    await ouvrir(page);
    const f = page.getByRole('dialog');
    const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
    if (sel) await sel.setFiles(texte('carte-grise.txt')); else await choisirFichier(page, f.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
    await expect(f.getByRole('heading', { name: /C’est bien votre voiture/ })).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(500);
    const plaque = f.getByLabel('Plaque d’immatriculation');
    // Au-dessus de « Oui, enregistrer », sous la barre d'état.
    const auDessus = (sel2: string) => page.evaluate((s) => {
      const e = document.querySelector(s)!.getBoundingClientRect();
      const a = document.querySelector('.suite-doc-actions')!.getBoundingClientRect();
      return e.top >= 32 - 1 && e.bottom <= a.top + 1;
    }, sel2);
    expect(await auDessus('.plaque-saisie'), 'plaque visible d’emblée').toBe(true);
    if (taille <= 150) expect(await auDessus('.suite-doc-lu dd'), 'voiture visible d’emblée').toBe(true);
    await plaque.focus();
    await page.setViewportSize({ width: largeur, height: Math.round(hauteur * 0.55) });
    await page.waitForTimeout(400);
    // Le navigateur ramène le champ en cours de saisie à l'écran quand le clavier s'ouvre.
    await plaque.evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
    await page.waitForTimeout(200);
    expect(await auDessus('.plaque-saisie'), 'plaque visible, clavier ouvert').toBe(true);
    await expect(f.getByRole('button', { name: 'Oui, enregistrer' })).toBeInViewport();
  });
}
