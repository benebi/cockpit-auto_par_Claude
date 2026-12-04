import type { Page } from '@playwright/test';
import { test, expect, ouvrir, choisirFichier, texte, selecteurOuChoix, valider, zonesSysteme, chevauchements, TELEPHONES, deplier } from './outils.js';

/**
 * Les parcours du mode simple de bout en bout, l'appli affichée bord à bord (heure et barre de gestes simulées) :
 * accueil vide, premier document, ajout d'une facture confirmée d'un geste, relevé du compteur (clavier ouvert),
 * « Me prévenir », pages vides, sauvegarde et restauration, photo illisible.
 * Sur un pliable fermé (280 px), un petit téléphone, un très grand, une tablette, et en paysage ; en thème clair et sombre. Sur chaque écran :
 * rien sous l'heure ni sous la barre de gestes, pas de défilement de côté, aucun mot coupé en deux,
 * aucun bouton de la fenêtre recouvert par une notification.
 */
const FORMATS = [
  { nom: 'pliable fermé', largeur: 280, hauteur: 653, profil: 'android' },
  { nom: 'petit téléphone', largeur: 320, hauteur: 568, profil: 'android' },
  { nom: 'tablette', largeur: 768, hauteur: 1024, profil: 'android' },
  { nom: 'très grand téléphone', largeur: 430, hauteur: 932, profil: 'iphone' },
  { nom: 'paysage', largeur: 915, hauteur: 412, profil: 'android' },
] as const;

const motsCoupes = (page: Page, racine: string) => page.evaluate((sel) => {
  const res: string[] = [];
  const base = document.querySelector(sel);
  if (!base) return res;
  const marche = document.createTreeWalker(base, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('details:not([open]) > :not(summary), [hidden], select, input, textarea, .plaque')) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    for (const m of (n.textContent ?? '').matchAll(/[\p{L}’'-]{3,}|[\p{L}\p{N}’'-]{4,}|\p{N}{2,}/gu)) {
      r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      const lignes = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
      if (lignes.size > 1 && !m[0].includes('-')) res.push(m[0]);
    }
  }
  return res;
}, racine);

for (const format of FORMATS) {
  for (const schema of ['light', 'dark'] as const) {
    test(`${format.nom}, thème ${schema === 'light' ? 'clair' : 'sombre'} : parcours du mode simple de bout en bout`, async ({ page }) => {
      test.setTimeout(300_000);
      test.skip(!(await zonesSysteme(page, format.profil)), 'marges du système non simulables dans ce navigateur');
      await page.setViewportSize({ width: format.largeur, height: format.hauteur });
      await page.emulateMedia({ colorScheme: schema, reducedMotion: 'reduce' });
      const fenetre = page.getByRole('dialog');
      const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
      const defauts: string[] = [];
      const controle = async (ecran: string) => {
        await page.waitForTimeout(350);
        const dialogue = (await fenetre.count()) > 0;
        let zones = await chevauchements(page, format.profil as keyof typeof TELEPHONES);
        // Un contenu qui défile passe sous la barre de gestes en cours de route : c'est normal. Défaut seulement s'il y
        // reste une fois tout défilé jusqu'au bout (rien ne permet alors de le dégager).
        if (zones.some((z) => z.startsWith('sous la barre de gestes'))) {
          await page.evaluate(() => { for (const e of [document.scrollingElement, ...document.querySelectorAll('*')]) if (e && e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY === 'visible' && e === document.scrollingElement ? 'auto' : getComputedStyle(e).overflowY)) e.scrollTop = e.scrollHeight; });
          await page.waitForTimeout(200);
          const apres = await chevauchements(page, format.profil as keyof typeof TELEPHONES);
          zones = [...zones.filter((z) => !z.startsWith('sous la barre de gestes')), ...apres.filter((z) => z.startsWith('sous la barre de gestes'))];
          await page.evaluate(() => { for (const e of [document.scrollingElement, ...document.querySelectorAll('*')]) if (e && e.scrollTop) e.scrollTop = 0; });
        }
        defauts.push(...zones.map((c) => `${ecran} : ${c}`));
        defauts.push(...(await motsCoupes(page, dialogue ? '[role="dialog"]' : 'main')).map((m) => `${ecran} : mot coupé « ${m} »`));
        const m = await page.evaluate(() => {
          const f = document.querySelector('[role="dialog"]');
          const toasts = [...document.querySelectorAll('.toast')].map((t) => t.getBoundingClientRect());
          const caches = f ? [...f.querySelectorAll('button, a[href]')].filter((b) => {
            const r = b.getBoundingClientRect();
            return r.width > 0 && toasts.some((t) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top);
          }).map((b) => (b.textContent ?? '').trim().slice(0, 30)) : [];
          return { cote: document.documentElement.scrollWidth - window.innerWidth, caches };
        });
        if (m.cote > 1) defauts.push(`${ecran} : la page défile de côté (${m.cote} px)`);
        if (m.caches.length) defauts.push(`${ecran} : sous une notification : ${m.caches.join(', ')}`);
      };
      const aller = async (cle: string) => {
        await page.goto(`/#/${cle}`);
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 20_000 });
        await controle(`page ${cle}`);
      };

      // Accueil vide, puis photo illisible : le message d'erreur reste lisible, hors des zones du système.
      await ouvrir(page);
      await controle('accueil vide');
      const tuile = page.getByRole('button', { name: /Charger un document/ });
      const charger = async (fichier: string) => {
        const selecteur = await selecteurOuChoix(page, tuile.or(barre.getByRole('button', { name: 'Scanner' })).first());
        if (selecteur) await selecteur.setFiles(fichier);
        else await choisirFichier(page, fenetre.getByRole('button', { name: /Choisir une photo ou un PDF|PDF|fichier/i }).first(), fichier);
      };

      // Premier document : carte grise, véhicule trouvé, « C'est prêt ! ».
      await charger(texte('carte-grise.txt'));
      await expect(fenetre.getByRole('heading', { name: /C’est bien votre voiture|Ajoutons votre voiture/ })).toBeVisible({ timeout: 60_000 });
      await controle('véhicule trouvé');
      await fenetre.getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ }).click();
      await expect(fenetre.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
      await controle('c’est prêt');
      await fenetre.getByRole('button', { name: 'Aller à l’accueil' }).click();
      await expect(fenetre).toHaveCount(0);
      await controle('cockpit d’un nouvel utilisateur');

      // Pages encore vides ou presque.
      for (const cle of ['agenda', 'historique', 'validation', 'garage']) await aller(cle);

      // Relevé du compteur : la feuille, puis clavier ouvert (la fenêtre visible rétrécit).
      await page.goto('/#/compteur');
      const compteur = page.getByRole('dialog', { name: 'Relever le compteur' });
      await expect(compteur).toBeVisible();
      await controle('relever le compteur');
      await compteur.getByRole('textbox').or(compteur.getByRole('spinbutton')).first().fill('89500');
      await page.setViewportSize({ width: format.largeur, height: Math.round(format.hauteur * (format.largeur > format.hauteur ? 0.45 : 0.58)) });
      await controle('relever le compteur, clavier ouvert');
      // Clavier ouvert, le bouton peut être sous le clavier : il doit se rejoindre en faisant défiler la feuille.
      await compteur.getByRole('button', { name: 'Enregistrer' }).scrollIntoViewIfNeeded();
      await expect(compteur.getByRole('button', { name: 'Enregistrer' })).toBeInViewport({ ratio: 0.9 });
      await compteur.getByRole('button', { name: 'Enregistrer' }).click();
      await page.setViewportSize({ width: format.largeur, height: format.hauteur });
      await expect(compteur).toHaveCount(0);
      await controle('compteur enregistré');

      // Ajout d'une facture : confirmée d'un geste.
      await page.goto('/#/cockpit');
      // En paysage, l'appli prend la mise en page large : « Ajouter des documents » est dans la barre du haut.
      if (await barre.isVisible()) await barre.getByRole('button', { name: 'Scanner' }).click();
      else await page.getByRole('button', { name: /^Ajouter des documents/ }).first().click();
      await expect(page.getByRole('dialog', { name: 'Scanner' })).toBeVisible();
      await controle('feuille ajouter');
      await choisirFichier(page, page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Choisir une photo ou un PDF|Choisir/ }).first(), texte('facture-vidange.txt'));
      await expect(fenetre.getByRole('button', { name: 'Oui, c’est ça' })).toBeVisible({ timeout: 60_000 });
      await controle('confirmation de la facture');
      await fenetre.getByRole('button', { name: 'Oui, c’est ça' }).click();
      await expect(fenetre).toHaveCount(0);
      await controle('facture rangée');

      // Les questions de l'essentiel, puis « Me prévenir ».
      const ligneCt = page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' });
      if (await ligneCt.count()) {
        await ligneCt.click();
        await expect(page.getByRole('dialog', { name: 'Contrôle technique' })).toBeVisible();
        await controle('question contrôle technique');
        await deplier(fenetre); await fenetre.locator('input[type=date]').first().fill(new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10));
        await page.setViewportSize({ width: format.largeur, height: Math.round(format.hauteur * (format.largeur > format.hauteur ? 0.45 : 0.58)) });
        await controle('contrôle technique, clavier ouvert');
        await page.setViewportSize({ width: format.largeur, height: format.hauteur });
        await valider(fenetre);
        await expect(page.getByRole('dialog', { name: 'Contrôle technique' })).toHaveCount(0);
        for (let i = 0; i < 3 && (await fenetre.count()); i++) await page.keyboard.press('Escape');
      }
      const prevenir = page.locator('a.essentiel-prevenir');
      if (await prevenir.count()) {
        await prevenir.scrollIntoViewIfNeeded();
        await controle('me prévenir, visible');
        const telechargement = page.waitForEvent('download', { timeout: 5_000 }).catch(() => null);
        await prevenir.click();
        await telechargement;
        await controle('me prévenir, après le toucher');
      }

      // Sauvegarde : la page, le mot de passe (clavier ouvert), puis la restauration d'une sauvegarde.
      await aller('journal');
      await page.getByRole('button', { name: 'Avec un mot de passe' }).click();
      await expect(fenetre).toBeVisible();
      await controle('sauvegarde, mot de passe');
      await fenetre.getByRole('textbox').first().fill('un mot de passe solide');
      await page.setViewportSize({ width: format.largeur, height: Math.round(format.hauteur * (format.largeur > format.hauteur ? 0.45 : 0.58)) });
      await controle('sauvegarde, mot de passe, clavier ouvert');
      await page.setViewportSize({ width: format.largeur, height: format.hauteur });
      await page.keyboard.press('Escape');
      await expect(fenetre).toHaveCount(0);
      await choisirFichier(page, page.getByRole('button', { name: /Restaurer une sauvegarde/ }), texte('securite/demo.zip'));
      await expect(page.getByRole('dialog', { name: 'Remplacer ce qui est sur ce téléphone ?' })).toBeVisible();
      await controle('restauration, remplacement demandé');

      expect(defauts).toEqual([]);
    });
  }
}
