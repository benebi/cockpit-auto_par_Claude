import { readFileSync } from 'node:fs';
import { test, expect, entrerDemo, texte, valider } from './outils.js';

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
    await expect(lignes.nth(0)).toContainText(/Vidange.*Vers .* km/s); // la démo suit la date du jour : pas de mois en dur
    await expect(lignes.nth(1)).toContainText(/Contrôle technique.*Jusqu’au/s);
    await expect(lignes.nth(2)).toContainText(/Plaquettes de frein.*À changer/s);
    await expect(lignes.nth(3)).toContainText(/Pneus.*À changer bientôt/s);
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

  test('vidange : le rappel se règle d’un toucher, comme dans le carnet', async ({ page }) => {
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    // Le réglage en cours se lit sans rien ouvrir.
    await expect(feuille.locator('.essentiel-rappel summary')).toContainText(/Rappel : tous les 15.000 km ou 1 an/);
    await feuille.locator('.essentiel-rappel summary').click();
    // Une valeur libre, celle du carnet d'entretien.
    await feuille.getByLabel('Autre valeur (km)').fill('25000');
    await feuille.getByRole('button', { name: 'Appliquer' }).click();
    await expect(feuille.locator('.essentiel-rappel summary')).toContainText(/Rappel : tous les 25.000 km ou 1 an/);
    await expect(feuille.locator('.essentiel-rappel summary')).toContainText('Votre réglage');
    await expect(feuille.locator('.essentiel-resume')).toContainText(/Vers 111.100 km/);
    // Ou une valeur courante, d'un toucher.
    await feuille.getByRole('radio', { name: /30.000 km/ }).click();
    await expect(feuille.getByRole('radio', { name: /30.000 km/ })).toHaveAttribute('aria-checked', 'true');
    await expect(feuille.locator('.essentiel-resume')).toContainText(/Vers 116.100 km/);
    await feuille.getByRole('button', { name: 'Fermer' }).click();
    await expect(ligne(page, 'Vidange')).toContainText(/Vers 116.100 km/);
  });

  test('un kilométrage incohérent est refusé avec une phrase claire, sans fermer la feuille', async ({ page }) => {
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await feuille.getByLabel('Compteur (km)').fill('1200');
    await valider(feuille);
    await expect(feuille.getByRole('alert')).toContainText('Kilométrage à vérifier');
    await expect(feuille).toBeVisible();
  });

  test('pneus : les 4 changés, la ligne passe à un simple rappel de contrôle', async ({ page }) => {
    await ligne(page, 'Pneus').click();
    const feuille = page.getByRole('dialog', { name: 'Pneus' });
    await expect(feuille.getByRole('radio', { name: 'Les 4' })).toHaveAttribute('aria-checked', 'true');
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
    await feuille.getByRole('radio', { name: 'Avant et arrière' }).click();
    await valider(feuille);
    await expect(page.locator('.essentiel-prochain')).toHaveText(/^Prochain entretien : (vidange|contrôle technique), dans .+\.$/);
    await expect(page.locator('.carte-essentiel .badge.attention, .carte-essentiel .badge.danger')).toHaveCount(0);
  });

  test('plaquettes : une mesure se saisit en millimètres', async ({ page }) => {
    await ligne(page, 'Plaquettes').click();
    const feuille = page.getByRole('dialog', { name: 'Plaquettes de frein' });
    await feuille.getByRole('radio', { name: 'Mesurées' }).click();
    await feuille.getByRole('radio', { name: 'Arrière', exact: true }).click();
    await feuille.getByLabel(/Épaisseur/).fill('1,5');
    await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
    await feuille.getByRole('button', { name: 'Enregistrer la mesure' }).click();
    await expect(ligne(page, 'Plaquettes')).toContainText('À changer maintenant');
  });

  test('ligne déjà renseignée : une puce touchée choisit la date sans rien réécrire, « Enregistrer » confirme, « Annuler » défait', async ({ page }) => {
    const avant = await ligne(page, 'Vidange').innerText();
    await ligne(page, 'Vidange').click();
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    // Rien n'est choisi d'avance : ouvrir la ligne pour la lire puis toucher le bouton principal n'enregistre rien.
    await expect(feuille.locator('input[type=date]')).toHaveValue('');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille).toBeVisible();
    // Un toucher égaré sur une puce ne change pas une échéance déjà connue.
    await feuille.getByRole('button', { name: 'Il y a 6 mois' }).click();
    await expect(feuille).toBeVisible();
    await expect(feuille.getByRole('button', { name: 'Il y a 6 mois' })).toHaveAttribute('aria-pressed', 'true');
    expect(await ligne(page, 'Vidange').innerText()).toBe(avant);
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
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
    await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
    const champ = feuille.getByLabel(/Compteur/);
    await expect(champ).toHaveValue(/97.200/);
    await champ.click();
    await champ.pressSequentially('97250');
    await expect(champ).toHaveValue('97250');
  });

  test('l’échéance s’ajoute au calendrier du téléphone', async ({ page }, info) => {
    test.skip(info.project.name === 'iphone', 'Sur iPhone le fichier passe par la feuille de partage, sans téléchargement : Android seulement.');
    await ligne(page, 'Contrôle technique').click();
    const [fichier] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('link', { name: 'Me prévenir dans mon calendrier' }).click()]);
    expect(fichier.suggestedFilename()).toMatch(/\.ics$/);
  });

  test('application installée : « Me prévenir » parle de notifications, sur la carte comme sur la feuille', async ({ page }) => {
    await page.evaluate(() => { (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' }; });
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    // Le lien reste : l'application installée l'intercepte pour programmer les notifications.
    await expect(feuille.getByRole('link', { name: 'Me prévenir sur ce téléphone' })).toBeVisible();
    await expect(feuille.getByRole('link', { name: /dans mon calendrier/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.carte-essentiel').getByRole('link', { name: /Me prévenir.*notification sur ce téléphone/ })).toBeVisible();
  });

  test('contrôle technique : une date limite déjà passée demande une confirmation avant d’afficher un retard', async ({ page }) => {
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    await feuille.getByRole('radio', { name: 'Valable jusqu’au' }).click();
    await feuille.locator('input[type=date]').fill('2024-06-20');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('alert')).toContainText('Cette date est déjà passée');
    // Un second toucher sur le même bouton ne déclare pas le contrôle périmé : il faut le dire par un bouton à part.
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(feuille.getByRole('button', { name: 'Non, il est périmé depuis' })).toBeVisible();
    await expect(ligne(page, 'Contrôle technique')).not.toContainText('en retard');
    // Corriger la date efface le message.
    await feuille.locator('input[type=date]').fill('2027-06-20');
    await expect(feuille.getByRole('alert')).toHaveCount(0);
    // « Oui, fait ce jour-là » bascule sur « Fait le » en gardant la date.
    await feuille.locator('input[type=date]').fill('2026-10-15');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await feuille.getByRole('button', { name: 'Oui, fait ce jour-là' }).click();
    await expect(feuille.getByRole('radio', { name: 'Fait le' })).toBeChecked();
    await expect(feuille.locator('input[type=date]')).toHaveValue('2026-10-15');
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(ligne(page, 'Contrôle technique')).toContainText('Jusqu’au 14 oct. 2028');
  });

  test('contrôle technique passé hier : « Fait le », « Hier », « Enregistrer », et cela s’annule', async ({ page }) => {
    const avant = await ligne(page, 'Contrôle technique').innerText();
    await ligne(page, 'Contrôle technique').click();
    const feuille = page.getByRole('dialog');
    await feuille.getByRole('radio', { name: 'Fait le' }).click();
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
    await feuille.getByRole('radio', { name: 'Fait le' }).click();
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
    await feuille.getByRole('radio', { name: 'Fait le' }).click();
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
    await feuille.getByRole('button', { name: 'Aujourd’hui' }).click();
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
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
    await feuille.getByRole('button', { name: 'Enregistrer' }).click();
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
    await notes.getByRole('button', { name: /Ajouter une note/ }).click();
    await notes.getByLabel('Votre note').fill('vidange faite hier');
    await notes.getByLabel('Votre note').press('Enter');
    await expect(page.locator('.toast', { hasText: /Vidange : c’est noté/ })).toBeVisible();
    await expect(ligne(page, 'Vidange')).toContainText(/dans 12 mois|dans 1 an|dans environ 15.\d00 km/);
    await notes.getByRole('button', { name: /Ajouter une note/ }).click();
    await notes.getByLabel('Votre note').fill('racheter du lave-glace');
    await notes.getByLabel('Votre note').press('Enter');
    await expect(page.locator('.toast', { hasText: 'Note ajoutée' })).toBeVisible();
    await expect(notes).toContainText('racheter du lave-glace');
  });

  test('« vidange tous les 20 000 km » écrit dans les notes règle le rappel, sans encombrer les notes', async ({ page }) => {
    const notes = page.locator('.carte-notes');
    await notes.getByRole('button', { name: /Ajouter une note/ }).click();
    await notes.getByLabel('Votre note').fill('vidange tous les 20 000 km');
    await notes.getByLabel('Votre note').press('Enter');
    await expect(page.locator('.toast', { hasText: /Rappel de vidange : tous les 20.000 km/ })).toBeVisible();
    await expect(notes).not.toContainText('tous les 20 000 km');
    await ligne(page, 'Vidange').click();
    await expect(page.getByRole('dialog')).toContainText(/Rappel : tous les 20.000 km/);
  });

  test('le cockpit ne répète pas ce que la carte dit déjà', async ({ page }) => {
    const cockpit = page.locator('#contenu-principal');
    // Les échéances du contrôle technique et de la vidange ne figurent que dans « L'essentiel ».
    const autres = cockpit.locator('.carte', { hasText: 'Autres échéances' });
    await expect(autres).toBeVisible();
    await expect(autres).not.toContainText(/contrôle technique|Vidange/i);
    // Les montants de l'amende et leurs dates limites sont dans la carte « Contraventions », pas une seconde fois ici.
    await expect(cockpit.getByRole('heading', { name: 'Contraventions' })).toBeVisible();
    await expect(autres).not.toContainText(/Amende/);
    // L'amende n'a pas non plus de carte d'action en double, et « Derniers ajouts » attend replié.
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
    await expect(ligne(page, 'Pneus')).toContainText('À faire contrôler');
    await expect(ligne(page, 'Pneus')).not.toContainText(/\d{4}| km/); // aucune date, aucun kilométrage inventé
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
    await expect(feuille.getByRole('radio', { name: 'Valable jusqu’au' })).toHaveAttribute('aria-checked', 'true');
    await expect(feuille).toContainText('vignette du pare-brise');
    // Une date dans huit mois, quelle que soit la date du jour.
    const d = new Date(); d.setMonth(d.getMonth() + 8); d.setDate(14);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-14`;
    await feuille.getByLabel('Ou la date exacte').fill(iso);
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
