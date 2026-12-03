import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const require = createRequire(import.meta.url);

/**
 * Version téléphone : les moteurs OCR (PP-OCRv5 et tesseract.js) et leurs modèles sont servis avec l'application,
 * dans /ocr/, pour qu'aucune image ni aucun téléchargement ne passe par un service tiers.
 */
function fichiersOcr(): Plugin {
  const core = path.dirname(require.resolve('tesseract.js-core/package.json'));
  const fichiers: [string, string][] = [
    ['worker.min.js', path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'dist/worker.min.js')],
    ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => [f, path.join(core, f)] as [string, string]),
    // Modèle « best_int » : plus léger (0,7 Mo) et plus rapide sur un téléphone.
    ['fra.traineddata.gz', path.join(path.dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int/fra.traineddata.gz')],
  ];
  // Second moteur, PP-OCRv5 : ses deux réseaux, son dictionnaire et l'exécuteur WebAssembly (onnxruntime-web).
  const paddle = path.resolve(__dirname, '../modeles/paddle');
  const ort = path.dirname(require.resolve('onnxruntime-web'));
  fichiers.push(
    ...['detection.onnx', 'reconnaissance-latin.onnx', 'dictionnaire-latin.txt'].map((f) => [`paddle/${f}`, path.join(paddle, f)] as [string, string]),
    ...['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs'].map((f) => [`paddle/${f}`, path.join(ort, f)] as [string, string]),
  );
  return {
    name: 'cockpit-fichiers-ocr',
    generateBundle() {
      for (const [nom, source] of fichiers) this.emitFile({ type: 'asset', fileName: `ocr/${nom}`, source: readFileSync(source) });
    },
    configureServer(serveur) {
      serveur.middlewares.use((req, res, suite) => {
        const f = fichiers.find(([nom]) => req.url === `/ocr/${nom}`);
        if (!f) return suite();
        res.setHeader('Content-Type', /\.m?js$/.test(f[0]) ? 'text/javascript' : f[0].endsWith('.wasm') ? 'application/wasm' : f[0].endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream');
        res.end(readFileSync(f[1]));
      });
    },
  };
}

/**
 * Version téléphone : le service worker reçoit la liste exacte des fichiers de l'interface (précache, pour
 * fonctionner hors ligne dès la première visite) et un numéro de version. Son contenu change donc à chaque
 * construction : le navigateur installe la nouvelle version et purge l'ancien cache, sans jamais servir
 * un mélange de deux versions.
 */
function precache(): Plugin {
  let fichiers: string[] = [];
  const empreintes: Record<string, string> = {};
  let sortie = '';
  return {
    name: 'cockpit-precache',
    apply: 'build',
    configResolved(c) { sortie = path.resolve(c.root, c.build.outDir); },
    generateBundle(_, bundle) {
      fichiers = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.html') && (f.startsWith('assets/') || f.startsWith('ocr/'))).map((f) => `/${f}`);
      for (const [f, piece] of Object.entries(bundle)) {
        if (f.startsWith('ocr/') && piece.type === 'asset') empreintes[`/${f}`] = createHash('sha256').update(piece.source).digest('hex').slice(0, 16);
      }
    },
    closeBundle() {
      const sw = path.join(sortie, 'sw.js');
      const liste = ['/', '/compat.js', '/manifest.webmanifest', '/icone.svg', '/icone-192.png', '/apple-touch-icon.png', ...fichiers.sort()];
      // La version suit aussi le contenu de la page d'accueil et du moteur de lecture.
      const version = createHash('sha256').update(liste.join('\n')).update(readFileSync(path.join(sortie, 'index.html'))).update(JSON.stringify(empreintes)).digest('hex').slice(0, 12);
      const source = readFileSync(sw, 'utf8');
      const remplace = source.replace("const VERSION = 'dev';", `const VERSION = '${version}';`).replace('const PRECACHE_LOCAL = [];', `const PRECACHE_LOCAL = ${JSON.stringify(liste)};`).replace('const EMPREINTES_OCR = {};', `const EMPREINTES_OCR = ${JSON.stringify(empreintes)};`);
      if (remplace === source) throw new Error('sw.js : marqueurs VERSION et PRECACHE_LOCAL introuvables');
      writeFileSync(sw, remplace);
    },
  };
}

export default defineConfig(({ mode }) => {
  const telephone = mode === 'telephone';
  return {
    root: __dirname,
    plugins: [react(), ...(telephone ? [fichiersOcr(), precache()] : [])],
    define: { 'import.meta.env.VITE_LOCAL': JSON.stringify(telephone ? '1' : '') },
    build: { outDir: telephone ? 'dist-telephone' : 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
    server: telephone ? { port: 5174 } : { port: 5173, proxy: { '/api': 'http://localhost:4317' } },
  };
});
