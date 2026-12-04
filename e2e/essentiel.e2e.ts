import { readFileSync } from 'node:fs';
import { test, expect, entrerDemo, texte, valider, deplier } from './outils.js';

/**
 * L'essentiel : en haut du cockpit, quatre réponses (vidange, contrôle technique, plaquettes, pneus).
 * Un toucher ouvre la feuille ; une puce de date répond d'un toucher, rien n'est choisi d'avance ; tout s'annule.
 */
test.describe("l'essentiel de l'entretien", () => {
  test.beforeEach(async ({ page }) => {
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
  });
  const ligne = (page: import('@playwright/test').Page, nom: string) => page.locator('.essentiel-ligne', { hasText: new RegExp(`^\\s*${nom}`) });

  test('les quatre réponses sont visibles sans défiler, juste sous la carte voiture', async ({ page }) => {
    const lignes = page.locator('.essentiel-ligne');
    await expect(lignes).toHaveCount(4);
    // Essai du 4/12 : du plus urgent au moins urgent. La démo suit la date du jour : pas de mois en dur.
    await expect(lignes.nth(0)).toContainText(/Plaquettes de frein.*À changer vers le .*2,8 mm mesurés.*dans 23 jours/s);
    await expect(lignes.nth(1)).toContainText(/Pneus.*À changer vers le .*2,6 mm mesurés/s);
    await expect(lignes.nth(2)).toContainText(/Vidange.*Vers .* km/s);
    await expect(lignes.nth(3)).toContainText(/Contrôle technique.*Jusqu’au/s);
    // La tuile du haut reprend la première ligne ; plaquettes et pneus ne sont pas redits dans « Autres échéances ».
    await expect(page.locator('.carte-voiture-chiffres')).toContainText(/Bientôt\s*Plaquettes de frein\s*dans 23 jours/);
    await expect(page.locator('.carte', { has: page.getByRole('heading', { name: 'Autres échéances' }) })).not.toContainText(/Changer les (plaquettes|pneus)/);
    // Le début de la carte tient dans le premier écran.
    const boite = await lignes.nth(1).boundingBox();
    expect(boite!.y + boite!.height).toBeLessThan(page.viewportSize()!.height);
  });

  test('vidange : « C’est fait » en un geste, la prochaine échéance s’affiche, « Annuler » la défait', async ({ page }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await valider(feuille);
    await expect(feuille).toHaveCount(0);
    const toast = page.locator('.toast', { hasText: 'Vidange : c’est noté' });
    await expect(toast).toBeVisible();
    await expect(ligne(page, 'Vidange')).not.toHaveText(avant, { useInnerText: true });
    await toast.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Vidange')).toHaveText(avant, { useInnerText: true });
  });

  test('vidange : le rappel se règle dans Réglages, d’un toucher ou avec la valeur du carnet', async ({ page }) => {
    // Essai du 4/12 : l'intervalle sort de la feuille « Fait » ; il se règle dans Réglages.
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Réglages/ }).click();
    const resume = page.locator('summary', { hasText: /Tous les .*\skm/ });
    await expect(resume).toContainText(/Tous les 15.000\skm ou 1\san/);
    await resume.click();
    await page.getByLabel('Autre valeur (km)').fill('25000');
    await page.getByRole('button', { name: 'Appliquer' }).click();
    await expect(resume).toContainText(/Tous les 25.000\skm ou 1\san/);
    await expect(resume).toContainText('Votre réglage');
    await page.getByRole('radio', { name: /30.000 km/ }).click();
    await expect(page.getByRole('radio', { name: /30.000 km/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Accueil/ }).click();
    await expect(ligne(page, 'Vidange')).toContainText(/Vers 116.100 km/);
  });

  test('un kilométrage incohérent est refusé avec une phrase claire, sans fermer la feuille', async ({ page }) => {
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await deplier(feuille); await feuille.getByLabel('Compteur (km)').fill('1200');
    await valider(feuille);
    await expect(feuille.getByRole('alert')).toContainText('Kilométrage à vérifier');
    await expect(feuille).toBeVisible();
  });

  test('pneus : les 4 changés, la ligne passe à un simple rappel de contrôle', async ({ page }) => {
    await ligne(page, 'Pneus').click();
    const feuille = page.getByRole('dialog', { name: 'Pneus' });
    await deplier(feuille); await expect(feuille.getByRole('radio', { name: 'Les 4' })).toHaveAttribute('aria-checked', 'true');
    await valider(feuille);
    await expect(ligne(page, 'Pneus')).toContainText(/Contrôle/);
    await expect(ligne(page, 'Pneus')).not.toContainText('À changer');
  });

  test('quand rien n’est à prévoir, la carte dit le prochain rendez-vous en une phrase', async ({ page }) => {
    // Démo : plaquettes et pneus sont à changer bientôt, donc pas de phrase.
    await expect(page.locator('.essentiel-prochain')).toHaveCount(0);
    await ligne(page, 'Pneus').click();
    await valider(page.getByRole('dialog', { name: 'Pneus' }));
    await ligne(page, 'Plaquettes').click();
    const feuille = page.getByRole('dialog', { name: 'Plaquettes de frein' });
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Avant et arrière' }).click();
    await valider(feuille);
    await expect(page.locator('.essentiel-prochain')).toHaveText(/^Prochain entretien : (vidange|contrôle technique), dans .+\.$/);
    await expect(page.locator('.carte-essentiel .badge.attention, .carte-essentiel .badge.danger')).toHaveCount(0);
  });

  test('plaquettes : une mesure se saisit en millimètres', async ({ page }) => {
    await ligne(page, 'Plaquettes').click();
    const feuille = page.getByRole('dialog', { name: 'Plaquettes de frein' });
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Mesurées' }).click();
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Arrière', exact: true }).click();
    await deplier(feuille); await feuille.getByLabel(/Épaisseur/).fill('1,5');
    await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
    await feuille.getByRole('button', { name: 'Enregistrer la mesure' }).click();
    await expect(ligne(page, 'Plaquettes')).toContainText('À changer maintenant');
  });

  test('« Fait » en deux appuis (essai du 4/12) : trois délais, « Autre date », et « Annuler » défait', async ({ page }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    // Trois délais et « Autre date », rien d'autre : ni le réglage du rappel, ni le calendrier.
    await expect(feuille.locator('.essentiel-quand-vite .puce-choix')).toHaveText(['Aujourd’hui', 'Hier', 'Il y a 1 mois']);
    await expect(feuille.getByRole('button', { name: 'Autre date' })).toBeVisible();
    await expect(feuille.locator('.essentiel-rappel')).toHaveCount(0);
    await expect(feuille.getByRole('link', { name: /Me prévenir/ })).toHaveCount(0);
    await feuille.getByRole('button', { name: 'Il y a 1 mois' }).click();
    await expect(feuille).toHaveCount(0);
    const message = page.locator('.toast', { hasText: 'Vidange : c’est noté' });
    await expect(message).toBeVisible();
    await message.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(() => ligne(page, 'Vidange').innerText()).toBe(avant);
  });

  test('le compteur pré-rempli se remplace au premier chiffre tapé, sans s’y ajouter', async ({ page }) => {
    // Un relevé du jour : la fiche le reprend d'elle-même.
    await page.goto('/#/compteur');
    const compteur = page.getByRole('dialog', { name: 'Relever le compteur' });
    await compteur.getByLabel(/Kilométrage affiché/).fill('97 200');
    await compteur.getByLabel(/Kilométrage affiché/).press('Enter');
    await expect(compteur).toHaveCount(0);
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await deplier(feuille);
    const jour = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    await feuille.locator('input[type=date]').fill(jour);
    const champ = feuille.getByLabel(/Compteur/);
    await expect(champ).toHaveValue(/97.200/);
    await champ.click();
    await champ.pressSequentially('97250');
    await expect(champ).toHaveValue('97250');
  });

  test('l’échéance s’ajoute au calendrier du téléphone', async ({ page }, info) => {
    test.skip(info.project.name === 'iphone', 'Sur iPhone le fichier passe par la feuille de partage, sans téléchargement : Android seulement.');
    // Essai du 4/12 : « Me prévenir » est sur l'accueil, plus sur la feuille « Fait ».
    const [fichier] = await Promise.all([page.waitForEvent('download'), page.locator('.essentiel-prevenir').click()]);
    expect(fichier.suggestedFilename()).toMatch(/\.ics$/);
  });

  test('contrôle technique : une date limite déjà passée demande une confirmation avant d’afficher un retard', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Valable jusqu’au' }).click();
    await deplier(feuille); await feuille.locator('input[type=date]').fill('2024-06-20');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('alert')).toContainText('Cette date est déjà passée');
    // Un second toucher sur le même bouton ne déclare pas le contrôle périmé : il faut le dire par un bouton à part.
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('button', { name: 'Non, il est périmé depuis' })).toBeVisible();
    await expect(ligne(page, 'Contrôle technique')).not.toContainText('en retard');
    // Corriger la date efface le message.
    await deplier(feuille); await feuille.locator('input[type=date]').fill('2027-06-20');
    await expect(feuille.getByRole('alert')).toHaveCount(0);
    // « Oui, fait ce jour-là » bascule sur « Fait le » en gardant la date.
    await deplier(feuille); await feuille.locator('input[type=date]').fill('2026-10-15');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await feuille.getByRole('button', { name: 'Oui, fait ce jour-là' }).click();
    await deplier(feuille); await expect(feuille.getByRole('radio', { name: 'Fait le' })).toBeChecked();
    await deplier(feuille); await expect(feuille.locator('input[type=date]')).toHaveValue('2026-10-15');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(ligne(page, 'Contrôle technique')).toContainText('Jusqu’au 14 oct. 2028');
  });

  test('contrôle technique passé hier : « Fait le », « Hier », « Enregistrer », et cela s’annule', async ({ page }) => {
    const avant = await ligne(page, 'Contrôle technique').innerText();
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Fait le' }).click();
    await feuille.getByRole('button', { name: 'Hier', exact: true }).click();
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille).toHaveCount(0);
    const message = page.locator('.toast', { hasText: 'Contrôle technique : c’est noté' });
    await expect(ligne(page, 'Contrôle technique')).toContainText(/Jusqu’au .* 2028/);
    await message.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(() => ligne(page, 'Contrôle technique').innerText()).toBe(avant);
  });

  test('contrôle avec contre-visite demandée : la case, puis « Hier » ; la carte dit la contre-visite à passer', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Fait le' }).click();
    await feuille.getByLabel('Une contre-visite a été demandée').check();
    await expect(feuille).toContainText('la contre-visite est à passer dans les deux mois');
    await feuille.getByRole('button', { name: 'Hier', exact: true }).click();
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille).toHaveCount(0);
    await expect(ligne(page, 'Contrôle technique')).toContainText(/Contre-visite jusqu’au/);
  });

  test('contre-visite demandée il y a cinq mois : la question est posée, « Oui, elle est passée » donne la validité, sans contrôle à refaire', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    await deplier(feuille); await feuille.getByRole('radio', { name: 'Fait le' }).click();
    await feuille.getByLabel('Une contre-visite a été demandée').check();
    const d = new Date(); d.setMonth(d.getMonth() - 5); d.setDate(10);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-10`;
    await feuille.locator('input[type="date"]').fill(iso);
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille).toContainText('La contre-visite a-t-elle été passée depuis ?');
    await feuille.getByRole('button', { name: 'Oui, elle est passée' }).click();
    await expect(feuille).toHaveCount(0);
    await expect(ligne(page, 'Contrôle technique')).toContainText(new RegExp(`Jusqu’au 9 \\S+ ${d.getFullYear() + 2}`));
    await expect(ligne(page, 'Contrôle technique')).not.toContainText('à refaire');
  });

  test('stockage du téléphone plein : la réponse n’est pas confirmée à tort, le message dit quoi faire, et tout remarche ensuite', async ({ page, erreurs }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    // Le téléphone refuse d'écrire, comme quand son espace est plein.
    await page.evaluate(() => {
      const w = window as unknown as { __add?: IDBObjectStore['add'] };
      w.__add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function () { throw new DOMException('plein', 'QuotaExceededError'); };
    });
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog');
    // Essai du 4/12 : « Fait » en deux appuis, « Aujourd’hui » enregistre d'un toucher.
    await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
    await expect(feuille.getByRole('alert')).toContainText('l’espace de stockage est plein');
    await expect(page.locator('.toast', { hasText: 'c’est noté' })).toHaveCount(0);
    // L'échec est journalisé dans la console, et rien d'autre : c'est attendu ici.
    expect(erreurs.filter((e) => !/QuotaExceededError|507|Insufficient Storage/.test(e))).toEqual([]);
    erreurs.length = 0;
    // De la place est revenue : la même réponse passe, sans doublon ni donnée fantôme.
    await page.evaluate(() => { const w = window as unknown as { __add: IDBObjectStore['add'] }; IDBObjectStore.prototype.add = w.__add; });
    await page.keyboard.press('Escape');
    await expect(feuille).toHaveCount(0);
    await expect.poll(() => ligne(page, 'Vidange').innerText()).toBe(avant);
    await ligne(page, 'Vidange').click();
    await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
    await expect(page.locator('.toast', { hasText: 'Vidange : c’est noté' })).toBeVisible();
    await expect(ligne(page, 'Vidange')).toContainText(/dans 12 mois|dans 1 an|dans environ 15.\d00 km/);
  });

  test('« Me prévenir » dit ce qui vient de se passer et ce que le fichier contient', async ({ page }, info) => {
    test.skip(info.project.name === 'iphone', 'Sur iPhone le fichier passe par la feuille de partage, sans téléchargement : Android seulement.');
    const [fichier] = await Promise.all([page.waitForEvent('download'), page.locator('.essentiel-prevenir').click()]);
    expect(fichier.suggestedFilename()).toMatch(/\.ics$/);
    const message = page.locator('.toast', { hasText: 'Fichier de rappels téléchargé' });
    await expect(message).toContainText('Dans vos téléchargements');
    await expect(message).toContainText('contrôle technique');
  });

  test('la carte « Notes » du cockpit comprend un entretien comme partout ailleurs, et garde le reste en pense-bête', async ({ page }) => {
    const notes = page.locator('.carte-notes');
    await notes.getByRole('button', { name: /Ajouter un rappel/ }).click();
    await notes.getByLabel('Votre note').fill('vidange faite hier');
    await notes.getByLabel('Votre note').press('Enter');
    await expect(page.locator('.toast', { hasText: /Vidange : c’est noté/ })).toBeVisible();
    await expect(ligne(page, 'Vidange')).toContainText(/dans 12 mois|dans 1 an|dans environ 15.\d00 km/);
    await notes.getByRole('button', { name: /Ajouter un rappel/ }).click();
    await notes.getByLabel('Votre note').fill('racheter du lave-glace');
    await notes.getByLabel('Votre note').press('Enter');
    await expect(page.locator('.toast', { hasText: 'Rappel ajouté' })).toBeVisible();
    await expect(notes).toContainText('racheter du lave-glace');
  });

  test('« vidange tous les 20 000 km » écrit dans les notes règle le rappel, sans encombrer les notes', async ({ page }) => {
    const notes = page.locator('.carte-notes');
    await notes.getByRole('button', { name: /Ajouter un rappel/ }).click();
    await notes.getByLabel('Votre note').fill('vidange tous les 20 000 km');
    await notes.getByLabel('Votre note').press('Enter');
    await expect(page.locator('.toast', { hasText: /Rappel de vidange : tous les 20.000 km/ })).toBeVisible();
    await expect(notes).not.toContainText('tous les 20 000 km');
    // Essai du 4/12 : le rythme du rappel se lit dans Réglages.
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Réglages/ }).click();
    await expect(page.locator('summary', { hasText: /Tous les 20.000\skm/ })).toBeVisible();
  });

  test('le cockpit ne répète pas ce que la carte dit déjà', async ({ page }) => {
    const cockpit = page.locator('#contenu-principal');
    // Les échéances du contrôle technique et de la vidange ne figurent que dans « L'essentiel ».
    const autres = cockpit.locator('.carte', { hasText: 'Autres échéances' });
    await expect(autres).toBeVisible();
    await expect(autres).not.toContainText(/contrôle technique|Vidange/i);
    // Les contraventions ne sont plus suivies : ni carte, ni échéance, ni action.
    await expect(cockpit.getByRole('heading', { name: 'Contraventions' })).toHaveCount(0);
    await expect(autres).not.toContainText(/Amende/);
    // « Derniers ajouts » attend replié.
    await expect(cockpit.locator('.action-principale, .action-secondaire').filter({ hasText: /contravention|amende/i })).toHaveCount(0);
    if (page.viewportSize()!.width < 700) await expect(cockpit.locator('details.derniers-ajouts')).not.toHaveAttribute('open', '');
    await expect(autres).toContainText(/assurance/i);
    // Les rappels « pneus à faire vérifier » et « plaquettes » ne sont pas redits en cartes d'action.
    await expect(cockpit.locator('.action-principale, .action-secondaire').filter({ hasText: /Pneus? .*à faire vérifier|Plaquettes/ })).toHaveCount(0);
  });

  test('« Je ne sais pas » est une réponse : la ligne ne réclame plus, rien n’est inventé, et cela s’annule', async ({ page }) => {
    // La citadine électrique de la démo n'a aucun historique de pneus.
    const voiture = page.getByLabel('Véhicule');
    await voiture.selectOption({ label: await voiture.locator('option', { hasText: 'GK-552-ZE' }).innerText() });
    await expect(ligne(page, 'Pneus')).toContainText('À renseigner');
    await ligne(page, 'Pneus').click();
    await page.getByRole('dialog', { name: 'Pneus' }).getByRole('button', { name: 'Je ne sais pas' }).click();
    // Essai du 4/12 : une date de vérification par défaut, dite comme telle ; aucun kilométrage inventé.
    await expect(ligne(page, 'Pneus')).toContainText(/Faire vérifier vers le .*Date par défaut.*dans 14 jours/s);
    await expect(ligne(page, 'Pneus')).not.toContainText(/ km/);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Pneus')).toContainText('À renseigner');
  });

  test('première utilisation : les questions sans réponse s’enchaînent, on peut passer ou arrêter', async ({ page }) => {
    // En démo tout est renseigné : pas de bouton.
    await expect(page.getByRole('button', { name: /Répondre aux \d questions/ })).toHaveCount(0);
    const contenu = readFileSync(texte('carte-grise.txt'), 'utf8');
    await page.evaluate((t) => {
      const dt = new DataTransfer();
      dt.items.add(new File([t], 'carte-grise.txt', { type: 'text/plain' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, contenu);
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT', { timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: /Fermer|Terminé|Plus tard/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    await page.getByRole('button', { name: /Confirmer l.identité/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Confirmer|Oui|C.est bien/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    await expect(page.locator('.essentiel-ligne.inconnu').first()).toBeVisible();
    const inconnues = await page.locator('.essentiel-ligne.inconnu').count();
    expect(inconnues).toBeGreaterThanOrEqual(3);
    await page.getByRole('button', { name: `Répondre aux ${inconnues} questions` }).click();
    // Les questions arrivent dans l'ordre de la carte ; on répond à la première, on passe la suivante, « Je ne sais pas » aux autres.
    const noms = await page.locator('.essentiel-ligne.inconnu .essentiel-nom').allInnerTexts();
    const feuille = (i: number) => page.getByRole('dialog', { name: noms[i]! });
    await expect(feuille(0)).toContainText(`Question 1 sur ${inconnues}`);
    await valider(feuille(0)).catch(() => undefined);
    if (noms[0] !== 'Vidange') throw new Error(`première question inattendue : ${noms[0]}`);
    await expect(feuille(1)).toBeVisible();
    await expect(feuille(1)).toContainText(`Question 2 sur ${inconnues}`);
    // « Annuler » sur la réponse : retour à la question, la suivante attend son tour.
    await page.locator('.toast', { hasText: 'Vidange : c’est noté' }).getByRole('button', { name: 'Annuler' }).click();
    await expect(feuille(0)).toContainText(`Question 1 sur ${inconnues}`);
    await valider(feuille(0)).catch(() => undefined);
    await expect(feuille(1)).toContainText(`Question 2 sur ${inconnues}`);
    await feuille(1).getByRole('button', { name: /^Passer/ }).click();
    for (let i = 2; i < noms.length; i++) {
      await expect(feuille(i)).toBeVisible();
      await feuille(i).getByRole('button', { name: 'Je ne sais pas' }).click();
    }
    // Fin de la série : la feuille se ferme, la question passée attend toujours, les autres ne réclament plus.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.essentiel-ligne.inconnu')).toHaveCount(1);
    await expect(page.locator('.essentiel-ligne.inconnu .essentiel-nom')).toHaveText(noms[1]!);
    await expect(page.getByRole('button', { name: /Répondre aux \d questions/ })).toHaveCount(0);
  });

  test('écrire « vidange faite hier » dans une note met le rappel à jour, et s’annule', async ({ page }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    await page.getByRole('navigation').getByRole('button', { name: 'Scanner' }).click();
    await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Écrire une note/ }).click();
    const note = page.getByRole('dialog', { name: 'Écrire une note' });
    await note.getByRole('button', { name: 'vidange faite hier' }).click();
    await expect(note.getByRole('textbox')).toHaveValue('vidange faite hier');
    await note.getByRole('textbox').press('Enter');
    const toast = page.locator('.toast', { hasText: 'Vidange : c’est noté' });
    await expect(toast).toBeVisible();
    await expect(ligne(page, 'Vidange')).not.toHaveText(avant, { useInnerText: true });
    await toast.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Vidange')).toHaveText(avant, { useInnerText: true });
  });

  const ecrire = async (page: import('@playwright/test').Page, phrase: string) => {
    await page.getByRole('navigation').getByRole('button', { name: 'Scanner' }).click();
    await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Écrire une note/ }).click();
    const note = page.getByRole('dialog', { name: 'Écrire une note' });
    await note.getByRole('textbox').fill(phrase);
    await note.getByRole('textbox').press('Enter');
  };

  test('note à peu près datée : rien n’est supposé, un « Oui » met le rappel à jour, et cela s’annule', async ({ page }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    await ecrire(page, 'vidange faite la semaine dernière');
    const question = page.locator('.toast', { hasText: /Mettre à jour vos rappels : vidange faite vers le \d{2}\/\d{2}\/\d{4} \?/ });
    await expect(question).toBeVisible();
    await expect(ligne(page, 'Vidange')).toHaveText(avant, { useInnerText: true });
    await question.getByRole('button', { name: 'Oui' }).click();
    const fait = page.locator('.toast', { hasText: 'Rappels mis à jour' });
    await expect(fait).toBeVisible();
    await expect(ligne(page, 'Vidange')).not.toHaveText(avant, { useInnerText: true });
    await fait.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Vidange')).toHaveText(avant, { useInnerText: true });
  });

  test('deux informations dans une note : les deux rappels changent, un seul « Annuler » défait les deux', async ({ page }) => {
    const vidange = await ligne(page, 'Vidange').innerText();
    const plaquettes = await ligne(page, 'Plaquettes').innerText();
    await ecrire(page, 'vidange faite et plaquettes changées hier');
    const toast = page.locator('.toast', { hasText: /Vidange : c’est noté.*Plaquettes de frein : c’est noté/s });
    await expect(toast).toBeVisible();
    await expect(ligne(page, 'Vidange')).not.toHaveText(vidange, { useInnerText: true });
    await expect(ligne(page, 'Plaquettes')).not.toHaveText(plaquettes, { useInnerText: true });
    await toast.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Vidange')).toHaveText(vidange, { useInnerText: true });
    await expect(ligne(page, 'Plaquettes')).toHaveText(plaquettes, { useInnerText: true });
  });

  test('compteur : un toucher sur la tuile, un champ, et les rappels en kilomètres se recalent', async ({ page }) => {
    const tuile = page.getByRole('button', { name: /^Compteur.*mettre à jour$/ });
    await expect(tuile).toContainText(/96.044/);
    await tuile.click();
    const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
    await expect(feuille).toContainText(/Dernier relevé : 96.044 km/);
    // Un chiffre qui contredit les relevés est refusé sur place, rien n'est gardé.
    await feuille.getByLabel(/Kilométrage affiché/).fill('50000');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('alert')).toContainText(/incohérent|vérif/i);
    // Les dixièmes du compteur ne deviennent pas un chiffre de plus.
    await feuille.getByLabel(/Kilométrage affiché/).fill('97 500,4');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille).toHaveCount(0);
    await expect(tuile).toContainText(/97.500/);
    await expect(ligne(page, 'Vidange')).toContainText(/dans 3.600 km/);
    await page.locator('.toast', { hasText: 'Compteur mis à jour' }).getByRole('button', { name: 'Annuler' }).click();
    await expect(tuile).toContainText(/96.044/);
    // Gros rouleur : à quelques centaines de kilomètres de la vidange, la tuile du haut le dit avant la prochaine date.
    await tuile.click();
    await feuille.getByLabel(/Kilométrage affiché/).fill('100 500');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille).toHaveCount(0);
    await expect(page.locator('.carte-voiture-chiffres')).toContainText(/Bientôt\s*Vidange\s*dans 6\d0 km/);
  });

  test('installation : proposée après le premier bénéfice sur une voiture à soi, refusable d’un geste, jamais reproposée', async ({ page }) => {
    const annoncer = () => page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt?: unknown; userChoice?: unknown };
      e.prompt = async () => undefined; e.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(e);
    });
    const invite = page.getByRole('complementary', { name: /écran d’accueil/ });
    // En démonstration seule : rien, même si le navigateur sait installer.
    await annoncer();
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    await expect(invite).toHaveCount(0);
    // Une vraie carte grise, pendant la démo.
    const contenu = readFileSync(texte('carte-grise.txt'), 'utf8');
    await page.evaluate((t) => {
      const dt = new DataTransfer();
      dt.items.add(new File([t], 'carte-grise.txt', { type: 'text/plain' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, contenu);
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT', { timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: /Fermer|Terminé|Plus tard/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    await page.getByRole('button', { name: /Confirmer l.identité/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Confirmer|Oui|C.est bien/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    // Voiture à soi, mais encore aucune réponse : on ne demande rien.
    await expect(page.locator('.essentiel-ligne').first()).toBeVisible();
    await expect(invite).toHaveCount(0);
    // Première réponse obtenue (la vidange est datée) : l'invitation apparaît, discrète.
    await ligne(page, 'Vidange').click();
    await valider(page.getByRole('dialog', { name: 'Vidange' }));
    await expect(invite).toBeVisible();
    // Android : le bouton du navigateur. iPhone : Safari n'en a pas, on dit seulement où toucher.
    await expect(invite.getByRole('button', { name: /^(Installer|Comment faire)$/ })).toBeVisible();
    const commentFaire = invite.getByRole('button', { name: 'Comment faire' });
    if (await commentFaire.count()) {
      await commentFaire.click();
      await expect(invite).toContainText('Sur l’écran d’accueil');
    }
    // Même sur le plus petit écran, la ligne tient dans la largeur.
    await page.setViewportSize({ width: 320, height: 568 });
    const boite = (await invite.boundingBox())!;
    expect(boite.x).toBeGreaterThanOrEqual(0);
    expect(boite.x + boite.width).toBeLessThanOrEqual(320);
    if (process.env.CAPTURE) await invite.screenshot({ path: process.env.CAPTURE });
    await invite.getByRole('button', { name: /Non merci/ }).click();
    await expect(invite).toHaveCount(0);
    // Refus définitif : ni après rechargement, ni si le navigateur l'annonce de nouveau.
    await page.reload();
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    await annoncer();
    await expect(invite).toHaveCount(0);
  });

  test('contrôle technique inconnu : une seule question, la date limite du timbre, et l’échéance s’affiche telle quelle', async ({ page }) => {
    // Une vraie carte grise de 2017 : le premier contrôle est passé, aucun procès-verbal n'est connu.
    const contenu = readFileSync(texte('carte-grise.txt'), 'utf8');
    await page.evaluate((t) => {
      const dt = new DataTransfer();
      dt.items.add(new File([t], 'carte-grise.txt', { type: 'text/plain' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, contenu);
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT', { timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: /Fermer|Terminé|Plus tard/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    await page.getByRole('button', { name: /Confirmer l.identité/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Confirmer|Oui|C.est bien/ }).first().click({ timeout: 2_000 }).catch(() => undefined);
    await expect(ligne(page, 'Contrôle technique')).toContainText('À renseigner');
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog', { name: 'Contrôle technique' });
    await expect(feuille.getByRole('heading', { name: 'Jusqu’à quand est-il valable ?' })).toBeVisible();
    await deplier(feuille); await expect(feuille.getByRole('radio', { name: 'Valable jusqu’au' })).toHaveAttribute('aria-checked', 'true');
    await expect(feuille).toContainText('vignette du pare-brise');
    // Une date dans huit mois, quelle que soit la date du jour.
    const d = new Date(); d.setMonth(d.getMonth() + 8); d.setDate(14);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-14`;
    await feuille.getByLabel('Date exacte').fill(iso);
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(ligne(page, 'Contrôle technique')).toContainText(new RegExp(`Jusqu’au 14 \\S+ ${d.getFullYear()}`));
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(ligne(page, 'Contrôle technique')).toContainText('À renseigner');
    // « Annuler » rouvre la question. Comme sur la vignette : l'année puis le mois, deux touchers, sans calendrier.
    await expect(feuille.getByRole('heading', { name: 'Jusqu’à quand est-il valable ?' })).toBeVisible();
    await feuille.getByRole('group', { name: 'Année' }).getByRole('button', { name: String(d.getFullYear()) }).click();
    await feuille.getByRole('group', { name: 'Mois' }).getByRole('button').nth(d.getMonth()).click();
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(ligne(page, 'Contrôle technique')).toContainText(new RegExp(`En \\S+ ${d.getFullYear()}`));
  });

  test('contrôle technique : photographier le procès-verbal ouvre l’appareil photo', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Photographier le procès-verbal' }).click()]);
    expect(await selecteur.element().getAttribute('capture')).toBe('environment');
    await selecteur.setFiles([]);
  });
});
