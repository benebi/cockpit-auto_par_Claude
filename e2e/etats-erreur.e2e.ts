import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, texte, choisirFichier } from './outils.js';

/**
 * États d'erreur qu'un téléphone rencontre vraiment : une photo abîmée (transfert coupé, carte mémoire),
 * un stockage plein au moment de ranger un document. Chaque fois, un message qui dit quoi faire, jamais
 * « Erreur interne », aucune exception, et l'appli remarche dès que la cause disparaît.
 */
const deposer = (page: Page, nom: string, type: string, octets: number[]) => page.evaluate(([n, t, o]) => {
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array(o as number[])], n as string, { type: t as string }));
  window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
}, [nom, type, octets] as const);

const pleinActive = (page: Page, plein: boolean) => page.evaluate((p) => {
  const w = window as unknown as { __idb?: Record<string, unknown> };
  w.__idb ??= { add: IDBObjectStore.prototype.add, put: IDBObjectStore.prototype.put };
  for (const m of ['add', 'put'] as const) {
    IDBObjectStore.prototype[m] = p ? function () { throw new DOMException('plein', 'QuotaExceededError'); } : w.__idb[m] as never;
  }
}, plein);

test('photo abîmée : « l’image ne s’ouvre pas », pas d’erreur interne', async ({ page }) => {
  await entrerDemo(page);
  // Début d'un JPEG, puis plus rien : une photo dont le transfert s'est arrêté.
  await deposer(page, 'photo.jpg', 'image/jpeg', [0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0]);
  const d = page.getByRole('dialog');
  await expect(d).toContainText('Cette image ne s’ouvre pas', { timeout: 30_000 });
  await expect(d).toContainText('Reprenez la photo');
  await expect(d).not.toContainText('Erreur interne');
  await d.getByRole('button', { name: 'Terminé' }).click();
  await expect(d).toHaveCount(0);
});

test('stockage plein pendant l’ajout d’un document : rien de rangé à moitié, puis l’ajout passe une fois la place revenue', async ({ page, erreurs }) => {
  test.setTimeout(120_000);
  await entrerDemo(page);
  const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
  const ajouter = async () => {
    await barre.getByRole('button', { name: 'Ajouter' }).click();
    await choisirFichier(page, page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /PDF|fichier/i }).first(), texte('facture-vidange.txt'));
  };
  await page.goto('/#/historique');
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
  const avant = await page.locator('#contenu-principal').innerText();
  await pleinActive(page, true);
  await ajouter();
  const d = page.getByRole('dialog');
  await expect(d).toContainText('l’espace de stockage est plein', { timeout: 30_000 });
  await expect(d).toContainText('Libérez de la place');
  await d.getByRole('button', { name: 'Terminé' }).click();
  // L'échec est noté dans la console, rien d'autre : c'est attendu ici.
  expect(erreurs.filter((e) => !/QuotaExceededError|Une écriture a échoué|507|Insufficient Storage/.test(e))).toEqual([]);
  erreurs.length = 0;
  await expect.poll(() => page.locator('#contenu-principal').innerText()).toBe(avant);
  // De la place est revenue : le même document passe.
  await pleinActive(page, false);
  await ajouter();
  // La facture nomme une voiture absente de la démo : elle est proposée, preuve que le document est bien rangé.
  await expect(page.getByRole('dialog').getByRole('heading', { name: /Votre (véhicule est trouvé|voiture est trouvée)/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('dialog')).not.toContainText('stockage est plein');
});
