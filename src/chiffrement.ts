/**
 * Chiffrement facultatif d'une sauvegarde par mot de passe (Web Crypto, disponible dans le navigateur et dans Node).
 *
 * Format (« cockpit-automobile/sauvegarde-chiffree@1 ») :
 *   octets 0-15  : signature ASCII « CKAUTO-CHIFFRE1\n »
 *   octet  16    : algorithme (1 = PBKDF2-SHA-256 → AES-256-GCM)
 *   octets 17-20 : nombre d'itérations PBKDF2 (entier non signé, gros-boutiste)
 *   octets 21-36 : sel aléatoire (16 octets)
 *   octets 37-48 : vecteur d'initialisation aléatoire (12 octets)
 *   reste        : sauvegarde ZIP chiffrée, suivie de l'étiquette d'authentification GCM (16 octets)
 * L'en-tête entier est authentifié (données associées) : le moindre octet modifié fait échouer l'ouverture.
 * Le mot de passe ne quitte jamais l'appareil et n'est stocké nulle part : perdu, il ne se récupère pas.
 */

const SIGNATURE = new TextEncoder().encode('CKAUTO-CHIFFRE1\n');
const ALGO_PBKDF2_AES_GCM = 1;
const LONGUEUR_ENTETE = SIGNATURE.length + 1 + 4 + 16 + 12;
/** Recommandation OWASP 2023 pour PBKDF2-HMAC-SHA-256. */
export const ITERATIONS_PAR_DEFAUT = 600_000;
const ITERATIONS_MIN = 100_000;
const ITERATIONS_MAX = 10_000_000;
export const LONGUEUR_MIN_MOT_DE_PASSE = 8;
export const EXTENSION_CHIFFREE = '.cockpit';

export class MotDePasseIncorrect extends Error {
  constructor() {
    super('Mot de passe incorrect, ou fichier abîmé. Vérifiez les majuscules et réessayez.');
  }
}
export class ChiffrementInvalide extends Error {}

const subtil = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new ChiffrementInvalide('Le chiffrement n’est pas disponible dans ce navigateur (page non sécurisée ?).');
  return s;
};

/** Copie dans un ArrayBuffer neuf : Web Crypto refuse certaines vues partagées. */
const tampon = (o: Uint8Array): ArrayBuffer =>
  o.byteOffset === 0 && o.byteLength === o.buffer.byteLength && o.buffer instanceof ArrayBuffer ? o.buffer : (o.slice().buffer as ArrayBuffer);

/** Vrai si le fichier commence par la signature d'une sauvegarde chiffrée. */
export function estChiffree(octets: Uint8Array): boolean {
  if (octets.length < SIGNATURE.length) return false;
  for (let i = 0; i < SIGNATURE.length; i++) if (octets[i] !== SIGNATURE[i]) return false;
  return true;
}

/** Problème bloquant du mot de passe choisi, ou null s'il convient. */
export function problemeMotDePasse(motDePasse: string, confirmation?: string): string | null {
  if ([...motDePasse].length < LONGUEUR_MIN_MOT_DE_PASSE) return `Au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`;
  if (confirmation !== undefined && confirmation !== motDePasse) return 'Les deux mots de passe ne sont pas identiques.';
  return null;
}

async function deriverCle(motDePasse: string, sel: Uint8Array, iterations: number, usage: KeyUsage): Promise<CryptoKey> {
  const s = subtil();
  // NFC : le même mot de passe tapé sur deux claviers (« é » composé ou non) donne la même clé.
  const base = await s.importKey('raw', tampon(new TextEncoder().encode(motDePasse.normalize('NFC'))), 'PBKDF2', false, ['deriveKey']);
  return s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: tampon(sel), iterations }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

/** Chiffre une sauvegarde ZIP avec un mot de passe. */
export async function chiffrerSauvegarde(zip: Uint8Array, motDePasse: string, iterations = ITERATIONS_PAR_DEFAUT): Promise<Uint8Array> {
  const probleme = problemeMotDePasse(motDePasse);
  if (probleme) throw new ChiffrementInvalide(probleme);
  if (!Number.isInteger(iterations) || iterations < ITERATIONS_MIN || iterations > ITERATIONS_MAX) throw new ChiffrementInvalide('Nombre d’itérations hors limites.');
  const sel = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const entete = new Uint8Array(LONGUEUR_ENTETE);
  entete.set(SIGNATURE, 0);
  let i = SIGNATURE.length;
  entete[i++] = ALGO_PBKDF2_AES_GCM;
  new DataView(entete.buffer).setUint32(i, iterations, false);
  i += 4;
  entete.set(sel, i);
  entete.set(iv, i + 16);
  const cle = await deriverCle(motDePasse, sel, iterations, 'encrypt');
  const chiffre = new Uint8Array(await subtil().encrypt({ name: 'AES-GCM', iv: tampon(iv), additionalData: tampon(entete), tagLength: 128 }, cle, tampon(zip)));
  const sortie = new Uint8Array(entete.length + chiffre.length);
  sortie.set(entete, 0);
  sortie.set(chiffre, entete.length);
  return sortie;
}

/** Déchiffre une sauvegarde chiffrée ; lève MotDePasseIncorrect si le mot de passe est faux ou le fichier altéré. */
export async function dechiffrerSauvegarde(octets: Uint8Array, motDePasse: string): Promise<Uint8Array> {
  if (!estChiffree(octets)) throw new ChiffrementInvalide('Ce fichier n’est pas une sauvegarde protégée par mot de passe.');
  if (octets.length < LONGUEUR_ENTETE + 16) throw new ChiffrementInvalide('Sauvegarde protégée incomplète : le fichier est tronqué.');
  let i = SIGNATURE.length;
  const algo = octets[i++];
  if (algo !== ALGO_PBKDF2_AES_GCM) throw new ChiffrementInvalide('Cette sauvegarde protégée vient d’une version plus récente de l’application : mettez-la à jour.');
  const iterations = new DataView(octets.buffer, octets.byteOffset, octets.byteLength).getUint32(i, false);
  i += 4;
  if (iterations < ITERATIONS_MIN || iterations > ITERATIONS_MAX) throw new ChiffrementInvalide('En-tête de sauvegarde protégée invalide.');
  const sel = octets.slice(i, i + 16);
  const iv = octets.slice(i + 16, i + 28);
  const entete = octets.slice(0, LONGUEUR_ENTETE);
  const cle = await deriverCle(motDePasse, sel, iterations, 'decrypt');
  try {
    return new Uint8Array(await subtil().decrypt({ name: 'AES-GCM', iv: tampon(iv), additionalData: tampon(entete), tagLength: 128 }, cle, tampon(octets.subarray(LONGUEUR_ENTETE))));
  } catch {
    throw new MotDePasseIncorrect();
  }
}
