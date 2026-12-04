import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page, type Locator } from '@playwright/test';
import path from 'node:path';

export const FIXTURES = path.resolve(import.meta.dirname, '../tests/fixtures');
export const photo = (nom: string) => path.join(FIXTURES, 'photos', nom);
export const texte = (nom: string) => path.join(FIXTURES, nom);

/**
 * Chaque test démarre sur un appareil vierge (contexte de navigateur neuf) et échoue
 * dès qu'une exception JavaScript ou une erreur console survient : un bug silencieux reste un bug.
 */
export const test = base.extend<{ erreurs: string[] }>({
  erreurs: [async ({ page }, utiliser) => {
    const erreurs: string[] = [];
    // DIRECTION=a, b ou c : toute la suite tourne dans cette direction de thème (aperçu), pour vérifier qu'elle tient partout.
    const direction = process.env.DIRECTION;
    if (direction) await page.addInitScript((d) => { try { localStorage.setItem('cockpit.direction', d); } catch { /* stockage indisponible */ } }, direction);
    // Les tests touchent vite, et parfois au même endroit sur un bouton à peine apparu : ce n'est pas une double touche humaine.
    // Le filtre des doubles touches est vérifié à part (accessibilite.e2e.ts), où il est remis en marche.
    await page.addInitScript(() => { (window as unknown as { __sansGardeDoubleTouche?: boolean }).__sansGardeDoubleTouche = true; });
    page.on('pageerror', (e) => erreurs.push(`exception : ${e.message}`));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      // Bruit connu et sans effet : favicon absent en preview, téléchargement annulé.
      // Tesseract écrit ses messages d'information sur la sortie d'erreur (Safari les rapporte en « error »).
      // Safari ignore la clé de viewport « interactive-widget » (propre à Chrome Android) et le signale : sans effet.
      if (/favicon|net::ERR_ABORTED|interactive-widget|Estimating resolution|Detected \d+ diacritics|Warning: Invalid resolution/.test(t)) return;
      erreurs.push(`console : ${t}`);
    });
    await utiliser(erreurs);
    expect(erreurs, 'aucune erreur JavaScript pendant le test').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Ouvre l'application et attend la fin du chargement. */
export async function ouvrir(page: Page, chemin = '/') {
  await page.goto(chemin);
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
}

/** Entre dans la démo depuis l'accueil. */
export async function entrerDemo(page: Page) {
  await ouvrir(page);
  await page.getByRole('button', { name: /voiture de démo/i }).click();
  await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 30_000 });
}

/**
 * Touche un bouton et donne le fichier au sélecteur qu'il ouvre, comme le ferait l'utilisateur.
 * Renvoie le champ <input type=file> réellement ouvert, pour en vérifier les attributs.
 */
export async function choisirFichier(page: Page, bouton: Locator, fichiers: string | string[]) {
  const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), bouton.click()]);
  await selecteur.setFiles(fichiers);
  return selecteur;
}

/** Attributs du sélecteur de fichiers ouvert par un bouton (sans choisir de fichier). */
export async function attributsSelecteur(page: Page, bouton: Locator) {
  const [selecteur] = await Promise.all([page.waitForEvent('filechooser'), bouton.click()]);
  const attributs = await selecteur.element().evaluate((e: HTMLInputElement) => ({
    accept: e.getAttribute('accept') ?? '',
    capture: e.getAttribute('capture'),
    multiple: e.multiple,
    dossier: e.hasAttribute('webkitdirectory'),
  }));
  await selecteur.setFiles([]);
  return attributs;
}

/** Contenu brut de la base IndexedDB de l'appareil : ce qui reste vraiment après un effacement. */
export async function contenuBase(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open('cockpit-automobile'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const lire = (magasin: string, cles = false) => new Promise<unknown[]>((ok) => {
      if (!db.objectStoreNames.contains(magasin)) return ok([]);
      const m = db.transaction(magasin).objectStore(magasin);
      const r = cles ? m.getAllKeys() : m.getAll();
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok([]);
    });
    const [journal, cles] = await Promise.all([lire('journal'), lire('fichiers', true)]);
    db.close();
    const noms = cles.map(String);
    // « coffre/ » : originaux des documents. Les instantanés et données annexes sont à part.
    return { journal: journal as { type?: string; [k: string]: unknown }[], noms, originaux: noms.filter((n) => n.startsWith('coffre/')) };
  });
}

/** Ouvre le menu complet, comme sur un téléphone : Réglages dans la barre du bas, puis « Plus de fonctions ». */
export async function ouvrirMenu(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: /^Réglages/ }).click();
  await page.locator('main').getByRole('button', { name: /Plus de fonctions/ }).click();
  await expect(page.locator('#navigation-principale')).toHaveClass(/ouverte/);
}

/** Ouvre une page par le menu, comme sur un téléphone. */
export async function allerPage(page: Page, libelle: string | RegExp) {
  await ouvrirMenu(page);
  const menu = page.getByRole('navigation', { name: 'Navigation principale' });
  await menu.getByRole('button', { name: libelle }).click();
  // Menu refermé : il sort de l'arbre d'accessibilité, on le retrouve par son identifiant.
  await expect(page.locator('#navigation-principale')).not.toHaveClass(/ouverte/);
}

/** Pages du menu (libellé du menu → titre affiché). */
export const PAGES_MENU: [string, RegExp][] = [
  ['Mon garage', /Mon garage/], ['Cockpit', /Cockpit/], ['Agenda', /Agenda/],
  ['Historique', /Historique/], ['Entretien', /Entretien/], ['Coûts', /Coûts/], ['Énergie', /Énergie/], ['Dossier', /Dossier/],
  ['Démarches', /Démarches/], ["Achat d'occasion", /Achat/], ['Comparer', /Comparer/], ['Ateliers', /ateliers/i],
  ['À valider', /À valider/], ['Sauvegarde', /Sauvegarde/], ['Personnaliser', /Personnaliser/], ['Découvrir', /Découvrir/],
];

/**
 * Touche un bouton qui ouvre soit directement un sélecteur de fichiers, soit d'abord une fenêtre de choix.
 * Attend le premier des deux (Safari émulé peut mettre plusieurs secondes) ; renvoie le sélecteur ou null.
 */
export async function selecteurOuChoix(page: Page, bouton: Locator) {
  const selecteur = page.waitForEvent('filechooser', { timeout: 20_000 }).catch(() => null);
  const dialogue = page.getByRole('dialog').first().waitFor({ timeout: 20_000 }).then(() => null).catch(() => null);
  await bouton.click();
  return Promise.race([selecteur, dialogue.then(async () => { await page.waitForTimeout(500); return null; })]);
}

/** Ce que fait Android quand on choisit « Partager → Cockpit » : un formulaire envoyé à l'adresse déclarée dans le manifeste. */
export async function partager(page: Page, fichiers: { nom: string; type: string; contenu: string | Buffer }[]) {
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await ouvrir(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const cible = await page.evaluate(async () => (await (await fetch('/manifest.webmanifest')).json()).share_target);
  expect(cible).toMatchObject({ action: '/recevoir', method: 'POST', enctype: 'multipart/form-data' });
  // La page de l'application interdit tout envoi de formulaire (règle de sécurité gardée telle quelle) : le partage
  // vient d'ailleurs, comme sur le téléphone, ici depuis une page vierge.
  // L'application n'est pas ouverte en double : la même fenêtre quitte l'application, puis y revient par le partage.
  const origine = new URL(page.url()).origin;
  const ailleurs = page;
  await ailleurs.goto('about:blank');
  await ailleurs.setContent(`<form method="${cible.method}" action="${origine}${cible.action}" enctype="${cible.enctype}"><input type="file" multiple name="${cible.params.files[0].name}"></form>`);
  await ailleurs.locator('input').setInputFiles(fichiers.map((f) => ({ name: f.nom, mimeType: f.type, buffer: Buffer.from(f.contenu) })));
  await Promise.all([ailleurs.waitForURL(/#\/cockpit/), ailleurs.evaluate(() => document.querySelector('form')!.submit())]);
  return ailleurs;
}


/**
 * Valide une feuille de « L'essentiel ». À la première réponse rien n'est présélectionné (un doigt pressé n'enregistre pas
 * un entretien du jour jamais fait) : sans date choisie, on donne celle du jour, comme le ferait l'utilisateur.
 */
export async function valider(feuille: Locator) {
  await expect(feuille).toBeVisible();
  await deplier(feuille);
  const date = feuille.locator('input[type=date]');
  if (await date.count() && !(await date.first().inputValue())) {
    const jour = await feuille.page().evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    await date.first().fill(jour);
  }
  const bouton = feuille.getByRole('button', { name: /^(C’est fait|Enregistrer)$/ });
  const titre = feuille.getByRole('heading', { level: 2 }).first();
  const avant = await titre.textContent({ timeout: 1_000 }).catch(() => null);
  await bouton.click();
  // Question ouverte depuis moins d'une demi-seconde : la fiche ignore le toucher (voir enregistrerPuis). On retouche,
  // sauf si la fiche a changé de question, s'est fermée, ou affiche un message (c'est alors la réponse attendue).
  for (let essai = 0; essai < 3 && avant; essai++) {
    await feuille.page().waitForTimeout(700);
    const encore = await feuille.isVisible() && await bouton.isVisible() && !(await feuille.getByRole('alert').count())
      && (await titre.textContent({ timeout: 500 }).catch(() => null)) === avant;
    if (!encore) return;
    await bouton.click({ timeout: 2_000 }).catch(() => {});
  }
}

/**
 * Essai du 4/12 : date exacte, compteur, position et mesure sont repliés derrière « Plus précis » (question) ou
 * « Autre date » (feuille « Fait »). Déplie si besoin, comme le ferait l'utilisateur qui veut une date exacte.
 */
export async function deplier(feuille: Locator) {
  await expect(feuille).toBeVisible();
  await feuille.page().waitForTimeout(150);
  const bouton = feuille.getByRole('button', { name: /^(Plus précis|Autre date)$/ });
  if (await bouton.count() && await bouton.first().isVisible()) await bouton.first().click();
}

/**
 * « Enregistrer » sur une question du questionnaire, puis la question suivante.
 * La fiche ignore un toucher arrivé moins d'une demi-seconde après l'ouverture de la question (le doigt de la réponse
 * précédente) : sous charge, le test va plus vite que cela et son clic est ignoré. On retouche tant que la question
 * suivante n'est pas affichée ; un clic de trop tombe sur la nouvelle question dans sa demi-seconde et ne compte pas.
 */
export async function enregistrerPuis(feuille: Locator, titre: string) {
  const suivante = feuille.getByRole('heading', { name: titre, level: 2 });
  await expect(async () => {
    if (!(await suivante.isVisible())) { await deplier(feuille); await feuille.getByRole('button', { name: 'Enregistrer' }).click({ timeout: 2_000 }); }
    await expect(suivante).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
}

/**
 * Zones du système d'un téléphone affiché bord à bord : l'heure et l'encoche en haut, la barre de gestes en bas.
 * Les navigateurs de test ne les dessinent pas ; sans cela, un texte qui passe sous l'heure ne se voit sur aucune capture.
 */
export const TELEPHONES = {
  iphone: { haut: 47, bas: 34 },
  android: { haut: 32, bas: 24 },
} as const;

/**
 * Donne à la page les marges du système (comme une appli installée, bord à bord) et, si `dessiner`, affiche par-dessus
 * l'heure, l'encoche, les icônes et la barre de gestes. Chromium seulement : renvoie false ailleurs.
 */
export async function zonesSysteme(page: Page, profil: keyof typeof TELEPHONES, dessiner = false): Promise<boolean> {
  const z = TELEPHONES[profil];
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: z.haut, bottom: z.bas, left: 0, right: 0 } } as never);
  } catch {
    return false;
  }
  if (dessiner) {
    await page.addInitScript(({ haut, bas, encoche }) => {
      const poser = () => {
        if (document.getElementById('zones-systeme')) return;
        const d = document.createElement('div');
        d.id = 'zones-systeme';
        d.setAttribute('aria-hidden', 'true');
        d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:600 15px system-ui,sans-serif;color:CanvasText;mix-blend-mode:difference;color:#fff';
        d.innerHTML = `<div style="position:absolute;top:0;left:0;right:0;height:${haut}px;display:flex;align-items:center;justify-content:space-between;padding:0 26px">`
          + `<span>9:41</span>${encoche ? '<span style="position:absolute;left:50%;top:10px;width:118px;height:30px;margin-left:-59px;border-radius:16px;background:#fff"></span>' : ''}`
          + '<span style="display:flex;gap:6px;align-items:center"><svg width="18" height="12" viewBox="0 0 18 12"><path fill="#fff" d="M1 8h2.6v4H1zM5.4 5.5H8V12H5.4zM9.8 3h2.6v9H9.8zM14.2 0h2.6v12h-2.6z"/></svg>'
          + '<svg width="16" height="12" viewBox="0 0 16 12"><path fill="#fff" d="M8 2.2c2.3 0 4.3.9 5.8 2.4l1.2-1.3A9.8 9.8 0 0 0 8 .4C5.300.4 2.800 1.500 1 3.300l1.200 1.300A8.200 8.200 0 0 1 8 2.200zm0 3.500c1.300 0 2.500.500 3.400 1.400l1.200-1.300A6.500 6.500 0 0 0 8 3.900c-1.800 0-3.400.700-4.600 1.900l1.200 1.300c.900-.900 2.100-1.400 3.400-1.400zM8 11.600l2.200-2.400a3.100 3.100 0 0 0-4.400 0z"/></svg>'
          + '<span style="display:inline-block;width:25px;height:12px;border:1.5px solid #fff;border-radius:4px;position:relative"><span style="position:absolute;inset:1.5px;right:5px;background:#fff;border-radius:1.5px"></span></span></span></div>'
          + `<div style="position:absolute;bottom:${Math.max(6, bas / 2 - 3)}px;left:50%;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:#fff"></div>`;
        document.documentElement.append(d);
      };
      if (document.body) poser(); else document.addEventListener('DOMContentLoaded', poser);
    }, { haut: z.haut, bas: z.bas, encoche: profil === 'iphone' });
  }
  return true;
}

/**
 * Ce qui se trouve sous l'heure (bande du haut) et sous la barre de gestes (bande du bas) : la liste des textes et des
 * commandes qui y sont visibles. Vide quand rien ne chevauche les zones du système.
 */
export async function chevauchements(page: Page, profil: keyof typeof TELEPHONES): Promise<string[]> {
  return page.evaluate(({ haut, bas }) => {
    const trouves = new Set<string>();
    const bandes: [string, number, number][] = [['sous l’heure', 2, haut - 2], ['sous la barre de gestes', window.innerHeight - bas + 2, window.innerHeight - 2]];
    for (const [ou, y0, y1] of bandes) {
      for (let y = y0; y <= y1; y += 4) {
        for (let x = 6; x < window.innerWidth; x += 12) {
          const e = document.elementsFromPoint(x, y).find((n) => n.id !== 'zones-systeme' && !n.closest('#zones-systeme'));
          if (!e) continue;
          const commande = e.closest('button, a[href], input, select, textarea, summary, [role=button], [role=tab]');
          // Une commande dont seule la marge intérieure dépasse n'est pas un défaut : on regarde son contenu.
          const texteDirect = [...e.childNodes].some((n) => {
            if (n.nodeType !== 3 || !n.textContent!.trim()) return false;
            const r = document.createRange(); r.selectNodeContents(n);
            return [...r.getClientRects()].some((c) => c.top < y && c.bottom > y && c.left <= x && c.right >= x);
          });
          const image = e.closest('svg, img');
          if (texteDirect || image) trouves.add(`${ou} : ${(commande ?? e).tagName.toLowerCase()} « ${((commande ?? e).getAttribute('aria-label') || (commande ?? e).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)} »`);
        }
      }
    }
    return [...trouves];
  }, TELEPHONES[profil]);
}

/**
 * Contrôle d'accessibilité d'un écran (la fenêtre ouverte s'il y en a une) : axe-core WCAG 2.2 A et AA sans aucune
 * violation, zones tactiles d'au moins 44 px, textes d'au moins 12 px (11 px sous les icônes de la barre du bas).
 */
export async function controleAccessibilite(page: Page, ecran: string) {
  await page.waitForTimeout(450); // fin des animations d'entrée
  const fenetre = (await page.getByRole('dialog').count()) > 0;
  let axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  if (fenetre) axe = axe.include('[role="dialog"]');
  const violations = (await axe.analyze()).violations.map((v) => `${v.impact} ${v.id} ×${v.nodes.length} : ${v.nodes[0]?.target.join(' ')}`);
  expect.soft(violations, `${ecran} : axe`).toEqual([]);
  const m = await page.evaluate((racine) => {
    const base = document.querySelector(racine) ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'
        && !e.closest('[aria-hidden="true"], .visuellement-cache, [inert], details:not([open]) > :not(summary)');
    };
    const nom = (e: Element) => `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)} »`;
    const cibles = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=radio], [role=tab]')]
      // Lien d'évitement : au clavier seulement. Case à cocher : c'est son libellé entier qui se touche.
      .filter((e) => visible(e) && !e.matches('.lien-evitement'))
      .map((e) => (e.matches('input[type=checkbox], input[type=radio]') ? e.closest('label') ?? e : e))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
      .map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}×${Math.round(r.height)} ${nom(e)}`; });
    const petits: string[] = [];
    for (const e of base.querySelectorAll('*')) {
      if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1)) continue;
      const taille = parseFloat(getComputedStyle(e).fontSize);
      if (taille < (e.closest('.barre-mobile') ? 11 : 12)) petits.push(`${taille}px ${nom(e)}`);
    }
    return { cibles, petits };
  }, fenetre ? '[role="dialog"]' : 'body');
  expect.soft(m.cibles, `${ecran} : zones tactiles sous 44 px`).toEqual([]);
  expect.soft(m.petits, `${ecran} : textes trop petits`).toEqual([]);
}

/** Ordre de lecture : un lecteur d'écran (ou le clavier) ne remonte jamais sur ce qui est affiché plus haut. */
export async function controleOrdre(page: Page, ecran: string) {
  const inversions = await page.evaluate((racine) => {
    const base = document.querySelector(racine)!;
    const vus = [...base.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, h1, h2, h3')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).position !== 'fixed' && !e.closest('[aria-hidden="true"], .visuellement-cache, [inert], .toasts, .barre-mobile, .entete, details:not([open]) > :not(summary)'); })
      .map((e) => ({ r: e.getBoundingClientRect(), nom: `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30)} »` }));
    const faux: string[] = [];
    for (let i = 1; i < vus.length; i++) if (vus[i]!.r.bottom <= vus[i - 1]!.r.top + 1) faux.push(`${vus[i]!.nom} est lu après ${vus[i - 1]!.nom}, affiché plus bas`);
    return faux;
  }, (await page.getByRole('dialog').count()) > 0 ? '[role="dialog"]' : '#contenu-principal');
  expect.soft(inversions, `${ecran} : ordre de lecture`).toEqual([]);
}
