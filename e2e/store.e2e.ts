import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import { test, expect, entrerDemo, ouvrir, photo } from './outils.js';

/**
 * Application installée depuis un store (emballage Capacitor) : les rappels deviennent des notifications programmées
 * dans le téléphone. Le vrai pont JavaScript de Capacitor Android est chargé dans la page ; seul le côté système
 * (le module natif de notifications) est simulé : il retient ce que l'application lui demande de programmer.
 */
const pont = readFileSync(createRequire(import.meta.url).resolve('@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');

interface Programmee { id: number; title: string; body: string; schedule: { at: string }; isExactNotification?: boolean; channelId?: string; extra: { cle: string; vehiculeId: string } }
interface Telephone { permission: string; enAttente: Programmee[]; canaux: { id: string; name: string; importance?: number; vibration?: boolean }[]; demandes: number; minimisations: number; scans: number; optionsScan: Record<string, unknown> | null }

/**
 * Scanner de documents du système simulé : « page » rend la photo donnée comme une page scannée, « annule » imite la
 * personne qui referme le scanner, « absent » un téléphone sans services Google (le module répond « non disponible »).
 */
type Scanner = { page: string } | 'annule' | 'absent';

async function installerTelephone(page: Page, permission: 'prompt' | 'granted' | 'denied' = 'prompt', accorde = true, scanner: Scanner = 'absent', plateforme: 'android' | 'ios' = 'android') {
  await page.addInitScript(({ pont, permission, accorde, scanner, plateforme }) => {
    const tel = { permission, enAttente: [] as { id: number }[], demandes: 0, minimisations: 0, ecouteRetour: '', scans: 0, optionsScan: null as unknown, partages: [] as { chemin: string; nom: string; type: string }[], ecoutePartage: '', recuperations: 0, ecoutesOuverture: [] as string[], lancement: '', ecouteNotification: '', canaux: [] as { id: string }[] };
    // Toucher d'une notification, tel que le système l'annonce à la page.
    (window as unknown as { __toucherNotification: (n: unknown) => void }).__toucherNotification = (notification) => w.Capacitor.fromNative({ callbackId: tel.ecouteNotification, pluginId: 'LocalNotifications', methodName: 'addListener', success: true, save: true, data: { actionId: 'tap', notification } });
    // iPhone, « Ouvrir dans Cockpit » : iOS prévient la page par une adresse file:// (au lancement ou application ouverte).
    (window as unknown as { __ouvrirIos: (url: string, auLancement: boolean) => void }).__ouvrirIos = (url, auLancement) => {
      if (auLancement) { tel.lancement = url; return; }
      for (const callbackId of tel.ecoutesOuverture) w.Capacitor.fromNative({ callbackId, pluginId: 'App', methodName: 'addListener', success: true, save: true, data: { url } });
    };
    // Les fichiers de l'application sont servis par le moteur de la vue web sous cette adresse.
    (window as unknown as { WEBVIEW_SERVER_URL: string }).WEBVIEW_SERVER_URL = location.origin;
    // Partage reçu du système : avant l'ouverture (intention de lancement) ou pendant (le module prévient la page).
    (window as unknown as { __partager: (f: { b64: string; nom: string; type: string }[]) => void }).__partager = (fichiers) => {
      for (const f of fichiers) tel.partages.push({ chemin: `data:${f.type};base64,${f.b64}`, nom: f.nom, type: f.type });
      if (tel.ecoutePartage) w.Capacitor.fromNative({ callbackId: tel.ecoutePartage, pluginId: 'PartageRecu', methodName: 'addListener', success: true, save: true, data: {} });
    };
    const w = window as unknown as { __telephone: typeof tel; androidBridge: unknown; Capacitor: { fromNative(r: unknown): void; PluginHeaders: unknown } };
    w.__telephone = tel;
    const methodes: Record<string, (o: { notifications?: { id: number }[] }) => unknown> = {
      checkPermissions: () => ({ display: tel.permission }),
      requestPermissions: () => { tel.demandes++; tel.permission = accorde ? 'granted' : 'denied'; return { display: tel.permission }; },
      getPending: () => ({ notifications: tel.enAttente }),
      createChannel: (o) => { const c = o as unknown as { id: string }; tel.canaux = tel.canaux.filter((x) => x.id !== c.id).concat(c); return {}; },
      schedule: (o) => { for (const n of o.notifications ?? []) { tel.enAttente = tel.enAttente.filter((x) => x.id !== n.id); tel.enAttente.push(n); } return { notifications: (o.notifications ?? []).map((n) => ({ id: n.id })) }; },
      cancel: (o) => { const ids = new Set((o.notifications ?? []).map((n) => n.id)); tel.enAttente = tel.enAttente.filter((x) => !ids.has(x.id)); return {}; },
    };
    // Même pont JavaScript sur les deux systèmes : il parle à Android par `androidBridge`, à l'iPhone par `webkit`.
    const systeme = {
      postMessage(message: string | object) {
        const m = (typeof message === 'string' ? JSON.parse(message) : message) as { callbackId: string; pluginId: string; methodName: string; options: { notifications?: { id: number }[]; eventName?: string } };
        // Module « App » du système : il prévient la page quand le bouton Retour d'Android est pressé.
        if (m.pluginId === 'App') {
          if (m.methodName === 'addListener' && m.options.eventName === 'backButton') tel.ecouteRetour = m.callbackId;
          if (m.methodName === 'addListener' && m.options.eventName === 'appUrlOpen') tel.ecoutesOuverture.push(m.callbackId);
          if (m.methodName === 'getLaunchUrl') setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: 'App', methodName: 'getLaunchUrl', success: true, data: tel.lancement ? { url: tel.lancement } : {} }), 5);
          if (m.methodName === 'minimizeApp') { tel.minimisations++; setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: 'App', methodName: 'minimizeApp', success: true, data: {} }), 5); }
          return;
        }
        // Module PartageRecu (Android) : documents reçus par « Partager », remis une fois puis oubliés.
        if (m.pluginId === 'PartageRecu') {
          if (m.methodName === 'addListener') { tel.ecoutePartage = m.callbackId; return; }
          if (m.methodName === 'recuperer') {
            const fichiers = tel.partages.splice(0);
            tel.recuperations++;
            setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: true, data: { fichiers } }), 5);
          }
          return;
        }
        if (m.pluginId === 'DocumentScanner' && m.methodName === 'scanDocument') {
          tel.scans++;
          tel.optionsScan = m.options;
          const reponse = scanner === 'absent'
            ? { success: false, error: { message: 'Document scanner is not available on this device' } }
            : { success: true, data: scanner === 'annule' ? { status: 'cancel' } : { status: 'success', scannedImages: [`data:image/jpeg;base64,${scanner.page}`] } };
          setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, ...reponse }), 5);
          return;
        }
        if (m.pluginId === 'LocalNotifications' && m.methodName === 'addListener' && m.options.eventName === 'localNotificationActionPerformed') { tel.ecouteNotification = m.callbackId; return; }
        if (m.pluginId !== 'LocalNotifications' || !methodes[m.methodName]) return;
        // Android 7 : pas de canaux, le module refuse l'appel (« unavailable »).
        if (m.methodName === 'createChannel' && (window as unknown as { __android7?: boolean }).__android7) {
          setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: false, error: { message: 'Not available on this device', code: 'UNAVAILABLE' } }), 5);
          return;
        }
        const data = methodes[m.methodName]!(m.options);
        setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: true, data }), 5);
      },
    };
    if (plateforme === 'ios') (w as unknown as { webkit: unknown }).webkit = { messageHandlers: { bridge: systeme } };
    else w.androidBridge = systeme;
    (0, eval)(pont);
    const entete = (name: string, noms: string[]) => ({ name, methods: [...noms, 'addListener', 'removeListener'].map((n) => ({ name: n, rtype: n.endsWith('Listener') ? 'callback' : 'promise' })) });
    w.Capacitor.PluginHeaders = [entete('LocalNotifications', Object.keys(methodes)), entete('App', ['minimizeApp', 'getLaunchUrl']), entete('DocumentScanner', ['scanDocument']), entete('PartageRecu', ['recuperer'])];
    // Pression du bouton Retour d'Android, telle que le système l'annonce à la page (avec « peut-on revenir en arrière ? »).
    (w as unknown as { __retour: () => boolean }).__retour = () => {
      if (!tel.ecouteRetour) return false;
      const canGoBack = (window as unknown as { navigation: { canGoBack: boolean } }).navigation.canGoBack;
      w.Capacitor.fromNative({ callbackId: tel.ecouteRetour, pluginId: 'App', methodName: 'addListener', success: true, save: true, data: { canGoBack } });
      return true;
    };
  }, { pont, permission, accorde, scanner, plateforme });
}
const telephone = (page: Page) => page.evaluate(() => (window as unknown as { __telephone: Telephone }).__telephone);

// Le serveur de test applique la CSP du site, qui interdit eval : le pont est injecté par le test, pas par le site.
test.use({ bypassCSP: true });


/** Premier document lu : selon la version, on confirme la voiture (« Oui, enregistrer », « Créer ma voiture »), ou elle est
 *  déjà rangée « à confirmer » et l'écran du document lu s'affiche. On attend l'un ou l'autre, et on confirme s'il le faut. */
async function creerSiDemande(page: import('@playwright/test').Page) {
  const creer = page.getByRole('button', { name: /Créer (mon véhicule|ma voiture)|Oui, enregistrer/ });
  const deja = page.getByRole('button', { name: /Voir ce qui a été lu/ }).or(page.getByRole('button', { name: 'Confirmer l’identité' }));
  await creer.or(deja).first().waitFor({ timeout: 180_000 });
  if (await creer.count()) await creer.first().click();
}

test.describe('application installée : notifications du téléphone', () => {
  test('rien n’est demandé ni programmé à l’ouverture', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    const tel = await telephone(page);
    expect(tel.demandes).toBe(0);
    expect(tel.enAttente).toHaveLength(0);
  });

  test('« Me prévenir » demande l’autorisation puis programme les alertes, un mois puis une semaine avant, à 9 h, sans plaque', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    // Le lien dit ce qu'il fait ici : une notification du téléphone, pas un fichier de calendrier.
    await expect(page.locator('.essentiel-prevenir')).toContainText('Une notification sur ce téléphone');
    await expect(page.locator('.essentiel-prevenir')).not.toContainText('calendrier');
    // Sur la feuille d'une échéance aussi (déplacé d'essentiel.e2e : un faux Capacitor ne survit pas au chargement du module).
    await page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click();
    await expect(page.getByRole('dialog').getByRole('link', { name: 'Me prévenir sur ce téléphone' })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('link', { name: /dans mon calendrier/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    const tel = await telephone(page);
    expect(tel.demandes).toBe(1);
    expect(tel.enAttente.length).toBeGreaterThan(0);
    for (const n of tel.enAttente) {
      // Délai et tournure viennent du cœur : « dans 4 semaines », « demain »… puis la voiture et la date.
      // Relances d'une échéance dépassée (« en retard de 37 jours ») : venues du cœur avec la PR 119.
      expect(n.title).toMatch(/ (dans \d+ (semaines|jours)|dans (un mois|une semaine)|demain|aujourd’hui|en retard de \d+ jours?)$/);
      // « avant le 3 mars », « jusqu’au… », « vers le… » (échéance en km), « en mars 2027 » (date au mois)…
      expect(n.body).toMatch(/ · .*\d{4}$/);
      expect(n.body).not.toMatch(/[A-Z]{2}-\d{3}-[A-Z]{2}/);
      const quand = new Date(n.schedule.at);
      expect(quand.getTime()).toBeGreaterThan(Date.now());
      expect(await page.evaluate((iso) => new Date(iso).getHours(), n.schedule.at)).toBe(9);
      expect(Number.isInteger(n.id) && n.id > 0 && n.id < 2 ** 31).toBe(true);
      // Sinon le module Android ouvre l'écran « Alarmes et rappels » à chaque programmation (défaut du module : exact).
      expect(n.isExactNotification).toBe(false);
      // Canal « Échéances » : son de notification ordinaire, pas le son d'alarme du canal « Default » du module.
      expect(n.channelId).toBe('echeances');
    }
    expect(new Set(tel.enAttente.map((n) => n.id)).size).toBe(tel.enAttente.length);
    expect(tel.canaux).toEqual([expect.objectContaining({ id: 'echeances', name: 'Échéances de la voiture', importance: 3, vibration: true })]);
  });

  test('le réglage « Me prévenir » choisit ce qui sonne : sans « un mois avant », avec « le jour même », reprogrammé aussitôt', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    const delais = async () => new Set((await telephone(page)).enAttente.map((n) => (n as unknown as { extra: { cle: string } }).extra.cle.split('|').pop()));
    await expect.poll(async () => (await delais()).has('30')).toBe(true);
    expect((await delais()).has('0')).toBe(false);
    // Même chemin que la page Réglages : le choix est écrit puis annoncé à l'application.
    await page.evaluate(() => {
      const choix = { unMois: false, uneSemaine: true, jourMeme: true };
      localStorage.setItem('prevenir', JSON.stringify(choix));
      window.dispatchEvent(new CustomEvent('cockpit:prevenir', { detail: choix }));
    });
    await expect.poll(async () => (await delais()).has('30')).toBe(false);
    const apres = await delais();
    expect(apres.has('7')).toBe(true);
    expect(apres.has('0')).toBe(true);
  });

  test('alertes programmées par une version précédente (canal « Default ») : annulées une fois, puis reprogrammées sur « Échéances »', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    const avant = (await telephone(page)).enAttente.length;
    // Téléphone mis à jour depuis un APK sans canal : une alerte d'avant, et pas encore de marque de migration.
    await page.evaluate(() => {
      const w = window as unknown as { __telephone: { enAttente: { id: number }[] } };
      w.__telephone.enAttente.push({ id: 424242, title: 'Ancienne', body: 'x', schedule: { at: new Date(Date.now() + 864e5).toISOString() } } as unknown as { id: number });
      localStorage.removeItem('notifications-canal');
      window.dispatchEvent(new CustomEvent('cockpit:prevenir'));
    });
    await expect.poll(async () => (await telephone(page)).enAttente.some((n) => n.id === 424242)).toBe(false);
    const apres = (await telephone(page)).enAttente;
    expect(apres.length).toBe(avant);
    for (const n of apres) expect(n.channelId).toBe('echeances');
  });

  test('Android 7, sans canaux : les rappels sont quand même programmés', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { __android7: boolean }).__android7 = true; });
    await installerTelephone(page);
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    await expect.poll(async () => (await telephone(page)).enAttente.length).toBeGreaterThan(0);
  });

  test('une échéance qui change est reprogrammée : l’ancienne alerte est annulée, jamais de doublon', async ({ page }) => {
    await installerTelephone(page, 'granted');
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    const avant = (await telephone(page)).enAttente;
    await page.locator('.essentiel-ligne', { hasText: 'Vidange' }).click();
    // La feuille a changé de forme d'une version de l'interface à l'autre : « C'est fait », ou le raccourci « Aujourd'hui ».
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await expect(feuille).toBeVisible();
    const cestFait = feuille.getByRole('button', { name: 'C’est fait' });
    if (await cestFait.count()) await cestFait.click();
    else {
      await feuille.getByRole('button', { name: 'Aujourd’hui' }).click(); // raccourci : enregistre et ferme…
      // … ou, selon la version, choisit la date et attend « Enregistrer ».
      const enregistrer = feuille.getByRole('button', { name: 'Enregistrer' });
      if (await feuille.count() && await enregistrer.count()) await enregistrer.click();
    }
    await expect(feuille).toHaveCount(0);
    // La vidange vient d'être faite : ses alertes partent à l'an prochain.
    // On attend que les anciennes alertes de vidange soient remplacées, puis la nouvelle échéance doit être plus loin
    // (au plus tard à un an, plus tôt si les 15 000 km tombent avant au rythme de la voiture).
    const vidange = (l: Programmee[]) => l.filter((n) => /^Vidange/.test(n.title));
    const premiere = (l: Programmee[]) => Math.min(...vidange(l).map((n) => new Date(n.schedule.at).getTime()));
    const clesVidangeAvant = vidange(avant).map((n) => n.extra.cle);
    await expect.poll(async () => vidange((await telephone(page)).enAttente).some((n) => clesVidangeAvant.includes(n.extra.cle))).toBe(false);
    const apres = (await telephone(page)).enAttente;
    expect(premiere(apres)).toBeGreaterThan(premiere(avant));
    expect(premiere(apres)).toBeGreaterThan(Date.now() + 120 * 86_400_000);
    expect(apres.filter((n) => /^Vidange/.test(n.title))).toHaveLength(2);
    expect(new Set(apres.map((n) => n.extra.cle)).size).toBe(apres.length);
    const clesAvant = avant.filter((n) => /^Vidange/.test(n.title)).map((n) => n.extra.cle);
    for (const cle of clesAvant) expect(apres.map((n) => n.extra.cle)).not.toContain(cle);
  });

  test('toucher une notification ouvre le cockpit de la voiture concernée', async ({ page }) => {
    await installerTelephone(page, 'granted');
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    const tel = await telephone(page);
    const actuelle = await page.evaluate(() => localStorage.getItem('vehicule'));
    // La démo a plusieurs voitures : on touche l'alerte d'une autre que celle affichée.
    const autre = tel.enAttente.find((n) => n.extra.vehiculeId !== actuelle)!;
    expect(autre).toBeTruthy();
    const titreAvant = await page.title();
    await page.evaluate(() => { location.hash = '#/agenda'; });
    await expect.poll(async () => !!((await telephone(page)) as unknown as { ecouteNotification: string }).ecouteNotification).toBe(true);
    await page.evaluate((n) => (window as unknown as { __toucherNotification: (n: unknown) => void }).__toucherNotification(n), autre);
    await expect(page).toHaveURL(/#\/cockpit$/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('vehicule'))).toBe(autre.extra.vehiculeId);
    // Le cockpit affiché est bien celui de l'autre voiture.
    await expect.poll(() => page.title()).toMatch(/^Cockpit · /);
    expect(await page.title()).not.toBe(titreAvant);
  });

  test('autorisation refusée : rien n’est programmé, et c’est dit', async ({ page }) => {
    await installerTelephone(page, 'prompt', false);
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Notifications non autorisées|Notifications refusées/ })).toBeVisible();
    expect((await telephone(page)).enAttente).toHaveLength(0);
  });

  test('notifications refusées : l’accueil et Réglages le disent, avec le chemin ; autorisées ensuite, « Réessayer » les programme', async ({ page }) => {
    await installerTelephone(page, 'prompt', false);
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: 'Notifications non autorisées' })).toContainText('Paramètres du téléphone › Applications › Cockpit auto › Notifications');
    await expect(page.locator('.essentiel-prevenir')).toContainText('Notifications bloquées');
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Réglages' }).click();
    await expect(page.locator('.reglages-etat')).toContainText('Le téléphone bloque les notifications');
    // L'utilisateur les autorise dans les réglages du téléphone, revient, et touche « Réessayer ».
    await page.evaluate(() => { (window as unknown as { __telephone: { permission: string } }).__telephone.permission = 'granted'; document.dispatchEvent(new Event('visibilitychange')); });
    await page.getByRole('link', { name: /Réessayer|Activer les notifications/ }).click();
    await expect(page.locator('.reglages-etat')).toContainText('Notifications activées sur ce téléphone');
    await expect.poll(async () => (await telephone(page)).enAttente.length).toBeGreaterThan(0);
    // Activées : l'accueil ne propose plus rien, il reste aux rendez-vous.
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Accueil' }).click();
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    await expect(page.locator('.essentiel-prevenir')).toHaveCount(0);
  });

  test('nouveau téléphone (autorisation déjà donnée, jamais activées ici) : Réglages dit qu’elles ne sont pas activées', async ({ page }) => {
    await installerTelephone(page, 'granted');
    await entrerDemo(page);
    await expect(page.locator('.essentiel-prevenir')).toContainText('Une notification sur ce téléphone');
    await page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('button', { name: 'Réglages' }).click();
    await expect(page.locator('.reglages-etat')).toContainText('ne sont pas activées sur ce téléphone');
    await page.getByRole('link', { name: 'Activer les notifications' }).click();
    await expect(page.locator('.reglages-etat')).toContainText('Notifications activées sur ce téléphone');
    expect((await telephone(page)).demandes).toBe(0);
  });

  test('diagnostic : « Essayer » programme une notification d’essai, que la reprogrammation des alertes n’annule pas', async ({ page }) => {
    await installerTelephone(page, 'granted');
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ })).toBeVisible();
    await page.evaluate(() => { location.hash = '#/agenda'; });
    await page.getByRole('button', { name: 'Essayer' }).click();
    await expect(page.locator('.toast', { hasText: 'Notification d’essai dans 10 secondes' })).toBeVisible();
    const essai = (await telephone(page)).enAttente.find((n) => n.id === 0x7fffffff);
    expect(essai?.title).toBe('Essai de notification');
    expect(essai?.isExactNotification).toBe(false);
    expect(essai?.channelId).toBe('echeances');
    const dans = new Date(essai!.schedule.at).getTime() - Date.now();
    expect(dans).toBeGreaterThan(0);
    expect(dans).toBeLessThan(11_000);
  });
});

test.describe('application installée : bouton Retour d’Android', () => {
  const retour = (page: Page) => page.evaluate(() => (window as unknown as { __retour: () => boolean }).__retour());

  test('il ferme la feuille, revient à l’écran précédent, puis met l’application en arrière-plan', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    await expect.poll(async () => !!((await telephone(page)) as unknown as { ecouteRetour: string }).ecouteRetour).toBe(true);
    // Une feuille ouverte : Retour la ferme, sans changer d'écran.
    await page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const adresse = page.url();
    expect(await retour(page)).toBe(true);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(page.url()).toBe(adresse);
    // Un autre écran : Retour revient au précédent.
    await page.evaluate(() => { location.hash = '#/agenda'; });
    await expect(page).toHaveURL(/#\/agenda/);
    await retour(page);
    await expect(page).toHaveURL(adresse);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    // Plus rien derrière : en quelques pressions l'application passe en arrière-plan, sans page blanche ni boucle.
    let pressions = 0;
    while ((await telephone(page)).minimisations === 0 && pressions < 8) { await retour(page); await page.waitForTimeout(250); pressions++; }
    expect((await telephone(page)).minimisations).toBeGreaterThan(0);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
  });
});

/**
 * Application iPhone : la vue web embarquée n'a pas de service worker, donc personne ne relaie les adresses /api/….
 * L'image de l'original doit quand même s'afficher (demandée au moteur de la page, rendue par une adresse locale).
 * Simulé ici : service worker interdit et plateforme annoncée « ios » ; ce n'est pas un iPhone.
 */
test.describe('application iPhone : sans service worker', () => {
  test.use({ serviceWorkers: 'block' });
  test('l’original d’un document lu s’affiche', async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript(() => {
      const w = window as unknown as { webkit: unknown; Capacitor: unknown };
      w.webkit = { messageHandlers: { bridge: { postMessage() { /* rien : aucun module du système ici */ } } } };
      w.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
    });
    await ouvrir(page);
    await page.getByRole('button', { name: /voiture de démo/i }).waitFor();
    const b64 = readFileSync(photo('controle-technique--net.jpg')).toString('base64');
    await page.evaluate((b64) => {
      const champ = document.querySelector('input[type=file]') as HTMLInputElement;
      const transfert = new DataTransfer();
      transfert.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'controle-technique.jpg', { type: 'image/jpeg' }));
      champ.files = transfert.files;
      champ.dispatchEvent(new Event('change', { bubbles: true }));
    }, b64);
    await creerSiDemande(page);
    await page.getByRole('button', { name: /Voir ce qui a été lu/ }).click();
    const image = page.locator('.image-preuve img').first();
    await expect(image).toHaveAttribute('src', /^blob:/, { timeout: 30_000 });
    await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  });
});

/**
 * Application iPhone : « Photographier » ouvre le scanner de documents du système (VisionKit : bords trouvés, page
 * redressée). La page scannée est lue comme une photo ; s'il ne peut pas servir, l'appareil photo ordinaire prend le
 * relais. Android n'embarque pas le scanner de Google (ML Kit envoie des mesures d'usage à Google, voir
 * docs/stores.md) : l'appareil photo s'ouvre directement. Pont Capacitor réel, système simulé ; ce n'est pas un iPhone.
 */
test.describe('application installée : scanner de documents du système', () => {
  const photographier = async (page: Page) => {
    await page.getByRole('button', { name: /voiture de démo/i }).waitFor();
    // Accueil vide : la première tuile ouvre l'appareil photo.
    await page.locator('.accueil-tuile').first().click();
  };
  const compterChoix = (page: Page) => {
    const compte = { n: 0 };
    page.on('filechooser', (c) => { compte.n++; void c.setFiles([]).catch(() => undefined); });
    return compte;
  };

  test('iPhone : la page scannée est lue comme un document photographié', async ({ page }) => {
    test.setTimeout(240_000);
    const b64 = readFileSync(photo('controle-technique--net.jpg')).toString('base64');
    await installerTelephone(page, 'prompt', true, { page: b64 }, 'ios');
    await ouvrir(page);
    const choix = compterChoix(page);
    await photographier(page);
    await creerSiDemande(page);
    const tel = await telephone(page);
    expect(tel.scans).toBe(1);
    // Sans filtre ni « nettoyage », rendue en fichier ; plusieurs pages permises sur iPhone.
    expect(tel.optionsScan).toMatchObject({ scannerMode: 'base', responseType: 'imageFilePath' });
    expect(tel.optionsScan).not.toHaveProperty('maxNumDocuments');
    expect(choix.n).toBe(0);
  });

  test('iPhone : scanner refermé, rien n’est importé et l’appareil photo ordinaire ne s’ouvre pas', async ({ page }) => {
    await installerTelephone(page, 'prompt', true, 'annule', 'ios');
    await ouvrir(page);
    const choix = compterChoix(page);
    await photographier(page);
    await expect.poll(async () => (await telephone(page)).scans).toBe(1);
    await page.waitForTimeout(500);
    expect(choix.n).toBe(0);
    await expect(page.locator('.accueil')).toBeVisible();
  });

  test('iPhone : scanner indisponible, l’appareil photo ordinaire prend le relais et le scanner n’est plus redemandé', async ({ page }) => {
    await installerTelephone(page, 'prompt', true, 'absent', 'ios');
    await ouvrir(page);
    const choix = compterChoix(page);
    await photographier(page);
    await expect.poll(() => choix.n).toBe(1);
    await page.locator('.accueil-tuile').first().click();
    await expect.poll(() => choix.n).toBe(2);
    expect((await telephone(page)).scans).toBe(1);
  });

  test('Android : l’appareil photo s’ouvre directement, le scanner de Google n’est jamais appelé', async ({ page }) => {
    await installerTelephone(page, 'prompt', true, { page: '' }, 'android');
    await ouvrir(page);
    const choix = compterChoix(page);
    await photographier(page);
    await expect.poll(() => choix.n).toBe(1);
    expect((await telephone(page)).scans).toBe(0);
  });
});

/**
 * Application Android : « Partager vers Cockpit » depuis la galerie, le courriel ou les fichiers. Le module du système
 * (PartageRecu.java) recopie les documents ; la page les lit comme un document choisi. Système simulé.
 */
test.describe('application Android : documents reçus par « Partager »', () => {
  const ct = () => ({ b64: readFileSync(photo('controle-technique--net.jpg')).toString('base64'), nom: 'IMG_2041.jpg', type: 'image/jpeg' });

  test('application fermée : le document partagé est lu dès l’ouverture', async ({ page }) => {
    test.setTimeout(240_000);
    await installerTelephone(page);
    const f = ct();
    await page.addInitScript((f) => { (window as unknown as { __partager: (x: unknown[]) => void }).__partager([f]); }, f);
    await ouvrir(page);
    await creerSiDemande(page);
    expect(((await telephone(page)) as unknown as { partages: unknown[] }).partages).toHaveLength(0);
  });

  test('application ouverte : le document partagé est lu sans rien toucher, et une seule fois', async ({ page }) => {
    test.setTimeout(240_000);
    await installerTelephone(page);
    await ouvrir(page);
    await page.getByRole('button', { name: /voiture de démo/i }).waitFor();
    await expect.poll(async () => !!((await telephone(page)) as unknown as { ecoutePartage: string }).ecoutePartage).toBe(true);
    await page.evaluate((f) => { (window as unknown as { __partager: (x: unknown[]) => void }).__partager([f]); }, ct());
    await creerSiDemande(page);
    await page.waitForTimeout(500);
    expect(((await telephone(page)) as unknown as { partages: unknown[] }).partages).toHaveLength(0);
  });
});

/** iPhone : « Ouvrir dans Cockpit » depuis Mail, Fichiers ou Photos. iOS recopie le document ; simulé ici. */
test.describe('application iPhone : documents reçus par « Ouvrir dans Cockpit »', () => {
  // Pas de service worker dans la vue web de l'iPhone (sinon il servirait lui-même l'adresse du fichier reçu).
  test.use({ serviceWorkers: 'block' });
  const servir = async (page: Page) => {
    const octets = readFileSync(photo('controle-technique--net.jpg'));
    await page.route('**/_capacitor_file_/**', (r) => r.fulfill({ body: octets, contentType: 'image/jpeg' }));
  };
  const adresse = 'file:///private/var/mobile/Containers/Data/Application/X/Documents/Inbox/PV%20controle.jpg';

  test('application lancée par le document : il est lu dès l’ouverture', async ({ page }) => {
    test.setTimeout(240_000);
    await installerTelephone(page, 'prompt', true, 'absent', 'ios');
    await servir(page);
    await page.addInitScript((url) => { (window as unknown as { __ouvrirIos: (u: string, l: boolean) => void }).__ouvrirIos(url, true); }, adresse);
    await ouvrir(page);
    await creerSiDemande(page);
  });

  test('application ouverte : le document est lu, une seule fois', async ({ page }) => {
    test.setTimeout(240_000);
    await installerTelephone(page, 'prompt', true, 'absent', 'ios');
    await servir(page);
    let lectures = 0;
    page.on('request', (r) => { if (r.url().includes('_capacitor_file_')) lectures++; });
    await ouvrir(page);
    await page.getByRole('button', { name: /voiture de démo/i }).waitFor();
    await expect.poll(async () => ((await telephone(page)) as unknown as { ecoutesOuverture: string[] }).ecoutesOuverture.length).toBe(2);
    await page.evaluate((url) => { (window as unknown as { __ouvrirIos: (u: string, l: boolean) => void }).__ouvrirIos(url, false); }, adresse);
    await creerSiDemande(page);
    expect(lectures).toBe(1);
  });
});

/** Appui long sur l'icône : les raccourcis (Android et iPhone) ouvrent leur écran. Système simulé. */
test.describe('application installée : raccourcis de l’icône', () => {
  const ouvrirParRaccourci = (page: Page, url: string, auLancement: boolean) => page.evaluate(({ url, auLancement }) => { (window as unknown as { __ouvrirIos: (u: string, l: boolean) => void }).__ouvrirIos(url, auLancement); }, { url, auLancement });

  for (const plateforme of ['android', 'ios'] as const) {
    test(`${plateforme} : au lancement puis application ouverte, et jamais vers un écran inconnu`, async ({ page }) => {
      await installerTelephone(page, 'prompt', true, 'absent', plateforme);
      await entrerDemo(page);
      // Application relancée par le raccourci « Mon garage » (les données restent sur le téléphone).
      await page.addInitScript(() => { (window as unknown as { __ouvrirIos: (u: string, l: boolean) => void }).__ouvrirIos('fr.cockpitauto.app://raccourci/garage', true); });
      await ouvrir(page);
      await expect(page).toHaveURL(/#\/garage$/);
      await expect(page.locator('main')).toBeVisible();
      await ouvrirParRaccourci(page, 'fr.cockpitauto.app://raccourci/journal', false);
      await expect(page).toHaveURL(/#\/journal$/);
      await ouvrirParRaccourci(page, 'fr.cockpitauto.app://raccourci/effacer-tout', false);
      await ouvrirParRaccourci(page, 'https://exemple.fr/#/garage', false);
      await page.waitForTimeout(300);
      await expect(page).toHaveURL(/#\/journal$/);
    });
  }
});
