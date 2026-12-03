import { documentsPartagesNatifs, plateformeNative } from './natif/pont';
import { api, ErreurApi, type ResultatImport } from './api';
import { preparerPhoto } from './photo';
import { chargerPdfjs } from './pdf';
import { avecExtension as renommer, echellePdf, formatDe } from './formats';

export { echellePdf, formatDe, type Format } from './formats';

/** Le même fichier avec une extension conforme à son format (chemin affiché conservé). */
export function avecExtension(f: File): File {
  const r = renommer(f);
  const chemin = chemins.get(f);
  if (r !== f && chemin) chemins.set(r, chemin);
  return r;
}

const LIBELLES_TYPES: Record<string, string> = {
  carte_grise: 'Carte grise', facture: 'Facture', devis: 'Devis', pv_ct: 'Contrôle technique', attestation_assurance: "Attestation d'assurance", avis_contravention: 'Avis de contravention', avis_fps: 'Avis de paiement de stationnement', ticket_energie: 'Ticket carburant ou recharge',
  releve_csv: 'Relevé CSV', texte_libre: 'Note', inconnu: 'Document non reconnu', etiquette_entretien: 'Étiquette d’entretien',
};
// Un type nouveau du moteur, pas encore nommé ici, ne s'affiche jamais en code (« etiquette_entretien »).
export const libelleType = (t: string) => LIBELLES_TYPES[t] ?? 'Document';

/** Rend les pages d'un PDF scanné en images, dans le navigateur, pour l'OCR local. */
async function rendrePdf(fichier: File): Promise<string[]> {
  const pdfjs = await chargerPdfjs();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;
  const pages: string[] = [];
  const canvas = document.createElement('canvas');
  try {
    for (let i = 1; i <= Math.min(pdf.numPages, 12); i++) {
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      // Safari refuse les canvas de plus de 16,7 millions de pixels (page blanche, OCR vide) : l'échelle est bornée.
      const vue = page.getViewport({ scale: echellePdf(base.width, base.height) });
      canvas.width = Math.floor(vue.width);
      canvas.height = Math.floor(vue.height);
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vue }).promise;
      pages.push(canvas.toDataURL('image/png'));
      page.cleanup();
    }
  } finally {
    // WebKit ne libère la mémoire d'un canvas qu'à sa réduction : sans cela, la limite totale est vite atteinte.
    canvas.width = canvas.height = 0;
    await pdf.destroy();
  }
  return pages;
}


const enBase64 = async (f: File) => {
  const octets = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Extensions lues par l'application (photos HEIC comprises, converties avant la lecture). */
export const FORMATS_ACCEPTES = /\.(pdf|jpe?g|png|webp|heic|heif|txt|csv)$/i;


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
 * le document en cours se termine, les suivants restent « non importés ». `avantLecture` reçoit la photo préparée
 * et rend faux pour ne pas la lire (photo floue que l'utilisateur préfère reprendre).
 */
export async function importerFichiers(fichiers: File[], vehiculeId: string | undefined, suivi: (s: SuiviImport) => void, arreter: () => boolean = () => false, avantLecture?: (prete: File) => Promise<boolean>): Promise<ResultatImport[]> {
  const resultats: ResultatImport[] = [];
  for (const [id, choisi] of fichiers.entries()) {
    const nom = nomFichier(choisi);
    if (arreter()) break;
    const f = avecExtension(choisi);
    const format = formatDe(f);
    suivi({ id, nom, etape: format === 'image' || format === 'heic' ? 'ocr' : 'envoi' });
    try {
      let r: ResultatImport;
      try {
        const prete = await preparerPhoto(f);
        // Photo tout juste prise et mesurée floue : on demande avant de lire, pour la reprendre tant que le papier est sous la main.
        if (avantLecture && !(await avantLecture(prete))) { suivi({ id, nom, etape: 'ignore' }); continue; }
        r = await api.importer(prete, vehiculeId);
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

/**
 * Documents reçus par « Partager » depuis une autre application (courriel, galerie, fichiers) : le service worker
 * les a rangés sur l'appareil. On les lit sans les effacer : `oublier` les retire une fois l'import terminé, pour
 * qu'un rechargement en cours de lecture (mise à jour de l'application) ne les fasse pas disparaître.
 */
export async function fichiersPartages(): Promise<{ fichiers: File[]; oublier: () => Promise<void> }> {
  const rien = { fichiers: [], oublier: async () => {} };
  try {
    // Application installée : les documents arrivent par le système, pas par le service worker.
    if (plateformeNative()) return { fichiers: await documentsPartagesNatifs(), oublier: async () => {} };
    // La file d'attente n'existe que le temps d'un partage : ne pas la créer pour regarder, et la retirer une fois vide.
    if (typeof caches === 'undefined' || !(await caches.has('cockpit-recus'))) return rien;
    const cache = await caches.open('cockpit-recus');
    const cles = await cache.keys();
    const recus: { rang: string; fichier: File }[] = [];
    const lues: Request[] = [];
    for (const cle of cles) {
      const rang = new URL(cle.url).pathname;
      // Reste d'un partage ancien jamais repris : on ne ressort pas un document vieux de plus d'un jour.
      const depose = Number(rang.split('/').pop()!.split('-')[0]);
      lues.push(cle);
      if (Number.isFinite(depose) && depose < Date.now() - 86_400_000) continue;
      // Un fichier illisible ne fait pas perdre les autres.
      try {
        const reponse = await cache.match(cle);
        if (!reponse) continue;
        const contenu = await reponse.blob();
        const type = reponse.headers.get('Content-Type') ?? contenu.type;
        let nom = '';
        try { nom = decodeURIComponent(reponse.headers.get('X-Nom') ?? ''); } catch { /* nom illisible : on s'en passe */ }
        recus.push({ rang, fichier: new File([contenu], nom || 'document partagé', { type }) });
      } catch { /* fichier illisible : il sera retiré avec les autres */ }
    }
    return {
      fichiers: recus.sort((a, b) => a.rang.localeCompare(b.rang, 'fr', { numeric: true })).map((r) => r.fichier),
      oublier: async () => {
        try {
          await Promise.all(lues.map((c) => cache.delete(c)));
          if (!(await cache.keys()).length) await caches.delete('cockpit-recus');
        } catch { /* la purge du service worker s'en chargera */ }
      },
    };
  } catch {
    return rien;
  }
}
