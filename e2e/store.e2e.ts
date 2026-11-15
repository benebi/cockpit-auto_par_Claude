import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import { test, expect, entrerDemo } from './outils.js';

/**
 * Application installée depuis un store (emballage Capacitor) : les rappels deviennent des notifications programmées
 * dans le téléphone. Le vrai pont JavaScript de Capacitor Android est chargé dans la page ; seul le côté système
 * (le module natif de notifications) est simulé : il retient ce que l'application lui demande de programmer.
 */
const pont = readFileSync(createRequire(import.meta.url).resolve('@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');

interface Programmee { id: number; title: string; body: string; schedule: { at: string }; extra: { cle: string; vehiculeId: string } }
interface Telephone { permission: string; enAttente: Programmee[]; demandes: number }

async function installerTelephone(page: Page, permission: 'prompt' | 'granted' | 'denied' = 'prompt', accorde = true) {
  await page.addInitScript(({ pont, permission, accorde }) => {
    const tel = { permission, enAttente: [] as { id: number }[], demandes: 0 };
    const w = window as unknown as { __telephone: typeof tel; androidBridge: unknown; Capacitor: { fromNative(r: unknown): void; PluginHeaders: unknown } };
    w.__telephone = tel;
    const methodes: Record<string, (o: { notifications?: { id: number }[] }) => unknown> = {
      checkPermissions: () => ({ display: tel.permission }),
      requestPermissions: () => { tel.demandes++; tel.permission = accorde ? 'granted' : 'denied'; return { display: tel.permission }; },
      getPending: () => ({ notifications: tel.enAttente }),
      schedule: (o) => { for (const n of o.notifications ?? []) { tel.enAttente = tel.enAttente.filter((x) => x.id !== n.id); tel.enAttente.push(n); } return { notifications: (o.notifications ?? []).map((n) => ({ id: n.id })) }; },
      cancel: (o) => { const ids = new Set((o.notifications ?? []).map((n) => n.id)); tel.enAttente = tel.enAttente.filter((x) => !ids.has(x.id)); return {}; },
    };
    w.androidBridge = {
      postMessage(message: string) {
        const m = JSON.parse(message) as { callbackId: string; pluginId: string; methodName: string; options: { notifications?: { id: number }[] } };
        if (m.pluginId !== 'LocalNotifications' || !methodes[m.methodName]) return;
        const data = methodes[m.methodName]!(m.options);
        setTimeout(() => w.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: true, data }), 5);
      },
    };
    (0, eval)(pont);
    w.Capacitor.PluginHeaders = [{ name: 'LocalNotifications', methods: [...Object.keys(methodes), 'addListener', 'removeListener'].map((name) => ({ name, rtype: name.endsWith('Listener') ? 'callback' : 'promise' })) }];
  }, { pont, permission, accorde });
}
const telephone = (page: Page) => page.evaluate(() => (window as unknown as { __telephone: Telephone }).__telephone);

// Le serveur de test applique la CSP du site, qui interdit eval : le pont est injecté par le test, pas par le site.
test.use({ bypassCSP: true });

test.describe('application installée : notifications du téléphone', () => {
  test('rien n’est demandé ni programmé à l’ouverture', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    await expect(page.locator('.carte-essentiel')).toBeVisible();
    const tel = await telephone(page);
    expect(tel.demandes).toBe(0);
    expect(tel.enAttente).toHaveLength(0);
  });

  test('« Me prévenir » demande l’autorisation puis programme les alertes, 4 puis 2 semaines avant, à 9 h, sans plaque', async ({ page }) => {
    await installerTelephone(page);
    await entrerDemo(page);
    // Le lien dit ce qu'il fait ici : une notification du téléphone, pas un fichier de calendrier.
    await expect(page.locator('.essentiel-prevenir')).toContainText('Une notification sur ce téléphone');
    await expect(page.locator('.essentiel-prevenir')).not.toContainText('calendrier');
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: 'Rappels activés' })).toBeVisible();
    const tel = await telephone(page);
    expect(tel.demandes).toBe(1);
    expect(tel.enAttente.length).toBeGreaterThan(0);
    for (const n of tel.enAttente) {
      // Délai et tournure viennent du cœur : « dans 4 semaines », « demain »… puis la voiture et la date.
      expect(n.title).toMatch(/ (dans \d+ (semaines|jours)|demain|aujourd’hui)$/);
      expect(n.body).toMatch(/ · (avant le|jusqu’au|le) \d/);
      expect(n.body).not.toMatch(/[A-Z]{2}-\d{3}-[A-Z]{2}/);
      const quand = new Date(n.schedule.at);
      expect(quand.getTime()).toBeGreaterThan(Date.now());
      expect(await page.evaluate((iso) => new Date(iso).getHours(), n.schedule.at)).toBe(9);
      expect(Number.isInteger(n.id) && n.id > 0 && n.id < 2 ** 31).toBe(true);
    }
    expect(new Set(tel.enAttente.map((n) => n.id)).size).toBe(tel.enAttente.length);
  });

  test('une échéance qui change est reprogrammée : l’ancienne alerte est annulée, jamais de doublon', async ({ page }) => {
    await installerTelephone(page, 'granted');
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: 'Rappels activés' })).toBeVisible();
    const avant = (await telephone(page)).enAttente;
    await page.locator('.essentiel-ligne', { hasText: 'Vidange' }).click();
    // La feuille a changé de forme d'une version de l'interface à l'autre : « C'est fait », ou le raccourci « Aujourd'hui ».
    const feuille = page.getByRole('dialog', { name: 'Vidange' });
    await expect(feuille).toBeVisible();
    const aujourdhui = feuille.getByRole('button', { name: 'Aujourd’hui' });
    if (await aujourdhui.count()) await aujourdhui.click(); // un toucher suffit : la feuille enregistre et se ferme
    else await feuille.getByRole('button', { name: 'C’est fait' }).click();
    await expect(feuille).toHaveCount(0);
    // La vidange vient d'être faite : ses alertes partent à l'an prochain.
    await expect.poll(async () => (await telephone(page)).enAttente.filter((n) => /^Vidange/.test(n.title)).map((n) => new Date(n.schedule.at).getTime()).sort()[0] ?? 0).toBeGreaterThan(Date.now() + 300 * 86_400_000);
    const apres = (await telephone(page)).enAttente;
    expect(apres.filter((n) => /^Vidange/.test(n.title))).toHaveLength(2);
    expect(new Set(apres.map((n) => n.extra.cle)).size).toBe(apres.length);
    const clesAvant = avant.filter((n) => /^Vidange/.test(n.title)).map((n) => n.extra.cle);
    for (const cle of clesAvant) expect(apres.map((n) => n.extra.cle)).not.toContain(cle);
  });

  test('autorisation refusée : rien n’est programmé, et c’est dit', async ({ page }) => {
    await installerTelephone(page, 'prompt', false);
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: 'Notifications non autorisées' })).toBeVisible();
    expect((await telephone(page)).enAttente).toHaveLength(0);
  });

  test('diagnostic : « Essayer » programme une notification d’essai, que la reprogrammation des alertes n’annule pas', async ({ page }) => {
    await installerTelephone(page, 'granted');
    await entrerDemo(page);
    await page.locator('.essentiel-prevenir').click();
    await expect(page.locator('.toast', { hasText: 'Rappels activés' })).toBeVisible();
    await page.evaluate(() => { location.hash = '#/agenda'; });
    await page.getByRole('button', { name: 'Essayer' }).click();
    await expect(page.locator('.toast', { hasText: 'Notification d’essai dans 10 secondes' })).toBeVisible();
    const essai = (await telephone(page)).enAttente.find((n) => n.id === 0x7fffffff);
    expect(essai?.title).toBe('Essai de notification');
    const dans = new Date(essai!.schedule.at).getTime() - Date.now();
    expect(dans).toBeGreaterThan(0);
    expect(dans).toBeLessThan(11_000);
  });
});
