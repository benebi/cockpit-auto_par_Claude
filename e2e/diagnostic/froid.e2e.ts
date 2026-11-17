import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix, zonesSysteme } from '../outils.js';

/** Essai à froid : premier lancement → première facture → cockpit, mode simple, captures avec barres du téléphone. */
for (const [largeur, hauteur] of [[360, 780]] as const) {
  test(`froid ${largeur}`, async ({ page }) => {
    test.setTimeout(300_000);
    await zonesSysteme(page, 'android');
    await page.setViewportSize({ width: largeur, height: hauteur });
    let n = 0;
    const f = page.getByRole('dialog');
    const cap = async (nom: string, plein = false) => { await page.waitForTimeout(500); await page.screenshot({ path: `/tmp/claude-0/froid/${String(++n).padStart(2, '0')}-${nom}.png`, fullPage: plein }); const t = (await f.count()) ? await f.first().innerText() : await page.locator('main').innerText(); console.log(`ECRAN ${n} ${nom} :: ${t.replace(/\n+/g, ' | ')}`); };
    await ouvrir(page);
    await cap('accueil', true);
    const sel = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
    if (sel) await sel.setFiles(texte('carte-grise.txt')); else { await cap('choix'); await choisirFichier(page, f.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt')); }
    await expect(f.getByRole('button', { name: /Créer (mon véhicule|ma voiture)/ })).toBeVisible({ timeout: 60_000 });
    await cap('voiture-trouvee');
    await f.getByRole('button', { name: /Créer (mon véhicule|ma voiture)/ }).click();
    await expect(f.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
    await cap('cest-pret');
    await f.getByRole('button', { name: 'Régler mes rappels' }).click();
    for (let i = 0; i < 5 && (await f.count()); i++) {
      await cap(`question-${i}`);
      const passer = f.getByRole('button', { name: /Passer|Je ne sais pas/ }).first();
      if (await passer.count()) await passer.click(); else await f.getByRole('button', { name: 'Fermer' }).click();
      await page.waitForTimeout(400);
    }
    await cap('cockpit-1', true);
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Ajouter' }).click();
    await cap('ajouter');
    await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
    await expect(f.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
    await cap('facture-lue', true);
    await f.getByRole('button', { name: 'Oui, c’est ça' }).click();
    await page.waitForTimeout(800);
    await cap('cockpit-2', true);
  });
}
