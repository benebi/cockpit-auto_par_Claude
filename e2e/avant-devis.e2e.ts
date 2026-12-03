import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect, entrerDemo, choisirFichier, texte, zonesSysteme, controleAccessibilite } from './outils.js';

/** Le devis daté du jour : les dates de la démo suivent l'horloge, un devis à date fixe finirait avant le dernier relevé. */
function devisDuJour(chemin: string) {
  const j = new Date();
  const date = `${String(j.getDate()).padStart(2, '0')}/${String(j.getMonth() + 1).padStart(2, '0')}/${j.getFullYear()}`;
  writeFileSync(chemin, readFileSync(texte('devis-freins.txt'), 'utf8').replace(/Date : \S+/, `Date : ${date}`).replace(/Kilométrage : [\d ]+ km/, 'Kilométrage : 99 900 km'));
  return chemin;
}

/**
 * « Avant d'accepter ce devis » : après le scan d'un devis, un lien ouvre sous chaque travail proposé ce que disent
 * les autres documents (dernière intervention ou « aucune trace »), avec une phrase fixe : pas un avis.
 */
for (const [largeur, taille] of [[360, 100], [320, 200]] as const) {
  test(`devis scanné, ${largeur} px, texte à ${taille} % : ce que disent vos documents, sans avis`, async ({ page }, info) => {
    await page.setViewportSize({ width: largeur, height: 740 });
    await zonesSysteme(page, 'android', true);
    await page.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%`; }), taille);
    await entrerDemo(page);
    for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
    await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir/ }).first(), devisDuJour(info.outputPath('devis-freins.txt')));
    await page.getByRole('dialog').getByRole('button', { name: /Avant d’accepter ce devis/ }).click({ timeout: 60_000 });

    const panneau = page.getByRole('dialog', { name: 'Document et preuves' });
    const bloc = panneau.getByRole('region', { name: 'Avant d’accepter ce devis' });
    await expect(bloc).toBeVisible();
    await expect(bloc.getByText('Remplacement plaquettes avant')).toBeVisible();
    await expect(bloc).toContainText(/Freins avant : dernière intervention le \d{2}\/\d{2}\/\d{4} à 77.210 km/);
    await expect(bloc).toContainText(/Liquide de frein : aucune trace dans vos documents\./);
    await expect(bloc).toContainText('Ce sont vos documents, pas un avis sur l’état de la voiture. Posez la question au garage.');
    // Le premier écran de la fiche montre la réponse, avant ce qui a été lu.
    const b = (await bloc.boundingBox())!;
    const lu = (await panneau.getByRole('heading', { name: 'Ce qui a été lu' }).boundingBox())!;
    expect(b.y).toBeLessThan(lu.y);
    // Rien ne dépasse sur le côté.
    expect(await bloc.evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length)).toBe(0);
    if (taille === 100) await controleAccessibilite(page, 'avant d’accepter ce devis');
  });
}
