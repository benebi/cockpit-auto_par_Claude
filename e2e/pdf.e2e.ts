import { test, expect, ouvrir, choisirFichier, selecteurOuChoix, texte, FIXTURES } from './outils.js';
import path from 'node:path';
import type { Page } from '@playwright/test';

const pdf = (nom: string) => path.join(FIXTURES, 'pdf', nom);
const dialogue = (page: Page) => page.getByRole('dialog');

async function chargerDepuisAccueil(page: Page, fichier: string) {
  const tuile = page.getByRole('button', { name: /Charger un document/ });
  const selecteur = await selecteurOuChoix(page, tuile);
  if (selecteur) return selecteur.setFiles(fichier);
  await choisirFichier(page, dialogue(page).getByRole('button', { name: /PDF|fichier/i }).first(), fichier);
}

test.describe('Documents PDF', () => {
  test('facture en PDF de texte : la vidange, sa date et son kilométrage sont lus', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: 'Créer mon véhicule' }).click({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: /Ajouter un autre document/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Ajouter' });
    await choisirFichier(page, feuille.getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), pdf('facture-vidange.pdf'));
    await expect(dialogue(page).getByRole('heading', { name: /Vidange.*20\/03\/2026.*88 120 km/ })).toBeVisible({ timeout: 60_000 });
  });

  test('PDF scanné portant le filigrane de l’appli de scan : ses pages sont lues comme des photos', async ({ page }) => {
    test.setTimeout(240_000);
    await ouvrir(page);
    await chargerDepuisAccueil(page, pdf('controle-technique-scan.pdf'));
    await expect(dialogue(page)).toContainText(/Lu sur : contrôle technique/i, { timeout: 200_000 });
    await expect(dialogue(page)).toContainText('PEUGEOT');
  });
});
