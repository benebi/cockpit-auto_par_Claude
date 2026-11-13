import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout de la version téléphone, dans de vrais moteurs de navigateur :
 * - « android » : Chromium avec le profil Pixel 7 (écran, tactile, user agent Chrome Android) ;
 * - « iphone »  : WebKit (le moteur de Safari) avec le profil iPhone 14.
 * L'application construite (npm run build:telephone) est servie comme par l'hébergeur (Cloudflare Pages) :
 * en-têtes de _headers (dont la CSP) et page 404 (e2e/serveur.mjs). vite preview ne fait ni l'un ni l'autre.
 * PROJETS=android limite aux projets disponibles (par exemple sans WebKit installé).
 * PORT_E2E change le port du serveur (4173 par défaut), quand un autre build occupe déjà celui-ci.
 */
const PORT = Number(process.env.PORT_E2E) || 4173;
const tous = [
  { name: 'android', use: { ...devices['Pixel 7'] } },
  { name: 'iphone', use: { ...devices['iPhone 14'] } },
];
const voulus = process.env.PROJETS?.split(',');

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  // Diagnostics ponctuels (CI) : seulement quand on les demande.
  testIgnore: process.env.DIAGNOSTIC ? [] : ['**/diagnostic/**'],
  outputDir: 'e2e/resultats',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'e2e/rapport' }], ['github']] : [['list']],
  use: {
    // Aucune action ne doit attendre un élément disparu jusqu'à la fin du test : 15 s au plus.
    actionTimeout: 15_000,
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'off',
    screenshot: 'only-on-failure',
    serviceWorkers: 'allow',
  },
  projects: voulus ? tous.filter((p) => voulus.includes(p.name)) : tous,
  webServer: {
    command: `node e2e/serveur.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
