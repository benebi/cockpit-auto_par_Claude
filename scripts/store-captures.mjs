// Captures d'écran pour les fiches Google Play et App Store, prises dans la version téléphone construite
// (npm run build:telephone), avec la voiture de démonstration (données fictives, plaque fictive).
// Usage : node scripts/store-captures.mjs [dossier de sortie]
// Formats : Google Play 1080 × 1920 (9:16) ; App Store iPhone 6,9 pouces 1290 × 2796.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const sortie = path.resolve(process.argv[2] ?? 'captures-store');
const PORT = 4191;
const FORMATS = [
  { nom: 'google-play', viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 },
  { nom: 'app-store-6.9', viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 },
];

const PHOTO = readFileSync(path.resolve(import.meta.dirname, '../tests/fixtures/photos/controle-technique--net.jpg')).toString('base64');

const serveur = spawn('node', [path.resolve(import.meta.dirname, '../e2e/serveur.mjs'), String(PORT)], { stdio: 'ignore' });
await new Promise((ok) => setTimeout(ok, 1500));
const navigateur = await chromium.launch();
try {
  for (const format of FORMATS) {
    for (const theme of ['light', 'dark']) {
      const dossier = path.join(sortie, format.nom);
      mkdirSync(dossier, { recursive: true });
      const contexte = await navigateur.newContext({ ...format, colorScheme: theme, locale: 'fr-FR', timezoneId: 'Europe/Paris', isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      const page = await contexte.newPage();
      const capture = (nom) => page.screenshot({ path: path.join(dossier, `${nom}-${theme === 'light' ? 'clair' : 'sombre'}.png`) });
      await page.goto(`http://localhost:${PORT}/`);
      await page.getByRole('button', { name: /voiture de démo/i }).waitFor();
      if (theme === 'light') await capture('1-accueil');
      await page.getByRole('button', { name: /voiture de démo/i }).click();
      await page.locator('.carte-essentiel').waitFor();
      await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => undefined);
      await page.locator('.carte-essentiel').evaluate((e) => window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - 96)));
      await capture('2-essentiel');
      if (theme === 'light') {
        await page.locator('.essentiel-ligne', { hasText: 'Contrôle technique' }).click();
        await page.getByRole('dialog').waitFor();
        await page.waitForTimeout(400);
        await capture('3-controle-technique');
      }
      if (theme === 'light') {
        // Un document lu : photo d'essai du dépôt (procès-verbal fictif), dans une installation neuve.
        const neuve = await contexte.browser().newContext({ ...format, colorScheme: theme, locale: 'fr-FR', timezoneId: 'Europe/Paris', isMobile: true, hasTouch: true, serviceWorkers: 'block' });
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
        await lecture.screenshot({ path: path.join(dossier, '4-document-lu-clair.png') });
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
