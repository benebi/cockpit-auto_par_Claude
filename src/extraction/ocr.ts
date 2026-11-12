import path from 'node:path';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import type { MotOcr } from '../core/types.js';

/**
 * OCR entièrement local (tesseract.js + modèle français embarqué dans node_modules).
 * Aucune image ne quitte l'ordinateur et aucun service externe n'est appelé.
 */
export interface PageOcr {
  texte: string;
  mots: MotOcr[];
  confiance: number;
  largeur: number;
  hauteur: number;
}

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
  const texte = r.data.text;
  const mots: MotOcr[] = [];
  let curseur = 0;
  // Positions des mots dans le texte : on suit le texte dans l'ordre pour relier chaque mot à son cadre.
  for (const bloc of r.data.blocks ?? []) {
    for (const para of bloc.paragraphs) {
      for (const ligne of para.lines) {
        for (const mot of ligne.words) {
          const i = texte.indexOf(mot.text, curseur);
          if (i < 0) continue;
          curseur = i + mot.text.length;
          mots.push({ debut: i, fin: curseur, x0: mot.bbox.x0, y0: mot.bbox.y0, x1: mot.bbox.x1, y1: mot.bbox.y1 });
        }
      }
    }
  }
  const largeur = Math.max(1, ...mots.map((m) => m.x1));
  const hauteur = Math.max(1, ...mots.map((m) => m.y1));
  return { texte, mots, confiance: (r.data.confidence ?? 0) / 100, largeur, hauteur };
}

export async function arreterOcr(): Promise<void> {
  if (worker) {
    const w = await worker;
    worker = null;
    await w.terminate();
  }
}
