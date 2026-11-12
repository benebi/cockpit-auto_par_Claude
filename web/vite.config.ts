import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const require = createRequire(import.meta.url);

/**
 * Version téléphone : le moteur OCR (tesseract.js) et le modèle français sont servis avec l'application,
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
  return {
    name: 'cockpit-fichiers-ocr',
    generateBundle() {
      for (const [nom, source] of fichiers) this.emitFile({ type: 'asset', fileName: `ocr/${nom}`, source: readFileSync(source) });
    },
    configureServer(serveur) {
      serveur.middlewares.use((req, res, suite) => {
        const f = fichiers.find(([nom]) => req.url === `/ocr/${nom}`);
        if (!f) return suite();
        res.setHeader('Content-Type', f[0].endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(readFileSync(f[1]));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const telephone = mode === 'telephone';
  return {
    root: __dirname,
    plugins: [react(), ...(telephone ? [fichiersOcr()] : [])],
    define: { 'import.meta.env.VITE_LOCAL': JSON.stringify(telephone ? '1' : '') },
    build: { outDir: telephone ? 'dist-telephone' : 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
    server: telephone ? { port: 5174 } : { port: 5173, proxy: { '/api': 'http://localhost:4317' } },
  };
});
