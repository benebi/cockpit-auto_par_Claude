import { api, ErreurApi, type ResultatImport } from './api';

const LIBELLES_TYPES: Record<string, string> = {
  carte_grise: 'Carte grise', facture: 'Facture', devis: 'Devis', pv_ct: 'Contrôle technique', attestation_assurance: "Attestation d'assurance", avis_contravention: 'Avis de contravention', ticket_energie: 'Ticket carburant ou recharge',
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

/** Formats lus par l'application ; le reste d'un dossier déposé est ignoré et signalé. */
export const FORMATS_ACCEPTES = /\.(pdf|jpe?g|png|webp|txt|csv)$/i;

export interface SuiviImport {
  id: number;
  nom: string;
  etape: 'attente' | 'envoi' | 'ocr' | 'fini' | 'erreur' | 'ignore';
  resultat?: ResultatImport;
  erreur?: string;
}

/** Chemin relatif d'un fichier venu d'un dossier déposé : affiché seulement, jamais envoyé (seul le nom du fichier l'est). */
const chemins = new WeakMap<File, string>();

type Entree = { isFile: boolean; isDirectory: boolean; name: string; fullPath: string; file?: (ok: (f: File) => void, ko: (e: unknown) => void) => void; createReader?: () => { readEntries: (ok: (e: Entree[]) => void, ko: (e: unknown) => void) => void } };

/** Fichiers d'un dépôt, y compris le contenu des dossiers déposés (parcourus récursivement, fichiers cachés exclus). */
export async function fichiersDepuisDepot(dt: DataTransfer): Promise<File[]> {
  const entrees = [...dt.items].map((it) => (it as DataTransferItem & { webkitGetAsEntry?: () => Entree | null }).webkitGetAsEntry?.() ?? null);
  if (!entrees.some((e) => e?.isDirectory)) return [...dt.files];
  const fichiers: File[] = [];
  const parcourir = async (e: Entree, profondeur: number): Promise<void> => {
    if (e.name.startsWith('.') || profondeur > 6 || fichiers.length >= 500) return;
    if (e.isFile && e.file) {
      const f = await new Promise<File>((ok, ko) => e.file!(ok, ko));
      chemins.set(f, e.fullPath.replace(/^\//, '') || f.name);
      fichiers.push(f);
    } else if (e.isDirectory && e.createReader) {
      const lecteur = e.createReader();
      // readEntries rend les entrées par paquets : on lit jusqu'à épuisement.
      for (;;) {
        const lot = await new Promise<Entree[]>((ok, ko) => lecteur.readEntries(ok, ko));
        if (!lot.length) break;
        for (const x of lot) await parcourir(x, profondeur + 1);
      }
    }
  };
  for (const e of entrees) if (e) await parcourir(e, 0);
  return fichiers;
}

/** Nom affiché d'un fichier : son chemin relatif s'il vient d'un dossier. */
export const nomFichier = (f: File) => chemins.get(f) || (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;

/**
 * Import séquentiel (un document après l'autre : l'OCR local est coûteux). `arreter` est consulté entre deux documents :
 * le document en cours se termine, les suivants restent « non importés ».
 */
/** Côté le plus long d'une photo de document : au-delà, l'OCR est lent sur téléphone sans être plus juste. */
const COTE_MAX = 2400;

/**
 * Photo d'appareil : remise à l'endroit (orientation EXIF) et réduite si elle est très grande, avant l'OCR.
 * L'image gardée comme original est celle qui a été lue, pour que les preuves surlignées tombent au bon endroit.
 */
export async function preparerPhoto(f: File): Promise<File> {
  if (!/\.(jpe?g|png|webp)$/i.test(f.name) || typeof createImageBitmap !== 'function') return f;
  try {
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' });
    const echelle = Math.min(1, COTE_MAX / Math.max(img.width, img.height));
    if (echelle === 1 && !/\.jpe?g$/i.test(f.name)) { img.close(); return f; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * echelle);
    canvas.height = Math.round(img.height * echelle);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    if (echelle === 1 && f.size < 3_000_000) return f;
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    return blob ? new File([blob], f.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg', lastModified: f.lastModified }) : f;
  } catch {
    return f;
  }
}

export async function importerFichiers(fichiers: File[], vehiculeId: string | undefined, suivi: (s: SuiviImport) => void, arreter: () => boolean = () => false): Promise<ResultatImport[]> {
  const resultats: ResultatImport[] = [];
  for (const [id, f] of fichiers.entries()) {
    const nom = nomFichier(f);
    if (arreter()) break;
    suivi({ id, nom, etape: /\.(jpe?g|png|webp)$/i.test(f.name) ? 'ocr' : 'envoi' });
    try {
      let r: ResultatImport;
      try {
        r = await api.importer(await preparerPhoto(f), vehiculeId);
      } catch (e) {
        if (e instanceof ErreurApi && e.code === 'pdf_sans_texte') {
          suivi({ id, nom, etape: 'ocr' });
          r = await api.importerPages(f.name, await rendrePdf(f), await enBase64(f));
        } else throw e;
      }
      resultats.push(r);
      suivi({ id, nom, etape: 'fini', resultat: r });
    } catch (e) {
      suivi({ id, nom, etape: 'erreur', erreur: e instanceof Error ? e.message : String(e) });
    }
  }
  return resultats;
}
