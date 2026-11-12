/**
 * Dépôt de fichiers nommés, synchrone : le coffre des originaux, les partages, les instantanés.
 * Sur l'ordinateur, un dossier ; dans le navigateur du téléphone, une table en mémoire recopiée dans IndexedDB.
 * Le noyau ne connaît que cette interface, jamais le système de fichiers.
 */
export interface Depot {
  noms(): string[];
  lire(nom: string): Uint8Array | null;
  ecrire(nom: string, octets: Uint8Array): void;
  supprimer(nom: string): void;
  /**
   * Taille d'un fichier sans le lire, quand le dépôt la connaît (facultatif) : un dépôt paresseux
   * (téléphone) ne garde pas en mémoire les gros fichiers qu'on ne fait que lister.
   */
  taille?(nom: string): number | null;
}

/** Dépôt en mémoire ; `surChangement` permet de recopier chaque écriture ailleurs (IndexedDB). */
export class DepotMemoire implements Depot {
  private readonly fichiers = new Map<string, Uint8Array>();
  constructor(initial: Iterable<[string, Uint8Array]> = [], private readonly surChangement?: (nom: string, octets: Uint8Array | null) => void) {
    for (const [n, o] of initial) this.fichiers.set(n, o);
  }
  noms() { return [...this.fichiers.keys()].sort(); }
  lire(nom: string) { return this.fichiers.get(nom) ?? null; }
  ecrire(nom: string, octets: Uint8Array) {
    if (!nomSur(nom)) throw new Error(`Nom de fichier refusé : ${nom}`);
    this.fichiers.set(nom, octets);
    this.surChangement?.(nom, octets);
  }
  supprimer(nom: string) {
    if (this.fichiers.delete(nom)) this.surChangement?.(nom, null);
  }
}

/** Nom de fichier sûr dans un dépôt : pas de séparateur, pas de « .. ». */
export const nomSur = (nom: string) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(nom) && !nom.includes('..');

const texte = new TextEncoder();
const lecteur = new TextDecoder();
export const lireJson = <T>(d: Depot, nom: string): T | null => {
  const o = d.lire(nom);
  if (!o) return null;
  try { return JSON.parse(lecteur.decode(o)) as T; } catch { return null; }
};
export const ecrireJson = (d: Depot, nom: string, valeur: unknown) => d.ecrire(nom, texte.encode(JSON.stringify(valeur, null, 1)));

/** Extension en minuscules d'un nom de fichier, point compris (« .pdf »), ou chaîne vide. */
export const extension = (nom: string) => {
  const m = /\.[^./\\]+$/.exec(nom);
  return m ? m[0].toLowerCase() : '';
};
export const nomDeBase = (chemin: string) => chemin.split(/[/\\]/).pop() ?? chemin;
