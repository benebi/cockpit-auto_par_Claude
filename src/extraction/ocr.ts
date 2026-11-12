import path from 'node:path';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { pageDepuisResultat, type PageOcr } from './ocrCommun.js';

/**
 * OCR entièrement local (tesseract.js + modèle français embarqué dans node_modules).
 * Aucune image ne quitte l'ordinateur et aucun service externe n'est appelé.
 */
type Worker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;
let worker: Promise<Worker> | null = null;

function cheminModeles(): string {
  const require = createRequire(import.meta.url);
  return path.join(path.dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0');
}

async function obtenirWorker(cache: string): Promise<Worker> {
  if (!worker) {
    mkdirSync(cache, { recursive: true });
    const { createWorker } = await import('tesseract.js');
    worker = createWorker('fra', 1, { langPath: cheminModeles(), gzip: true, cachePath: cache, logger: () => {} });
  }
  return worker;
}

export async function ocr(image: Uint8Array, cache: string): Promise<PageOcr> {
  const w = await obtenirWorker(cache);
  const r = await w.recognize(Buffer.from(image), {}, { text: true, blocks: true });
  return pageDepuisResultat(r.data);
}

export async function arreterOcr(): Promise<void> {
  if (worker) {
    const w = await worker;
    worker = null;
    await w.terminate();
  }
}
