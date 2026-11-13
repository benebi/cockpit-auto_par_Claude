import { test } from '@playwright/test';

/**
 * Diagnostic (lancé à part en CI, n'échoue jamais) : pourquoi un rechargement de page reste bloqué sous Safari.
 * Chaque variante écrit ce qu'elle voit dans le journal de la CI.
 */
const VARIANTES: { nom: string; sw: 'allow' | 'block'; sansVerrous?: boolean }[] = [
  { nom: 'service worker actif', sw: 'allow' },
  { nom: 'sans service worker', sw: 'block' },
  { nom: 'service worker actif, sans Web Locks', sw: 'allow', sansVerrous: true },
];

for (const v of VARIANTES) {
  test(`rechargement : ${v.nom}`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ ...info.project.use, serviceWorkers: v.sw });
    if (v.sansVerrous) await ctx.addInitScript(() => { Object.defineProperty(navigator, 'locks', { value: undefined }); });
    const page = await ctx.newPage();
    const log = (m: string) => console.log(`[${v.nom}] ${m}`);
    page.on('console', (m) => log(`console ${m.type()} : ${m.text().slice(0, 200)}`));
    page.on('pageerror', (e) => log(`exception : ${e.message}`));
    page.on('requestfailed', (r) => log(`échec ${r.url().slice(0, 120)} : ${r.failure()?.errorText}`));
    const t0 = Date.now();
    await page.goto('/').catch((e) => log(`goto : ${(e as Error).message.split('\n')[0]}`));
    log(`chargé en ${Date.now() - t0} ms`);
    await page.getByRole('button', { name: /démo/i }).first().click({ timeout: 20_000 }).catch((e) => log(`démo : ${(e as Error).message.split('\n')[0]}`));
    await page.waitForTimeout(5_000);
    log(`sw : ${await page.evaluate(async () => { const r = await navigator.serviceWorker?.getRegistration(); return JSON.stringify({ controleur: !!navigator.serviceWorker?.controller, actif: r?.active?.state, attente: r?.waiting?.state, installe: r?.installing?.state }); }).catch((e) => String(e))}`);
    for (const attente of ['commit', 'domcontentloaded', 'load'] as const) {
      const t = Date.now();
      await page.reload({ waitUntil: attente, timeout: 25_000 }).then(() => log(`reload ${attente} : ${Date.now() - t} ms`)).catch((e) => log(`reload ${attente} : ÉCHEC ${(e as Error).message.split('\n')[0]}`));
    }
    log(`après : ${await page.evaluate(() => `${document.readyState} ${location.href} ${document.body.innerText.slice(0, 80).replace(/\s+/g, ' ')}`).catch((e) => String(e))}`);
    await ctx.close();
  });
}
