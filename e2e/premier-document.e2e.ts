import path from 'node:path';
import { test, expect, ouvrir, choisirFichier, contenuBase, photo, texte, selecteurOuChoix, valider, deplier } from './outils.js';
import type { Page } from '@playwright/test';

/** Donne un fichier à la tuile « Charger un document », qu'elle ouvre le sélecteur directement ou via un choix. */
async function chargerDepuisAccueil(page: Page, fichier: string | string[]) {
  const tuile = page.getByRole('button', { name: /Charger un document/ });
  const selecteur = await selecteurOuChoix(page, tuile);
  if (selecteur) return selecteur.setFiles(fichier);
  const choix = page.getByRole('dialog');
  const bouton = /\.(jpe?g|png|webp)$/i.test(String(fichier)) ? choix.getByRole('button', { name: /galerie|photo/i }) : choix.getByRole('button', { name: /PDF|fichier/i });
  await choisirFichier(page, bouton.first(), fichier);
}

const dialogue = (page: Page) => page.getByRole('dialog');

test.describe('Premier document, de l’accueil au cockpit', () => {
  test('carte grise → véhicule proposé → créé → autre document → accueil', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await expect(dialogue(page).getByRole('heading', { name: /C’est bien votre voiture/ })).toBeVisible({ timeout: 60_000 });
    await expect(dialogue(page).getByLabel('Plaque d’immatriculation')).toHaveValue('GH-482-KT');
    await expect(dialogue(page)).toContainText('RENAULT');
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click();
    await expect(dialogue(page).getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();

    // « Ajouter un autre document » doit proposer de nouveau la prise de photo ou le choix d'un fichier.
    await dialogue(page).getByRole('button', { name: /Ajouter un autre document/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Scanner' });
    await expect(feuille).toBeVisible();
    await choisirFichier(page, feuille.getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
    await expect(dialogue(page)).toContainText(/Facture/, { timeout: 60_000 });
    // Fin de scan : une seule phrase à confirmer, faite de ce qui a été lu, avec « Corriger » facultatif.
    await expect(dialogue(page).getByRole('heading', { name: /Vidange.*20\/03\/2026.*88 120 km/ })).toBeVisible();
    await expect(dialogue(page).getByRole('button', { name: 'Corriger' })).toBeVisible();
    await dialogue(page).getByRole('button', { name: 'Oui, c’est ça' }).click();
    await expect(dialogue(page)).toHaveCount(0);

    // Accueil du véhicule : le véhicule créé est choisi et l'appli ne revient pas à l'écran vide.
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
  });

  test('« Régler mes rappels » après la création enchaîne les questions de l’essentiel jusqu’au premier rappel', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
    await expect(dialogue(page).getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
    await dialogue(page).getByRole('button', { name: 'Régler mes rappels' }).click();
    // La première question s'ouvre toute seule, sur le cockpit du véhicule créé.
    const vidange = page.getByRole('dialog', { name: 'Vidange' });
    await expect(vidange).toBeVisible();
    await vidange.getByRole('button', { name: 'Il y a 6 mois' }).click();
    // La question suivante arrive ; on arrête là : le premier rappel est déjà affiché.
    const ct = page.getByRole('dialog', { name: 'Contrôle technique' });
    await expect(ct).toBeVisible();
    await ct.getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/dans environ \d+ mois/);
    // Revenir sur le cockpit ne rouvre rien.
    await page.reload();
    await expect(page.locator('.essentiel-ligne').first()).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('contrôle technique dépassé : la tuile du haut le dit, la ligne tient en peu de mots, le rappel reste proposé', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, [texte('carte-grise.txt'), texte('pv-ct-2025.txt')]);
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: /Aller à l’accueil/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Oui, c’est ça|Terminé|Fermer/ }).first().click({ timeout: 3_000 }).catch(() => undefined);
    const ct = page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' });
    await expect(ct).toContainText(/À refaire maintenant|Contrôle complet à refaire/);
    await expect(ct).toContainText(/en retard de/);
    // La tuile ne rassure pas à tort avec une date à venir.
    await expect(page.locator('.carte-voiture-chiffres')).toContainText(/En retard\s*Contrôle technique/);
    // En retard, le rappel reste proposé : le calendrier le place dès demain matin, « en retard ».
    await expect(page.locator('.essentiel-prevenir')).toHaveCount(1);
  });

  test('« Aller à l’accueil » après la création mène au cockpit du véhicule', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: /Aller à l’accueil/ }).click();
    await expect(dialogue(page)).toHaveCount(0);
    await expect(page).toHaveURL(/#\/cockpit/);
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
  });

  test('photo d’un contrôle technique en premier : la voiture est montrée avant d’être créée, rien derrière la question', async ({ page }) => {
    test.setTimeout(240_000);
    await ouvrir(page);
    await chargerDepuisAccueil(page, photo('controle-technique--net.jpg'));
    const d = dialogue(page);
    await expect(d.getByRole('heading', { name: /C’est bien votre voiture/ })).toBeVisible({ timeout: 200_000 });
    await expect(d).toContainText('PEUGEOT');
    await expect(d).toContainText('Date lue sur le procès-verbal.');
    await expect(d).toContainText('Rien n’est encore enregistré.');
    // Le voile cache la voiture proposée : pas de « (à confirmer) » visible derrière la question.
    const voile = await page.locator('.voile-plein').evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(voile).not.toMatch(/rgba\(.*, 0\.\d+\)$/);
    await d.getByRole('button', { name: 'Oui, enregistrer' }).click();
    await expect(d.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
  });

  test('lecture ratée : « Retirer ce document » ne laisse rien derrière lui', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: /Ne rien enregistrer/ }).click({ timeout: 60_000 });
    await expect(dialogue(page)).toHaveCount(0);
    // Retour à l'accueil vide, sans véhicule fantôme ni document en attente.
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
    await expect(page.getByText(/en attente/)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
    const base = await contenuBase(page);
    expect(base.originaux, 'aucun original gardé').toEqual([]);
  });

  // Bug signalé par Ben : « Annuler » après un document mal lu semblait ne rien faire.
  test('« Annuler ce document » depuis « Voir ce qui a été lu » referme la fenêtre « C’est prêt » et retire le véhicule', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
    await page.getByRole('button', { name: /Voir ce qui a été lu/ }).click();
    // Libellé explicite depuis la revue accessibilité : « Retirer ce que ce document a ajouté », confirmé en deux temps.
    await page.getByRole('button', { name: /Annuler ce document|Retirer ce que ce document a ajouté/ }).click();
    // Le retrait se confirme en deux temps. On attend le bouton de confirmation au lieu de tenter un clic bref :
    // sur un moteur lent (WebKit en CI), le clic abandonné laissait la fenêtre « C’est prêt » ouverte.
    await page.getByRole('button', { name: /^Oui, retirer ces informations/ }).click();
    await expect(page.getByRole('heading', { name: 'C’est prêt !' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toHaveCount(0);
  });

  test('« Annuler » ou « Retirer » dans les derniers ajouts, sur le seul document ne laisse pas de véhicule vide', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: /Aller à l’accueil/ }).click();
    // « Dernières informations ajoutées » / « Annuler » sont devenus « Derniers ajouts » / « Retirer ce qu'a apporté… ».
    const carte = page.locator('.carte', { hasText: /Dernières informations ajoutées|Derniers ajouts/ });
    // Sur téléphone la carte est repliée : un toucher l'ouvre.
    if (!(await carte.getByRole('button', { name: /^Annuler|^Retirer/ }).first().isVisible())) await carte.locator('summary').click();
    await carte.getByRole('button', { name: /^Annuler|^Retirer/ }).first().click();
    await page.getByRole('button', { name: /^(Oui|Confirmer|Annuler le document)/ }).click({ timeout: 1_500 }).catch(() => undefined);
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
  });

  test('« Retirer tout cet import » sur plusieurs documents ramène à l’accueil vide', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, [texte('carte-grise.txt'), texte('facture-vidange.txt'), texte('pv-ct-2025.txt')]);
    const d = dialogue(page);
    await d.getByRole('button', { name: /Détail des 3 documents/ }).click({ timeout: 60_000 });
    await d.getByRole('button', { name: 'Retirer tout cet import' }).click();
    await expect(dialogue(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
    expect((await contenuBase(page)).originaux).toEqual([]);
  });

  test('double toucher sur « Retirer » : pas de message d’erreur', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    const b = dialogue(page).getByRole('button', { name: /Ne rien enregistrer/ });
    await b.waitFor({ timeout: 60_000 });
    await b.evaluate((e: HTMLElement) => { e.click(); e.click(); });
    await expect(page.getByText('Retrait impossible')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /sans la paperasse/ })).toBeVisible();
  });

  test('document illisible : l’utilisateur peut toujours annuler ou retirer', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('autre-document.txt'));
    const d = dialogue(page);
    await expect(d).toBeVisible();
    // Quelle que soit la suite proposée, il existe une sortie qui ne garde rien.
    const sortie = d.getByRole('button', { name: /Retirer|Annuler/ }).first();
    await expect(sortie).toBeVisible({ timeout: 60_000 });
    await sortie.click();
    await page.getByRole('button', { name: /Terminé/ }).click({ timeout: 2_000 }).catch(() => undefined);
    await expect(dialogue(page)).toHaveCount(0);
    await page.reload();
    const base = await contenuBase(page);
    expect(base.originaux, 'aucun original gardé').toEqual([]);
  });
});

test.describe('Photos réelles de documents (lecture optique dans le navigateur)', () => {
  test.slow();
  test('photo floue de carte grise : la plaque est proposée et corrigeable', async ({ page }) => {
    await ouvrir(page);
    await chargerDepuisAccueil(page, photo('carte-grise--flou.jpg'));
    const d = dialogue(page);
    await expect(d.getByRole('heading', { name: /C’est bien votre voiture|Ajoutons votre voiture/ })).toBeVisible({ timeout: 120_000 });
    const plaque = d.getByLabel('Plaque d’immatriculation');
    await plaque.fill('AB-123-CD');
    await d.getByRole('button', { name: 'Oui, enregistrer' }).click();
    await expect(d.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
    await expect(d).toContainText('AB-123-CD');
  });
});

test.describe('Facture incomplète : la seule information manquante se complète sur place', () => {
  const FACTURE = 'Garage du Centre (exemple fictif)\nFACTURE n° 2026-0031 du 20/03/2026\nImmatriculation : GH-482-KT\n';
  async function voitureEtFacture(page: Page, info: { workerIndex: number }, lignes: string) {
    // Dossier temporaire au nom simple : le sélecteur de fichiers n'aime pas les accents du dossier de résultats.
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const fichier = path.join(mkdtempSync(path.join(tmpdir(), 'cockpit-facture-')), `facture-${info.workerIndex}.txt`);
    writeFileSync(fichier, FACTURE + lignes);
    await ouvrir(page);
    await chargerDepuisAccueil(page, texte('carte-grise.txt'));
    await dialogue(page).getByRole('button', { name: 'Oui, enregistrer' }).click({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: /Aller à l’accueil/ }).click();
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
    await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), fichier);
    await expect(dialogue(page).getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
  }

  test('vidange sans kilométrage : on le dit, et un champ permet de l’ajouter', async ({ page }, info) => {
    await voitureEtFacture(page, info, 'Vidange huile moteur et filtre à huile          89,90 €\nTotal TTC : 89,90 €\n');
    await expect(dialogue(page)).toContainText('Kilométrage non lu sur la facture');
    await dialogue(page).getByLabel(/Kilométrage non lu/).fill('88 120');
    await dialogue(page).getByRole('button', { name: 'Ajouter' }).click();
    await expect(dialogue(page).getByRole('status')).toContainText('88 120 km le 20/03/2026');
    await dialogue(page).getByRole('button', { name: 'Oui, c’est ça' }).click();
    await expect(page.locator('.carte-voiture')).toContainText('88 120');
    // Le kilométrage ajouté compte pour le rappel : la vidange s'annonce aussi en kilomètres.
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/103\s100 km/);
  });

  test('opération non lue : « Qu’est-ce qui a été fait ? », un toucher règle le rappel', async ({ page }, info) => {
    await voitureEtFacture(page, info, 'Kilométrage : 90 300 km\nForfait atelier                                 120,00 €\nTotal TTC : 120,00 €\n');
    await dialogue(page).getByRole('group', { name: 'Qu’est-ce qui a été fait ?' }).getByRole('button', { name: 'Vidange' }).click();
    await expect(dialogue(page).getByRole('status')).toContainText('Vidange : c’est noté au 20/03/2026');
    await dialogue(page).getByRole('button', { name: 'Oui, c’est ça' }).click();
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).not.toContainText('À renseigner');
  });

  test('opération non lue : plaquettes demande lesquelles, et « Annuler » défait la réponse', async ({ page }, info) => {
    await voitureEtFacture(page, info, 'Kilométrage : 90 300 km\nForfait atelier                                 120,00 €\nTotal TTC : 120,00 €\n');
    await dialogue(page).getByRole('group', { name: 'Qu’est-ce qui a été fait ?' }).getByRole('button', { name: 'Plaquettes' }).click();
    await dialogue(page).getByRole('group', { name: 'Lesquels ?' }).getByRole('button', { name: 'Avant', exact: true }).click();
    await expect(dialogue(page).getByRole('status')).toContainText('Plaquettes (avant) : c’est noté');
    await dialogue(page).getByRole('status').getByRole('button', { name: 'Annuler' }).click();
    await expect(dialogue(page).getByRole('group', { name: 'Qu’est-ce qui a été fait ?' })).toBeVisible();
    await dialogue(page).getByRole('button', { name: 'Oui, c’est ça' }).click();
    await expect(page.locator('.essentiel-ligne', { hasText: 'Plaquettes' })).toContainText('À renseigner');
  });

  test('facture complète : aucune question en plus', async ({ page }, info) => {
    await voitureEtFacture(page, info, 'Kilométrage : 88 120 km\nVidange huile moteur et filtre à huile          89,90 €\nTotal TTC : 89,90 €\n');
    await expect(dialogue(page).locator('.complement-facture')).toHaveCount(0);
  });
});

test.describe('Sans aucun document', () => {
  test('premières questions : rien n’est présélectionné, et « Je ne sais pas » est accepté pour le contrôle technique', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    const vidange = page.getByRole('dialog', { name: 'Vidange' });
    await expect(vidange.getByText('Question 1 sur 4')).toBeVisible();
    await expect(vidange.getByRole('heading', { name: 'À quand remonte la dernière vidange ?' })).toBeVisible();
    // Un doigt pressé sur le bouton principal n'enregistre rien : aucune date n'est choisie d'avance.
    await deplier(vidange); await expect(vidange.locator('input[type=date]')).toHaveValue('');
    await vidange.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(vidange).toBeVisible();
    await expect(page.locator('.toast', { hasText: 'c’est noté' })).toHaveCount(0);
    await vidange.getByRole('button', { name: 'Je ne sais pas' }).click();
    const ct = page.getByRole('dialog', { name: 'Contrôle technique' });
    await expect(ct).toContainText('vignette du pare-brise');
    await ct.getByRole('button', { name: 'Je ne sais pas' }).click();
    await expect(page.getByRole('dialog', { name: 'Plaquettes de frein' })).toBeVisible();
    await page.keyboard.press('Escape');
    const carte = page.locator('.carte-essentiel');
    await expect(carte.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/Faire vérifier vers le .*Date par défaut/s);
    await expect(carte.locator('.essentiel-ligne', { hasText: 'Contrôle technique' })).toContainText(/Vérifier la date vers le /);
    // Aucune date inventée ; le calendrier reçoit seulement « Faire vérifier au garage » deux semaines plus tard, et le lien le propose.
    await expect(page.locator('.essentiel-prevenir')).toHaveCount(1);
  });

  test('camionnette décrite à la main : utilitaire dit d’un toucher, mise en circulation rectifiable, date future expliquée', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    // La Zoe fait partie des premières propositions ; la question de l'utilitaire n'est posée que pour un fourgon.
    await expect(feuille.getByRole('group', { name: 'Modèles proposés' }).getByRole('button', { name: 'Zoe' })).toBeVisible();
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('Clio');
    await expect(feuille.getByRole('button', { name: 'Utilitaire (CTTE)' })).toHaveCount(0);
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('Trafic');
    await feuille.getByRole('button', { name: 'Utilitaire (CTTE)' }).click();
    await expect(feuille).toContainText('contrôle pollution est dû chaque année');
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await expect(page.getByRole('dialog', { name: 'Vidange' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('.carte-essentiel .essentiel-ligne', { hasText: 'Contrôle technique' }).click();
    const ct = page.getByRole('dialog', { name: 'Contrôle technique' });
    const voiture = ct.locator('details', { hasText: 'Mise en circulation' });
    await expect(voiture).toContainText('non indiquée');
    await expect(voiture).toContainText('Utilitaire.');
    await voiture.locator('summary').click();
    const demain = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    await voiture.getByLabel('Date de 1re mise en circulation').fill(demain);
    await voiture.getByRole('button', { name: 'Enregistrer cette date' }).click();
    await expect(voiture.getByRole('alert')).toContainText('ne peut pas être dans le futur');
    await voiture.getByLabel('Date de 1re mise en circulation').fill('2024-05-20');
    await voiture.getByRole('button', { name: 'Enregistrer cette date' }).click();
    await expect(voiture).toContainText('20 mai 2024');
    // L'énergie oubliée à la création se dit ici, d'un toucher.
    await voiture.getByRole('button', { name: 'Diesel' }).click();
    await expect(voiture.getByRole('button', { name: 'Diesel' })).toHaveAttribute('aria-pressed', 'true');
    // Fait le, avec une date future : l'appli dit pourquoi elle refuse, pas seulement la bulle du navigateur.
    
    await deplier(ct); await ct.getByRole('radio', { name: 'Fait le' }).click();
    await ct.locator('.essentiel-champs input[type=date]').fill(demain);
    await ct.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(ct.locator('form.essentiel-saisie').getByRole('alert')).toContainText('dans le futur');
    await page.keyboard.press('Escape');
    await expect(page.locator('.carte-essentiel .essentiel-ligne', { hasText: 'Contrôle technique' })).toContainText('2028');
  });

  test('« renaut clio » dans la case Marque, puis « clio » : la voiture s’appelle RENAULT CLIO, sans faute ni doublon', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('textbox', { name: 'Marque' }).fill('renaut clio');
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('clio');
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await page.keyboard.press('Escape');
    const haut = page.locator('.barre-haut, header').first();
    await expect(haut).toContainText(/RENAULT CLIO/i);
    await expect(haut).not.toContainText(/CLIO CLIO|RENAUT/i);
  });

  test('réponses à peu près : aucun jour inventé, « D’origine » pour une voiture récente, « Finalement, je ne sais pas »', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    // « Toyotta » : à une lettre d'une seule marque connue, la voiture porte le bon nom sans toucher la proposition.
    await feuille.getByRole('textbox', { name: 'Marque' }).fill('Toyotta');
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('Yaris');
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    const vidange = page.getByRole('dialog', { name: 'Vidange' });
    await vidange.getByRole('button', { name: 'Il y a 1 an' }).click();
    // Contrôle technique d'une voiture neuve : une sortie claire, qui mène à la mise en circulation.
    const ct = page.getByRole('dialog', { name: 'Contrôle technique' });
    
    await deplier(ct); await ct.getByRole('button', { name: 'Jamais passé : voiture de moins de 4 ans' }).click();
    const an = new Date().getFullYear() - 1;
    await ct.getByLabel('Date de 1re mise en circulation').fill(`${an}-04-08`);
    await ct.getByRole('button', { name: 'Enregistrer cette date' }).click();
    await expect(ct.locator('details', { hasText: 'Mise en circulation' })).toContainText(`8 avril ${an}`);
    await page.keyboard.press('Escape');
    await expect(page.locator('.barre-haut, header').first()).toContainText(/TOYOTA YARIS/i);
    const carte = page.locator('.carte-essentiel');
    await expect(carte.locator('.essentiel-ligne', { hasText: 'Contrôle technique' })).toContainText(`${an + 4}`);
    // « Il y a 1 an » reste une réponse à peu près : pas de jour, et on peut revenir à « je ne sais pas ».
    await carte.locator('.essentiel-ligne', { hasText: 'Vidange' }).click();
    await expect(vidange).toContainText(/Dernière : vers \S+ \d{4}\./);
    await deplier(vidange);
    await vidange.getByRole('button', { name: 'Finalement, je ne sais pas' }).click();
    await expect(carte.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/Faire vérifier vers le .*Date par défaut/s);
    // Pneus jamais changés : « D’origine », sans inventer un remplacement.
    await carte.locator('.essentiel-ligne', { hasText: 'Pneus' }).click();
    const pneus = page.getByRole('dialog', { name: 'Pneus' });
    await deplier(pneus);
    await pneus.getByRole('button', { name: 'D’origine' }).click();
    await carte.locator('.essentiel-ligne', { hasText: 'Pneus' }).click();
    await expect(pneus).toContainText('D’origine, depuis le 8 avr.');
  });

  test('première minute : marque, modèle, quatre réponses, et le cockpit dit le prochain rendez-vous sans rien d’autre à lire', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    for (const nom of ['Vidange', 'Contrôle technique', 'Plaquettes de frein', 'Pneus']) {
      const question = page.getByRole('dialog', { name: nom });
      await expect(question).toBeVisible();
      if (nom === 'Contrôle technique') { await question.getByRole('button', { name: /^Passer/ }).click(); continue; }
      // Essai du 4/12 : quatre choix visibles par question (vidange et pneus : 6 mois, 1 an… ; plaquettes : 1 an, 3 ans…).
      await question.getByRole('button', { name: nom === 'Plaquettes de frein' ? 'Il y a 1 an' : 'Il y a 6 mois' }).click();
    }
    // Trois confirmations à la suite : une seule reste à l'écran, le cockpit n'est pas recouvert.
    await expect(page.locator('.toast', { hasText: 'c’est noté' })).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.carte-essentiel')).toContainText(/Prochain entretien/);
    // Le compteur jamais indiqué est proposé par la tuile du haut, pas par une grande carte en plus.
    await expect(page.getByRole('heading', { name: 'Indiquer le kilométrage actuel' })).toHaveCount(0);
    // Ce qui a été dit porte son nom dans l'historique, pas « Note ».
    await page.goto('/#/historique');
    await expect(page.locator('main')).toContainText('Voiture décrite à la main');
    await expect(page.locator('main')).toContainText('Entretien fait');
    await expect(page.locator('main').getByText('Note', { exact: true })).toHaveCount(0);
  });

  test('décrire sa voiture en touchant marque et modèle, puis régler ses rappels à la main', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await expect(feuille).toBeVisible();
    // Deux touchers suffisent : une marque proposée, un de ses modèles.
    const creer = feuille.getByRole('button', { name: 'Créer ma voiture' });
    // Essai du 4/12 : « Il manque… » ne se dit qu'après un appui sur « Créer ma voiture ».
    await expect(feuille.getByRole('alert')).toHaveCount(0);
    await creer.click();
    await expect(feuille.getByRole('alert')).toContainText('Il manque la marque');
    await feuille.getByRole('group', { name: 'Marques proposées' }).getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('group', { name: 'Modèles proposés' }).getByRole('button', { name: 'Clio' }).click();
    await expect(creer).toBeEnabled();
    // Compléments facultatifs, tolérants : « 85 000 km » et une plaque sans tirets.
    await feuille.getByLabel('Kilométrage au compteur').fill('85 000 km');
    await feuille.getByLabel('Plaque d’immatriculation').fill('gh482kt');
    await feuille.getByRole('button', { name: 'Essence' }).click();
    await creer.click();

    // Le cockpit de la voiture s'ouvre, et la première question de l'essentiel arrive toute seule.
    const vidange = page.getByRole('dialog', { name: 'Vidange' });
    await expect(vidange).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('GH-482-KT');
    await vidange.getByRole('button', { name: 'Il y a 6 mois' }).click();
    await page.getByRole('dialog', { name: 'Contrôle technique' }).getByRole('button', { name: 'Fermer' }).click();
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).toContainText(/dans environ \d+ mois/);
    await expect(page.getByRole('button', { name: /^Compteur.*85.000.*mettre à jour$/ })).toBeVisible();
    // La voiture est toujours là après une réouverture.
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('RENAULT CLIO');
  });

  test('marque écrite à la main : les propositions suivent la frappe, une marque inconnue est acceptée', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    const marque = feuille.getByRole('textbox', { name: 'Marque' });
    await marque.fill('cit');
    await expect(feuille.getByRole('group', { name: 'Marques proposées' }).getByRole('button')).toHaveText(['Citroën']);
    await marque.fill('citroen');
    await expect(feuille.getByRole('group', { name: 'Modèles proposés' }).getByRole('button', { name: 'C3', exact: true })).toBeVisible();
    await marque.fill('Trabant');
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('601');
    // Une plaque déjà au garage ou une saisie illisible est refusée sur place, sans fermer la feuille.
    await feuille.getByLabel('Kilométrage au compteur').fill('beaucoup');
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await expect(feuille.getByRole('alert')).toContainText('Kilométrage invalide');
    await feuille.getByLabel('Kilométrage au compteur').fill('');
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('TRABANT 601');
  });

  test('le modèle tapé à la place de la marque, une faute de frappe : la voiture entière est proposée', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    const marque = feuille.getByRole('textbox', { name: 'Marque' });
    await marque.fill('peugot');
    await expect(feuille.getByRole('group', { name: 'Marques proposées' }).getByRole('button')).toHaveText(['Peugeot']);
    await marque.fill('megan');
    await expect(feuille.getByRole('group', { name: 'Voitures proposées' }).getByRole('button')).toHaveText(['Renault Mégane', 'Renault Mégane E-Tech']);
    await marque.fill('clio');
    await feuille.getByRole('group', { name: 'Voitures proposées' }).getByRole('button', { name: 'Renault Clio' }).click();
    await expect(marque).toHaveValue('Renault');
    await expect(feuille.getByRole('textbox', { name: 'Modèle' })).toHaveValue('Clio');
    await expect(feuille.getByRole('group', { name: 'Voitures proposées' })).toHaveCount(0);
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('RENAULT CLIO');
    await expect(page.getByRole('dialog', { name: 'Vidange' })).toBeVisible();
  });

  test('voiture électrique : l’énergie est connue d’après le modèle, aucune question sur la vidange', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('textbox', { name: 'Marque' }).fill('zoe');
    await feuille.getByRole('group', { name: 'Voitures proposées' }).getByRole('button', { name: 'Renault Zoe' }).click();
    const electrique = feuille.getByRole('group', { name: 'Énergie' }).getByRole('button', { name: 'Électrique' });
    await expect(electrique).toHaveAttribute('aria-pressed', 'true');
    await expect(feuille.getByText('Électrique : pas de vidange à suivre.')).toBeVisible();
    // Zoe devenue Clio sans avoir touché l'énergie : plus rien n'est supposé.
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('Clio');
    await expect(electrique).toHaveAttribute('aria-pressed', 'false');
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('Zoe');
    await expect(electrique).toHaveAttribute('aria-pressed', 'true');
    // Le choix reste à la main de l'utilisateur : retiré d'un toucher, il ne revient pas tout seul.
    await electrique.click();
    await expect(electrique).toHaveAttribute('aria-pressed', 'false');
    await feuille.getByRole('textbox', { name: 'Modèle' }).fill('Zoe ');
    await expect(electrique).toHaveAttribute('aria-pressed', 'false');
    await feuille.getByRole('textbox', { name: 'Marque' }).fill('Tesla');
    await feuille.getByRole('button', { name: 'Model Y' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await expect(page.getByRole('combobox', { name: 'Véhicule' })).toContainText('TESLA MODEL Y');
    // Les questions commencent au contrôle technique : pas de vidange sur une électrique.
    await expect(page.getByRole('dialog', { name: 'Contrôle technique' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await expect(page.locator('.essentiel-ligne')).toHaveCount(3);
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).toHaveCount(0);
  });

  test('voiture décrite sans plaque, puis une facture : « C’est ma … » évite le doublon et lui donne sa plaque', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await page.getByRole('dialog', { name: 'Vidange' }).getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
    await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
    // La facture porte une plaque inconnue : un véhicule est proposé, et la voiture décrite à la main aussi.
    await expect(dialogue(page).getByRole('heading', { name: /C’est bien votre voiture/ })).toBeVisible({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: 'C’est ma RENAULT CLIO' }).click();
    await expect(dialogue(page).getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
    await dialogue(page).getByRole('button', { name: /Aller à l’accueil/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Oui, c’est ça|Terminé|Fermer/ }).first().click({ timeout: 3_000 }).catch(() => undefined);
    // Une seule voiture, avec sa plaque, et la vidange de la facture dans l'essentiel.
    const choix = page.getByRole('combobox', { name: 'Véhicule' });
    await expect(choix.locator('option')).toHaveCount(1);
    await expect(choix).toContainText('GH-482-KT');
    await expect(page.locator('.essentiel-ligne', { hasText: 'Vidange' })).not.toContainText('À renseigner');
  });

  test('« C’est ma … » touché par erreur : Annuler détache le document, qui repropose son véhicule', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /Décrire ma voiture/ }).click();
    const feuille = page.getByRole('dialog', { name: 'Décrire ma voiture' });
    await feuille.getByRole('button', { name: 'Renault' }).click();
    await feuille.getByRole('button', { name: 'Clio' }).click();
    await feuille.getByRole('button', { name: 'Créer ma voiture' }).click();
    await page.getByRole('dialog', { name: 'Vidange' }).getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
    await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
    await dialogue(page).getByRole('button', { name: 'C’est ma RENAULT CLIO' }).click({ timeout: 60_000 });
    await dialogue(page).getByRole('button', { name: /Ce n’est pas cette voiture/ }).click();
    await expect(page.locator('.toast', { hasText: 'Rattachement annulé' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // La voiture décrite n'a pas gardé la plaque, et le véhicule du document est de nouveau proposé à part.
    const choix = page.getByRole('combobox', { name: 'Véhicule' });
    await expect(choix.locator('option')).toHaveCount(2);
    await page.goto('/#/garage');
    await expect(page.locator('main')).toContainText('GH-482-KT');
  });

  test('depuis le garage : « Ajouter un véhicule » propose aussi de le décrire à la main', async ({ page }) => {
    await ouvrir(page);
    await page.getByRole('button', { name: /voiture de démo/i }).click();
    await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.goto('/#/garage');
    await page.getByRole('button', { name: /Ajouter un véhicule/ }).click();
    await page.getByRole('dialog', { name: 'Ajouter un véhicule' }).getByRole('button', { name: /Décrire la voiture à la main/ }).click();
    await expect(page.getByRole('dialog', { name: 'Décrire ma voiture' })).toBeVisible();
  });
});
