import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix, zonesSysteme, chevauchements } from '../outils.js';
import type { Page } from '@playwright/test';

/**
 * Diagnostic (DIAGNOSTIC=1) :
 * 1. papiers de frontaliers (allemand, francs suisses, miles, TÜV) : bilan et « À valider » sur plusieurs tailles ;
 * 2. essai à froid d'un nouvel utilisateur en mode sombre, texte à 200 %.
 * Captures dans /tmp/claude-0/frontaliers et /tmp/claude-0/froid-sombre, textes dans le journal (« ECRAN n »).
 */
const ICI = path.join(import.meta.dirname, 'frontaliers');
const PAPIERS = ['allemande', 'suisse', 'anglaise', 'tuv'];

async function defauts(page: Page) {
  const debord = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const hors = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1) && !e.closest('[aria-hidden=true], .defile-x, .sr-only'); });
    return { page: document.documentElement.scrollWidth > w + 1, elements: hors.slice(0, 5).map((e) => `${e.tagName}.${e.className}:${(e.textContent ?? '').trim().slice(0, 40)}`) };
  });
  return { ...debord, systeme: await chevauchements(page, 'android') };
}

async function creerVoiture(page: Page) {
  const f = page.getByRole('dialog');
  const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  if (sel) await sel.setFiles(texte('carte-grise.txt')); else await choisirFichier(page, f.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
  await f.getByRole('button', { name: /Créer (mon véhicule|ma voiture)/ }).click({ timeout: 60_000 });
  await expect(f.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
}

for (const [largeur, taille, sombre] of [[280, 100, false], [320, 150, true], [360, 200, false], [412, 130, true]] as const) {
  test(`frontaliers ${largeur}/${taille}${sombre ? ' sombre' : ''}`, async ({ page }) => {
    test.setTimeout(300_000);
    const dossier = `/tmp/claude-0/frontaliers/${largeur}-${taille}${sombre ? '-sombre' : ''}`;
    mkdirSync(dossier, { recursive: true });
    await zonesSysteme(page, 'android', true);
    if (sombre) await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
    await page.setViewportSize({ width: largeur, height: largeur < 300 ? 653 : 780 });
    await ouvrir(page);
    await creerVoiture(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Aller à l’accueil' }).click();
    while (await page.getByRole('dialog').count()) { await page.getByRole('dialog').getByRole('button', { name: /Fermer|Passer|Plus tard/ }).first().click(); await page.waitForTimeout(300); }
    for (const p of PAPIERS) {
      await page.goto('/#/cockpit');
      await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
      await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), path.join(ICI, `${p}.txt`));
      const f = page.getByRole('dialog');
      await expect(f.getByRole('button', { name: /Oui, c’est ça|Terminé|Fermer|Garder|Plus tard|Ranger/ }).first()).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${dossier}/${p}-bilan.png` });
      console.log(`GEOM ${largeur}/${taille} ${p} :: ${JSON.stringify(await page.evaluate(() => { const d = document.querySelector('[role=dialog]')!; const r = d.getBoundingClientRect(); const haut = document.elementsFromPoint(150, 8).filter((e) => !e.closest('#zones-systeme')).slice(0, 3).map((e) => `${e.tagName}.${e.className}`); const pied = [...d.querySelectorAll('*')].filter((e) => getComputedStyle(e).position === 'sticky').map((e) => { const q = e.getBoundingClientRect(); return `${e.className} ${Math.round(q.top)}-${Math.round(q.bottom)} pb=${getComputedStyle(e).paddingBottom} mb=${getComputedStyle(e).marginBottom}`; }); return { dialog: [Math.round(r.top), Math.round(r.bottom), d.className, getComputedStyle(d).paddingBottom], scroll: [d.scrollHeight, d.clientHeight], haut, pied, h: innerHeight }; }))}`);
      console.log(`ECRAN ${largeur}/${taille} ${p}-bilan :: ${(await f.first().innerText()).replace(/\n+/g, ' | ')} :: ${JSON.stringify(await defauts(page))}`);
      while (await page.getByRole('dialog').count()) { await page.getByRole('dialog').getByRole('button', { name: /^Fermer$|Plus tard|Garder pour plus tard|Je regarderai plus tard/ }).first().click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(400); }
    }
    await page.goto('/#/validation');
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${dossier}/a-valider.png`, fullPage: true });
    console.log(`ECRAN ${largeur}/${taille} a-valider :: ${(await page.locator('main').innerText()).replace(/\n+/g, ' | ')} :: ${JSON.stringify(await defauts(page))}`);
    const boutons = page.locator('main details > summary');
    for (let i = 0; i < Math.min(await boutons.count(), 6); i++) await boutons.nth(i).click().catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dossier}/a-valider-deplie.png`, fullPage: true });
    console.log(`ECRAN ${largeur}/${taille} a-valider-deplie :: ${JSON.stringify(await defauts(page))}`);
  });
}

test('froid sombre 200 %', async ({ page }) => {
  test.setTimeout(300_000);
  const dossier = '/tmp/claude-0/froid-sombre';
  mkdirSync(dossier, { recursive: true });
  await zonesSysteme(page, 'android', true);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; }));
  await page.setViewportSize({ width: 360, height: 780 });
  let n = 0;
  const f = page.getByRole('dialog');
  const cap = async (nom: string, plein = false) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dossier}/${String(++n).padStart(2, '0')}-${nom}.png`, fullPage: plein });
    const t = (await f.count()) ? await f.first().innerText() : await page.locator('main').innerText();
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`ECRAN ${n} ${nom} (hauteur ${h}) :: ${t.replace(/\n+/g, ' | ')} :: ${JSON.stringify(await defauts(page))}`);
  };
  await ouvrir(page);
  await cap('accueil', true);
  await creerVoiture(page);
  await cap('cest-pret');
  await f.getByRole('button', { name: 'Régler mes rappels' }).click();
  for (let i = 0; i < 6 && (await f.count()); i++) {
    await cap(`question-${i}`);
    const repondre = f.getByRole('button', { name: /Il y a 6 mois|Il y a 1 an|Passer|Je ne sais pas/ }).first();
    if (await repondre.count()) await repondre.click(); else await f.getByRole('button', { name: 'Fermer' }).click();
    await page.waitForTimeout(400);
  }
  await cap('cockpit-1', true);
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await cap('ajouter');
  await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
  await expect(f.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  await cap('facture-lue', true);
  await f.getByRole('button', { name: 'Oui, c’est ça' }).click();
  await page.waitForTimeout(800);
  await cap('cockpit-2', true);
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
  await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Écrire une note/ }).click();
  await f.getByRole('textbox').fill('pneus avant changés hier');
  await cap('note');
  await f.getByRole('textbox').press('Enter');
  await page.waitForTimeout(800);
  await cap('cockpit-3', true);
  for (const p of ['historique', 'garage']) { await page.goto(`/#/${p}`); await cap(p, true); }
});
