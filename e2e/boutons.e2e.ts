import { test, expect, entrerDemo, ouvrir as ouvrirAppli, choisirFichier, texte, selecteurOuChoix } from './outils.js';
import type { Locator, Page } from '@playwright/test';

/**
 * Chaque bouton de chaque page, en démo, puis chaque bouton des fenêtres et feuilles qu'ils ouvrent :
 * un toucher doit produire un effet visible (contenu modifié, navigation, fenêtre, sélecteur de fichier,
 * téléchargement, nouvel onglet). Sinon c'est un « bouton mort ».
 */
const PAGES = ['garage', 'cockpit', 'agenda', 'historique', 'entretien', 'couts', 'energie', 'dossier', 'demarches', 'achat', 'comparer', 'ateliers', 'validation', 'journal', 'personnaliser', 'decouvrir'];

/** Boutons qui ne doivent pas être touchés à l'aveugle : testés dans leurs propres parcours. */
const EXCLUS = /Quitter la démo|Effacer tout|Supprimer définitivement|Restaurer|Tout effacer/i;
/** Effet nul attendu : onglet ou choix déjà actif. */
const SANS_EFFET_NORMAL = (b: { pressed: string | null; selected: string | null; checked: string | null; current: string | null }) =>
  b.pressed === 'true' || b.selected === 'true' || b.checked === 'true' || !!b.current;

const empreinte = (page: Page) => page.evaluate(() => {
  const s = document.body.innerHTML;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `${location.hash}|${s.length}|${h}|${document.activeElement?.outerHTML.slice(0, 80)}`;
});

/** Nom lisible du bouton, ou null s'il a disparu entre-temps (fenêtre qui se referme, liste qui se recompose). */
const nomDe = async (b: Locator, i: number): Promise<string | null> => {
  try {
    const t = { timeout: 3_000 };
    return ((await b.getAttribute('aria-label', t)) || (await b.innerText(t).catch(() => '')).trim() || (await b.getAttribute('title', t)) || `bouton ${i}`).replace(/\s+/g, ' ').slice(0, 70);
  } catch { return null; }
};

/** Bouton dans un repli fermé (<details>) : invisible pour l'utilisateur tant qu'il n'a pas ouvert le repli. */
const replie = (b: Locator) => b.evaluate((e) => !!e.closest('details:not([open])') && !e.closest('summary')).catch(() => true);

async function revenir(page: Page, cle: string) {
  for (let i = 0; i < 4 && (await page.getByRole('dialog').count()); i++) await page.keyboard.press('Escape');
  if (!page.url().endsWith(`#/${cle}`)) await page.goto(`/#/${cle}`);
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0);
}

/** Touche un bouton ; renvoie un défaut s'il ne se passe rien, et si une fenêtre s'est ouverte. */
async function toucher(page: Page, b: Locator, nom: string) {
  // Un exemple à toucher dont le texte est déjà celui du champ (feuille « Noter » ouverte par ce même exemple) : rien à changer.
  const dejaSaisi = await b.evaluate((el) => {
    const champ = el.closest('[role="dialog"]')?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not([type=hidden]), textarea');
    return !!champ && champ.value.trim() !== '' && champ.value.trim() === (el.textContent ?? '').trim();
  }).catch(() => false);
  // Le bouton peut disparaître entre son repérage et sa lecture (fenêtre qui se recompose, CI lente) : ce n'est pas une panne.
  const t = { timeout: 3_000 };
  const etat = await (async () => ({ pressed: await b.getAttribute('aria-pressed', t), selected: await b.getAttribute('aria-selected', t), checked: await b.getAttribute('aria-checked', t), current: await b.getAttribute('aria-current', t) }))().catch(() => null);
  if (!etat) return { defaut: null, ouvreFenetre: false };
  const dialoguesAvant = await page.getByRole('dialog').count();
  const avant = await empreinte(page);
  let evenement = false;
  const marquer = () => { evenement = true; };
  page.on('filechooser', marquer); page.on('download', marquer); page.on('popup', marquer);
  let defaut: string | null = null;
  // Comme un doigt : on fait défiler jusqu'à avoir le bouton au milieu de l'écran, puis on touche.
  // Une feuille qui monte encore du bas (animation de 0,2 s) n'est pas encore sous le doigt : on attend qu'elle soit posée.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)))).catch(() => undefined);
  // Défilement immédiat (pas l'animation douce de la page), refait si la fenêtre bougeait encore : on mesure l'écran posé.
  const centrer = () => b.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })).catch(() => undefined);
  await centrer();
  // Ce qu'un doigt toucherait réellement au centre du bouton : le bouton lui-même, ou autre chose posé dessus.
  const sonder = () => b.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (t === el || el.contains(t)) return null;
    return `${t?.closest('.toasts') ? 'notification ' : ''}${Math.round(r.top)}/${innerHeight} ${t?.outerHTML.slice(0, 90) ?? 'hors écran'}`;
  }).catch(() => 'bouton disparu');
  let dessus = await sonder();
  // Encore hors de l'écran (fenêtre qui se positionnait pendant le défilement) : une image plus tard, on recentre et on regarde de nouveau.
  if (dessus?.endsWith('hors écran')) { await page.waitForTimeout(250); await centrer(); dessus = await sonder(); }
  // Une notification passagère posée sur un bouton du bas de page n'est pas un bouton mort : comme l'utilisateur, on la ferme (sa croix doit marcher) et on regarde de nouveau.
  if (dessus?.startsWith('notification ')) {
    for (const croix of await page.locator('.toasts .fermer-toast').all()) await croix.click({ timeout: 2_000 }).catch(() => undefined);
    await page.waitForTimeout(200);
    dessus = await sonder();
  }
  if (dessus) defaut = `« ${nom} » : impossible à toucher (au doigt : ${dessus})`;
  // Le doigt n'attend pas que la page soit « stable » au pixel près (Safari émulé ne l'est jamais tout à fait) :
  // une fois vérifié que rien ne recouvre le bouton, on le touche directement.
  else await b.click({ force: true, timeout: 3_000 }).catch((e) => { defaut = `« ${nom} » : impossible à toucher (${(e as Error).message.split('\n')[0]})`; });
  await page.waitForTimeout(250);
  page.off('filechooser', marquer); page.off('download', marquer); page.off('popup', marquer);
  if (!defaut && !evenement && !dejaSaisi && !SANS_EFFET_NORMAL(etat) && (await empreinte(page)) === avant) defaut = `« ${nom} » : aucun effet visible`;
  const ouvreFenetre = (await page.getByRole('dialog').count()) > dialoguesAvant;
  // Une fenêtre sans rôle « dialog » : ni Échap ni Retour ne la ferment, les lecteurs d'écran ne la voient pas.
  if (!defaut && (await page.locator('.voile:not(:has([role="dialog"]))').count())) defaut = `« ${nom} » : ouvre une fenêtre qui n'est pas un vrai dialogue (Échap sans effet)`;
  return { defaut, ouvreFenetre };
}

/** Touche chaque bouton de la page, puis chaque bouton des fenêtres qu'ils ouvrent ; renvoie les boutons morts. */
async function boutonsMorts(page: Page, cle: string): Promise<string[]> {
    await page.goto(`/#/${cle}`);
    await page.waitForTimeout(500);
    const zone = page.locator('#contenu-principal .contenu');
    const n = await zone.getByRole('button').count();
    const defauts: string[] = [];
    const vus = new Set<string>();
    const ouvreurs: string[] = [];
    for (let i = 0; i < n; i++) {
      await revenir(page, cle);
      const b = zone.getByRole('button').nth(i);
      if (!(await b.count()) || !(await b.isVisible()) || !(await b.isEnabled({ timeout: 2_000 }).catch(() => false)) || (await replie(b))) continue;
      const nom = await nomDe(b, i);
      if (nom === null) continue;
      if (EXCLUS.test(nom) || vus.has(nom)) continue;
      vus.add(nom);
      const r = await toucher(page, b, nom);
      if (r.defaut) defauts.push(r.defaut);
      if (r.ouvreFenetre) ouvreurs.push(nom);
    }

    // Deuxième niveau : les boutons à l'intérieur de chaque fenêtre ou feuille ouverte depuis la page.
    for (const ouvreur of ouvreurs) {
      const ouvrir = async () => {
        await revenir(page, cle);
        await zone.getByRole('button', { name: ouvreur, exact: true }).first().click({ timeout: 5_000 });
        await expect(page.getByRole('dialog').last()).toBeVisible();
      };
      await ouvrir().catch(() => undefined);
      if (!(await page.getByRole('dialog').count())) continue;
      const m = await page.getByRole('dialog').last().getByRole('button').count();
      const vusFenetre = new Set<string>();
      for (let j = 0; j < m; j++) {
        if (!(await page.getByRole('dialog').count())) await ouvrir().catch(() => undefined);
        const b = page.getByRole('dialog').last().getByRole('button').nth(j);
        if (!(await b.count()) || !(await b.isVisible()) || !(await b.isEnabled({ timeout: 2_000 }).catch(() => false))) continue;
        const nom = await nomDe(b, j);
        if (nom === null) continue;
        if (EXCLUS.test(nom) || vusFenetre.has(nom)) continue;
        vusFenetre.add(nom);
        const r = await toucher(page, b, `${ouvreur} › ${nom}`);
        if (r.defaut) defauts.push(r.defaut);
        await revenir(page, cle);
      }
    }
    return defauts;
}

for (const cle of PAGES) {
  test(`page ${cle} : aucun bouton mort, fenêtres comprises`, async ({ page, context }) => {
    test.setTimeout(600_000);
    context.on('page', (p) => void p.close().catch(() => undefined));
    await entrerDemo(page);
    expect(await boutonsMorts(page, cle), `boutons sans effet sur la page ${cle}`).toEqual([]);
  });
}

/**
 * Nouvel utilisateur en mode simple, juste après sa carte grise : la carte « L'essentiel » pose ses quatre questions,
 * l'agenda et le garage sont presque vides. Ce sont d'autres boutons que ceux de la démo, à toucher de même.
 */
for (const cle of ['cockpit', 'garage', 'agenda']) {
  test(`nouvel utilisateur, page ${cle} : aucun bouton mort, fenêtres comprises`, async ({ page, context }) => {
    test.setTimeout(600_000);
    context.on('page', (p) => void p.close().catch(() => undefined));
    await ouvrirAppli(page);
    const fenetre = page.getByRole('dialog');
    const selecteur = await selecteurOuChoix(page, page.getByRole('button', { name: /Charger un document/ }));
    if (selecteur) await selecteur.setFiles(texte('carte-grise.txt'));
    else await choisirFichier(page, fenetre.getByRole('button', { name: /PDF|fichier/i }).first(), texte('carte-grise.txt'));
    await fenetre.getByRole('button', { name: /Oui, enregistrer|Créer (mon véhicule|ma voiture)/ }).click({ timeout: 60_000 });
    await expect(fenetre.getByRole('heading', { name: 'C’est prêt !' })).toBeVisible();
    await fenetre.getByRole('button', { name: 'Aller à l’accueil' }).click();
    await expect(fenetre).toHaveCount(0);
    expect(await boutonsMorts(page, cle), `boutons sans effet sur la page ${cle} d’un nouvel utilisateur`).toEqual([]);
  });
}
