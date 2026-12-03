// Contrôle à l'écran de l'application Android dans un émulateur (ou un téléphone branché) :
//   1. la vue web ne chevauche ni la barre d'état ni la barre de navigation du système ;
//   2. l'application s'ouvre et la démonstration s'affiche ;
//   3. la photo d'un contrôle technique est lue par le moteur embarqué ;
//   4. « Me prévenir » fait apparaître la demande d'autorisation du système, puis des alertes sont programmées ;
//   5. « Essayer » fait arriver une vraie notification ;
//   6. hors connexion, l'application relancée retrouve ses données ;
//   7. après une mise à jour (réinstallation par-dessus), les données sont toujours là ;
//   8. le bouton Retour ferme une feuille, revient à l'écran précédent, puis met l'application en arrière-plan.
// Usage : node scripts/essai-emulateur.mjs chemin/vers/app-debug.apk [dossier des captures]
// Prévu pour GitHub Actions (émulateur accéléré). JAMAIS ENCORE EXÉCUTÉ : l'environnement où il a été écrit n'a pas
// d'accélération matérielle, l'émulateur n'y répond pas. La première exécution demandera sans doute des retouches.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { _android as android, chromium } from '@playwright/test';

const [apk, sortie = 'essai-emulateur'] = process.argv.slice(2);
if (!apk) { console.error('Usage : node scripts/essai-emulateur.mjs app-debug.apk [dossier]'); process.exit(2); }
mkdirSync(sortie, { recursive: true });
const PAQUET = 'fr.cockpitauto.app';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const adbBinaire = (...args) => execFileSync('adb', args, { maxBuffer: 64 * 1024 * 1024 });
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const capture = (nom) => writeFileSync(path.join(sortie, `${nom}.png`), adbBinaire('exec-out', 'screencap', '-p'));
const echecs = [];
const verifier = (condition, message) => { console.log(`${condition ? '✓' : '✘'} ${message}`); if (!condition) echecs.push(message); };
async function jusqua(quoi, test, delaiMs = 60_000, pasMs = 1000) {
  const fin = Date.now() + delaiMs;
  let derniere = '';
  for (;;) {
    try { const r = await test(); if (r) return r; } catch (e) { derniere = String(e?.message ?? e).split('\n')[0]; }
    if (Date.now() > fin) throw new Error(`Délai dépassé : ${quoi}${derniere ? ` (dernière erreur : ${derniere})` : ''}`);
    await attendre(pasMs);
  }
}
/** Arbre de l'écran vu par le système (fenêtres natives comprises : demande d'autorisation, notifications). */
const ecran = () => { adb('shell', 'uiautomator', 'dump', '/sdcard/ecran.xml'); return adb('shell', 'cat', '/sdcard/ecran.xml'); };
const bornes = (xml, motif) => { const m = new RegExp(`${motif}[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(xml); return m ? { g: +m[1], h: +m[2], d: +m[3], b: +m[4] } : null; };
const toucher = (b) => adb('shell', 'input', 'tap', String(Math.round((b.g + b.d) / 2)), String(Math.round((b.h + b.b) / 2)));

const pageApp = (pages) => pages.find((p) => p.url().startsWith('https://localhost'));
/**
 * Relie Playwright à la vue web de l'application. D'abord par le pont CDP direct ; si la vue web d'Android le refuse
 * (certaines commandes « navigateur » n'y existent pas), par l'API Android de Playwright, faite pour les vues web.
 */
async function relier(quand, port) {
  const prise = await jusqua(`vue web ${quand}`, () => /@(webview_devtools_remote_\d+)/.exec(adb('shell', 'cat', '/proc/net/unix'))?.[1]);
  adb('forward', `tcp:${port}`, `localabstract:${prise}`);
  try {
    const navigateur = await jusqua(`connexion CDP ${quand}`, () => chromium.connectOverCDP(`http://127.0.0.1:${port}`), 20_000);
    const page = await jusqua(`page ${quand}`, () => pageApp(navigateur.contexts().flatMap((c) => c.pages())));
    return { page, fermer: () => navigateur.close().catch(() => undefined) };
  } catch (e) {
    console.log(`Pont CDP direct refusé (${e.message}) : passage par l’API Android de Playwright.`);
  }
  const [appareil] = await jusqua('appareil Android pour Playwright', async () => { const l = await android.devices(); return l.length ? l : null; });
  const vue = await appareil.webView({ pkg: PAQUET }, { timeout: 60_000 });
  const page = await jusqua(`page ${quand} (API Android)`, async () => { const p = await vue.page(); return p.url().startsWith('https://localhost') ? p : null; });
  return { page, fermer: () => appareil.close().catch(() => undefined) };
}

try {
  adb('install', '-r', apk);
  adb('shell', 'pm', 'clear', PAQUET);
  adb('shell', 'am', 'start', '-n', `${PAQUET}/.MainActivity`);

  // Pont de débogage de la vue web (activé dans la version d'essai) : Playwright pilote la vraie application.
  const { page, fermer } = await relier('à l’ouverture', 9333);
  console.log(`Moteur web : ${await page.evaluate(() => navigator.userAgent)}`);

  // 2. Ouverture.
  const demo = page.getByRole('button', { name: /voiture de démo/i });
  await demo.waitFor({ timeout: 120_000 });
  verifier(true, 'l’application s’ouvre sur l’accueil');
  capture('1-accueil');

  // 1. Barres du système : la vue web doit tenir entre les deux.
  const fenetres = adb('shell', 'dumpsys', 'window');
  const barre = (type) => { const m = new RegExp(`type=${type} frame=\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]`).exec(fenetres); return m ? { h: +m[2], b: +m[4] } : null; };
  const etat = barre('statusBars'); const navigation = barre('navigationBars');
  const vue = bornes(ecran(), 'class="android.webkit.WebView"');
  console.log('Barre d’état', etat, '· barre de navigation', navigation, '· vue web', vue);
  verifier(!!vue && !!etat && vue.h >= etat.b, 'rien de l’application sous la barre d’état (heure, wifi)');
  verifier(!!vue && (!navigation || vue.b <= navigation.h), 'rien de l’application sous la barre de navigation');
  verifier(await page.evaluate(() => !/viewport-fit=cover/.test(document.querySelector('meta[name=viewport]')?.getAttribute('content') ?? '')), 'la page ne demande pas le bord à bord');

  // 3. Lecture d'une photo par le moteur embarqué (le sélecteur de fichiers du système n'est pas pilotable : la photo
  //    est remise directement au champ de l'application).
  const photo = readFileSync(path.resolve(import.meta.dirname, '../tests/fixtures/photos/controle-technique--net.jpg')).toString('base64');
  const debut = Date.now();
  const remise = await page.evaluate(async (b64) => {
    const champ = document.querySelector('input[type=file]');
    if (!champ) return false;
    const octets = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const transfert = new DataTransfer();
    transfert.items.add(new File([octets], 'controle-technique.jpg', { type: 'image/jpeg' }));
    champ.files = transfert.files;
    champ.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, photo);
  verifier(remise, 'un champ de fichier existe sur l’accueil pour remettre la photo');
  if (remise) {
    const lu = await page.getByRole('dialog').filter({ hasText: /contrôle technique/i }).first().waitFor({ timeout: 240_000 }).then(() => true).catch(() => false);
    verifier(lu, `la photo du contrôle technique est lue (${Math.round((Date.now() - debut) / 1000)} s)`);
    capture('2-photo-lue');
  }

  // 4 et 5. Notifications, sur la voiture de démonstration (application repartie de zéro).
  await page.reload();
  await demo.waitFor({ timeout: 120_000 });
  await demo.click();
  await page.locator('.essentiel-prevenir').waitFor({ timeout: 60_000 });
  capture('3-cockpit');
  await page.locator('.essentiel-prevenir').click();
  const autoriser = await jusqua('demande d’autorisation des notifications', () => bornes(ecran(), 'resource-id="com.android.permissioncontroller:id/permission_allow_button"'), 30_000).catch(() => null);
  verifier(!!autoriser, '« Me prévenir » fait apparaître la demande d’autorisation du système');
  if (autoriser) { capture('4-autorisation'); toucher(autoriser); }
  await page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ }).waitFor({ timeout: 30_000 }).then(() => verifier(true, 'les rappels sont activés')).catch(() => verifier(false, 'les rappels sont activés'));
  const programmees = (adb('shell', 'dumpsys', 'alarm').match(new RegExp(PAQUET, 'g')) ?? []).length;
  verifier(programmees > 0, `des alertes sont programmées dans le téléphone (${programmees} mentions dans les alarmes du système)`);

  await page.evaluate(() => { location.hash = '#/agenda'; });
  await page.getByRole('button', { name: 'Essayer' }).click();
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); // application quittée : la notification doit arriver quand même
  const recue = await jusqua('notification d’essai', () => /Essai de notification/.test(adb('shell', 'dumpsys', 'notification', '--noredact')), 90_000, 3000).then(() => true).catch(() => false);
  verifier(recue, 'la notification d’essai arrive, application quittée');
  adb('shell', 'cmd', 'statusbar', 'expand-notifications'); await attendre(1500); capture('5-notification');
  await fermer();

  // 6. Hors connexion : mode avion, application relancée à froid ; elle doit s'ouvrir sur la voiture déjà là.
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
  adb('shell', 'am', 'force-stop', PAQUET);
  adb('shell', 'am', 'start', '-n', `${PAQUET}/.MainActivity`);
  const { page: page2, fermer: fermer2 } = await relier('après relance', 9334);
  const horsLigne = await page2.locator('.carte-essentiel').waitFor({ timeout: 120_000 }).then(() => true).catch(() => false);
  verifier(horsLigne, 'hors connexion et après relance, l’application s’ouvre et retrouve la voiture enregistrée');
  capture('6-hors-connexion');
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable');

  // 7. Mise à jour : le même paquet réinstallé par-dessus (comme une nouvelle version) garde les données.
  adb('install', '-r', apk);
  adb('shell', 'am', 'start', '-n', `${PAQUET}/.MainActivity`);
  const { page: page3, fermer: fermer3 } = await relier('après mise à jour', 9335);
  const garde = await page3.locator('.carte-essentiel').waitFor({ timeout: 120_000 }).then(() => true).catch(() => false);
  verifier(garde, 'après une mise à jour de l’application, la voiture enregistrée est toujours là');

  // 8. Bouton Retour du système (vraie touche, pas une simulation).
  const retour = async () => { adb('shell', 'input', 'keyevent', '4'); await new Promise((ok) => setTimeout(ok, 1200)); };
  const devant = () => adb('shell', 'dumpsys', 'activity', 'activities').split('\n').find((l) => /ResumedActivity|mResumedActivity/.test(l)) ?? '';
  await page3.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click();
  await page3.getByRole('dialog').waitFor({ timeout: 15_000 });
  await retour();
  verifier(await page3.getByRole('dialog').count() === 0 && devant().includes(PAQUET), 'Retour ferme la feuille ouverte sans quitter l’application');
  await page3.evaluate(() => { location.hash = '#/agenda'; });
  await retour();
  verifier(/#\/(cockpit)?$|#\/cockpit/.test(page3.url()) && devant().includes(PAQUET), `Retour revient à l’écran précédent (${page3.url()})`);
  let pressions = 0;
  while (devant().includes(PAQUET) && pressions < 8) { await retour(); pressions++; }
  verifier(!devant().includes(PAQUET), `sans écran précédent, Retour met l’application en arrière-plan (${pressions} pression(s))`);
  verifier(adb('shell', 'pidof', PAQUET).trim() !== '', 'l’application n’est pas tuée par Retour');
  await fermer2(); await fermer3();
} catch (e) {
  verifier(false, `déroulement interrompu : ${e.message}`);
  try { capture('echec'); } catch { /* écran indisponible */ }
}
if (echecs.length) { console.error(`\n${echecs.length} contrôle(s) en échec.`); process.exit(1); }
console.log('\nTous les contrôles passent.');
