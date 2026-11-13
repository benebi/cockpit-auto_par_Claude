/**
 * Fonctions pures, sans dépendance, partagées par l'import et les téléchargements (testées par Vitest).
 */

/** Échelle de rendu d'une page PDF : 2 au plus, et jamais plus de 16 millions de pixels (limite des canvas de Safari). */
export const echellePdf = (largeur: number, hauteur: number) => Math.max(0.1, Math.min(2, Math.sqrt(16_000_000 / Math.max(1, largeur * hauteur))));

export type Format = 'pdf' | 'image' | 'heic' | 'texte';
const EXTENSION_DU_TYPE: Record<string, string> = {
  'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/pjpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
  'image/heic': '.heic', 'image/heif': '.heif', 'image/heic-sequence': '.heic', 'image/heif-sequence': '.heif',
  'text/plain': '.txt', 'text/csv': '.csv', 'text/comma-separated-values': '.csv', 'application/csv': '.csv',
};
const formatDuNom = (nom: string): Format | null => {
  const n = nom.toLowerCase();
  if (n.endsWith('.pdf')) return 'pdf';
  if (/\.(heic|heif)$/.test(n)) return 'heic';
  if (/\.(jpe?g|png|webp)$/.test(n)) return 'image';
  if (/\.(txt|csv)$/.test(n)) return 'texte';
  return null;
};
const formatDuType = (type: string): Format | null => {
  const ext = EXTENSION_DU_TYPE[type.toLowerCase().split(';')[0]!.trim()];
  return ext ? formatDuNom(`x${ext}`) : null;
};

/**
 * Format d'un fichier choisi, d'après son nom ou, à défaut, son type : sur Android, Drive, WhatsApp ou la galerie
 * donnent souvent un nom sans extension (« image:1000012345 »), sur iPhone une photo peut arriver en HEIC.
 */
export const formatDe = (f: { name: string; type: string }): Format | null => formatDuNom(f.name) ?? formatDuType(f.type);

/** Le même fichier avec une extension conforme à son format : le moteur range et lit les documents d'après elle. */
export function avecExtension(f: File): File {
  if (formatDuNom(f.name)) return f;
  const ext = EXTENSION_DU_TYPE[f.type.toLowerCase().split(';')[0]!.trim()];
  if (!ext) return f;
  const base = (f.name.split(/[/\\]/).pop() || 'document').replace(/[^A-Za-z0-9._ -]+/g, '-').replace(/^[-.]+/, '') || 'document';
  return new File([f], `${base}${ext}`, { type: f.type, lastModified: f.lastModified });
}

const TELECHARGEMENTS = /^\/api\/(sauvegarde$|instantanes\/[^/]+$|vehicules\/[^/]+\/export$|.*\.ics$)/;

export const estTelechargement = (chemin: string, attributDownload = false) =>
  chemin.startsWith('/api/') && (attributDownload || TELECHARGEMENTS.test(chemin));

/** Nom du fichier annoncé par la réponse (Content-Disposition), sinon le dernier segment de l'adresse. */
export function nomDuFichier(disposition: string | null, chemin: string): string {
  const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition ?? '');
  const brut = m ? (m[1] ? decodeURIComponent(m[1]) : m[2]!) : chemin.split('/').pop() || 'fichier';
  return brut.replace(/[\\/]/g, '-');
}

