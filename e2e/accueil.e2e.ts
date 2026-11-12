import { test, expect, ouvrir, attributsSelecteur } from './outils.js';

test.describe('Accueil d’un appareil vierge', () => {
  test('affiche les deux façons d’ajouter un premier document', async ({ page }) => {
    await ouvrir(page);
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Photographier un document/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Charger un document/ })).toBeVisible();
  });

  test('« Photographier » ouvre directement l’appareil photo arrière', async ({ page }) => {
    await ouvrir(page);
    const a = await attributsSelecteur(page, page.getByRole('button', { name: /Photographier un document/ }));
    expect(a.capture).toBe('environment');
    expect(a.accept).toMatch(/image\//);
  });

  test('« Charger un document » n’impose jamais l’appareil photo', async ({ page }) => {
    await ouvrir(page);
    const tuile = page.getByRole('button', { name: /Charger un document/ });
    // Selon la version, la tuile ouvre directement un sélecteur, ou d’abord un choix « galerie » / « fichier ».
    const direct = page.waitForEvent('filechooser', { timeout: 3_000 }).catch(() => null);
    await tuile.click();
    const selecteur = await direct;
    const attributs = [];
    if (selecteur) {
      attributs.push(await selecteur.element().evaluate((e: HTMLInputElement) => ({ nom: 'direct', capture: e.getAttribute('capture'), accept: e.accept })));
    } else {
      const choix = page.getByRole('dialog');
      await expect(choix).toBeVisible();
      const n = await choix.getByRole('button').filter({ hasNotText: /Fermer|Annuler/ }).count();
      expect(n).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        if (!(await page.getByRole('dialog').count())) await tuile.click();
        const b = page.getByRole('dialog').getByRole('button').filter({ hasNotText: /Fermer|Annuler/ }).nth(i);
        const a = await attributsSelecteur(page, b);
        attributs.push({ nom: (await b.textContent().catch(() => '')) || `choix ${i}`, ...a });
      }
    }
    for (const a of attributs) {
      expect(a.capture, `${a.nom} ne doit pas forcer l’appareil photo`).toBeNull();
      // Chrome Android : un accept qui mêle images et autres types ouvre un menu « Appareil photo / Fichiers ».
      // Seul un accept 100 % images ouvre le sélecteur de photos, et un accept sans image le gestionnaire de fichiers.
      const types = a.accept.split(',').map((t) => t.trim()).filter(Boolean);
      const images = types.filter((t) => /^image\/|^\.(jpe?g|png|webp|heic|heif|gif)$/i.test(t));
      expect(images.length === 0 || images.length === types.length, `${a.nom} : accept « ${a.accept} » mélange images et fichiers`).toBe(true);
    }
  });
});
