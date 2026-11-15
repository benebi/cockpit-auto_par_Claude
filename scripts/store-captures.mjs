// Captures d'écran pour les fiches Google Play et App Store, prises dans la version téléphone construite
// (npm run build:telephone), avec la voiture de démonstration (données fictives, plaque fictive).
// Usage : node scripts/store-captures.mjs [dossier de sortie]
// Formats : Google Play 1080 × 1920 (9:16) ; App Store iPhone 6,9 pouces 1290 × 2796.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const sortie = path.resolve(process.argv[2] ?? 'captures-store');
const PORT = 4191;
const FORMATS = [
  { nom: 'google-play', viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 },
  { nom: 'app-store-6.9', viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 },
];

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
      await contexte.close();
    }
  }
} finally {
  await navigateur.close();
  serveur.kill();
}
console.log(`Captures écrites dans ${sortie}`);
