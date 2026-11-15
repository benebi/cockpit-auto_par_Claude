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

/** Photo prise à l'instant et mesurée floue : la question vient avant la lecture, tant que le papier est sous la main. */
test('photo floue dès la prise de vue : reprendre tout de suite, ou lire quand même', async ({ page }) => {
  test.setTimeout(240_000);
  await entrerDemo(page);
  const prendre = async (declencheur: () => Promise<void>) => {
    const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), declencheur()]);
    await selecteur.setFiles(photo('facture--illisible.jpg'));
  };
  await prendre(async () => {
    await page.getByRole('navigation').getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: /Scanner avec l’appareil photo/ }).click();
  });
  const question = page.getByRole('dialog', { name: 'Photo floue' });
  await expect(question).toBeVisible({ timeout: 60_000 });
  await expect(question).toContainText('téléphone immobile');
  // « Reprendre la photo » rouvre l'appareil photo ; rien n'a été lu ni rangé.
  await prendre(() => question.getByRole('button', { name: 'Reprendre la photo' }).click());
  await expect(question).toBeVisible({ timeout: 60_000 });
  // « Lire quand même » ne bloque jamais : la lecture se fait, avec son filet habituel.
  await question.getByRole('button', { name: 'Lire quand même' }).click();
  await expect(question).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('heading').first()).toBeVisible({ timeout: 180_000 });
});
