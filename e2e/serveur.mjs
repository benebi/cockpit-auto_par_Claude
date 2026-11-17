// Sert web/dist-telephone comme Cloudflare Pages, pour que les tests voient ce que verra le téléphone :
// - en-têtes de _headers appliqués (dont la CSP) ;
// - 404.html présent : code 404 et cette page pour toute adresse inconnue ; sinon repli « monopage » (index.html en 200).
// Usage : node e2e/serveur.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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

const COMPRESSIBLES = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.webmanifest', '.wasm', '.txt']);
const compresses = new Map();
const debut = Date.now();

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
  let corps = fs.readFileSync(fichier);
  // Compressé comme le fait l'hébergeur : les mesures de rapidité (e2e/rapidite) voient le poids réel transféré.
  if (/gzip/.test(String(req.headers['accept-encoding'] ?? '')) && COMPRESSIBLES.has(path.extname(fichier)) && corps.length > 1024) {
    let z = compresses.get(fichier);
    if (!z || z.taille !== corps.length) compresses.set(fichier, z = { taille: corps.length, octets: zlib.gzipSync(corps, { level: 6 }) });
    corps = z.octets;
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
  }
  if (process.env.JOURNAL_SERVEUR) console.log(`${((Date.now() - debut) / 1000).toFixed(2)}\t${Math.round(corps.length / 1024)}\t${chemin}`);
  res.end(corps);
}).listen(port, () => console.log(`dist-telephone servi sur http://localhost:${port}`));
