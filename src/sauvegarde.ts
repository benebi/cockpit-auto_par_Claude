import { sha256Hex } from './plateforme/empreinte.js';
import type { Depot } from './plateforme/depot.js';
import { unzipSync, zipSync } from 'fflate';
import { VERSION_CATALOGUE } from './core/catalogue.js';
import type { Journal } from './core/journal.js';
import type { EntreeJournal } from './core/types.js';
import { estChiffree } from './chiffrement.js';

/**
 * Sauvegarde complète de l'espace : le journal (une entrée par ligne) et le coffre des originaux,
 * avec un manifest d'empreintes SHA-256. La restauration vérifie chaque empreinte avant d'écrire quoi que ce soit.
 */

export const FORMAT_SAUVEGARDE = 'cockpit-automobile/sauvegarde@1';
const NOM_COFFRE = /^[a-f0-9]{64}(\.page\d+\.png|\.[a-z0-9]{1,5})?$/;
const sha256 = (b: Uint8Array) => sha256Hex(b);

export interface Manifest {
  format: string;
  creeLe: string;
  versionCatalogue: string;
  nbEntrees: number;
  fichiers: { chemin: string; sha256: string; octets: number }[];
}

export function creerSauvegarde(journal: Journal, coffre: Depot, maintenant: string): Uint8Array {
  const contenu: Record<string, Uint8Array> = {};
  const fichiers: Manifest['fichiers'] = [];
  const ajouter = (chemin: string, octets: Uint8Array) => {
    contenu[chemin] = octets;
    fichiers.push({ chemin, sha256: sha256(octets), octets: octets.length });
  };
  const entrees = journal.toutes();
  ajouter('journal.jsonl', new TextEncoder().encode(entrees.map((e) => JSON.stringify(e)).join('\n')));
  for (const f of coffre.noms().filter((x) => NOM_COFFRE.test(x))) {
    const octets = coffre.lire(f);
    if (octets) ajouter(`coffre/${f}`, octets);
  }
  const manifest: Manifest = { format: FORMAT_SAUVEGARDE, creeLe: maintenant, versionCatalogue: VERSION_CATALOGUE, nbEntrees: entrees.length, fichiers };
  contenu['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
  return zipSync(contenu);
}

export class SauvegardeInvalide extends Error {}

/** Lit et vérifie une sauvegarde, sans rien écrire. */
export function lireSauvegarde(zip: Uint8Array): { manifest: Manifest; entrees: EntreeJournal[]; fichiers: Map<string, Uint8Array> } {
  if (estChiffree(zip)) throw new SauvegardeInvalide('Cette sauvegarde est protégée par un mot de passe : saisissez-le pour l’ouvrir.');
  let contenu: Record<string, Uint8Array>;
  try {
    contenu = unzipSync(zip);
  } catch {
    throw new SauvegardeInvalide("Ce fichier n'est pas une archive ZIP lisible.");
  }
  const brut = contenu['manifest.json'];
  if (!brut) throw new SauvegardeInvalide("Ce ZIP n'est pas une sauvegarde complète (manifest absent). Un export de véhicule ne se restaure pas.");
  let manifest: Manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(brut)) as Manifest;
  } catch {
    throw new SauvegardeInvalide('Manifest illisible.');
  }
  if (manifest.format !== FORMAT_SAUVEGARDE) throw new SauvegardeInvalide("Ce ZIP n'est pas une sauvegarde complète. Un export de véhicule ne se restaure pas.");
  const attendus = new Set(manifest.fichiers.map((f) => f.chemin));
  for (const nom of Object.keys(contenu)) {
    if (nom !== 'manifest.json' && !nom.endsWith('/') && !attendus.has(nom)) throw new SauvegardeInvalide(`Fichier inattendu dans la sauvegarde : ${nom}.`);
  }
  const fichiers = new Map<string, Uint8Array>();
  for (const f of manifest.fichiers) {
    const octets = contenu[f.chemin];
    if (!octets) throw new SauvegardeInvalide(`Fichier manquant : ${f.chemin}.`);
    if (sha256(octets) !== f.sha256) throw new SauvegardeInvalide(`Empreinte incorrecte pour ${f.chemin} : la sauvegarde est altérée.`);
    if (f.chemin !== 'journal.jsonl' && !(f.chemin.startsWith('coffre/') && NOM_COFFRE.test(f.chemin.slice(7)))) throw new SauvegardeInvalide(`Chemin refusé : ${f.chemin}.`);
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
  return { manifest, entrees, fichiers };
}

/** Restaure une sauvegarde vérifiée dans un espace vide. */
export function restaurerSauvegarde(journal: Journal, coffre: Depot, zip: Uint8Array): { nbEntrees: number; nbFichiers: number; creeLe: string } {
  if (journal.toutes().length) throw new SauvegardeInvalide("La restauration ne se fait que dans un espace vide, pour ne rien écraser.");
  const { manifest, entrees, fichiers } = lireSauvegarde(zip);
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
