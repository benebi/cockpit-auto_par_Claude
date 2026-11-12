import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Application, ErreurUtilisateur } from './application.js';
import { messageLimite, traiterApi, TYPES } from '../app/routeur.js';

const RACINE_WEB = fileURLToPath(new URL('../../web/dist/', import.meta.url));

async function lireCorps(req: IncomingMessage, limite: number): Promise<Uint8Array> {
  const morceaux: Buffer[] = [];
  let taille = 0;
  for await (const m of req) {
    taille += (m as Buffer).length;
    if (taille > limite) throw new ErreurUtilisateur(messageLimite(limite));
    morceaux.push(m as Buffer);
  }
  return new Uint8Array(Buffer.concat(morceaux));
}

const json = (res: ServerResponse, statut: number, corps: unknown) => {
  res.writeHead(statut, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corps));
};

export function creerServeur(app: Application, port: number) {
  const hotesAutorises = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    // Protection contre le DNS rebinding : seul l'hôte local est servi.
    if (!hotesAutorises.has(req.headers.host ?? '')) {
      res.writeHead(421).end('Hôte non autorisé');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    try {
      if (url.pathname.startsWith('/api/')) {
        const entetes: Record<string, string | undefined> = {};
        for (const [k, v] of Object.entries(req.headers)) entetes[k] = Array.isArray(v) ? v[0] : v;
        const r = await traiterApi(app, { methode: req.method ?? 'GET', chemin: url.pathname, query: url.searchParams, entetes, corps: (limite) => lireCorps(req, limite) });
        res.writeHead(r.statut, r.entetes);
        res.end(typeof r.corps === 'string' ? r.corps : Buffer.from(r.corps.buffer, r.corps.byteOffset, r.corps.byteLength));
        return;
      }
      if (url.pathname.startsWith('/partage/') && req.method === 'GET') {
        // Consultation partagée : page sans script, non indexée, jamais mise en cache.
        const html = app.pagePartage(url.pathname.slice('/partage/'.length));
        res.writeHead(html ? 200 : 410, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        });
        res.end(html ?? Application.pageIndisponible());
        return;
      }
      servirStatique(res, url.pathname);
    } catch (e) {
      if (e instanceof ErreurUtilisateur) json(res, 400, { erreur: e.message });
      else {
        console.error(e);
        json(res, 500, { erreur: 'Erreur interne.' });
      }
    }
  });
}

function servirStatique(res: ServerResponse, chemin: string) {
  const relatif = path.normalize(decodeURIComponent(chemin)).replace(/^([/\\])+/, '');
  let fichier = path.join(RACINE_WEB, relatif);
  if (!fichier.startsWith(RACINE_WEB) || !existsSync(fichier) || statSync(fichier).isDirectory()) fichier = path.join(RACINE_WEB, 'index.html');
  if (!existsSync(fichier)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end("Interface non construite : lancez « npm run app ».");
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(fichier)] ?? 'application/octet-stream',
    'Cache-Control': fichier.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; script-src 'self'",
  });
  res.end(readFileSync(fichier));
}
