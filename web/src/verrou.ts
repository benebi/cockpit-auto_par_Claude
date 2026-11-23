/**
 * Verrou facultatif de l'application (version téléphone) : un code à 4 chiffres, et l'empreinte ou le visage quand
 * le téléphone le permet. Tout reste sur l'appareil : seule une empreinte salée du code est gardée (PBKDF2-SHA-256),
 * jamais le code lui-même ; rien n'est envoyé. Le verrou empêche d'ouvrir l'appli sur un téléphone déjà déverrouillé ;
 * il ne chiffre pas les données (c'est le rôle de la sauvegarde chiffrée).
 */

const CLE = 'cockpit.verrou';
const CLE_ESSAIS = 'cockpit.verrou.essais';
/** Après ce temps en arrière-plan, l'appli redemande le code. */
export const DELAI_ARRIERE_PLAN_MS = 5 * 60 * 1000;
export const ESSAIS_MAX = 5;
export const ATTENTE_MS = 30 * 1000;
const ITERATIONS = 100_000;

export interface ReglageVerrou {
  sel: string;
  empreinte: string;
  /** Identifiant (base64url) de la clé d'appareil créée pour l'empreinte ou le visage, si l'utilisateur l'a voulue. */
  biometrie?: string;
}

const b64 = (o: ArrayBuffer | Uint8Array) => {
  const t = o instanceof Uint8Array ? o : new Uint8Array(o);
  return btoa(String.fromCharCode(...t)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const codeValide = (code: string) => /^\d{4}$/.test(code);

export function lireVerrou(): ReglageVerrou | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const r = JSON.parse(brut) as ReglageVerrou;
    return r && typeof r.sel === 'string' && typeof r.empreinte === 'string' ? r : null;
  } catch { return null; }
}

async function empreinteDe(code: string, sel: string): Promise<string> {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64(sel), iterations: ITERATIONS }, cle, 256);
  return b64(bits);
}

export async function activerVerrou(code: string): Promise<void> {
  if (!codeValide(code)) throw new Error('Le code doit avoir 4 chiffres.');
  const sel = b64(crypto.getRandomValues(new Uint8Array(16)));
  localStorage.setItem(CLE, JSON.stringify({ sel, empreinte: await empreinteDe(code, sel) } satisfies ReglageVerrou));
  localStorage.removeItem(CLE_ESSAIS);
}

export function desactiverVerrou(): void {
  localStorage.removeItem(CLE);
  localStorage.removeItem(CLE_ESSAIS);
}

/** Mauvais essais consécutifs et, après le cinquième, l'heure jusqu'à laquelle il faut attendre. */
export function lireEssais(): { nombre: number; jusqua: number } {
  try {
    const e = JSON.parse(localStorage.getItem(CLE_ESSAIS) ?? '{}') as { nombre?: number; jusqua?: number };
    return { nombre: e.nombre ?? 0, jusqua: e.jusqua ?? 0 };
  } catch { return { nombre: 0, jusqua: 0 }; }
}

/** Vérifie le code ; compte les mauvais essais (gardés au rechargement, pour qu'on ne contourne pas l'attente). */
export async function verifierCode(code: string, maintenant = Date.now()): Promise<'ok' | 'faux' | 'attendre'> {
  const r = lireVerrou();
  if (!r) return 'ok';
  const essais = lireEssais();
  if (essais.jusqua > maintenant) return 'attendre';
  if (codeValide(code) && (await empreinteDe(code, r.sel)) === r.empreinte) {
    localStorage.removeItem(CLE_ESSAIS);
    return 'ok';
  }
  const nombre = essais.nombre + 1;
  const bloque = nombre >= ESSAIS_MAX;
  localStorage.setItem(CLE_ESSAIS, JSON.stringify({ nombre: bloque ? 0 : nombre, jusqua: bloque ? maintenant + ATTENTE_MS : 0 }));
  return bloque ? 'attendre' : 'faux';
}

/* ——— Empreinte ou visage (WebAuthn, sans serveur) ——— */

/** Vrai quand le téléphone a un capteur (empreinte, visage) utilisable par la page. */
export async function biometrieDisponible(): Promise<boolean> {
  try {
    const P = (globalThis as { PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> } }).PublicKeyCredential;
    return !!P?.isUserVerifyingPlatformAuthenticatorAvailable && (await P.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

/** Crée une clé propre à ce téléphone, protégée par l'empreinte ou le visage. Le code reste le recours. */
export async function ajouterBiometrie(): Promise<boolean> {
  const r = lireVerrou();
  if (!r) return false;
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'Cockpit auto' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'verrou', displayName: 'Verrou de l’appli' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60_000,
      },
    }) as PublicKeyCredential | null;
    if (!cred) return false;
    localStorage.setItem(CLE, JSON.stringify({ ...r, biometrie: b64(cred.rawId) } satisfies ReglageVerrou));
    return true;
  } catch { return false; }
}

export function retirerBiometrie(): void {
  const r = lireVerrou();
  if (r) { const { biometrie: _retiree, ...reste } = r; localStorage.setItem(CLE, JSON.stringify(reste)); }
}

/** Demande l'empreinte ou le visage. Une réussite vaut le code. */
export async function deverrouillerBiometrie(): Promise<boolean> {
  const r = lireVerrou();
  if (!r?.biometrie) return false;
  try {
    const rep = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: deB64(r.biometrie) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (!rep) return false;
    localStorage.removeItem(CLE_ESSAIS);
    return true;
  } catch { return false; }
}
