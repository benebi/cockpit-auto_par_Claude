import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Les copies de travail des agents (.claude/) et les tests navigateur (e2e/, Playwright) ne sont pas des tests unitaires.
    exclude: [...configDefaults.exclude, '.claude/**', 'e2e/**'],
    // Plusieurs tests chargent toute la démo ou lancent l'OCR : 2 s en local, jusqu'à 7 s sur les machines de CI.
    testTimeout: 20_000,
  },
});
