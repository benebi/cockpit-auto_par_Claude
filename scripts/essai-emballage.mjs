// Essai de l'application telle qu'elle est emballée pour Android, sans téléphone :
// la copie Android (android/app/src/main/assets/public, après « npm run store:preparer ») est servie comme dans le
// paquet (fichiers .gz décompressés et renommés par la fabrication, aucun en-tête d'hébergeur), le vrai pont
// JavaScript de Capacitor est chargé, et toute requête vers l'extérieur est refusée et comptée.
// Vérifie : pas de bord à bord, ouverture, lecture d'une photo par le moteur embarqué, aucun accès réseau,
// données retrouvées après relance, service worker et relance sans réseau.
// Ce n'est pas un téléphone : le moteur web est celui de Chromium, les modules du système sont simulés.
// Usage : node scripts/essai-emballage.mjs            (copie Android)
//         node scripts/essai-emballage.mjs --iphone   (copie iPhone : fichiers servis tels quels, pas de service
//         worker comme dans la vue web de l'iPhone, pont JavaScript de Capacitor pour iOS)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { chromium, devices } from '@playwright/test';

const IPHONE = process.argv.includes('--iphone');
const SYSTEME = IPHONE ? 'iPhone' : 'Android';
const racine = path.resolve(import.meta.dirname, IPHONE ? '../ios/App/App/public' : '../android/app/src/main/assets/public');
if (!fs.existsSync(path.join(racine, 'index.html'))) { console.error(`Copie ${SYSTEME} absente : lancer « npm run store:preparer ».`); process.exit(2); }
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
// Mise à jour simulée de l'application : le paquet servi devient une « version B » (page marquée, service worker changé).
let versionB = false;
const enVersionB = (fichier, corps) => {
  if (!versionB) return corps;
  if (fichier.endsWith('index.html')) return Buffer.from(corps.toString().replace('<head>', '<head><meta name="cockpit-essai" content="B">'));
  if (fichier.endsWith('sw.js')) return Buffer.from(`${corps.toString()}\n// version B\n`);
  return corps;
};
const serveur = http.createServer((req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let fichier = path.join(racine, chemin.endsWith('/') ? `${chemin}index.html` : chemin);
  let corps = null;
  if (fichier.endsWith('.gz') && !IPHONE) corps = null; // dans le paquet Android, ce nom n'existe plus
  else if (fs.existsSync(fichier) && fs.statSync(fichier).isFile()) corps = fs.readFileSync(fichier);
  else if (!IPHONE && fs.existsSync(`${fichier}.gz`)) corps = zlib.gunzipSync(fs.readFileSync(`${fichier}.gz`));
  // Adresse inconnue : le serveur local de l'emballage rend la page de l'application (sauf pour un fichier nommé).
  if (!corps && !path.extname(chemin)) { fichier = path.join(racine, 'index.html'); corps = fs.readFileSync(fichier); }
  if (!corps) { res.statusCode = 404; res.end(); return; }
  res.setHeader('Content-Type', TYPES[path.extname(fichier)] ?? 'application/octet-stream');
  res.end(enVersionB(fichier, corps));
});
await new Promise((ok) => serveur.listen(0, ok));
const origine = `http://localhost:${serveur.address().port}`;

const echecs = [];
const verifier = (condition, message) => { console.log(`${condition ? '✓' : '✘'} ${message}`); if (!condition) echecs.push(message); };
const pont = fs.readFileSync(createRequire(import.meta.url).resolve(IPHONE ? '@capacitor/ios/Capacitor/Capacitor/assets/native-bridge.js' : '@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');
const navigateur = await chromium.launch();
const dehors = [];
const ouvrir = async () => {
  const contexte = await navigateur.newContext({ ...devices[IPHONE ? 'iPhone 15 Pro' : 'Pixel 7'], locale: 'fr-FR', timezoneId: 'Europe/Paris', ...(IPHONE ? { serviceWorkers: 'block' } : {}) });
await contexte.route((url) => !url.href.startsWith(origine), (route) => { dehors.push(route.request().url()); return route.abort(); });
await contexte.addInitScript(({ pont, iphone }) => {
  // La vue web de l'iPhone (adresse capacitor://) n'a pas de service worker du tout.
  if (iphone) delete Navigator.prototype.serviceWorker;
  const tel = { permission: 'prompt', enAttente: [] };
  const methodes = {
    checkPermissions: () => ({ display: tel.permission }), requestPermissions: () => { tel.permission = 'granted'; return { display: 'granted' }; },
    getPending: () => ({ notifications: tel.enAttente }), createChannel: () => ({}), schedule: (o) => { tel.enAttente.push(...(o.notifications ?? [])); return {}; }, cancel: () => ({}),
  };
  const systeme = { postMessage(message) {
    const m = typeof message === 'string' ? JSON.parse(message) : message;
    // Module App : aucune adresse de lancement (ni raccourci, ni document reçu).
    if (m.pluginId === 'App' && m.methodName === 'getLaunchUrl') { setTimeout(() => window.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: 'App', methodName: 'getLaunchUrl', success: true, data: {} }), 5); return; }
    if (m.pluginId !== 'LocalNotifications' || !methodes[m.methodName]) return;
    const data = methodes[m.methodName](m.options);
    setTimeout(() => window.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: true, data }), 5);
  } };
  if (iphone) window.webkit = { messageHandlers: { bridge: systeme } };
  else window.androidBridge = systeme;
  (0, eval)(pont);
  const entete = (name, noms) => ({ name, methods: [...noms, 'addListener', 'removeListener'].map((n) => ({ name: n, rtype: n.endsWith('Listener') ? 'callback' : 'promise' })) });
  window.Capacitor.PluginHeaders = [entete('LocalNotifications', Object.keys(methodes)), entete('App', ['getLaunchUrl', 'minimizeApp'])];
}, { pont, iphone: IPHONE });
  return contexte;
};
const contexte = await ouvrir();
const page = await contexte.newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));

try {
  // Démarrage à froid : installation neuve, processeur ralenti 4 fois (ordre de grandeur d'un téléphone moyen).
  {
    const froid = await (await ouvrir()).newPage();
    const cdp = await froid.context().newCDPSession(froid);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const t0 = Date.now();
    await froid.goto(`${origine}/`);
    await froid.getByRole('button', { name: /voiture de démo/i }).waitFor({ timeout: 60_000 });
    const duree = Date.now() - t0;
    const poids = await froid.evaluate(() => performance.getEntriesByType('resource').reduce((s, r) => s + (r.decodedBodySize || 0), 0));
    verifier(duree < 4000, `démarrage à froid : accueil utilisable en ${duree} ms, processeur ralenti 4 fois (${Math.round(poids / 1024)} Ko chargés, moteur de lecture non compris)`);
    await froid.context().close();
  }
  await page.goto(`${origine}/`);
  const demo = page.getByRole('button', { name: /voiture de démo/i });
  await demo.waitFor({ timeout: 60_000 });
  verifier(true, 'l’application emballée s’ouvre sur l’accueil');
  verifier(await page.evaluate((p) => window.Capacitor.getPlatform() === p && window.Capacitor.isNativePlatform(), IPHONE ? 'ios' : 'android'), `elle se sait installée sur ${SYSTEME}`);
  if (IPHONE) {
    verifier(await page.evaluate(() => !('serviceWorker' in navigator)), 'aucun service worker, comme dans la vue web de l’iPhone');
    verifier(await page.evaluate(async () => (await fetch('/ocr/fra.traineddata.gz')).ok), 'modèle de secours présent sous son nom compressé (l’iPhone garde les noms)');
  } else {
    verifier(await page.evaluate(() => !/viewport-fit=cover/.test(document.querySelector('meta[name=viewport]').getAttribute('content'))), 'pas de bord à bord : l’emballage réserve les barres du système');
    verifier(await page.evaluate(async () => (await fetch('/ocr/fra.traineddata')).ok && !(await fetch('/ocr/fra.traineddata.gz')).ok), 'modèle de secours présent sous le nom que la fabrication Android lui donne');
  }

  // Données gardées après relance (fermeture et réouverture de l'application).
  await demo.click();
  await page.locator('.carte-essentiel').waitFor({ timeout: 60_000 });
  await page.locator('.essentiel-prevenir').click();
  await page.locator('.toast', { hasText: /Rappels activés|Notifications activées/ }).waitFor({ timeout: 15_000 });
  const page2 = await contexte.newPage();
  await page.close();
  await page2.goto(`${origine}/`);
  const retrouve = await page2.locator('.carte-essentiel').waitFor({ timeout: 60_000 }).then(() => true).catch(() => false);
  verifier(retrouve, 'après fermeture et réouverture, la voiture enregistrée est toujours là');
  verifier(await page2.evaluate(() => localStorage.getItem('cockpit:notifications') === 'oui'), 'le choix « Me prévenir » est gardé');
  if (!IPHONE) verifier(await page2.evaluate(() => !!navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true)), 'le service worker de l’application tourne dans l’emballage (images des originaux)');
  // Lecture d'une photo par le moteur embarqué.
  // Dans une installation neuve (autre contexte), pour ne pas dépendre de la voiture de démonstration.
  const page3 = await (await ouvrir()).newPage();
  page3.on('pageerror', (e) => erreurs.push(e.message));
  await page3.goto(`${origine}/`);
  await page3.getByRole('button', { name: /voiture de démo/i }).waitFor({ timeout: 60_000 });
  const photo = fs.readFileSync(path.resolve(import.meta.dirname, '../tests/fixtures/photos/controle-technique--net.jpg')).toString('base64');
  const debut = Date.now();
  await page3.evaluate((b64) => {
    const champ = document.querySelector('input[type=file]');
    const transfert = new DataTransfer();
    transfert.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'controle-technique.jpg', { type: 'image/jpeg' }));
    champ.files = transfert.files;
    champ.dispatchEvent(new Event('change', { bubbles: true }));
  }, photo);
  const lu = await page3.getByRole('dialog').filter({ hasText: /PEUGEOT|contrôle technique/i }).first().waitFor({ timeout: 180_000 }).then(() => true).catch(() => false);
  verifier(lu, `la photo d’un contrôle technique est lue par le moteur embarqué (${Math.round((Date.now() - debut) / 1000)} s ici)`);
  // iPhone, sans service worker : l'original rangé dans le coffre s'affiche quand même (adresse locale blob:).
  if (IPHONE && lu) {
    // Selon la version, la voiture est à confirmer ici, ou déjà rangée « à confirmer » et le document lu s'affiche.
    const creer = page3.getByRole('button', { name: /Créer (mon véhicule|ma voiture)|Oui, enregistrer/ });
    const voir = page3.getByRole('button', { name: /Voir ce qui a été lu/ });
    await creer.or(voir).first().waitFor({ timeout: 60_000 });
    if (await creer.count()) await creer.first().click();
    await voir.click();
    const image = page3.locator('.image-preuve img').first();
    const affichee = await image.evaluate((i) => new Promise((ok) => {
      const t = Date.now();
      const voir = () => (i.src.startsWith('blob:') && i.complete && i.naturalWidth > 0 ? ok(true) : Date.now() - t > 30_000 ? ok(false) : setTimeout(voir, 200));
      voir();
    })).catch(() => false);
    verifier(affichee, 'l’original du document s’affiche sans service worker (adresse locale)');
    await page3.keyboard.press('Escape');
  }

  // Relevé du compteur par photo (feuille « Relever le compteur », raccourci de l'icône #/compteur), quand la version
  // embarquée l'a : même moteur embarqué, sur une photo de tableau de bord. Sinon le contrôle est signalé, pas compté.
  {
    const photoCompteur = path.resolve(import.meta.dirname, '../tests/fixtures/photos/compteur-lcd.png');
    if (lu) await page3.getByRole('button', { name: /Créer (mon véhicule|ma voiture)|Oui, enregistrer/ }).click({ timeout: 5_000 }).catch(() => undefined);
    await page3.waitForTimeout(800);
    await page3.evaluate(() => { location.hash = '#/compteur'; });
    const feuille = page3.getByRole('dialog', { name: 'Relever le compteur' });
    const bouton = feuille.getByRole('button', { name: 'Photographier le compteur' });
    const present = await feuille.waitFor({ timeout: 15_000 }).then(() => true).catch(() => false) && await bouton.count() > 0 && fs.existsSync(photoCompteur);
    if (!present) console.log('– relevé du compteur par photo : absent de cette version, non contrôlé');
    else {
      const t0 = Date.now();
      const [selecteur] = await Promise.all([page3.waitForEvent('filechooser'), bouton.click()]);
      await selecteur.setFiles(photoCompteur);
      // Le chiffre lu remplit le champ ; ou, s'il est peu vraisemblable par rapport au dernier relevé (bond de plus de
      // 100 000 km depuis le procès-verbal lu plus haut), il n'est que proposé parmi les candidats.
      const fin = feuille.getByRole('status').filter({ hasText: /Lu sur la photo|Lequel est le compteur total|tapez/ });
      const statut = await fin.waitFor({ timeout: 180_000 }).then(() => feuille.innerText()).catch(() => feuille.innerText().catch(() => ''));
      const champ = await feuille.locator('input').first().inputValue().catch(() => '');
      verifier(/173.033/.test(statut) || /173.033/.test(champ), `relevé du compteur par photo dans l’emballage (${Math.round((Date.now() - t0) / 1000)} s ici) : « ${statut.replace(/\s+/g, ' ').slice(-160)} »`);
    }
  }

  // Lecteur de secours : moteur principal rendu indisponible, la même photo doit encore être lue (un seul cœur
  // embarqué, modèle sans suffixe .gz).
  {
    const contexteSecours = await ouvrir();
    await contexteSecours.route(/\/ocr\/paddle\//, (route) => route.abort());
    const page4 = await contexteSecours.newPage();
    const demandes = [];
    page4.on('request', (r) => { if (/tesseract-core/.test(r.url())) demandes.push(r.url().split('/').pop()); });
    contexteSecours.on('request', (r) => { if (/tesseract-core/.test(r.url())) demandes.push(r.url().split('/').pop()); });
    await page4.goto(`${origine}/`);
    await page4.getByRole('button', { name: /voiture de démo/i }).waitFor({ timeout: 60_000 });
    const t0 = Date.now();
    await page4.evaluate((b64) => {
      const champ = document.querySelector('input[type=file]');
      const transfert = new DataTransfer();
      transfert.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'controle-technique.jpg', { type: 'image/jpeg' }));
      champ.files = transfert.files;
      champ.dispatchEvent(new Event('change', { bubbles: true }));
    }, fs.readFileSync(path.resolve(import.meta.dirname, '../tests/fixtures/photos/controle-technique--net.jpg')).toString('base64'));
    const luSecours = await page4.getByRole('dialog').filter({ hasText: /Lu sur|trouvé|reconnu|rangé|PEUGEOT/i }).first().waitFor({ timeout: 240_000 }).then(() => true).catch(() => false);
    const texte = luSecours ? (await page4.getByRole('dialog').first().innerText()).replace(/\s+/g, ' ').slice(0, 90) : '';
    verifier(luSecours && [...new Set(demandes)].join() === 'tesseract-core-simd-lstm.wasm.js', `lecteur de secours : photo lue sans le moteur principal en ${Math.round((Date.now() - t0) / 1000)} s, cœur demandé : ${[...new Set(demandes)].join() || 'aucun'} (« ${texte} »)`);
    await contexteSecours.close();
  }
  // Mise à jour par le store : à la première ouverture qui suit, c'est la nouvelle version qui doit s'afficher (pas
  // l'ancienne gardée par le service worker, avec un bandeau « Nouvelle version »), et les données doivent rester.
  {
    const ctx = await ouvrir();
    const avant = await ctx.newPage();
    await avant.goto(`${origine}/`);
    await avant.getByRole('button', { name: /voiture de démo/i }).click({ timeout: 60_000 });
    await avant.locator('.carte-essentiel').waitFor({ timeout: 60_000 });
    if (!IPHONE) await avant.evaluate(() => navigator.serviceWorker.ready);
    await avant.waitForTimeout(3000); // le service worker finit de s'installer
    await avant.close();
    versionB = true;
    const apres = await ctx.newPage();
    apres.on('pageerror', (e) => erreurs.push(e.message));
    await apres.goto(`${origine}/`);
    const nouvelle = await apres.waitForFunction(() => document.querySelector('meta[name=cockpit-essai]')?.getAttribute('content') === 'B', null, { timeout: 15_000 }).then(() => true).catch(() => false);
    const donnees = await apres.locator('.carte-essentiel').waitFor({ timeout: 60_000 }).then(() => true).catch(() => false);
    const bandeau = await apres.getByText(/nouvelle version/i).count();
    verifier(nouvelle && donnees && !bandeau, `après une mise à jour, la nouvelle version s’ouvre d’emblée avec les données (nouvelle : ${nouvelle ? 'oui' : 'non'}, données : ${donnees ? 'oui' : 'non'}, bandeau : ${bandeau ? 'oui' : 'non'})`);
    versionB = false;
    await ctx.close();
  }
  verifier(dehors.length === 0, `aucune requête vers l’extérieur (${dehors.length} tentée(s)${dehors.length ? ` : ${dehors.slice(0, 3).join(', ')}` : ''})`);
  verifier(erreurs.length === 0, `aucune erreur JavaScript (${erreurs.slice(0, 2).join(' | ')})`);
} catch (e) {
  verifier(false, `déroulement interrompu : ${e.message.split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
}
if (echecs.length) { console.error(`\n${echecs.length} contrôle(s) en échec.`); process.exit(1); }
console.log('\nTous les contrôles passent.');
