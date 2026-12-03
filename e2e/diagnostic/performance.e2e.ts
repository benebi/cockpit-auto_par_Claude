import { test, expect } from '../outils.js';

/**
 * Téléphone d'entrée de gamme : CPU bridé 4x et réseau 4G lente, cache vide.
 * Ce n'est pas un test : DIAGNOSTIC=1 PROJETS=android playwright test e2e/diagnostic/performance.e2e.ts
 */
test.use({ viewport: { width: 360, height: 740 } });

test('démarrage à froid et défilement, CPU 4x', async ({ page }) => {
  test.setTimeout(240_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU ?? 4) });
  await cdp.send('Network.enable');
  if (!process.env.SANS_RESEAU) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
  const octets: Record<string, number> = {};
  cdp.on('Network.loadingFinished', (e) => { octets[e.requestId] = e.encodedDataLength; });
  const urls: Record<string, string> = {};
  cdp.on('Network.requestWillBeSent', (e) => { urls[e.requestId] = e.request.url; });
  await page.addInitScript(() => {
    (window as unknown as { __longues: number[] }).__longues = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) (window as unknown as { __longues: number[] }).__longues.push(e.duration); }).observe({ type: 'longtask', buffered: true });
  });
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByRole('button', { name: /voiture de démo/i })).toBeVisible({ timeout: 60_000 });
  const accueil = Date.now() - t0;
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1;
    return { dcl: Math.round(n.domContentLoadedEventEnd), charge: Math.round(n.loadEventEnd), fcp: Math.round(fcp) };
  });
  const premier = Object.entries(octets).reduce((s, [id, o]) => s + (urls[id]?.includes('/ocr/') ? 0 : o), 0);
  const t1 = Date.now();
  if (process.env.DETAIL) console.log(Object.entries(octets).map(([id, o]) => `${Math.round(o / 1024)} Ko ${urls[id]}`).sort().join('\n'));
  // PROFIL=1 : fonctions les plus coûteuses pendant l'entrée dans la démo (temps propre, en ms).
  if (process.env.PROFIL) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await page.getByRole('button', { name: /voiture de démo/i }).click();
  await expect(page.getByText('Démo', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 60_000 });
  const demo = Date.now() - t1;
  if (process.env.PROFIL) {
    const { profile } = await cdp.send('Profiler.stop');
    const duree = new Map<number, number>();
    for (let i = 0; i < profile.samples!.length; i++) duree.set(profile.samples![i]!, (duree.get(profile.samples![i]!) ?? 0) + (profile.timeDeltas![i] ?? 0));
    const parFonction = new Map<string, number>();
    for (const n of profile.nodes) { const cle = `${n.callFrame.functionName || '(anonyme)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; parFonction.set(cle, (parFonction.get(cle) ?? 0) + (duree.get(n.id) ?? 0) / 1000); }
    console.log([...parFonction].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${Math.round(v)} ms ${k}`).join('\n'));
  }
  // Défilement du cockpit : images par seconde et tâches longues pendant 3 s de défilement.
  await page.evaluate(() => { (window as unknown as { __longues: number[] }).__longues = []; });
  const fps = await page.evaluate(async () => {
    let images = 0; let fin = false;
    const compter = () => { images++; if (!fin) requestAnimationFrame(compter); };
    requestAnimationFrame(compter);
    const debut = performance.now();
    const haut = document.scrollingElement!.scrollHeight;
    while (performance.now() - debut < 3000) {
      window.scrollBy(0, 40);
      if (window.scrollY + innerHeight >= haut - 2) window.scrollTo(0, 0);
      await new Promise((r) => requestAnimationFrame(r));
    }
    fin = true;
    return Math.round(images / 3);
  });
  const longues = await page.evaluate(() => (window as unknown as { __longues: number[] }).__longues);
  // Changement de page : cockpit → garage → agenda → historique.
  const pages: Record<string, number> = {};
  for (const cle of ['garage', 'agenda', 'historique', 'cockpit']) {
    const t = Date.now();
    await page.goto(`/#/${cle}`);
    await expect(page.locator('.vide', { hasText: 'Chargement…' })).toHaveCount(0, { timeout: 30_000 });
    pages[cle] = Date.now() - t;
  }
  console.log(JSON.stringify({ accueil_ms: accueil, ...nav, premier_chargement_ko: Math.round(premier / 1024), demo_ms: demo, defilement_ips: fps, taches_longues_defilement: longues.map(Math.round), pages_ms: pages }, null, 1));
});
