/**
 * SHA-256 synchrone, sans dépendance au système : identique sur l'ordinateur et dans le navigateur.
 * (WebCrypto est asynchrone ; le noyau, lui, est synchrone.)
 */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(donnees: Uint8Array | string): Uint8Array {
  const m = typeof donnees === 'string' ? new TextEncoder().encode(donnees) : donnees;
  const longueur = m.length;
  const total = Math.ceil((longueur + 9) / 64) * 64;
  const b = new Uint8Array(total);
  b.set(m);
  b[longueur] = 0x80;
  const vue = new DataView(b.buffer);
  vue.setUint32(total - 8, Math.floor(longueur / 0x20000000), false);
  vue.setUint32(total - 4, (longueur << 3) >>> 0, false);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = vue.getUint32(o + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!, c = w[i - 2]!;
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((c >>> 17) | (c << 15)) ^ ((c >>> 19) | (c << 13)) ^ (c >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, bb, c, d, e, f, g, hh] = h as unknown as number[];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e! >>> 6) | (e! << 26)) ^ ((e! >>> 11) | (e! << 21)) ^ ((e! >>> 25) | (e! << 7));
      const ch = (e! & f!) ^ (~e! & g!);
      const t1 = (hh! + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = ((a! >>> 2) | (a! << 30)) ^ ((a! >>> 13) | (a! << 19)) ^ ((a! >>> 22) | (a! << 10));
      const maj = (a! & bb!) ^ (a! & c!) ^ (bb! & c!);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d! + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    h[0]! += a!; h[1]! += bb!; h[2]! += c!; h[3]! += d!; h[4]! += e!; h[5]! += f!; h[6]! += g!; h[7]! += hh!;
  }
  const r = new Uint8Array(32);
  const rv = new DataView(r.buffer);
  h.forEach((x, i) => rv.setUint32(i * 4, x, false));
  return r;
}

export const hex = (o: Uint8Array) => Array.from(o, (x) => x.toString(16).padStart(2, '0')).join('');
export const sha256Hex = (d: Uint8Array | string) => hex(sha256(d));

/**
 * SHA-256 natif quand la plateforme le permet (WebCrypto : navigateur et Node), sinon la version JS ci-dessus.
 * Le natif traite plusieurs centaines de Mo/s, contre ~24 Mo/s pour la version JS, sans bloquer la page.
 */
export async function sha256HexAsync(donnees: Uint8Array | string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    try {
      const m = typeof donnees === 'string' ? new TextEncoder().encode(donnees) : donnees;
      return hex(new Uint8Array(await subtle.digest('SHA-256', m as Uint8Array<ArrayBuffer>)));
    } catch { /* contexte non sécurisé, tampon partagé : repli sur la version JS */ }
  }
  return sha256Hex(donnees);
}

/** Comparaison en temps constant de deux chaînes de même longueur attendue. */
export function egalConstant(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function octetsAleatoires(n: number): Uint8Array {
  const o = new Uint8Array(n);
  globalThis.crypto.getRandomValues(o);
  return o;
}

export function base64(o: Uint8Array): string {
  let s = '';
  for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000));
  return btoa(s);
}
export const base64url = (o: Uint8Array) => base64(o).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
