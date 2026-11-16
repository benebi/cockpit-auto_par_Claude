import type { PageOcr } from './ocrCommun.js';
import type { LecteurDePage } from './lectureOptique.js';
import { nettete, qualitePhoto, reduire, versGris, type Gris } from './pretraitement.js';
import type { ImageRgba } from '../plateforme/png.js';

/**
 * Relevé du kilométrage sur une photo du tableau de bord. Le total seulement : jamais le compteur journalier (« TRIP A »,
 * « 123.4 »), l'autonomie (« 420 km » sous une pompe), la vitesse, la température, l'heure, l'entretien (« Service dans
 * 12 000 km ») ni les graduations du cadran. Un kilométrage n'est rendu que s'il est sûr ; sinon il est proposé parmi
 * au plus trois candidats, et la saisie au clavier reste toujours possible. Les miles ne sont jamais convertis.
 */
export interface LectureCompteur {
  /** Kilométrage total lu, seulement quand `confiance` atteint `SEUIL_COMPTEUR` ; sinon null. */
  km: number | null;
  unite: 'km' | 'mi';
  confiance: number;
  /** Au plus trois valeurs à proposer d'un geste, la plus probable d'abord (dont `km` quand il est rendu). */
  candidats: number[];
  raison?: 'flou' | 'aucun_nombre' | 'ambigu' | 'journalier_seul';
}

export const SEUIL_COMPTEUR = 0.6;
/** Lecture proposée, à confirmer : toujours sous le seuil. */
const PROPOSE = 0.55;
const KM_MAX = 2_000_000;

interface Morceau { texte: string; x0: number; y0: number; x1: number; y1: number; score: number }
/** Force d'un total : désigné par son libellé, suivi de son unité, ou nu (ou trop court pour être sûr). */
type Force = 3 | 2 | 1;
interface Candidat { valeur: number; confiance: number; sorte: 'total' | 'journalier'; unite: 'km' | 'mi' | null; force: Force }

const sansAccents = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Morceaux de ligne lus, avec leur cadre ; sans cadres (tesseract), une ligne entière par morceau. */
function morceaux(page: PageOcr): Morceau[] {
  if (page.mots.length) {
    return page.mots.map((m) => ({ texte: page.texte.slice(m.debut, m.fin), x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1, score: m.score ?? page.confiance }));
  }
  return page.texte.split('\n').filter((l) => l.trim()).map((l, i) => ({ texte: l, x0: 0, y0: i * 10, x1: 1000, y1: i * 10 + 8, score: page.confiance }));
}

/** « 1O4 532 », « l2345O » : lettres lues pour des chiffres, dans un nombre qui en a déjà au moins trois. */
function reparer(texte: string): { texte: string; repare: boolean } {
  let repare = false;
  // Mot à mot : un libellé (« ODO ») n'est jamais pris pour des chiffres ; seul un mot qui a déjà trois chiffres est réparé.
  const t = texte.replace(/(?<![A-Za-z\d])[\dOoDIl|SB]{4,8}(?![A-Za-z\d])/g, (x) => {
    if ((x.match(/\d/g) ?? []).length < 3 || /^\d+$/.test(x)) return x;
    repare = true;
    return x.replace(/[OoD]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  });
  return { texte: t, repare };
}

const NOMBRE = /(?<![\d.,:/\-])(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{1,7})(?:[.,](\d{1,2}))?(?![\d:/]|[.,]\d)/g;
/** Graduation de cadran : 20, 40… 260 km/h ; 1 à 8 (x1000 tr/min). */
const graduation = (v: number) => v <= 320 && v % 10 === 0;

const TOTAL = /\bodo(?!\s*[ab]\b)|odometre|\btotal\b|kilometrage|compteur\s+total/;
const JOURNALIER = /\btrip\b|\btrip\s*[ab]?\b|journ|partiel|\btr\s*[ab12]\b|\bodo\s*[ab]\b|^\s*[ab]\s*$/;
const AUTRE = /autonom|\brange\b|auton|\breste|restant|\bdte\b|⛽|->|→|port[ée]e|service|entretien|vidange|revision|inspection|maintenance|\bdans\b|\boil\b|\bhuile\b|°|\bmoy|conso|\/\s*100|l\/100|kwh|\bbar\b|\bpsi\b|\btr\/min|rpm/;

/** Nombres d'une page lue, classés total ou journalier, avec leur confiance ; vitesse, autonomie, heure… sont écartées. */
function candidatsDeLaPage(page: PageOcr): Candidat[] {
  const tous = morceaux(page);
  const candidats: Candidat[] = [];
  for (const m of tous) {
    // « ODO173033 », « oD173033 » : le libellé collé aux chiffres.
    const decolle = m.texte.replace(/^([^A-Za-z0-9]*)(?:odo|od|oo|0d0?|o0)(?=\d{3})/i, '$1ODO ');
    // Compteur à rouleaux, afficheur à segments : chiffres espacés (« 3 23065 », « 300 11 »), qui ne forment pas des milliers.
    const rassemble = decolle.replace(/(?<![\d.,])\d+(?: \d+)+(?![\d.,])/g, (x) => (/^\d{1,3}(?: \d{3})+$/.test(x) ? x : x.replace(/ /g, '')));
    const { texte, repare } = reparer(rassemble);
    const bas = sansAccents(texte);
    // Une suite de graduations (« 20 40 60 80 ») : le cadran, pas un compteur.
    const nombres = [...bas.matchAll(/\d+/g)].map((x) => Number(x[0]));
    if (nombres.filter(graduation).length >= 3) continue;
    const h = Math.max(1, m.y1 - m.y0);
    const memeLigne = (v: Morceau) => Math.abs((v.y0 + v.y1) / 2 - (m.y0 + m.y1) / 2) < 0.6 * h && Math.min(Math.abs(v.x0 - m.x1), Math.abs(m.x0 - v.x1)) < 3 * h;
    const dessus = (v: Morceau) => v.y1 <= m.y0 + 0.2 * h && m.y0 - v.y1 < 1.5 * h && v.x1 > m.x0 - h && v.x0 < m.x1 + h;
    // Seuls les libellés voisins (morceaux sans chiffres : « ODO », « TRIP A », « Autonomie », « km ») qualifient un nombre :
    // une autre valeur voisine (« TRIP 617.9 mi » au-dessus du total) ne dit rien de lui.
    // Le libellé de la même ligne l'emporte sur celui du dessus (« ODO » à gauche du total, « TRIP » sur la ligne au-dessus).
    const surLaLigne = tous.filter((v) => v !== m && !/\d/.test(v.texte) && memeLigne(v));
    const libelles = surLaLigne.length ? surLaLigne : tous.filter((v) => v !== m && !/\d/.test(v.texte) && dessus(v));
    const contexteVoisins = libelles.map((v) => sansAccents(v.texte)).join(' | ');
    const uniteVoisine = tous.find((v) => v !== m && memeLigne(v) && v.x0 >= m.x1 - h && /^\s*(?:kms?|mi|miles?)\s*$/i.test(v.texte));
    for (const n of bas.matchAll(NOMBRE)) {
      const brut = n[1]!;
      const valeur = Number(brut.replace(/\D/g, ''));
      const groupe = /[ .,\u00a0\u202f]/.test(brut);
      if (!Number.isFinite(valeur) || valeur > KM_MAX) continue;
      const apres = bas.slice((n.index ?? 0) + n[0].length);
      const avant = bas.slice(0, n.index ?? 0);
      const surLeMorceau = `${avant} ${apres}`;
      const finDuMorceau = !/\d/.test(apres);
      const unite = /^\s*kms?\b/.test(apres) ? 'km' : /^\s*(?:mi|miles?|mls)\b/.test(apres) ? 'mi'
        : finDuMorceau && uniteVoisine ? (/^\s*km/i.test(uniteVoisine.texte) ? 'km' : 'mi') : null;
      // Vitesse, température, consommation, heure, charge : l'unité suit le nombre.
      if (/^\s*(?:km\s*\/\s*h|kmh|mph|°|%|l\b|h\b|min\b|tr)/.test(apres) || /:\s*$/.test(avant)) continue;
      // « 63 % 471 km » : ce qui suit un pourcentage de charge est l'autonomie.
      if (/%\s*$/.test(avant)) continue;
      const total = TOTAL.test(surLeMorceau) || (TOTAL.test(contexteVoisins) && !JOURNALIER.test(surLeMorceau));
      if (AUTRE.test(surLeMorceau) || (AUTRE.test(contexteVoisins) && !total)) continue;
      const journalier = n[2] !== undefined || JOURNALIER.test(surLeMorceau) || (JOURNALIER.test(contexteVoisins) && !TOTAL.test(surLeMorceau));
      if (journalier) { candidats.push({ valeur, confiance: 0, sorte: 'journalier', unite, force: 1 }); continue; }
      // Graduation isolée du cadran (« 140 ») ; deux graduations lues d'un bloc (« 100 120 » pris pour 100 120).
      if (!unite && !total && graduation(valeur)) continue;
      if (groupe && brut.split(/[ .,\u00a0\u202f]/).every((g) => graduation(Number(g)) && Number(g) > 0) && !total) continue;
      const chiffres = String(valeur).length;
      // Désigné (« ODO », « Kilométrage total ») : sûr. Avec son unité : sûr s'il a au moins quatre chiffres ; « 95 km » peut être
      // l'autonomie dont le pictogramme n'a pas été lu. Un nombre nu n'est jamais que proposé.
      let base = total ? (chiffres >= 3 ? 0.95 : 0.5) : unite ? (chiffres >= 4 ? 0.85 : 0.5) : chiffres >= 4 ? 0.58 : 0.4;
      const force: Force = total && chiffres >= 3 ? 3 : unite && chiffres >= 4 ? 2 : 1;
      // Une lettre collée devant les chiffres (« oDd73033 ») : un chiffre a pu être lu pour une lettre, le total est peut-être amputé.
      if (/[a-z]$/.test(avant) && !/odo\s*$/.test(avant)) base = Math.min(base, PROPOSE);
      if (valeur === 0) base = Math.min(base, 0.4);
      // Le moteur hésite sur ce morceau : un chiffre a pu sauter (« 23276 » pour « 232476 »). Proposé, à confirmer.
      const lecture = m.score < 0.85 ? Math.min(1, PROPOSE / base) : Math.min(1, m.score / 0.95);
      candidats.push({ valeur, confiance: Math.min(repare ? PROPOSE : 1, base * lecture), sorte: 'total', unite, force });
      // Compteur mécanique ancien : le dernier rouleau (souvent rouge) compte les centaines de mètres. Pour un nombre nu, la
      // valeur sans ce dernier chiffre est proposée aussi, juste après.
      if (force === 1 && !unite && chiffres >= 5) candidats.push({ valeur: Math.floor(valeur / 10), confiance: Math.min(PROPOSE, base * lecture) - 0.01, sorte: 'total', unite, force });
    }
  }
  return candidats;
}

/**
 * Lit le kilométrage total sur la page lue d'une photo de tableau de bord. `precedent` (dernier relevé connu) sert
 * seulement à départager deux lectures et à ne jamais affirmer un compteur qui recule.
 */
export function interpreterCompteur(lues: PageOcr | PageOcr[], options: { precedent?: number | null } = {}): LectureCompteur {
  const pages = Array.isArray(lues) ? lues : [lues];
  const texteTotal = sansAccents(pages.map((p) => p.texte).join('\n'));
  const enMiles = /\bmph\b|\bmiles?\b|\bmi\b/.test(texteTotal) && !/km\s*\/\s*h|\bkm\b/.test(texteTotal);
  const candidats: Candidat[] = [];
  for (const page of pages) candidats.push(...candidatsDeLaPage(page));
  const totaux = candidats.filter((c) => c.sorte === 'total').sort((a, b) => b.force - a.force || b.confiance - a.confiance);
  // Une même valeur lue deux fois (deux lectures de la photo) ne compte qu'une fois, avec sa meilleure confiance.
  const parValeur = new Map<number, Candidat>();
  for (const c of totaux) if (!parValeur.has(c.valeur)) parValeur.set(c.valeur, c);
  let liste = [...parValeur.values()];
  const precedent = options.precedent ?? null;
  if (precedent !== null) {
    // Un compteur ne recule pas : une valeur plus basse que le dernier relevé passe après les autres.
    liste = [...liste.filter((c) => c.valeur >= precedent), ...liste.filter((c) => c.valeur < precedent)];
  }
  const unite: 'km' | 'mi' = liste[0]?.unite ?? (enMiles ? 'mi' : 'km');
  if (!liste.length) {
    return { km: null, unite, confiance: 0, candidats: [], raison: candidats.some((c) => c.sorte === 'journalier') ? 'journalier_seul' : 'aucun_nombre' };
  }
  const meilleur = liste[0]!;
  let confiance = meilleur.confiance;
  let raison: LectureCompteur['raison'];
  // Deux totaux plausibles, aucun désigné par « ODO », ou deux totaux sûrs qui diffèrent : on propose plutôt que de choisir.
  // Un total de force moindre (nombre nu, « 95 km » trop court) ne fait pas douter d'un total désigné ou suivi de son unité.
  const rivaux = liste.slice(1).filter((c) => c.force >= meilleur.force && c.confiance >= 0.45);
  if (rivaux.length && (meilleur.confiance < 0.9 || rivaux.some((c) => c.confiance >= SEUIL_COMPTEUR))) {
    confiance = Math.min(confiance, PROPOSE);
    raison = 'ambigu';
  }
  if (precedent !== null && meilleur.valeur < precedent) confiance = Math.min(confiance, PROPOSE);
  // Miles : la valeur est rendue telle quelle avec son unité ; rien n'est converti, l'écran fait confirmer.
  return { km: confiance >= SEUIL_COMPTEUR ? meilleur.valeur : null, unite, confiance, candidats: liste.slice(0, 3).map((c) => c.valeur), ...(raison ? { raison } : {}) };
}

/** Écran rétroéclairé, photo de nuit : l'image est étirée sur toute la plage de gris, puis lue aussi en négatif. */
function etirer(g: Gris, inverser: boolean): Gris {
  const hist = new Uint32Array(256);
  for (const v of g.px) hist[v]!++;
  const n = g.px.length;
  let bas = 0, haut = 255, s = 0;
  for (let i = 0; i < 256; i++) { s += hist[i]!; if (s > n * 0.01) { bas = i; break; } }
  s = 0;
  for (let i = 255; i >= 0; i--) { s += hist[i]!; if (s > n * 0.01) { haut = i; break; } }
  const e = 255 / Math.max(1, haut - bas);
  const px = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, (g.px[i]! - bas) * e)); px[i] = inverser ? 255 - v : v; }
  return { largeur: g.largeur, hauteur: g.hauteur, px };
}

/**
 * Photo du compteur : lue telle quelle (contraste étiré), puis en négatif si rien de sûr n'en sort ; les deux lectures
 * sont mises en commun. Une photo floue n'est jamais lue avec assurance : la reprendre vaut mieux qu'un chiffre deviné.
 */
export async function lireCompteurImage(photo: ImageRgba, lirePage: LecteurDePage, options: { precedent?: number | null } = {}): Promise<LectureCompteur> {
  const g = reduire(versGris(photo), 1600).image;
  const qualite = qualitePhoto(nettete(g));
  const lues: PageOcr[] = [];
  let lecture: LectureCompteur | null = null;
  for (const inverser of [false, true]) {
    lues.push(await lirePage(etirer(g, inverser)));
    lecture = interpreterCompteur(lues, options);
    if (lecture.km !== null && lecture.confiance >= 0.8) break;
  }
  const l = lecture!;
  if (qualite === 'floue') return { ...l, km: null, confiance: Math.min(l.confiance, PROPOSE), raison: 'flou' };
  if (qualite === 'limite' && l.confiance >= SEUIL_COMPTEUR) return { ...l, km: null, confiance: PROPOSE };
  return l;
}
