import { test, expect, entrerDemo, valider, ouvrirMenu, deplier } from './outils.js';
import type { Page } from '@playwright/test';
import { CONNUS } from './tailles-connus.js';

/**
 * L'affichage sur plusieurs tailles de téléphone : petit Android, iPhone SE, grand écran, texte agrandi, paysage.
 * Sur chaque page : rien ne dépasse, aucun texte n'est tronqué ni coupé, aucun bouton ou champ n'est masqué,
 * et le champ en cours de saisie reste visible quand le clavier prend la moitié de l'écran.
 *
 * Les défauts déjà signalés au fil « interface » sont listés dans tailles-connus.ts : ils n'empêchent pas de publier,
 * mais tout NOUVEAU défaut fait échouer le test. Un défaut corrigé est à retirer de la liste.
 */
const PAGES = ['garage', 'cockpit', 'agenda', 'historique', 'entretien', 'couts', 'energie', 'dossier', 'demarches', 'achat', 'comparer', 'ateliers', 'validation', 'journal', 'personnaliser', 'decouvrir'];

/** Les écrans du mode Essentiel, vérifiés aussi avec tous leurs replis ouverts (les couleurs du thème sombre sont contrôlées par accessibilite.e2e.ts). */
const ESSENTIEL = ['garage', 'cockpit', 'agenda', 'historique', 'journal', 'personnaliser', 'validation'];

const TAILLES: { nom: string; largeur: number; hauteur: number; texte?: number; racine?: number }[] = [
  { nom: 'très petit (320×568)', largeur: 320, hauteur: 568 },
  { nom: 'petit Android (360×640)', largeur: 360, hauteur: 640 },
  { nom: 'iPhone SE (375×667)', largeur: 375, hauteur: 667 },
  { nom: 'grand écran (430×932)', largeur: 430, hauteur: 932 },
  { nom: 'très petit et texte agrandi 150 % (320×568)', largeur: 320, hauteur: 568, texte: 150 },
  { nom: 'texte agrandi 130 % (360×740)', largeur: 360, hauteur: 740, texte: 130 },
  { nom: 'texte agrandi 150 % (412×915)', largeur: 412, hauteur: 915, texte: 150 },
  { nom: 'paysage (667×375)', largeur: 667, hauteur: 375 },
  // Taille du texte réglée dans le système (iPhone : Dynamic Type ; navigateur : taille de police) : la base passe de 16 à 20 px.
  { nom: 'taille du système 125 % (375×667)', largeur: 375, hauteur: 667, racine: 125 },
];

/** Défauts d'affichage de ce qui est à l'écran (page entière, ou fenêtre ouverte si `racine` est donné). */
async function defauts(page: Page, racine = 'body') {
  return page.evaluate(async (selecteur) => {
    // Laisse le navigateur reposer la page après un défilement (Safari replace les fenêtres fixes à l'image suivante).
    const image = () => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
    const vw = window.innerWidth;
    const base = document.querySelector(selecteur) ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'
        && !e.closest('[aria-hidden="true"], .visuellement-cache, details:not([open]) > :not(summary), [inert]');
    };
    const nom = (e: Element) => {
      const t = (e.getAttribute('aria-label') || (e as HTMLElement).innerText || (e as HTMLInputElement).placeholder || e.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      // Les nombres et dates changent d'un jour à l'autre : on les neutralise pour reconnaître le même défaut.
      return `${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ''} « ${t.replace(/\d+([.,/]\d+)*/g, '#').slice(0, 40)} »`;
    };
    const texteDirect = (e: Element) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 1);
    const rogne = (e: Element, axe: 'overflowX' | 'overflowY') => /hidden|clip/.test(getComputedStyle(e)[axe]);
    const defile = (e: Element) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true; return false; };
    const tous = [...base.querySelectorAll('*')].filter(visible);
    const trouves: string[] = [];

    // 1. La page défile de côté.
    if (document.documentElement.scrollWidth - vw > 1) trouves.push(`page : défile de côté (${document.documentElement.scrollWidth - vw} px de trop)`);

    for (const e of tous) {
      const r = e.getBoundingClientRect();
      const interactif = e.matches('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="radio"]');
      // 2. Coupé par le bord de l'écran (hors rubans qui défilent exprès).
      if ((interactif || texteDirect(e)) && (r.right > vw + 1 || r.left < -1) && !defile(e)) {
        let cache = false;
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (rogne(a, 'overflowX')) { cache = true; break; }
        trouves.push(`${cache ? 'rogné par son cadre' : 'dépasse de l’écran'} : ${nom(e)}`);
        continue;
      }
      // 3. Texte tronqué (points de suspension ou coupé net) : l'utilisateur ne peut pas lire la suite.
      if (texteDirect(e) || e.matches('button, a[href]')) {
        if (e.scrollWidth - e.clientWidth > 1 && rogne(e, 'overflowX')) trouves.push(`texte tronqué : ${nom(e)}`);
        else if (e.scrollHeight - e.clientHeight > 2 && rogne(e, 'overflowY') && e.clientHeight > 0) trouves.push(`texte coupé en hauteur : ${nom(e)}`);
      }
      // 4. Champ trop étroit pour ce qu'il contient ou annonce.
      if (e instanceof HTMLInputElement && !/checkbox|radio|file|range|date|time|month|color/.test(e.type) && (e.value || e.placeholder) && e.scrollWidth - e.clientWidth > 1) {
        trouves.push(`champ trop étroit pour ${e.value ? 'sa valeur' : 'son exemple'} : ${nom(e)}`);
      }
    }

    // 5. Bouton ou champ masqué par autre chose, une fois amené au milieu de l'écran (comme le ferait le doigt).
    const depart = [window.scrollX, window.scrollY];
    for (const e of tous.filter((x) => x.matches('button, a[href], input:not([type="hidden"]), select, textarea'))) {
      // Le lien d'évitement (« Aller au contenu ») n'apparaît qu'au clavier : il est hors écran exprès.
      if (e.closest('.barre-mobile, .toasts, .lien-evitement')) continue;
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      let r = e.getBoundingClientRect();
      if (r.top + r.height / 2 < 0 || r.top + r.height / 2 > window.innerHeight) { await image(); r = e.getBoundingClientRect(); }
      const x = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
      const y = r.top + r.height / 2;
      if (y < 0 || y > window.innerHeight) { trouves.push(`inatteignable (hors de l’écran, impossible de faire défiler jusqu’à lui) : ${nom(e)} [milieu à ${Math.round(y)} px sur ${window.innerHeight}, zone visible ${Math.round(window.visualViewport?.height ?? -1)}]`); continue; }
      const dessus = document.elementFromPoint(x, y);
      // Un habillage posé dans le même cadre que le champ (flèche d'une liste, libellé flottant) fait partie du champ.
      const habillage = !!dessus && e.matches('input, select, textarea') && (e.closest('label')?.contains(dessus) || e.parentElement?.contains(dessus));
      if (dessus && dessus !== e && !e.contains(dessus) && !dessus.contains(e) && !habillage) {
        trouves.push(`masqué par ${nom(dessus)} : ${nom(e)}`);
      }
    }
    window.scrollTo(depart[0]!, depart[1]!);
    return [...new Set(trouves)];
  }, racine);
}

/** Ne garde que les défauts nouveaux (ceux de tailles-connus.ts sont déjà signalés). */
function trier(trouves: string[], ou: string) {
  const nouveaux: string[] = [];
  for (const d of trouves) {
    const cle = `${ou} : ${d}`;
    if (!CONNUS.some((c) => cle.includes(c))) nouveaux.push(d);
  }
  return nouveaux;
}

for (const t of TAILLES) {
  test.describe(`affichage : ${t.nom}`, () => {
    test.use({ viewport: { width: t.largeur, height: t.hauteur } });
    test.beforeEach(async ({ page }) => {
      // Texte agrandi dans les réglages du téléphone : Chrome Android grossit tout le texte de la page.
      if (t.racine) await page.addInitScript((pct) => { const s = document.createElement('style'); s.textContent = `html{font-size:${pct}%}`; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); }, t.racine);
      if (t.texte) await page.addInitScript((pct) => { const s = document.createElement('style'); s.textContent = `html{-webkit-text-size-adjust:${pct}%;text-size-adjust:${pct}%}`; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); }, t.texte);
    });

    test('toutes les pages : rien ne dépasse, rien n’est tronqué ni masqué', async ({ page }) => {
      test.setTimeout(240_000);
      await page.goto('/');
      await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
      expect.soft(trier(await defauts(page), 'accueil'), `accueil (${t.nom})`).toEqual([]);
      await entrerDemo(page);
      for (const cle of PAGES) {
        await page.goto(`/#/${cle}`);
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
        await page.waitForTimeout(350);
        expect.soft(trier(await defauts(page), cle), `page ${cle} (${t.nom})`).toEqual([]);
      }
    });

    test('mode Essentiel, tout déplié : rien ne dépasse', async ({ page }) => {
      test.setTimeout(240_000);
      await entrerDemo(page);
      for (const cle of ESSENTIEL) {
        await page.goto(`/#/${cle}`);
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
        await page.waitForTimeout(350);
        // Ce qui est replié fait partie de l'écran : on l'ouvre (les 6 premiers replis suffisent pour les longues listes).
        await page.evaluate(() => { [...document.querySelectorAll<HTMLDetailsElement>('#contenu-principal details')].slice(0, 6).forEach((d) => { d.open = true; }); });
        // Certains replis chargent leur contenu à l'ouverture.
        await expect(page.locator('#contenu-principal details[open]', { hasText: 'Chargement…' })).toHaveCount(0);
        await page.waitForTimeout(250);
        expect.soft(trier(await defauts(page), cle), `page ${cle} dépliée (${t.nom})`).toEqual([]);
      }
    });

    test('feuille ouverte sur écran bas : un avertissement reste visible, il ne passe pas sous la feuille', async ({ page }) => {
      test.skip(t.hauteur > 620, 'ne concerne que les écrans bas');
      await entrerDemo(page);
      const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
      await barre.getByRole('button', { name: 'Scanner' }).click();
      await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
      // Note vide : l'appli le dit, et ce message doit se voir au-dessus de la feuille.
      await page.getByRole('dialog').last().getByRole('button', { name: 'Noter', exact: true }).click();
      const toast = page.locator('.toast.attention').first();
      await expect(toast).toBeVisible();
      // Le corps d'une notification laisse passer les touchers : on vise son bouton de fermeture.
      const dessus = await toast.locator('.fermer-toast').evaluate((e) => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (e === h || e.contains(h)); });
      expect(dessus, 'avertissement au-dessus de la feuille').toBe(true);
    });

    test('menu, feuilles et fenêtres : tout tient dans l’écran', async ({ page }) => {
      test.setTimeout(180_000);
      await entrerDemo(page);
      const barre = page.getByRole('navigation', { name: 'Navigation rapide' });
      const fenetres: [string, () => Promise<void>][] = [
        ['menu', async () => { await ouvrirMenu(page); }],
        ['feuille Ajouter', async () => { await barre.getByRole('button', { name: 'Scanner' }).click(); }],
        ['feuille Écrire une note', async () => { await barre.getByRole('button', { name: 'Scanner' }).click(); await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click(); }],
        ['recherche', async () => { await page.getByRole('button', { name: /^Rechercher/ }).first().click(); }],
        ['suppression d’un véhicule', async () => { await page.goto('/#/garage'); await page.getByRole('button', { name: /^Supprimer/ }).first().click(); }],
        ['panneau document', async () => { await page.goto('/#/ateliers'); await page.locator('.ligne-visite').first().click(); }],
      ];
      for (const [nom, ouvrir] of fenetres) {
        await page.goto('/#/cockpit');
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
        const ouvert = await ouvrir().then(() => true).catch(() => false);
        expect.soft(ouvert, `${nom} (${t.nom}) : s’ouvre`).toBe(true);
        if (!ouvert) continue;
        await page.waitForTimeout(500);
        const racine = nom === 'menu' ? '#navigation-principale' : '[role="dialog"]';
        expect.soft(trier(await defauts(page, racine), nom), `${nom} (${t.nom})`).toEqual([]);
        // Le bouton qui referme la fenêtre doit être à l'écran sans faire défiler.
        if (nom !== 'menu') {
          const fermer = page.getByRole('dialog').last().getByRole('button', { name: /^Fermer/ }).first();
          if (await fermer.count()) {
            const b = await fermer.boundingBox();
            const visible = !!b && b.y >= 0 && b.y + b.height <= t.hauteur && b.x >= 0 && b.x + b.width <= t.largeur;
            expect.soft(trier(visible ? [] : ['bouton Fermer hors de l’écran'], nom), `${nom} (${t.nom}) : bouton Fermer à l’écran`).toEqual([]);
          }
        }
        await page.keyboard.press('Escape');
      }
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`l’essentiel (${theme === 'dark' ? 'thème sombre' : 'thème clair'}) : les quatre questions et la carte en retard tiennent dans l’écran, clavier ouvert compris`, async ({ page }) => {
        test.setTimeout(180_000);
        await page.emulateMedia({ colorScheme: theme });
        await page.goto('/');
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
        await page.getByRole('button', { name: /sans document|Décrire|pas de document/i }).first().click();
        const feuille = page.getByRole('dialog');
        await feuille.locator('input').nth(0).fill('Renault');
        await feuille.locator('input').nth(1).fill('Clio');
        await feuille.getByRole('button', { name: /Créer/ }).first().click();
        const reste = Math.round(t.hauteur * (t.largeur > t.hauteur ? 0.45 : 0.55));
        const aLEcran = async (cible: import('@playwright/test').Locator, hauteur: number) => {
          await cible.scrollIntoViewIfNeeded();
          const b = await cible.boundingBox();
          return !!b && b.y >= 0 && b.y + b.height <= hauteur + 1 && b.x >= 0 && b.x + b.width <= t.largeur + 1;
        };
        // Les quatre questions s'enchaînent ; chacune est mesurée telle qu'elle s'ouvre, puis avec le clavier.
        const reponses: [string, () => Promise<void>][] = [
          ['Vidange', async () => { await feuille.getByRole('button', { name: 'Il y a 2 ans' }).click(); }],
          ['Contrôle technique', async () => { await deplier(feuille); await feuille.locator('input[type=date]').fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)); await feuille.getByRole('button', { name: 'Enregistrer' }).click(); }],
          ['Plaquettes de frein', async () => { await feuille.getByRole('button', { name: 'Je ne sais pas' }).click(); }],
          ['Pneus', async () => { await deplier(feuille); await feuille.getByRole('radio', { name: 'Mesurés' }).click(); await deplier(feuille); await feuille.locator('input[inputmode=decimal]').fill('1,5'); await feuille.getByRole('button', { name: 'Aujourd’hui' }).click(); await feuille.locator('button[type=submit]').click(); }],
        ];
        for (const [question, repondre] of reponses) {
          await expect(feuille.getByRole('heading', { name: question, level: 2 })).toBeVisible();
          await page.waitForTimeout(400);
          expect.soft(trier(await defauts(page, '[role="dialog"]'), `question ${question}`), `question ${question} (${t.nom}, ${theme})`).toEqual([]);
          // Clavier ouvert sur le premier champ de saisie : le champ et le bouton qui valide restent atteignables.
          const champ = feuille.locator('input[inputmode], input[type=date]').first();
          if (await champ.count()) {
            await champ.focus();
            await page.setViewportSize({ width: t.largeur, height: reste });
            await page.waitForTimeout(250);
            expect.soft(await aLEcran(champ, reste), `question ${question} (${t.nom}, ${theme}) : champ visible clavier ouvert`).toBe(true);
            expect.soft(await aLEcran(feuille.locator('button[type=submit]').first(), reste), `question ${question} (${t.nom}, ${theme}) : bouton visible clavier ouvert`).toBe(true);
            await page.setViewportSize({ width: t.largeur, height: t.hauteur });
          }
          await repondre();
        }
        await expect(feuille).toHaveCount(0);
        // Cockpit avec deux retards, une échéance proche et une alerte de sécurité : les libellés les plus longs.
        await expect(page.locator('.carte-voiture-chiffres')).toContainText('En retard');
        await page.waitForTimeout(400);
        expect.soft(trier(await defauts(page), 'cockpit en retard'), `cockpit en retard (${t.nom}, ${theme})`).toEqual([]);
        // La feuille d'une échéance dépassée, avec son rappel réglable.
        await page.locator('.carte-essentiel').getByRole('button', { name: /Vidange/ }).click();
        await page.waitForTimeout(400);
        expect.soft(trier(await defauts(page, '[role="dialog"]'), 'vidange dépassée'), `vidange dépassée (${t.nom}, ${theme})`).toEqual([]);
      });
    }

    test('« Relever le compteur » : rien ne dépasse, et clavier ouvert le champ et « Enregistrer » restent visibles', async ({ page }) => {
      await entrerDemo(page);
      for (const f of await page.locator('.fermer-toast').all()) await f.click({ force: true }).catch(() => undefined);
      await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Scanner' }).click();
      await page.getByRole('dialog', { name: 'Scanner' }).getByRole('button', { name: /Relever le compteur/ }).click();
      const feuille = page.getByRole('dialog', { name: 'Relever le compteur' });
      await expect(feuille).toBeVisible();
      await page.waitForTimeout(400);
      expect.soft(trier(await defauts(page, '[role="dialog"]'), 'relevé du compteur'), `relevé du compteur (${t.nom})`).toEqual([]);
      const champ = feuille.locator('input[inputmode=numeric]');
      await champ.fill('97 500');
      await champ.focus();
      const reste = Math.round(t.hauteur * (t.largeur > t.hauteur ? 0.45 : 0.55));
      await page.setViewportSize({ width: t.largeur, height: reste });
      await page.waitForTimeout(400);
      for (const [nom, cible] of [['champ', champ], ['bouton Enregistrer', feuille.getByRole('button', { name: 'Enregistrer' })]] as const) {
        await cible.scrollIntoViewIfNeeded();
        const r = await cible.boundingBox();
        const dedans = !!r && r.y >= 0 && r.y + r.height <= reste + 1;
        expect.soft(dedans ? [] : [`compteur, clavier ouvert : ${nom} hors de l’écran`], `relevé du compteur, clavier ouvert (${t.nom})`).toEqual([]);
      }
      await page.setViewportSize({ width: t.largeur, height: t.hauteur });
    });

    test('clavier ouvert : le champ en cours de saisie et son bouton restent visibles', async ({ page }) => {
      test.setTimeout(180_000);
      await entrerDemo(page);
      // Le clavier d'un téléphone prend environ 45 % de la hauteur (bien plus en paysage) : Chrome Android réduit la page d'autant.
      const reste = Math.round(t.hauteur * (t.largeur > t.hauteur ? 0.45 : 0.55));
      const barre = page.getByRole('navigation', { name: 'Navigation rapide' });

      // Feuille « Écrire une note » : champ et bouton d'envoi visibles ensemble.
      await barre.getByRole('button', { name: 'Scanner' }).click();
      await page.getByRole('button', { name: /Noter un plein|Écrire une note/ }).click();
      const feuille = page.getByRole('dialog').last();
      await feuille.getByRole('textbox').first().focus();
      await page.setViewportSize({ width: t.largeur, height: reste });
      await page.waitForTimeout(400);
      for (const [nom, cible] of [['champ', feuille.getByRole('textbox').first()], ['bouton Noter', feuille.getByRole('button', { name: 'Noter', exact: true })]] as const) {
        const b = await cible.boundingBox();
        const dedans = !!b && b.y >= 0 && b.y + b.height <= reste + 1;
        const defaut = dedans ? [] : [`note, clavier ouvert : ${nom} hors de l’écran`];
        expect.soft(trier(defaut, 'clavier'), `feuille Écrire une note, clavier ouvert (${t.nom})`).toEqual([]);
      }
      await page.keyboard.press('Escape');
      await page.setViewportSize({ width: t.largeur, height: t.hauteur });

      // Sur chaque page : chaque champ de saisie, une fois touché, n'est pas caché par la barre du bas ni par un bandeau.
      for (const cle of PAGES) {
        await page.goto(`/#/${cle}`);
        await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
        await page.setViewportSize({ width: t.largeur, height: reste });
        await page.waitForTimeout(250);
        const caches = await page.evaluate(() => {
          const res: string[] = [];
          for (const e of document.querySelectorAll<HTMLElement>('#contenu-principal input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), #contenu-principal textarea, #contenu-principal select')) {
            const s = getComputedStyle(e);
            if (!e.offsetParent || s.visibility === 'hidden' || e.closest('details:not([open]) > :not(summary), [aria-hidden="true"]')) continue;
            e.focus();
            e.scrollIntoView({ block: 'center' });
            const r = e.getBoundingClientRect();
            const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            const nom = (e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.getAttribute('name') || e.tagName).replace(/\d+/g, '#').slice(0, 40);
            if (r.top < 0 || r.bottom > window.innerHeight) res.push(`champ « ${nom} » hors de l’écran, clavier ouvert`);
            else if (dessus && dessus !== e && !e.contains(dessus) && !dessus.contains(e) && !e.closest('label')?.contains(dessus) && !e.parentElement?.contains(dessus)) res.push(`champ « ${nom} » caché, clavier ouvert, par ${dessus.tagName.toLowerCase()}.${dessus.classList[0] ?? ''}`);
          }
          return [...new Set(res)];
        });
        expect.soft(trier(caches, cle), `page ${cle}, clavier ouvert (${t.nom})`).toEqual([]);
        await page.setViewportSize({ width: t.largeur, height: t.hauteur });
      }
    });
  });
}
