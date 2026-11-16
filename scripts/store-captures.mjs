// Captures d'écran pour les fiches Google Play et App Store, prises dans la version téléphone construite
// (npm run build:telephone), avec la voiture de démonstration (données fictives, plaque fictive).
// Usage : node scripts/store-captures.mjs [dossier de sortie]
// Formats : Google Play 1080 × 1920 (9:16) ; App Store iPhone 6,9 pouces 1290 × 2796.
// Barre d'état et barre du bas du système affichées, comme sur le téléphone : l'application est capturée dans la
// hauteur qui lui reste, puis posée entre les deux barres (couleur de fond de l'application, comme l'emballage les
// peint ; heure 9:41, réseau, wifi et batterie dessinés). `--sans-barres` retrouve les captures plein écran.
// La page se croit installée (vrai pont JavaScript de Capacitor, Android ou iOS selon le format, modules du système
// simulés) : les textes sont ceux de l'application des stores (« Une notification sur ce téléphone », pas le
// calendrier de la version web). Navigateur en français : champs de date au format jj/mm/aaaa.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from '@playwright/test';

const sortie = path.resolve(process.argv[2] ?? 'captures-store');
const PORT = 4191;
const SANS_BARRES = process.argv.includes('--sans-barres');
// haut / bas : hauteur des barres du système en points (Android : barre d'état 24 dp, barre de gestes 24 dp ;
// iPhone 6,9 pouces : zone de l'îlot 62 pt, indicateur d'accueil 34 pt).
const FORMATS = [
  { nom: 'google-play', viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, systeme: 'android', haut: 24, bas: 24 },
  { nom: 'app-store-6.9', viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, systeme: 'ios', haut: 62, bas: 34 },
];
const FOND = { light: '#f4f6fa', dark: '#0e131c' };

/** Les deux barres du système autour de la capture de l'application (`image`, PNG). */
function ecranComplet(format, theme, image) {
  const encre = theme === 'light' ? '#111' : '#fff';
  const { width: l, height: h } = format.viewport;
  const icones = `<svg width="${format.systeme === 'ios' ? 78 : 62}" height="14" viewBox="0 0 78 14" fill="${encre}">
    <rect x="0" y="9" width="3" height="5" rx="1"/><rect x="5" y="6" width="3" height="8" rx="1"/><rect x="10" y="3" width="3" height="11" rx="1"/><rect x="15" y="0" width="3" height="14" rx="1"/>
    <path d="M31 13.5l-2.6-3a4 4 0 0 1 5.2 0zM26.3 8.3a7.3 7.3 0 0 1 9.4 0l1.6-1.8a9.8 9.8 0 0 0-12.6 0zM23.1 4.6a12.2 12.2 0 0 1 15.8 0l1.6-1.8a14.7 14.7 0 0 0-19 0z"/>
    <rect x="46" y="1" width="25" height="12" rx="3.5" fill="none" stroke="${encre}" stroke-opacity=".45"/><rect x="48" y="3" width="18" height="8" rx="2"/><rect x="72.5" y="4.5" width="2" height="5" rx="1" fill-opacity=".45"/></svg>`;
  const haut = format.systeme === 'ios'
    ? `<div style="height:${format.haut}px;display:flex;align-items:center;justify-content:space-between;padding:0 30px 0 50px;box-sizing:border-box"><b style="font:600 17px -apple-system,system-ui,sans-serif">9:41</b><span style="width:125px;height:37px;border-radius:20px;background:#000"></span>${icones}</div>`
    : `<div style="height:${format.haut}px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;box-sizing:border-box"><b style="font:500 13px Roboto,system-ui,sans-serif">9:41</b>${icones}</div>`;
  const bas = `<div style="height:${format.bas}px;display:grid;place-items:center"><span style="width:${format.systeme === 'ios' ? 140 : 108}px;height:5px;border-radius:3px;background:${encre};opacity:${format.systeme === 'ios' ? 1 : .55}"></span></div>`;
  return `<html><body style="margin:0;width:${l}px;height:${h}px;background:${FOND[theme]};color:${encre};display:flex;flex-direction:column">${haut}<img src="data:image/png;base64,${image.toString('base64')}" style="display:block;width:${l}px;height:${h - format.haut - format.bas}px">${bas}</body></html>`;
}

const PHOTO = readFileSync(path.resolve(import.meta.dirname, '../tests/fixtures/photos/controle-technique--net.jpg')).toString('base64');

const serveur = spawn('node', [path.resolve(import.meta.dirname, '../e2e/serveur.mjs'), String(PORT)], { stdio: 'ignore' });
await new Promise((ok) => setTimeout(ok, 1500));
// Langue du navigateur : c'est elle (pas la locale du contexte) qui fixe l'ordre jour/mois des champs de date.
const navigateur = await chromium.launch({ args: ['--lang=fr-FR'], env: { ...process.env, LANG: 'fr_FR.UTF-8', LANGUAGE: 'fr_FR:fr', LC_ALL: 'fr_FR.UTF-8' } });
const PONTS = {
  android: readFileSync(createRequire(import.meta.url).resolve('@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8'),
  ios: readFileSync(createRequire(import.meta.url).resolve('@capacitor/ios/Capacitor/Capacitor/assets/native-bridge.js'), 'utf8'),
};
/** Téléphone simulé : notifications autorisables, aucune adresse de lancement, scanner absent (appareil photo). */
const installer = (contexte, systeme) => contexte.addInitScript(({ pont, systeme }) => {
  const tel = { permission: 'prompt', enAttente: [] };
  const methodes = {
    checkPermissions: () => ({ display: tel.permission }), requestPermissions: () => { tel.permission = 'granted'; return { display: 'granted' }; },
    getPending: () => ({ notifications: tel.enAttente }), schedule: (o) => { tel.enAttente.push(...(o.notifications ?? [])); return {}; }, cancel: () => ({}),
  };
  const repondre = (m, reponse) => setTimeout(() => window.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, ...reponse }), 5);
  const bridge = { postMessage(message) {
    const m = typeof message === 'string' ? JSON.parse(message) : message;
    if (m.pluginId === 'App' && m.methodName === 'getLaunchUrl') return repondre(m, { success: true, data: {} });
    if (m.pluginId === 'DocumentScanner') return repondre(m, { success: false, error: { message: 'Document scanner is not available on this device' } });
    if (m.pluginId === 'LocalNotifications' && methodes[m.methodName]) return repondre(m, { success: true, data: methodes[m.methodName](m.options) });
  } };
  if (systeme === 'ios') window.webkit = { messageHandlers: { bridge } };
  else window.androidBridge = bridge;
  (0, eval)(pont);
  const entete = (name, noms) => ({ name, methods: [...noms, 'addListener', 'removeListener'].map((n) => ({ name: n, rtype: n.endsWith('Listener') ? 'callback' : 'promise' })) });
  window.Capacitor.PluginHeaders = [entete('LocalNotifications', Object.keys(methodes)), entete('App', ['getLaunchUrl', 'minimizeApp']), entete('DocumentScanner', ['scanDocument'])];
}, { pont: PONTS[systeme], systeme });
try {
  for (const format of FORMATS) {
    for (const theme of ['light', 'dark']) {
      const dossier = path.join(sortie, format.nom);
      mkdirSync(dossier, { recursive: true });
      const vue = SANS_BARRES ? format.viewport : { width: format.viewport.width, height: format.viewport.height - format.haut - format.bas };
      const options = { viewport: vue, deviceScaleFactor: format.deviceScaleFactor, colorScheme: theme, locale: 'fr-FR', timezoneId: 'Europe/Paris', isMobile: true, hasTouch: true, serviceWorkers: 'block' };
      const contexte = await navigateur.newContext(options);
      await installer(contexte, format.systeme);
      const page = await contexte.newPage();
      const montage = await (await navigateur.newContext({ viewport: format.viewport, deviceScaleFactor: format.deviceScaleFactor })).newPage();
      const ecrire = async (p, fichier) => {
        if (SANS_BARRES) { await p.screenshot({ path: fichier }); return; }
        await montage.setContent(ecranComplet(format, theme, await p.screenshot()));
        await montage.locator('img').evaluate((i) => i.decode());
        await montage.screenshot({ path: fichier });
      };
      const capture = (nom) => ecrire(page, path.join(dossier, `${nom}-${theme === 'light' ? 'clair' : 'sombre'}.png`));
      await page.goto(`http://localhost:${PORT}/`);
      await page.getByRole('button', { name: /voiture de démo/i }).waitFor();
      if (theme === 'light') await capture('1-accueil');
      await page.getByRole('button', { name: /voiture de démo/i }).click();
      await page.locator('.carte-essentiel').waitFor();
      await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => undefined);
      // La carte juste sous la barre du haut de l'application (sans le bas de la carte précédente).
      await page.locator('.carte-essentiel').evaluate((e) => {
        const barre = document.querySelector('header')?.getBoundingClientRect().bottom ?? 64;
        window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - barre - 12));
      });
      await capture('2-essentiel');
      if (theme === 'light') {
        await page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click();
        await page.getByRole('dialog').waitFor();
        // Champ de date rempli (date du dernier contrôle de la voiture de démonstration) : un champ vide montrerait
        // le gabarit anglais « dd/mm/yyyy » de Chromium, qu'aucun téléphone français n'affiche.
        const date = page.getByRole('dialog').locator('input[type=date]').first();
        await date.fill('2025-04-01').then(() => date.blur()).catch(() => undefined);
        await page.waitForTimeout(400);
        await capture('3-controle-technique');
      }
      if (theme === 'light') {
        // Un document lu : photo d'essai du dépôt (procès-verbal fictif), dans une installation neuve.
        const neuve = await contexte.browser().newContext(options);
        await installer(neuve, format.systeme);
        const lecture = await neuve.newPage();
        await lecture.goto(`http://localhost:${PORT}/`);
        await lecture.getByRole('button', { name: /voiture de démo/i }).waitFor();
        await lecture.evaluate((b64) => {
          const champ = document.querySelector('input[type=file]');
          const transfert = new DataTransfer();
          transfert.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'controle-technique.jpg', { type: 'image/jpeg' }));
          champ.files = transfert.files;
          champ.dispatchEvent(new Event('change', { bubbles: true }));
        }, PHOTO);
        await lecture.getByRole('dialog').filter({ hasText: /contrôle technique/i }).first().waitFor({ timeout: 180_000 });
        await lecture.waitForTimeout(600);
        await ecrire(lecture, path.join(dossier, '4-document-lu-clair.png'));
        await neuve.close();
      }
      await contexte.close();
    }
  }
} finally {
  await navigateur.close();
  serveur.kill();
}
console.log(`Captures écrites dans ${sortie}`);
