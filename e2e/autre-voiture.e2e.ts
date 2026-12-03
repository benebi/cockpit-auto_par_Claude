import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, ouvrir, texte } from './outils.js';

/** Dépose des fichiers sur la page, comme un partage ou un glisser-déposer. */
async function deposer(page: Page, fichiers: { nom: string; type: string; contenu: Buffer }[]) {
  const dt = await page.evaluateHandle((liste) => {
    const dt = new DataTransfer();
    for (const f of liste) dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.nom, { type: f.type }));
    return dt;
  }, fichiers.map((f) => ({ nom: f.nom, type: f.type, b64: f.contenu.toString('base64') })));
  await page.dispatchEvent('body', 'drop', { dataTransfer: dt });
}

// Facture fictive dont la plaque (GH-482-KY) est à un caractère de celle de la carte grise d'exemple (GH-482-KT).
const FACTURE = 'GARAGE DU LAC\nFACTURE N° 30 du 10/09/2026\nImmatriculation : GH-482-KY  Kilométrage : 91 200 km\nVidange moteur 89,00\nTotal TTC : 89,00 €\n';

test('plaque voisine d’une voiture connue : « C’est une autre voiture » propose le nouveau véhicule, et « Rétablir » l’annule', async ({ page }) => {
  await ouvrir(page);
  await deposer(page, [{ nom: 'carte-grise.txt', type: 'text/plain', contenu: readFileSync(texte('carte-grise.txt')) }]);
  await page.getByRole('dialog').getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ }).click({ timeout: 60_000 });
  await page.getByRole('dialog').getByRole('button', { name: /Aller à l’accueil/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await deposer(page, [{ nom: 'facture.txt', type: 'text/plain', contenu: Buffer.from(FACTURE) }]);
  const fin = page.getByRole('dialog');
  await expect(fin).toContainText(/diffère d.un caractère/, { timeout: 60_000 });
  await fin.getByRole('button', { name: 'Regarder maintenant' }).click();

  // À valider : la sortie existe à côté de « ranger quand même » et « Ignorer ».
  const carte = page.locator('.carte', { hasText: /diffère d.un caractère/ });
  await expect(carte.getByRole('button', { name: /RENAULT CLIO/ })).toBeVisible();
  await carte.getByRole('button', { name: 'C’est une autre voiture (GH-482-KY)' }).click();

  // Le nouveau véhicule est proposé avec la plaque lue, à confirmer une fois ; la voiture connue garde sa plaque.
  await expect(page.getByText(/Nouveau véhicule proposé : GH-482-KY/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Oui, c’est le mien/ })).toBeVisible();
  const choix = page.getByRole('combobox', { name: 'Véhicule' });
  await expect(choix.locator('option')).toHaveCount(2);
  await expect(choix).toContainText('GH-482-KT');

  // Annulable : « Rétablir » retire le véhicule proposé et remet le document en attente sur la voiture connue.
  await page.getByRole('button', { name: 'Rétablir' }).click();
  await expect(choix.locator('option')).toHaveCount(1);
  await expect(page.locator('.carte', { hasText: /diffère d.un caractère/ }).getByRole('button', { name: /C’est une autre voiture/ })).toBeVisible();

  // Confirmé cette fois : le véhicule entre au garage avec sa plaque.
  await page.getByRole('button', { name: /C’est une autre voiture/ }).click();
  await page.getByRole('button', { name: /Oui, c’est le mien/ }).click();
  await expect(choix.locator('option')).toHaveCount(2);
  await expect(choix).toContainText('GH-482-KY');
});
