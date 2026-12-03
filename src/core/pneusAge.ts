import { assertionsDe, texteValeur, type Etat } from './etat.js';
import { estRemplacementPneus } from './pneus.js';

/**
 * Âge des pneus d'après le code DOT, et jeux été / hiver.
 * Le code DOT est gravé sur le flanc : quatre chiffres, la semaine puis l'année de fabrication (« 2319 » = semaine 23 de 2019).
 * L'utilisateur le note comme il le lit (« DOT 2319 avant », « dot 0521 pneus hiver ») ; rien n'est deviné.
 */

export type Saison = 'ete' | 'hiver';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const plat = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const jourDe = (a: { dateEffet?: string | null; enregistreeLe: string }) => a.dateEffet ?? a.enregistreeLe.slice(0, 10);

/** « 2319 » → lundi de la semaine 23 de 2019 (semaine ISO). Semaine hors 1 à 53, ou date à venir : null. */
export function dateDot(code: string, aujourdhui: string): string | null {
  const m = /^(\d{2})(\d{2})$/.exec(code);
  if (!m) return null;
  const semaine = Number(m[1]);
  const an = 2000 + Number(m[2]);
  if (semaine < 1 || semaine > 53) return null;
  // Lundi de la semaine 1 : celle qui contient le 4 janvier.
  const quatre = new Date(Date.UTC(an, 0, 4));
  const lundi1 = new Date(quatre.getTime() - ((quatre.getUTCDay() + 6) % 7) * 86_400_000);
  const iso = new Date(lundi1.getTime() + (semaine - 1) * 7 * 86_400_000).toISOString().slice(0, 10);
  return iso > aujourdhui ? null : iso;
}

/** Codes DOT écrits dans un texte : « DOT 2319 », « dot: 23 19 », « DOT2319 ». */
export function dotsDuTexte(texte: string): string[] {
  return [...plat(texte).matchAll(/\bdot\s*:?\s*(\d{2})\s?(\d{2})(?!\d)/g)].map((m) => `${m[1]}${m[2]}`);
}

const saisonDite = (t: string): Saison | null => (/\b(hiver|neige)\b/.test(plat(t)) ? 'hiver' : /\bete\b/.test(plat(t)) ? 'ete' : null);

export interface AgePneus {
  /** Le jeu qui roule, s'il est connu par un montage noté. */
  saison: Saison | null;
  /** Le pneu le plus ancien du jeu qui roule. */
  dot: { code: string; date: string; ans: number } | null;
  /** Le jeu rangé : son pneu le plus ancien, s'il a été noté. */
  autre: { saison: Saison; dot: { code: string; date: string; ans: number } | null; km: number | null; depuis: string | null } | null;
  /** Kilomètres roulés par le jeu qui roule depuis le premier montage noté. */
  km: number | null;
  /** Premier montage noté du jeu qui roule : point de départ du compte de ses kilomètres. */
  depuis: string | null;
}

/** Kilométrage à une date, d'après les relevés (entre deux relevés : proportionnel ; au-delà : au rythme). */
function kmA(date: string, releves: { date: string; km: number }[], rythme: number | null): number | null {
  if (!releves.length) return null;
  const avant = [...releves].reverse().find((r) => r.date <= date);
  const apres = releves.find((r) => r.date >= date);
  const j = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
  if (avant && apres) return avant.date === apres.date ? avant.km : avant.km + ((apres.km - avant.km) * j(avant.date, date)) / j(avant.date, apres.date);
  if (!rythme) return null;
  if (avant) return avant.km + rythme * j(avant.date, date);
  return Math.max(0, apres!.km - rythme * j(date, apres!.date));
}

export function agePneus(etat: Etat, vehiculeId: string, aujourdhui: string, releves: { date: string; km: number }[] = [], rythme: number | null = null): AgePneus {
  const ans = (date: string) => Math.floor((Date.parse(aujourdhui) - Date.parse(date)) / (365.25 * 86_400_000));
  const montages = assertionsDe(etat, vehiculeId, 'pneu.montage')
    .map((a) => ({ date: jourDe(a), saison: (a.valeur.type === 'pneu' && a.valeur.saison === 'hiver' ? 'hiver' : 'ete') as Saison, toutes: a.valeur.type === 'pneu' && a.valeur.saison === 'toutes_saisons' }))
    .filter((m) => !m.toutes)
    .sort((a, b) => a.date.localeCompare(b.date));
  const saisonLe = (date: string) => [...montages].reverse().find((m) => m.date <= date)?.saison ?? null;
  const saison = saisonLe(aujourdhui);
  // Des pneus neufs (hors simple montage d'un jeu) : les codes notés avant ne sont plus ceux du jeu remplacé.
  const changes = assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => estRemplacementPneus(texteValeur(a)) && a.dateEffet);
  const changeLe = (s: Saison | null) => changes.filter((a) => !s || !saisonDite(texteValeur(a)) || saisonDite(texteValeur(a)) === s).map((a) => a.dateEffet!).sort().at(-1) ?? '';
  const notes = ['pense_bete.note', 'operation.realisee', 'observation.symptome']
    .flatMap((p) => assertionsDe(etat, vehiculeId, p))
    .flatMap((a) => dotsDuTexte(texteValeur(a)).map((code) => ({ code, jour: jourDe(a), saison: saisonDite(texteValeur(a)) ?? saisonLe(jourDe(a)) })));
  const plusVieux = (s: Saison | null) => {
    const vus = notes.filter((n) => n.saison === s && n.jour >= changeLe(s)).flatMap((n) => { const d = dateDot(n.code, aujourdhui); return d ? [{ code: n.code, date: d, ans: ans(d) }] : []; });
    return vus.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  };
  // Kilomètres de chaque jeu : chaque période entre deux montages compte pour le jeu monté.
  const parJeu: Record<Saison, number> = { ete: 0, hiver: 0 };
  let calculable = montages.length > 0;
  montages.forEach((m, i) => {
    const fin = montages[i + 1]?.date ?? aujourdhui;
    const a = kmA(m.date, releves, rythme);
    const b = kmA(fin, releves, rythme);
    if (a === null || b === null) calculable = false;
    else parJeu[m.saison] += Math.max(0, b - a);
  });
  const premier = (s: Saison) => montages.find((m) => m.saison === s)?.date ?? null;
  const autreSaison: Saison | null = saison ? (saison === 'ete' ? 'hiver' : 'ete') : null;
  return {
    saison,
    dot: plusVieux(saison),
    autre: autreSaison && montages.some((m) => m.saison === autreSaison) || (autreSaison && plusVieux(autreSaison))
      ? { saison: autreSaison!, dot: plusVieux(autreSaison), km: calculable ? Math.round(parJeu[autreSaison!]) : null, depuis: premier(autreSaison!) }
      : null,
    km: calculable && saison ? Math.round(parJeu[saison]) : null,
    depuis: saison ? premier(saison) : null,
  };
}

/** « juin 2019 » : le mois de fabrication (le lundi de la semaine DOT). */
export const moisDot = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
