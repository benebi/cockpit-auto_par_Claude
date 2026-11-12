/**
 * pdf.js, version « legacy » : la version moderne exige Promise.withResolvers (Safari 17.4, Chrome 119),
 * absent d'iOS 16 et d'iOS 17.0 à 17.3, où tout import de PDF échouait. La version legacy embarque ses
 * compléments, dans la page comme dans son worker.
 */
type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let chargement: Promise<Pdfjs> | null = null;

export function chargerPdfjs(): Promise<Pdfjs> {
  if (chargement) return chargement;
  const p = Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  chargement = p;
  p.catch(() => { if (chargement === p) chargement = null; });
  return p;
}
