import { sha256Hex, sha256HexAsync } from './plateforme/empreinte.js';
import type { Depot } from './plateforme/depot.js';
import { Unzip, UnzipInflate, UnzipPassThrough, zipSync, type Zippable } from 'fflate';
import { VERSION_CATALOGUE } from './core/catalogue.js';
import { verifierSuite, type Journal } from './core/journal.js';
import { projeter } from './core/etat.js';
import type { EntreeJournal } from './core/types.js';
import { estChiffree } from './chiffrement.js';

/**
 * Sauvegarde complète de l'espace : le journal (une entrée par ligne) et le coffre des originaux,
 * avec un manifest d'empreintes SHA-256. La restauration vérifie chaque empreinte avant d'écrire quoi que ce soit.
 */

export const FORMAT_SAUVEGARDE = 'cockpit-automobile/sauvegarde@1';

/**
 * Extensions admises dans le coffre : uniquement des formats qu'aucun navigateur n'exécute.
 * Jamais .html, .svg, .js… : un original est servi sur l'origine de l'application (voir la route /api/coffre).
 */
export const EXT_COFFRE = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.txt', '.csv'] as const;
/** Nom d'un fichier du coffre : empreinte SHA-256, puis une extension admise ou une page rendue (.pageN.png). */
export const NOM_COFFRE = /^[a-f0-9]{64}(?:\.page\d{1,3}\.png|\.(?:pdf|jpe?g|png|webp|txt|csv))?$/;
/** Original (et non page rendue) : son nom est l'empreinte de son contenu. */
const NOM_ORIGINAL = /^[a-f0-9]{64}(?:\.(?:pdf|jpe?g|png|webp|txt|csv))?$/;
/** Seules entrées admises dans l'archive, contrôlées avant toute décompression. */
const CHEMIN_ADMIS = /^(?:manifest\.json|journal\.jsonl|coffre\/[a-f0-9]{64}(?:\.page\d{1,3}\.png|\.(?:pdf|jpe?g|png|webp|txt|csv))?)$/;
/** Formats déjà compressés : rangés tels quels dans le ZIP (niveau 0), les recompresser ne fait que coûter. */
const DEJA_COMPRESSE = /\.(?:pdf|jpe?g|png|webp)$/;

/** Limites de la restauration (zip bomb) : vérifiées sur les tailles déclarées, puis pendant la décompression. */
export const LIMITES_ARCHIVE = {
  entrees: 50_000,
  /** Un original (40 Mo au plus à l'import) ou une page rendue. */
  fichier: 64 * 2 ** 20,
  journal: 512 * 2 ** 20,
  /** Total décompressé : 16 fois la taille de l'archive, au moins 64 Mo, au plus 2 Go. */
  total: (octetsArchive: number) => Math.min(2 * 2 ** 30, Math.max(64 * 2 ** 20, 16 * octetsArchive)),
};

export interface Manifest {
  format: string;
  creeLe: string;
  versionCatalogue: string;
  nbEntrees: number;
  fichiers: { chemin: string; sha256: string; octets: number }[];
}

export function creerSauvegarde(journal: Journal, coffre: Depot, maintenant: string): Uint8Array {
  const contenu: Zippable = {};
  const fichiers: Manifest['fichiers'] = [];
  const entrees = journal.toutes();
  const texte = new TextEncoder().encode(entrees.map((e) => JSON.stringify(e)).join('\n'));
  contenu['journal.jsonl'] = texte;
  fichiers.push({ chemin: 'journal.jsonl', sha256: sha256Hex(texte), octets: texte.length });
  for (const f of coffre.noms().filter((x) => NOM_COFFRE.test(x))) {
    const octets = coffre.lire(f);
    if (!octets) continue;
    contenu[`coffre/${f}`] = DEJA_COMPRESSE.test(f) ? [octets, { level: 0 }] : octets;
    // Un original est nommé par son empreinte : inutile de la recalculer (elle est revérifiée à la restauration).
    fichiers.push({ chemin: `coffre/${f}`, sha256: NOM_ORIGINAL.test(f) ? f.slice(0, 64) : sha256Hex(octets), octets: octets.length });
  }
  const manifest: Manifest = { format: FORMAT_SAUVEGARDE, creeLe: maintenant, versionCatalogue: VERSION_CATALOGUE, nbEntrees: entrees.length, fichiers };
  contenu['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
  return zipSync(contenu);
}

export class SauvegardeInvalide extends Error {}

/**
 * Décompresse l'archive en flux, morceau par morceau, sans jamais dépasser les limites :
 * noms, nombre d'entrées et tailles déclarées sont contrôlés avant de décompresser une entrée,
 * puis les octets réellement produits sont comptés (un en-tête qui ment est arrêté aussitôt).
 */
export function ouvrirArchive(zip: Uint8Array): Record<string, Uint8Array> {
  if (estChiffree(zip)) throw new SauvegardeInvalide('Cette sauvegarde est protégée par un mot de passe : saisissez-le pour l’ouvrir.');
  const contenu: Record<string, Uint8Array> = {};
  const max = LIMITES_ARCHIVE.total(zip.length);
  // 1. Le répertoire central (fin de l'archive) annonce chaque entrée et sa taille décompressée : tout est contrôlé avant de décompresser.
  const annonces = repertoireCentral(zip);
  if (annonces.size > LIMITES_ARCHIVE.entrees) throw new SauvegardeInvalide('Sauvegarde anormale : trop de fichiers.');
  let declare = 0;
  for (const [nom, taille] of annonces) {
    if (nom.endsWith('/')) continue;
    if (!CHEMIN_ADMIS.test(nom)) throw new SauvegardeInvalide(`Fichier inattendu dans la sauvegarde : ${nom.slice(0, 120)}.`);
    declare += taille;
    if (taille > (nom === 'journal.jsonl' ? LIMITES_ARCHIVE.journal : LIMITES_ARCHIVE.fichier) || declare > max) {
      throw new SauvegardeInvalide('Sauvegarde anormale : trop volumineuse une fois décompressée.');
    }
  }
  // 2. Décompression en flux : chaque entrée est arrêtée dès qu'elle dépasse la taille qu'elle annonçait.
  let refus: string | null = null;
  let produit = 0;
  const unzip = new Unzip((f) => {
    if (refus) return;
    if (f.name.endsWith('/')) return; // dossier : rien à lire
    if (!CHEMIN_ADMIS.test(f.name)) { refus = `Fichier inattendu dans la sauvegarde : ${f.name.slice(0, 120)}.`; return; }
    const annonce = annonces.get(f.name);
    if (annonce === undefined) { refus = `Fichier non répertorié dans l'archive : ${f.name.slice(0, 120)}.`; return; }
    if (f.name in contenu) { refus = `Fichier en double dans la sauvegarde : ${f.name}.`; return; }
    const limite = annonce;
    const morceaux: Uint8Array[] = [];
    let n = 0;
    contenu[f.name] = new Uint8Array(); // réservé (doublons)
    f.ondata = (err, morceau, fin) => {
      if (refus) return;
      if (err) { refus = "Ce fichier n’est pas une archive ZIP lisible."; return; }
      n += morceau.length;
      produit += morceau.length;
      if (n > limite || produit > max) { refus = 'Sauvegarde anormale : trop volumineuse une fois décompressée.'; f.terminate(); return; }
      morceaux.push(morceau);
      if (fin) contenu[f.name] = concatener(morceaux, n);
    };
    try { f.start(); } catch { refus = "Ce fichier n’est pas une archive ZIP lisible."; }
  });
  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);
  // Petits morceaux : la sortie d'une poussée reste bornée (~1000 × 16 Ko), même si l'en-tête ment.
  const PAS = 16 * 1024;
  try {
    for (let i = 0; i < zip.length && !refus; i += PAS) unzip.push(zip.subarray(i, i + PAS), i + PAS >= zip.length);
    if (!zip.length) throw new Error('vide');
  } catch {
    refus ??= "Ce fichier n’est pas une archive ZIP lisible.";
  }
  if (refus) throw new SauvegardeInvalide(refus);
  for (const [nom, t] of annonces) {
    if (!nom.endsWith('/') && contenu[nom]?.length !== t) throw new SauvegardeInvalide("Archive incohérente : une entrée ne correspond pas à ce qu’annonce le ZIP.");
  }
  if (!Object.keys(contenu).length) throw new SauvegardeInvalide("Ce fichier n’est pas une archive ZIP lisible.");
  return contenu;
}

/**
 * Lit le répertoire central d'un ZIP : nom → taille décompressée annoncée. ZIP64 et archives multi-volumes refusés
 * (une sauvegarde de Cockpit n'en a jamais besoin : 1 Go au plus, moins de 65 535 fichiers).
 */
function repertoireCentral(zip: Uint8Array): Map<string, number> {
  const illisible = () => new SauvegardeInvalide("Ce fichier n’est pas une archive ZIP lisible.");
  if (zip.length < 22) throw illisible();
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let fin = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw illisible();
  const nb = v.getUint16(fin + 10, true);
  const taille = v.getUint32(fin + 12, true);
  const debut = v.getUint32(fin + 16, true);
  if (nb === 0xffff || debut === 0xffffffff || v.getUint16(fin + 4, true) !== 0 || debut + taille > fin) throw new SauvegardeInvalide('Archive ZIP non prise en charge (ZIP64 ou multi-volumes).');
  const annonces = new Map<string, number>();
  const noms = new TextDecoder();
  let p = debut;
  for (let k = 0; k < nb; k++) {
    if (p + 46 > fin || v.getUint32(p, true) !== 0x02014b50) throw illisible();
    const original = v.getUint32(p + 24, true);
    const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
    if (original === 0xffffffff) throw new SauvegardeInvalide('Archive ZIP non prise en charge (ZIP64 ou multi-volumes).');
    const nom = noms.decode(zip.subarray(p + 46, p + 46 + ln));
    if (annonces.has(nom)) throw new SauvegardeInvalide(`Fichier en double dans la sauvegarde : ${nom.slice(0, 120)}.`);
    annonces.set(nom, original);
    p += 46 + ln + lx + lc;
  }
  return annonces;
}

function concatener(parts: Uint8Array[], n: number): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  const r = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { r.set(p, o); o += p.length; }
  return r;
}

export interface SauvegardeLue { manifest: Manifest; entrees: EntreeJournal[]; fichiers: Map<string, Uint8Array> }

/** Contrôle le manifest, les empreintes (déjà calculées), les noms des originaux et le journal. */
function controler(contenu: Record<string, Uint8Array>, empreinte: (chemin: string) => string): SauvegardeLue {
  const brut = contenu['manifest.json'];
  if (!brut) throw new SauvegardeInvalide("Ce ZIP n’est pas une sauvegarde complète (manifest absent). Un export de véhicule ne se restaure pas.");
  let manifest: Manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(brut)) as Manifest;
  } catch {
    throw new SauvegardeInvalide('Manifest illisible.');
  }
  if (!manifest || manifest.format !== FORMAT_SAUVEGARDE) throw new SauvegardeInvalide("Ce ZIP n’est pas une sauvegarde complète. Un export de véhicule ne se restaure pas.");
  if (!Array.isArray(manifest.fichiers) || !manifest.fichiers.every((f) => f && typeof f.chemin === 'string' && typeof f.sha256 === 'string')) throw new SauvegardeInvalide('Manifest illisible.');
  const attendus = new Set(manifest.fichiers.map((f) => f.chemin));
  for (const nom of Object.keys(contenu)) {
    if (nom !== 'manifest.json' && !attendus.has(nom)) throw new SauvegardeInvalide(`Fichier inattendu dans la sauvegarde : ${nom}.`);
  }
  const fichiers = new Map<string, Uint8Array>();
  for (const f of manifest.fichiers) {
    if (f.chemin !== 'journal.jsonl' && !(f.chemin.startsWith('coffre/') && NOM_COFFRE.test(f.chemin.slice(7)))) throw new SauvegardeInvalide(`Chemin refusé : ${f.chemin.slice(0, 120)}.`);
    const octets = contenu[f.chemin];
    if (!octets) throw new SauvegardeInvalide(`Fichier manquant : ${f.chemin}.`);
    const reel = empreinte(f.chemin);
    if (reel !== f.sha256) throw new SauvegardeInvalide(`Empreinte incorrecte pour ${f.chemin} : la sauvegarde est altérée.`);
    // Un original porte le nom de son empreinte : un nom qui ne correspond pas au contenu est une archive fabriquée.
    if (NOM_ORIGINAL.test(f.chemin.slice(7)) && f.chemin.slice(7, 71) !== reel) throw new SauvegardeInvalide(`Original ${f.chemin} : son nom ne correspond pas à son contenu.`);
    fichiers.set(f.chemin, octets);
  }
  const texte = new TextDecoder().decode(fichiers.get('journal.jsonl') ?? new Uint8Array());
  let entrees: EntreeJournal[];
  try {
    entrees = texte ? texte.split('\n').map((l) => JSON.parse(l) as EntreeJournal) : [];
  } catch {
    throw new SauvegardeInvalide('Journal illisible.');
  }
  if (entrees.length !== manifest.nbEntrees) throw new SauvegardeInvalide('Nombre d’entrées du journal incohérent avec le manifest.');
  // Forme de chaque entrée, puis rejeu complet : un journal qui ne se rejoue pas n'est jamais écrit.
  try {
    verifierSuite(entrees);
  } catch (e) {
    throw new SauvegardeInvalide(`Journal refusé : ${(e as Error).message}`);
  }
  let empreintesDocuments: Set<string>;
  try {
    empreintesDocuments = new Set([...projeter(entrees).documents.values()].map((d) => d.empreinte));
  } catch {
    throw new SauvegardeInvalide('Journal incohérent : la sauvegarde est refusée.');
  }
  // Une page rendue appartient à un document du journal.
  for (const chemin of fichiers.keys()) {
    if (chemin.includes('.page') && !empreintesDocuments.has(chemin.slice(7, 71))) throw new SauvegardeInvalide(`Page ${chemin} : aucun document du journal ne lui correspond.`);
  }
  return { manifest, entrees, fichiers };
}

/** Lit et vérifie une sauvegarde, sans rien écrire (empreintes calculées en JS, synchrone). */
export function lireSauvegarde(zip: Uint8Array): SauvegardeLue {
  const contenu = ouvrirArchive(zip);
  return controler(contenu, (chemin) => sha256Hex(contenu[chemin]!));
}

/** Même contrôle, avec le SHA-256 natif de la plateforme (beaucoup plus rapide, ne bloque pas la page). */
export async function lireSauvegardeAsync(zip: Uint8Array): Promise<SauvegardeLue> {
  const contenu = ouvrirArchive(zip);
  const empreintes = new Map<string, string>();
  for (const [chemin, octets] of Object.entries(contenu)) if (chemin !== 'manifest.json') empreintes.set(chemin, await sha256HexAsync(octets));
  return controler(contenu, (chemin) => empreintes.get(chemin) ?? '');
}

/** Restaure une sauvegarde déjà vérifiée dans un espace vide. */
export function ecrireSauvegarde(journal: Journal, coffre: Depot, { manifest, entrees, fichiers }: SauvegardeLue): { nbEntrees: number; nbFichiers: number; creeLe: string } {
  if (journal.toutes().length) throw new SauvegardeInvalide("La restauration ne se fait que dans un espace vide, pour ne rien écraser.");
  try {
    journal.restaurer(entrees);
  } catch (e) {
    throw new SauvegardeInvalide(`Journal refusé : ${(e as Error).message}`);
  }
  let n = 0;
  for (const [chemin, octets] of fichiers) {
    if (!chemin.startsWith('coffre/')) continue;
    coffre.ecrire(chemin.slice(7), octets);
    n++;
  }
  return { nbEntrees: entrees.length, nbFichiers: n, creeLe: manifest.creeLe };
}

/** Restaure une sauvegarde vérifiée dans un espace vide. */
export function restaurerSauvegarde(journal: Journal, coffre: Depot, zip: Uint8Array): { nbEntrees: number; nbFichiers: number; creeLe: string } {
  if (journal.toutes().length) throw new SauvegardeInvalide("La restauration ne se fait que dans un espace vide, pour ne rien écraser.");
  return ecrireSauvegarde(journal, coffre, lireSauvegarde(zip));
}

/**
 * Ce que contient une sauvegarde relue, compté comme l'appli l'affiche : ses voitures, et ses documents tels que la
 * liste des documents d'une voiture les montre (ni effacés, ni simples saisies à la main).
 */
export function contenuSauvegarde({ entrees }: SauvegardeLue): { voitures: number; documents: number } {
  const etat = projeter(entrees);
  let documents = 0;
  for (const d of etat.documents.values()) {
    if (!d.efface && !(d.type === 'texte_libre' && (d.nomOriginal === 'saisie' || d.nomOriginal === 'démarche'))) documents++;
  }
  return { voitures: etat.vehicules.size, documents };
}
