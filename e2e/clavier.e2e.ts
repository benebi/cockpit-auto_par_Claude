import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/**
 * Écran « Votre véhicule est trouvé » après la lecture d'une carte grise (retour de Ben, Android, 13/11/2026) :
 * aucun champ ne doit prendre le focus d'office (le clavier cacherait « Créer mon véhicule »),
 * et le bouton doit rester visible quand le clavier est ouvert pour corriger la plaque.
 */
const CARTE_GRISE = fileURLToPath(new URL('../tests/fixtures/carte-grise.txt', import.meta.url));

test('véhicule trouvé : pas de clavier d’office, et « Créer mon véhicule » visible clavier ouvert', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Charger un document/ }).click();
  const choix = page.getByRole('button', { name: /PDF ou un fichier/ });
  const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), (await choix.count()) ? choix.click() : Promise.resolve()]);
  await selecteur.setFiles(CARTE_GRISE);

  const creer = page.getByRole('button', { name: 'Créer mon véhicule' });
  await expect(creer).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(400);
  // 1. Aucun champ de saisie focalisé : le clavier virtuel ne s'ouvre pas tout seul.
  const focalise = await page.evaluate(() => {
    const e = document.activeElement;
    return e ? { tag: e.tagName, type: (e as HTMLInputElement).type ?? '' } : null;
  });
  expect(focalise?.tag === 'TEXTAREA' || (focalise?.tag === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(focalise.type)), 'un champ a pris le focus d’office').toBe(false);

  // 2. L'utilisateur touche la plaque pour la corriger : le clavier prend environ la moitié de l'écran.
  const plaque = page.getByLabel('Plaque d’immatriculation');
  await plaque.focus();
  const ecran = page.viewportSize()!;
  await page.setViewportSize({ width: ecran.width, height: Math.round(ecran.height * 0.5) });
  await page.waitForTimeout(600);
  const visible = page.viewportSize()!;
  for (const [nom, element] of [['Créer mon véhicule', creer], ['la plaque', plaque]] as const) {
    const b = await element.boundingBox();
    expect(b, `${nom} est affiché`).not.toBeNull();
    expect(b!.y, `${nom} est sous le haut de l’écran`).toBeGreaterThanOrEqual(0);
    expect(b!.y + b!.height, `${nom} reste au-dessus du clavier`).toBeLessThanOrEqual(visible.height);
  }
  await expect(creer).toBeEnabled();
});
