import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { traiterApi, type Requete, type Reponse } from '../src/app/routeur.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';
import { sha256Hex } from '../src/plateforme/empreinte.js';

/** Route /api/coffre et relais du service worker : jamais un type exécutable, toujours une CSP et nosniff (revue C1). */
const horloge = () => new Date('2026-11-12T10:00:00Z');
function appMemoire() {
  return new ApplicationCommune({
    journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => ['Facture Garage Exemple'], ocr: async () => { throw new Error("pas d'OCR"); } }, horloge, differer: () => {},
  });
}
const get = (app: ApplicationCommune, chemin: string) => {
  const url = new URL(`http://x${chemin}`);
  const r: Requete = { methode: 'GET', chemin: url.pathname, query: url.searchParams, entetes: {}, corps: async () => new Uint8Array() };
  return traiterApi(app, r);
};
const csp = (r: Reponse) => r.entetes['Content-Security-Policy'] ?? '';

describe('route /api/coffre', () => {
  const app = appMemoire();
  const html = new TextEncoder().encode('<script>alert(1)</script>');
  const h = sha256Hex(html);
  // Fichiers déposés tels quels dans le coffre (ancienne version, restauration antérieure au correctif).
  app.coffre.ecrire(`${h}.html`, html);
  app.coffre.ecrire(`${h}.svg`, html);
  app.coffre.ecrire(`${h}.txt`, html);
  app.coffre.ecrire(`${h}.pdf`, html);
  app.coffre.ecrire(`${h}.jpg`, html);
  app.coffre.ecrire(h, html);

  it("ne sert jamais un original .html, .svg ou .js (404), même s'il est dans le coffre", async () => {
    for (const ext of ['.html', '.svg', '.js', '.htm']) expect((await get(app, `/api/coffre/${h}${ext}`)).statut).toBe(404);
  });

  it('sert un type inerte, avec nosniff et une CSP sans script ; sandbox partout sauf pour le PDF', async () => {
    const attendus: [string, string, boolean][] = [['.txt', 'text/plain; charset=utf-8', true], ['.jpg', 'image/jpeg', true], ['.pdf', 'application/pdf', false], ['', 'application/octet-stream', true]];
    for (const [ext, type, sandbox] of attendus) {
      const r = await get(app, `/api/coffre/${h}${ext}`);
      expect(r.statut).toBe(200);
      expect(r.entetes['Content-Type']).toBe(type);
      expect(r.entetes['X-Content-Type-Options']).toBe('nosniff');
      expect(csp(r)).toMatch(/default-src 'none'/);
      expect(csp(r)).not.toMatch(/script-src/);
      expect(/sandbox/.test(csp(r))).toBe(sandbox);
      expect(r.entetes['Content-Type']).not.toMatch(/html|svg|javascript|xml/);
    }
  });

  it('les pages imprimables (carnet, bilan) portent une CSP sans script', async () => {
    const demo = appMemoire();
    chargerDemo(demo);
    const id = demo.vehicules()[0]!.id;
    for (const page of ['carnet.html', 'bilan.html']) {
      const r = await get(demo, `/api/vehicules/${id}/${page}`);
      expect(r.statut).toBe(200);
      expect(csp(r)).toMatch(/default-src 'none'/);
      expect(r.entetes['X-Content-Type-Options']).toBe('nosniff');
    }
  });

  it("un import range l'original sous une extension admise seulement", async () => {
    const a = appMemoire();
    await a.importer('facture.pdf', new TextEncoder().encode('%PDF-1.4 Facture du garage : vidange du moteur et filtre, total 89,90 euros TTC'));
    expect(a.coffre.noms().every((n) => /^[a-f0-9]{64}\.pdf$/.test(n))).toBe(true);
  });
});

describe('relais du service worker (version téléphone)', () => {
  /** Exécute sw.js dans un bac à sable avec une fenêtre de l'application qui répond comme le moteur. */
  async function relayer(reponseMoteur: { statut: number; entetes: Record<string, string>; corps: ArrayBuffer }) {
    const ecouteurs: Record<string, (e: unknown) => void> = {};
    const fenetre = { id: 'fenetre', postMessage: (_m: unknown, [port]: MessagePort[]) => { port!.postMessage(reponseMoteur); } };
    const ctx = createContext({
      self: {
        location: { href: 'https://cockpit.test/sw.js?local=1', origin: 'https://cockpit.test' },
        addEventListener: (t: string, f: (e: unknown) => void) => { ecouteurs[t] = f; },
        clients: { matchAll: async () => [fenetre], claim: async () => {} },
        skipWaiting: async () => {},
      },
      caches: { open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [], match: async () => undefined },
      URL, Headers, Response, Request, MessageChannel, Promise, setTimeout, fetch: async () => new Response(''),
    });
    runInContext(readFileSync(new URL('../web/public/sw.js', import.meta.url), 'utf8'), ctx);
    let promesse: Promise<Response> | undefined;
    ecouteurs.fetch!({ request: new Request('https://cockpit.test/api/coffre/x.txt'), clientId: 'fenetre', respondWith: (p: Promise<Response>) => { promesse = p; } });
    return promesse!;
  }

  it("ajoute une CSP stricte (sandbox) et nosniff à toute réponse qui n'en a pas", async () => {
    const r = await relayer({ statut: 200, entetes: { 'content-type': 'text/html; charset=utf-8' }, corps: new TextEncoder().encode('<script>1</script>').buffer });
    expect(r.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'; img-src 'self' blob: data:; style-src 'unsafe-inline'");
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('garde la CSP fixée par le moteur (PDF sans sandbox), avec nosniff', async () => {
    const pdf = "default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; object-src 'self'";
    const r = await relayer({ statut: 200, entetes: { 'content-type': 'application/pdf', 'content-security-policy': pdf }, corps: new ArrayBuffer(4) });
    expect(r.headers.get('content-security-policy')).toBe(pdf);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
