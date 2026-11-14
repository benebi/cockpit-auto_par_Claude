import { readFileSync } from 'node:fs';
import { test, expect, entrerDemo, photo } from './outils.js';

/** Photo trop floue pour être lue : l'appli le dit et propose de la reprendre, au lieu de ranger un document vide. */
test('photo trop floue : le dire, proposer de la reprendre ou de saisir à la main', async ({ page }) => {
  test.setTimeout(240_000);
  await entrerDemo(page);
  const deposer = () => page.evaluate((b64) => {
    const octets = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([octets], 'photo.jpg', { type: 'image/jpeg' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, readFileSync(photo('facture--illisible.jpg')).toString('base64'));
  await deposer();
  const d = page.getByRole('dialog');
  await expect(d.getByRole('heading', { name: 'Photo trop floue' })).toBeVisible({ timeout: 180_000 });
  await expect(d).toContainText('Reprenez-la de plus près');
  // « Reprendre la photo » retire la photo ratée et rouvre l'appareil photo.
  const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), d.getByRole('button', { name: 'Reprendre la photo' }).click()]);
  expect(selecteur).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Photo trop floue' })).toHaveCount(0);
  // « Saisir à la main » ouvre la saisie rapide, sans garder la photo ratée.
  await deposer();
  await expect(d.getByRole('heading', { name: 'Photo trop floue' })).toBeVisible({ timeout: 180_000 });
  await d.getByRole('button', { name: 'Saisir à la main' }).click();
  await expect(page.getByRole('heading', { name: 'Photo trop floue' })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('textbox').first()).toBeVisible();
});
