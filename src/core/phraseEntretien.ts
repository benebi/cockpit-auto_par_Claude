/**
 * « vidange faite hier », « plaquettes avant changées le 3 novembre à 95 000 km », « ct passé le 02/11/2026 » :
 * une phrase qui dit clairement qu'un des quatre entretiens essentiels est fait met à jour son rappel,
 * au lieu de rester une simple note. Prudence d'abord : au moindre doute (question, projet, devis, deux
 * sujets à la fois, mesure ou montant), on ne reconnaît rien et la phrase reste une note.
 */

export interface PhraseEntretien {
  type: 'vidange' | 'ct' | 'plaquettes' | 'pneus';
  /** Date dite dans la phrase ; null si elle n'en donne pas (on ne la devine pas). */
  date: string | null;
  /** Kilométrage dit dans la phrase, en chiffres ; vide sinon. */
  km: string;
  ou: 'avant' | 'arriere' | 'tous';
}

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const jour = (aujourdhui: string, moins: number) => iso(new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - moins * 86_400_000));

function moisAvant(aujourdhui: string, n: number): string {
  const d = new Date(`${aujourdhui}T00:00:00Z`);
  const j = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  d.setUTCDate(Math.min(j, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return iso(d);
}

/** Jour et mois sans année : la dernière fois que cette date est passée. */
function sansAnnee(aujourdhui: string, j: number, m: number): string | null {
  const an = Number(aujourdhui.slice(0, 4));
  for (const a of [an, an - 1]) {
    const d = new Date(Date.UTC(a, m - 1, j));
    if (d.getUTCMonth() === m - 1 && iso(d) <= aujourdhui) return iso(d);
  }
  return null;
}

function lireDate(t: string, aujourdhui: string, courte = true): string | null | 'invalide' {
  let m: RegExpMatchArray | null;
  // Entourée d'autres chiffres pointés (« 06.12.20.45.78 »), ce n'est pas une date mais un numéro de téléphone.
  if ((m = t.match(/(?<![\d./-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![./-]?\d)/))) {
    const a = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(Date.UTC(a, Number(m[2]) - 1, Number(m[1])));
    return d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[1]) ? iso(d) : 'invalide';
  }
  if ((m = t.match(new RegExp(`\\b(\\d{1,2}|1er) (${MOIS.join('|')})(?: (\\d{4}))?\\b`)))) {
    const j = m[1] === '1er' ? 1 : Number(m[1]);
    const mois = MOIS.indexOf(m[2]!) + 1;
    if (m[3]) {
      const d = new Date(Date.UTC(Number(m[3]), mois - 1, j));
      return d.getUTCMonth() === mois - 1 ? iso(d) : 'invalide';
    }
    const d = sansAnnee(aujourdhui, j, mois);
    // Dans une note, « le 20 décembre » dit en novembre parle du mois prochain, pas d'il y a onze mois : on ne date pas.
    if (!courte && d && d < moisAvant(aujourdhui, 6)) return null;
    return d ?? 'invalide';
  }
  if (courte && (m = t.match(/\b(\d{1,2})\/(\d{1,2})\b/))) return sansAnnee(aujourdhui, Number(m[1]), Number(m[2])) ?? 'invalide';
  if (/\bavant[- ]hier\b/.test(t)) return jour(aujourdhui, 2);
  if (/\bhier\b/.test(t)) return jour(aujourdhui, 1);
  if (/\b(aujourd ?hui|ce matin|cet apres[- ]midi|ce midi|tout a l heure|a l instant)\b/.test(t)) return aujourdhui;
  if ((m = t.match(/\bil y a (\d{1,3}|un|une|deux|trois) (jours?|semaines?|mois|ans?)\b/))) {
    const n = ({ un: 1, une: 1, deux: 2, trois: 3 } as Record<string, number>)[m[1]!] ?? Number(m[1]);
    if (m[2]!.startsWith('jour')) return jour(aujourdhui, n);
    if (m[2]!.startsWith('semaine')) return jour(aujourdhui, 7 * n);
    return moisAvant(aujourdhui, m[2] === 'mois' ? n : 12 * n);
  }
  return null;
}

const aplatir = (texte: string) => texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019']/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Date dite en toutes lettres dans une note (« le 3 novembre », « il y a 2 jours », « hier ») ; null si la phrase
 * n'en donne pas, si elle est impossible ou future, ou si, dite sans année, elle remonterait à plus de six mois. « 3/11 » sans année n'est pas lu ici : ce peut être autre chose qu'une date.
 */
export function dateDite(texte: string, aujourdhui: string): string | null {
  const d = lireDate(aplatir(texte), aujourdhui, false);
  return d === 'invalide' || d === null || d > aujourdhui ? null : d;
}

export function lirePhraseEntretien(texte: string, aujourdhui: string): PhraseEntretien | null {
  const t = aplatir(texte);
  if (t.length > 120) return null;
  // Tout ce qui n'est pas un simple « c'est fait » reste une note : question, projet, négation, devis, mesure, montant.
  if (/\?|\b(a faire|a prevoir|prevoir|prevue?s?|bientot|faut|faudra|faudrait|devis|rdv|rendez|pas|jamais|prochaine?s?|penser|rappel|demain|dans \d+|doi[ts]|devrai[ts]?|vais|va|usee?s?|bruit|voyant|contre[- ]visite|defavorable|refuse?|hiver|pneus? (?:d )?ete|permut|\d+(?:[.,]\d+)? ?(?:mm|€|eur|euros?|bar|l))\b/.test(t)) return null;
  if (/€/.test(t)) return null;
  const sujets = {
    vidange: /\bvidange\b/.test(t) && /\b(faite?|effectuee?|realisee?|ok)\b/.test(t),
    ct: /\b(ct|controle technique)\b/.test(t) && /\b(passe|ok|fait|valide|favorable|effectue)\b/.test(t),
    plaquettes: /\bplaquettes?\b/.test(t) && /\b(changees?|remplacees?|neuves?)\b/.test(t),
    pneus: /\bpneus?\b/.test(t) && /\b(changes?|remplaces?|neufs?)\b/.test(t),
  };
  const nommes = [/\bvidange\b/, /\b(ct|controle technique)\b/, /\bplaquettes?\b/, /\bpneus?\b/, /\b(disques?|courroie|batterie|filtre|embrayage|amortisseurs?|freins?)\b/].filter((r) => r.test(t)).length;
  const reconnus = (Object.keys(sujets) as (keyof typeof sujets)[]).filter((k) => sujets[k]);
  if (reconnus.length !== 1 || nommes !== 1) return null;
  const date = lireDate(t, aujourdhui);
  if (date === 'invalide' || (date !== null && date > aujourdhui)) return null;
  const km = t.match(/\b(\d{1,3}(?:[ .]\d{3})+|\d{3,7}) ?km\b/);
  const avant = /\bavant\b(?![- ]hier)/.test(t.replace(/\bavant[- ]hier\b/g, ''));
  const arriere = /\barriere\b/.test(t);
  return { type: reconnus[0]!, date, km: km ? km[1]!.replace(/[ .]/g, '') : '', ou: avant && !arriere ? 'avant' : arriere && !avant ? 'arriere' : 'tous' };
}
