import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test, expect, ouvrir, choisirFichier, texte, photo, selecteurOuChoix, zonesSysteme, chevauchements } from '../outils.js';
import type { Page } from '@playwright/test';

/**
 * Diagnostic (DIAGNOSTIC=1) : essai à froid sur un iPhone à encoche simulé (375 × 812 comme un iPhone 13 mini, profil Safari,
 * heure, encoche et barre de gestes dessinées). Parcours le plus courant : la voiture, une photo de facture, une photo de
 * contrôle technique, puis la prochaine vidange et le CT sur l'accueil. Captures dans /tmp/claude-0/froid-iphone.
 */
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
test.use({ userAgent: SAFARI, isMobile: true, hasTouch: true, deviceScaleFactor: 2, viewport: { width: 375, height: 812 } });

test('froid iPhone', async ({ page }) => {
  test.setTimeout(400_000);
  const dossier = '/tmp/claude-0/froid-iphone';
  mkdirSync(dossier, { recursive: true });
  await zonesSysteme(page, 'iphone', true);
  let n = 0;
  const f = page.getByRole('dialog');
  const cap = async (nom: string, plein = false) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${dossier}/${String(++n).padStart(2, '0')}-${nom}.png`, fullPage: plein });
    const t = (await f.count()) ? await f.first().innerText() : await page.locator('main').innerText();
    console.log(`ECRAN ${n} ${nom} :: ${t.replace(/\n+/g, ' | ')} :: ${JSON.stringify(await chevauchements(page, 'iphone'))}`);
  };
  const ajouter = async (fichier: string) => {
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
    await cap('ajouter');
    await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), fichier);
    await expect(f.getByRole('button', { name: /Oui, c’est ça|Terminé/ }).first()).toBeVisible({ timeout: 120_000 });
  };
  const t0 = Date.now();
  await ouvrir(page);
  await cap('accueil');
  const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
  // Premier geste : la photo d'une facture du garage (la carte grise n'est pas toujours sous la main).
  if (sel) await sel.setFiles(photo('facture--coin-a-l-ombre.jpg')); else { await cap('choix'); await choisirFichier(page, f.getByRole('button', { name: /galerie|photo/i }).first(), photo('facture--coin-a-l-ombre.jpg')); }
  await expect(f.getByRole('button', { name: /Créer (mon véhicule|ma voiture)/ })).toBeVisible({ timeout: 120_000 });
  await cap('voiture-trouvee');
  await f.getByRole('button', { name: /Créer (mon véhicule|ma voiture)/ }).click();
  await cap('cest-pret');
  await f.getByRole('button', { name: 'Régler mes rappels' }).click();
  // Réponses d'un utilisateur ordinaire : vidange il y a 6 mois, CT inconnu (vignette pas sous la main), le reste passé.
  for (let i = 0; i < 6 && (await f.count()); i++) {
    await cap(`question-${i}`);
    const titre = await f.first().innerText();
    const bouton = /^Vidange/.test(titre) ? f.getByRole('button', { name: 'Il y a 6 mois' }) : f.getByRole('button', { name: /^Passer|Je ne sais pas/ }).first();
    if (await bouton.count()) await bouton.click(); else await f.getByRole('button', { name: 'Fermer' }).first().click();
    await page.waitForTimeout(400);
  }
  await cap('accueil-1', true);
  await ajouter(path.join(import.meta.dirname, 'pv-ct-pr318.txt'));
  await cap('ct-lu');
  await f.getByRole('button', { name: /Oui, c’est ça|Terminé/ }).first().click();
  await cap('accueil-3', true);
  console.log(`DUREE ${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(`ESSENTIEL :: ${(await page.locator('.carte-essentiel').innerText()).replace(/\n+/g, ' | ')}`);
});
