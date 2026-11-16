import type { Methode, MotOcr } from '../core/types.js';
import { extension } from '../plateforme/depot.js';
import { photoIllisible, type PageOcr } from './ocrCommun.js';

/**
 * Lecteurs propres à la plateforme : sur l'ordinateur, pdf.js et tesseract.js sous Node ;
 * sur le téléphone, les mêmes bibliothèques dans le navigateur. Tout reste sur l'appareil.
 */
export interface Lecteur {
  pdf(octets: Uint8Array): Promise<string[]>;
  /** `redressee` : photo déjà recadrée et redressée par l'interface, à lire telle quelle (le redressement ne se fait qu'une fois). */
  /** `nettete` : netteté de la photo d'origine mesurée par l'interface ; une photo pas nette ne fait rien appliquer d'office. */
  ocr(image: Uint8Array, options?: { redressee?: boolean; nettete?: number }): Promise<PageOcr>;
}

export interface FichierLu {
  octets: Uint8Array;
  typeMime: string;
  pages: string[];
  methode: Methode;
  mots?: MotOcr[][];
  confianceOcr?: number;
  /** Vrai si la photo est trop floue pour être lue (voir `photoIllisible`) : l'interface peut proposer de la reprendre. */
  photoIllisible?: boolean;
}

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

/** Lit un fichier déjà en mémoire (import depuis l'interface). */
export async function lireOctets(nom: string, octets: Uint8Array, lecteur: Lecteur, options: { redressee?: boolean; nettete?: number } = {}): Promise<FichierLu> {
  const ext = extension(nom);
  if (ext === '.pdf') {
    const pages = await lecteur.pdf(octets);
    // Un scan garde parfois quelques mots de texte (filigrane de l'appli de scan, numéro de page) : ce n'est pas le
    // contenu du document. En dessous de quarante lettres ou chiffres, les pages sont lues comme des images.
    // De même, une police sans table de correspondance donne des signes sans suite : si moins de quatre caractères
    // sur cinq sont des lettres, des chiffres ou la ponctuation d'un document, mieux vaut relire l'image.
    const tout = pages.join('').replace(/\s/g, '');
    const lettres = (tout.match(/[\p{L}\p{N}]/gu) ?? []).length;
    const courants = (tout.match(/[\p{L}\p{N}.,:;/'’°€%()*+=&@#<>«»"!?_|-]/gu) ?? []).length;
    if (lettres < 40 || courants < tout.length * 0.8) {
      throw new FormatNonPrisEnCharge('PDF sans texte (scan) : convertissez ses pages en images pour la reconnaissance optique.', 'pdf_sans_texte');
    }
    return { octets, typeMime: 'application/pdf', pages, methode: 'texte_pdf' };
  }
  if (ext === '.txt' || ext === '.csv') {
    return { octets, typeMime: ext === '.csv' ? 'text/csv' : 'text/plain', pages: new TextDecoder().decode(octets).split('\f'), methode: 'texte_pdf' };
  }
  if (MIME[ext]) {
    const choix = { ...(options.redressee ? { redressee: true } : {}), ...(options.nettete !== undefined ? { nettete: options.nettete } : {}) };
    const page = await lecteur.ocr(octets, Object.keys(choix).length ? choix : undefined);
    return { octets, typeMime: MIME[ext]!, pages: [page.texte], mots: [page.mots], confianceOcr: page.confiance, methode: 'ocr', ...(photoIllisible(page) ? { photoIllisible: true } : {}) };
  }
  throw new FormatNonPrisEnCharge(`Format non pris en charge : ${ext || 'sans extension'} (formats acceptés : PDF, JPG, PNG, WEBP, TXT, CSV).`);
}

/** Plusieurs images formant un seul document (scan multipage, pages d'un PDF scanné). */
export async function lirePagesImages(images: Uint8Array[], lecteur: Lecteur): Promise<{ pages: string[]; mots: MotOcr[][]; confianceOcr: number }> {
  const res = [];
  for (const img of images) res.push(await lecteur.ocr(img));
  return { pages: res.map((r) => r.texte), mots: res.map((r) => r.mots), confianceOcr: res.reduce((s, r) => s + r.confiance, 0) / Math.max(1, res.length) };
}

export class FormatNonPrisEnCharge extends Error {
  constructor(message: string, readonly code = 'format') {
    super(message);
  }
}
