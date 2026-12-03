/**
 * « Liquide de refroidissement en mars », « courroie à 120 000 km », « pneus hiver dans 2 mois » :
 * l'échéance dite dans le texte d'un rappel, pour qu'il sonne sans avoir à ouvrir « Me le rappeler à une date ».
 * Rien n'est deviné au-delà de ce qui est écrit : sans date ni kilométrage, le rappel reste sans échéance.
 */
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const COURTS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, j: number) => `${a}-${pad(m)}-${pad(j)}`;

function indiceMois(mot: string): number {
  const i = MOIS.indexOf(mot);
  return i >= 0 ? i : COURTS.indexOf(mot.replace(/\.$/, ''));
}

export function echeanceDansLaNote(texte: string, aujourdhui: string): { date?: string; km?: number } | null {
  const t = texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  const [a0, m0, j0] = aujourdhui.split('-').map(Number) as [number, number, number];
  // Kilométrage : « à 120 000 km », « vers 120000 km », « aux 150 000 km ».
  const km = /\b(?:a|aux|vers)\s+(\d{1,3}(?:[ .  ]?\d{3})+|\d{4,7})\s*km\b/.exec(t);
  if (km) return { km: Number(km[1]!.replace(/\D/g, '')) };
  // Date écrite : « 15/03/2027 », « 15/03 ».
  const num = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/.exec(t);
  if (num) {
    const j = Number(num[1]); const m = Number(num[2]);
    let a = num[3] ? Number(num[3].length === 2 ? `20${num[3]}` : num[3]) : a0;
    if (m >= 1 && m <= 12 && j >= 1 && j <= 31) {
      if (!num[3] && iso(a, m, j) < aujourdhui) a += 1;
      return { date: iso(a, m, j) };
    }
  }
  // « le 15 mars (2027) ».
  const jourMois = /\b(\d{1,2})(?:er)?\s+([a-z]+\.?)(?:\s+(\d{4}))?\b/.exec(t);
  if (jourMois && indiceMois(jourMois[2]!) >= 0) {
    const m = indiceMois(jourMois[2]!) + 1; const j = Number(jourMois[1]);
    let a = jourMois[3] ? Number(jourMois[3]) : a0;
    if (!jourMois[3] && iso(a, m, j) < aujourdhui) a += 1;
    if (j >= 1 && j <= 31) return { date: iso(a, m, j) };
  }
  // « en mars », « mars 2027 », « en septembre prochain » : le premier du mois, le prochain à venir (le mois en cours : aujourd'hui).
  const mois = /\b(?:en|debut|fin|mi|courant|avant|vers)?\s*([a-z]+\.?)(?:\s+(\d{4}))?\b/g;
  for (let r = mois.exec(t); r; r = mois.exec(t)) {
    const i = indiceMois(r[1]!);
    if (i < 0 || (r[1] === 'mai' && !/\b(?:en|debut|fin|mi|courant|avant|vers)\s+mai\b|\bmai\s+\d{4}\b/.test(t))) continue;
    const m = i + 1;
    let a = r[2] ? Number(r[2]) : a0;
    if (!r[2] && m < m0) a += 1;
    return { date: !r[2] && m === m0 && a === a0 ? aujourdhui : iso(a, m, 1) };
  }
  // « dans 2 ans », « dans 3 mois », « dans 2 semaines ».
  const dans = /\bdans\s+(\d{1,2}|un|une|deux|trois|six)\s+(ans?|mois|semaines?)\b/.exec(t);
  if (dans) {
    const n = ({ un: 1, une: 1, deux: 2, trois: 3, six: 6 } as Record<string, number>)[dans[1]!] ?? Number(dans[1]);
    const d = new Date(Date.UTC(a0, m0 - 1, j0));
    if (dans[2]!.startsWith('an')) d.setUTCFullYear(d.getUTCFullYear() + n);
    else if (dans[2] === 'mois') d.setUTCMonth(d.getUTCMonth() + n);
    else d.setUTCDate(d.getUTCDate() + 7 * n);
    return { date: d.toISOString().slice(0, 10) };
  }
  return null;
}
