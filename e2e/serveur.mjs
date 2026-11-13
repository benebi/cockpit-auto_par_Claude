// Sert web/dist-telephone comme Cloudflare Pages, pour que les tests voient ce que verra le téléphone :
// - en-têtes de _headers appliqués (dont la CSP) ;
// - 404.html présent : code 404 et cette page pour toute adresse inconnue ; sinon repli « monopage » (index.html en 200).
// Usage : node e2e/serveur.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '../web/dist-telephone');
const port = Number(process.argv[2] ?? process.env.PORT_E2E ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json', '.gz': 'application/gzip', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

/** Règles de _headers : [motif, en-têtes]. Motif « /x/* » = préfixe, sinon chemin exact. */
function lireEntetes() {
  const f = path.join(racine, '_headers');
  if (!fs.existsSync(f)) return [];
  const regles = [];
  let courante = null;
  for (const ligne of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!ligne.trim() || ligne.trim().startsWith('#')) continue;
    if (!/^\s/.test(ligne)) { courante = { motif: ligne.trim(), entetes: {} }; regles.push(courante); continue; }
    const m = /^\s+([^:]+):\s*(.*)$/.exec(ligne);
    if (m && courante) courante.entetes[m[1].trim()] = m[2].trim();
  }
  return regles;
}
const correspond = (motif, chemin) => (motif.endsWith('*') ? chemin.startsWith(motif.slice(0, -1)) : chemin === motif);

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let chemin = decodeURIComponent(url.pathname);
  let fichier = path.join(racine, chemin);
  if (chemin.endsWith('/')) fichier = path.join(fichier, 'index.html');
  let statut = 200;
  if (!fichier.startsWith(racine) || !fs.existsSync(fichier) || fs.statSync(fichier).isDirectory()) {
    const page404 = path.join(racine, '404.html');
    if (fs.existsSync(page404)) { fichier = page404; statut = 404; } else fichier = path.join(racine, 'index.html');
  }
  for (const r of lireEntetes()) if (correspond(r.motif, chemin)) for (const [k, v] of Object.entries(r.entetes)) res.setHeader(k, v);
  res.setHeader('Content-Type', TYPES[path.extname(fichier)] ?? 'application/octet-stream');
  res.statusCode = statut;
  res.end(fs.readFileSync(fichier));
}).listen(port, () => console.log(`dist-telephone servi sur http://localhost:${port}`));
