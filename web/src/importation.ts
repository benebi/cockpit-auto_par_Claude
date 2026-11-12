import { api, ErreurApi, type ResultatImport } from './api';

const LIBELLES_TYPES: Record<string, string> = {
  carte_grise: 'Carte grise', facture: 'Facture', devis: 'Devis', pv_ct: 'Contrôle technique', attestation_assurance: "Attestation d'assurance", ticket_energie: 'Ticket carburant ou recharge',
  releve_csv: 'Relevé CSV', texte_libre: 'Note', inconnu: 'Document non reconnu',
};
export const libelleType = (t: string) => LIBELLES_TYPES[t] ?? t;

/** Rend les pages d'un PDF scanné en images, dans le navigateur, pour l'OCR local. */
async function rendrePdf(fichier: File): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(pdf.numPages, 12); i++) {
    const page = await pdf.getPage(i);
    const vue = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = vue.width;
    canvas.height = vue.height;
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vue }).promise;
    pages.push(canvas.toDataURL('image/png'));
  }
  return pages;
}

const enBase64 = async (f: File) => {
  const octets = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
};

export interface SuiviImport {
  nom: string;
  etape: 'envoi' | 'ocr' | 'fini' | 'erreur';
  resultat?: ResultatImport;
  erreur?: string;
}

export async function importerFichiers(fichiers: File[], vehiculeId: string | undefined, suivi: (s: SuiviImport) => void): Promise<ResultatImport[]> {
  const resultats: ResultatImport[] = [];
  for (const f of fichiers) {
    suivi({ nom: f.name, etape: /\.(jpe?g|png|webp)$/i.test(f.name) ? 'ocr' : 'envoi' });
    try {
      let r: ResultatImport;
      try {
        r = await api.importer(f, vehiculeId);
      } catch (e) {
        if (e instanceof ErreurApi && e.code === 'pdf_sans_texte') {
          suivi({ nom: f.name, etape: 'ocr' });
          r = await api.importerPages(f.name, await rendrePdf(f), await enBase64(f));
        } else throw e;
      }
      resultats.push(r);
      suivi({ nom: f.name, etape: 'fini', resultat: r });
    } catch (e) {
      suivi({ nom: f.name, etape: 'erreur', erreur: e instanceof Error ? e.message : String(e) });
    }
  }
  return resultats;
}
