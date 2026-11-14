import { test } from '@playwright/test';
import { ouvrir, photo, selecteurOuChoix, choisirFichier } from '../outils.js';

/**
 * Diagnostic (lancé à part, n'échoue jamais) : quel moteur lit les photos sur ce navigateur, combien de temps prend
 * la première lecture (chargement des modèles compris) puis la suivante, et combien pèse ce qui est téléchargé.
 * RALENTI=4 simule un téléphone d'entrée de gamme (Chromium seulement).
 */
test('moteur de lecture : chargement, première et seconde photo', async ({ page, browserName }, info) => {
  test.setTimeout(300_000);
  const log = (m: string) => console.log(`[moteur-ocr ${info.project.name}] ${m}`);
  const ralenti = Number(process.env.RALENTI ?? 1);
  if (ralenti > 1 && browserName === 'chromium') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: ralenti });
  const ocr: Record<string, number> = {};
  page.on('response', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/ocr/')) void r.body().then((b) => { ocr[u.pathname] = b.length; }).catch(() => undefined); });
  page.on('pageerror', (e) => log(`exception : ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') log(`console : ${m.text().slice(0, 300)}`); });
  // SANS_PADDLE=1 : le moteur principal ne se charge pas, pour mesurer le relais par tesseract.
  if (process.env.SANS_PADDLE) await page.route('**/ocr/paddle/**', (r) => r.abort());
  await ouvrir(page);
  for (const [n, fichier] of [['première', 'carte-grise--flou.jpg'], ['seconde', 'controle-technique--net.jpg']] as const) {
    const t0 = Date.now();
    const tuile = page.getByRole('button', { name: /Charger un document/ });
    const selecteur = await selecteurOuChoix(page, tuile).catch(() => null);
    if (selecteur) await selecteur.setFiles(photo(fichier));
    else await choisirFichier(page, page.getByRole('dialog').getByRole('button', { name: /galerie|photo|Choisir/i }).first(), photo(fichier)).catch((e) => log(`choix : ${(e as Error).message.split('\n')[0]}`));
    const d = page.getByRole('dialog');
    await d.getByRole('heading', { name: /Votre véhicule est trouvé|Ajoutons votre véhicule|reconnais|Contrôle technique|Carte grise/i }).first().waitFor({ timeout: 240_000 }).catch((e) => log(`attente : ${(e as Error).message.split('\n')[0]}`));
    log(`${n} photo lue en ${((Date.now() - t0) / 1000).toFixed(1)} s (ralenti ×${ralenti}) : ${(await d.first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)}`);
    if (n === 'première') { await d.getByRole('button', { name: /Retirer ce document/ }).click().catch(() => undefined); await page.waitForTimeout(500); }
  }
  log(`fichiers /ocr/ chargés par la page : ${JSON.stringify(ocr)}`);
});
