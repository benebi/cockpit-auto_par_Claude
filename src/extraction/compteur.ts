import { photoIllisible, type PageOcr } from './ocrCommun.js';
import type { LecteurDePage } from './lectureOptique.js';
import { nettete, qualitePhoto, reduire, seuilOtsu, versGris, type Gris } from './pretraitement.js';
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
/** Chiffre de tête rendu par la relecture des chiffres collés au libellé. */
const RELECTURE_TETE = 0.85;
const KM_MAX = 2_000_000;

interface Morceau { texte: string; x0: number; y0: number; x1: number; y1: number; score: number }
/** Force d'un total : désigné par son libellé, suivi de son unité, ou nu (ou trop court pour être sûr). */
type Force = 3 | 2 | 1;
interface Candidat { valeur: number; confiance: number; sorte: 'total' | 'journalier'; unite: 'km' | 'mi' | null; force: Force; colle?: boolean; page?: number; boite?: { x0: number; y0: number; x1: number; y1: number; debut: number; car: number } }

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

const TOTAL = /\bodo(?!\s*[ab]\b)|odometre|\btotal\b|kilometrage|compteur\s+total|\bgesamt/;
const JOURNALIER = /\btrip\b|\btrip\s*[ab]?\b|journ|partiel|depuis\s+(?:le\s+)?(?:depart|demarrage|remise|reset|plein)|\btr\s*[ab12]\b|\bodo\s*[ab]\b|^\s*[ab]\s*$/;
const AUTRE = /autonom|\brange\b|reichweite|auton|\breste|restant|\bdte\b|⛽|->|→|port[ée]e|service|entretien|vidange|revision|inspection|maintenance|\bdans\b|\boil\b|\bhuile\b|°|\bmoy|conso|\/\s*100|l\/100|kwh|\bbar\b|\bpsi\b|\btr\/min|rpm/;

/** Nombres d'une page lue, classés total ou journalier, avec leur confiance ; vitesse, autonomie, heure… sont écartées. */
function candidatsDeLaPage(page: PageOcr): Candidat[] {
  const tous = morceaux(page);
  const candidats: Candidat[] = [];
  for (const m of tous) {
    // « ODO173033 », « oD173033 » : le libellé collé aux chiffres.
    // Plus court encore (« o288244 », « on173033 ») : une ou deux lettres, dont la première est le O d'« ODO », en tête du
    // morceau. Trois lettres ou plus (« oDd73033 ») : un chiffre a pu être pris pour une lettre, ce n'est pas décollé.
    // « 000 144363 », « OD0 35389 » : le libellé « ODO » d'un afficheur à matrice de points ou à segments, lu en zéros. Cinq ou
    // six chiffres significatifs derrière seulement : « 000 1443 », « 000 02620 » sont plutôt des totaux amputés.
    const etiquete = m.texte.replace(/^([^A-Za-z0-9]*)[0O][0OD][0O]\s+(?=0?[1-9]\d{4,5}(?![\d.,]))/, '$1ODO ');
    const decolle = etiquete.replace(/^([^A-Za-z0-9]*)[0O][0OD][0O](?=\d{5,6}(?!\d))/, '$1ODO ').replace(/^([^A-Za-z0-9]*)(?:odo|od|oo|0d0?|o0|[oO][a-zA-Z]?)(?=\d{4})/, '$1ODO ').replace(/^([^A-Za-z0-9]*)(?:odo|od|oo|0d0?|o0)(?=\d{3})/i, '$1ODO ');
    // Compteur à rouleaux, afficheur à segments : chiffres espacés (« 3 23065 », « 300 11 »), qui ne forment pas des milliers.
    // Libellé collé aux chiffres : on ne sait pas si sa dernière lettre n'était pas un chiffre (« oD73033 » pour « ODO 173033 »).
    const colle = decolle !== etiquete;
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
    // Menu en tableau (« Kilométrage total ……… 30 509 km ») : le libellé est loin à gauche, sur la même rangée, sans autre
    // nombre entre les deux. La rangée tolère une photo penchée de 3°. Photo plus penchée, deux libellés possibles (celui de la
    // rangée et celui d'à côté) : aucun n'est pris, et la valeur n'est que proposée (« 13 900 km » de l'entretien sinon affirmé).
    const aGaucheSur = (marge: number) => {
      const rangee = (v: Morceau) => Math.abs((v.y0 + v.y1) / 2 - (m.y0 + m.y1) / 2) < marge * h + 0.05 * Math.max(0, m.x0 - v.x1) && (v.y1 - v.y0) > 0.75 * h && (v.y1 - v.y0) < 1.6 * h;
      return tous.filter((v) => v !== m && !/\d/.test(v.texte) && rangee(v) && v.x1 <= m.x0)
        .filter((v) => !tous.some((w) => /\d/.test(w.texte) && w !== m && rangee(w) && w.x0 >= v.x1 && w.x1 <= m.x0));
    };
    const auDessus = tous.filter((v) => v !== m && !/\d/.test(v.texte) && dessus(v));
    const sansVoisin = !surLaLigne.length && !auDessus.length;
    const proches = sansVoisin ? aGaucheSur(0.25) : [], large = sansVoisin ? aGaucheSur(0.75) : [];
    const aGauche = proches.length === 1 && large.length === 1 ? proches : [];
    const rangeeDouteuse = large.length > 0 && !aGauche.length;
    const libelles = surLaLigne.length ? surLaLigne : auDessus.length ? auDessus : aGauche;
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
      let base = total ? (chiffres >= 4 ? 0.95 : chiffres === 3 ? PROPOSE : 0.5) : unite ? (chiffres >= 4 ? 0.85 : 0.5) : chiffres >= 4 ? 0.58 : 0.4;
      const force: Force = total && chiffres >= 3 ? 3 : unite && chiffres >= 4 ? 2 : 1;
      // Une lettre collée devant les chiffres (« oDd73033 ») : un chiffre a pu être lu pour une lettre, le total est peut-être amputé.
      if (/[a-z]$/.test(avant) && !/odo\s*$/.test(avant)) base = Math.min(base, PROPOSE);
      if (valeur === 0) base = Math.min(base, 0.4);
      if (rangeeDouteuse) base = Math.min(base, PROPOSE);
      // Milliers séparés par un espace, l'unité dans un morceau à part (« 16 609 » puis « MILES ») et aucun libellé : sur des
      // rouleaux, l'« espace » est un chiffre perdu (deux « 6 » de suite lus comme un seul dans un reflet).
      if (/^\d{1,2} \d{3}$/.test(brut) && !/\s(?:kms?|mi|miles?|mls)\b/.test(apres.slice(0, 8)) && !/^\s*(?:kms?|mi|miles?|mls)\b/.test(apres) && unite && !total) base = Math.min(base, PROPOSE);
      // Sept chiffres lus ou plus, zéros de tête compris (« 000 1443 ») : des chiffres de tête ont été pris pour des zéros ou
      // des points d'un afficheur à matrice ; le total est peut-être amputé.
      if (brut.replace(/\D/g, '').length >= 7) base = Math.min(base, PROPOSE);
      // Le moteur hésite sur ce morceau : un chiffre a pu sauter (« 23276 » pour « 232476 »). Proposé, à confirmer.
      const lecture = m.score < 0.85 ? Math.min(1, PROPOSE / base) : Math.min(1, m.score / 0.95);
      candidats.push({ valeur, confiance: Math.min(repare ? PROPOSE : 1, base * lecture), sorte: 'total', unite, force, colle: colle && (n.index ?? 0) <= 4,
        boite: { x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1, debut: Math.max(0, (n.index ?? 0) - (decolle.length - m.texte.length)) / Math.max(1, m.texte.length), car: (m.x1 - m.x0) / Math.max(1, m.texte.length) } });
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
  return analyser(lues, options).lecture;
}

/** Écart au dernier relevé au-delà duquel une lecture n'est plus vraisemblable (kilomètres). */
const BOND_INVRAISEMBLABLE = 100_000;
/** Au-delà, un kilométrage n'est plus vraisemblable pour une voiture en circulation. */
const KM_TETE_MAX = 1_000_000;

/** Une valeur plus longue d'un chiffre de tête (1 à 9) serait-elle un relevé vraisemblable ? */
function teteAvaleePossible(valeur: number, precedent: number | null): boolean {
  for (let d = 1; d <= 9; d++) {
    const v = d * 10 ** String(valeur).length + valeur;
    if (v >= KM_TETE_MAX) return false;
    if (precedent === null || (v >= precedent && v - precedent <= BOND_INVRAISEMBLABLE)) return true;
  }
  return false;
}

function analyser(lues: PageOcr | PageOcr[], options: { precedent?: number | null }): { lecture: LectureCompteur; meilleur: Candidat | null } {
  const pages = Array.isArray(lues) ? lues : [lues];
  const texteTotal = sansAccents(pages.map((p) => p.texte).join('\n'));
  const enMiles = /\bmph\b|\bmiles?\b|\bmi\b/.test(texteTotal) && !/km\s*\/\s*h|\bkm\b/.test(texteTotal);
  const candidats: Candidat[] = [];
  pages.forEach((page, i) => candidats.push(...candidatsDeLaPage(page).map((c) => ({ ...c, page: i }))));
  const totaux = candidats.filter((c) => c.sorte === 'total').sort((a, b) => b.force - a.force || b.confiance - a.confiance);
  // Une même valeur lue deux fois (deux lectures de la photo) ne compte qu'une fois, avec sa meilleure confiance.
  const parValeur = new Map<number, Candidat>();
  // Une lecture trop faible (graduation, chiffre isolé, à 0,4) n'est même pas proposée : elle serait inventée.
  for (const c of totaux) if (!parValeur.has(c.valeur) && c.confiance >= 0.45) parValeur.set(c.valeur, c);
  let liste = [...parValeur.values()];
  const precedent = options.precedent ?? null;
  if (precedent !== null) {
    // Un compteur ne recule pas : une valeur plus basse que le dernier relevé passe après les autres. Il ne bondit pas non
    // plus de centaines de milliers de kilomètres (dixième du rouleau lu comme un chiffre : 578 314 pour 57 831) :
    // une valeur vraisemblable passe devant.
    const rang = (v: number) => (v < precedent ? 2 : v - precedent > BOND_INVRAISEMBLABLE ? 1 : 0);
    liste = [...liste].sort((a, b) => rang(a.valeur) - rang(b.valeur));
  }
  const unite: 'km' | 'mi' = liste[0]?.unite ?? (enMiles ? 'mi' : 'km');
  if (!liste.length) {
    return { lecture: { km: null, unite, confiance: 0, candidats: [], raison: candidats.some((c) => c.sorte === 'journalier') ? 'journalier_seul' : 'aucun_nombre' }, meilleur: null };
  }
  const meilleur = liste[0]!;
  // Le journalier est à l'écran et aucun total n'est désigné ni suivi de son unité : le nombre nu peut être le journalier mal
  // lu (décimale perdue). On demande de photographier le total plutôt que de proposer un chiffre.
  if (meilleur.force === 1 && candidats.some((c) => c.sorte === 'journalier')) {
    return { lecture: { km: null, unite, confiance: 0, candidats: [], raison: 'journalier_seul' }, meilleur: null };
  }
  let confiance = meilleur.confiance;
  let raison: LectureCompteur['raison'];
  // Deux totaux plausibles, aucun désigné par « ODO », ou deux totaux sûrs qui diffèrent : on propose plutôt que de choisir.
  // Un total de force moindre (nombre nu, « 95 km » trop court) ne fait pas douter d'un total désigné ou suivi de son unité.
  const rivaux = liste.slice(1).filter((c) => c.force >= meilleur.force && c.confiance >= 0.45);
  if (rivaux.length && (meilleur.confiance < 0.9 || rivaux.some((c) => c.confiance >= SEUIL_COMPTEUR))) {
    confiance = Math.min(confiance, PROPOSE);
    raison = 'ambigu';
  }
  if (precedent !== null && (meilleur.valeur < precedent || meilleur.valeur - precedent > BOND_INVRAISEMBLABLE)) confiance = Math.min(confiance, PROPOSE);
  // Lu avec son libellé collé : le chiffre de tête a pu être avalé par le libellé (« oD73033 » pour « ODO 173033 », « 88060 »
  // pour 288 060), et la lecture en négatif fait la même erreur : elle ne peut pas confirmer. On n'affirme que si aucun chiffre
  // de tête ne donne une valeur vraisemblable : six chiffres lus (un de plus ferait un million de kilomètres), ou un relevé
  // précédent qui écarte toutes les valeurs à un chiffre de plus.
  if (meilleur.colle && teteAvaleePossible(meilleur.valeur, precedent)) confiance = Math.min(confiance, PROPOSE);
  // Miles : la valeur est rendue telle quelle avec son unité ; rien n'est converti, l'écran fait confirmer.
  const lecture = { km: confiance >= SEUIL_COMPTEUR ? meilleur.valeur : null, unite, confiance, candidats: liste.slice(0, 3).map((c) => c.valeur), ...(raison ? { raison } : {}) };
  return { lecture, meilleur };
}

/** Rectangle de l'image, bordé de 16 pixels du fond le plus proche : le détecteur trouve mieux un texte qui ne touche pas le bord. */
function recadrer(g: Gris, x0: number, y0: number, x1: number, y1: number): Gris {
  const m = 16, L = x1 - x0 + 2 * m, H = y1 - y0 + 2 * m;
  let s = 0;
  for (let x = x0; x < x1; x++) s += g.px[y0 * g.largeur + x]!;
  const fond = Math.round(s / Math.max(1, x1 - x0));
  const px = new Uint8Array(L * H).fill(fond);
  for (let y = y0; y < y1; y++) px.set(g.px.subarray(y * g.largeur + x0, y * g.largeur + x1), (y - y0 + m) * L + m);
  return { largeur: L, hauteur: H, px };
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
 * Afficheur à segments : les segments éteints restent visibles en gris (« 8 » fantômes), et le moteur lit « 832988 » pour
 * « 132941 ». Image réduite à deux tons au seuil d'Otsu, chiffres noirs sur blanc : les segments éteints, bien plus proches
 * du fond que des segments allumés, disparaissent. Le texte est la classe minoritaire.
 */
export function deuxTons(g: Gris, autreSens = false): Gris {
  const e = etirer(g, false);
  const { largeur: L, hauteur: H } = e;
  // Fond local (moyenne sur un carré d'un huitième de la photo) retiré d'abord : un reflet ou une ombre ne passe pas pour du texte.
  const integrale = new Float64Array((L + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let ligne = 0;
    for (let x = 0; x < L; x++) { ligne += e.px[y * L + x]!; integrale[(y + 1) * (L + 1) + x + 1] = integrale[y * (L + 1) + x + 1]! + ligne; }
  }
  const r = Math.max(8, Math.round(Math.max(L, H) / 16));
  const ecart = new Float32Array(L * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < L; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(L, x + r + 1);
      const somme = integrale[y1 * (L + 1) + x1]! - integrale[y0 * (L + 1) + x1]! - integrale[y1 * (L + 1) + x0]! + integrale[y0 * (L + 1) + x0]!;
      ecart[y * L + x] = e.px[y * L + x]! - somme / ((x1 - x0) * (y1 - y0));
    }
  }
  // Texte clair sur fond sombre (écran) ou sombre sur fond clair (LCD) : le texte est l'écart au fond le plus fort, dans un
  // sens ou dans l'autre (la classe minoritaire ne suffit pas : un LCD clair dans un habitacle sombre fait moins de la moitié
  // de la photo).
  const hausse = new Uint32Array(256), baisse = new Uint32Array(256);
  for (const d of ecart) (d >= 0 ? hausse : baisse)[Math.min(255, Math.round(Math.abs(d)))]!++;
  const queue = (h: Uint32Array) => { let n = 0; for (let i = 255; i >= 0; i--) { n += h[i]!; if (n > ecart.length * 0.005) return i; } return 0; };
  const signe = (queue(hausse) >= queue(baisse)) !== autreSens ? 1 : -1;
  const vers = new Uint8Array(L * H);
  for (let i = 0; i < vers.length; i++) vers[i] = Math.max(0, Math.min(255, Math.round(signe * ecart[i]!)));
  // Le cadre sombre de l'écran, le cadran ou l'aiguille sont de grandes taches : écartés, puis le seuil est repris sans eux
  // (sinon il sépare le cadre du reste et les chiffres d'un écran LCD disparaissent).
  const cadre = taches(vers, L, H, Math.max(8, seuilOtsu(vers)));
  const restants: number[] = [];
  for (let i = 0; i < vers.length; i += 3) if (!cadre[i]) restants.push(vers[i]!);
  const seuil = Math.max(8, seuilOtsu(restants));
  const encore = taches(vers, L, H, seuil, cadre);
  const px = new Uint8Array(L * H);
  for (let i = 0; i < px.length; i++) px[i] = vers[i]! > seuil && !cadre[i] && !encore[i] ? 0 : 255;
  return { largeur: L, hauteur: H, px };
}

/** Taches de pixels au-dessus du seuil (hors `exclus`) plus hautes qu'un quart ou plus larges qu'un tiers de l'image. */
function taches(v: Uint8Array, L: number, H: number, seuil: number, exclus?: Uint8Array): Uint8Array {
  const vu = new Int32Array(L * H).fill(-1);
  const grande = new Uint8Array(L * H);
  const pile = new Int32Array(L * H);
  const membres: number[] = [];
  for (let depart = 0; depart < v.length; depart++) {
    if (vu[depart] !== -1 || v[depart]! <= seuil || exclus?.[depart]) continue;
    let n = 0, x0 = L, x1 = 0, y0 = H, y1 = 0;
    membres.length = 0;
    pile[n++] = depart; vu[depart] = depart;
    while (n) {
      const i = pile[--n]!, x = i % L, y = (i - x) / L;
      membres.push(i);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < L - 1 ? i + 1 : -1, y > 0 ? i - L : -1, y < H - 1 ? i + L : -1]) {
        if (j >= 0 && vu[j] === -1 && v[j]! > seuil && !exclus?.[j]) { vu[j] = depart; pile[n++] = j; }
      }
    }
    if (y1 - y0 > H / 4 || x1 - x0 > L / 3) for (const i of membres) grande[i] = 1;
  }
  return grande;
}

/**
 * Nombres d'une relecture qui peuvent être la même valeur que `km` lue autrement : chiffres séparés recollés, décimale
 * retirée, zéros de tête ignorés, longueur voisine (un chiffre de plus ou de moins), au moins la moitié des chiffres en commun
 * à leur place (comptée depuis la droite). « 17 300 » (entretien) ne ressemble pas à 218 867 ; « 289845 » ressemble à 279045.
 */
function nombresProches(page: PageOcr, km: number): number[] {
  const ref = String(km);
  const proches: number[] = [];
  for (const ligne of page.texte.split('\n')) {
    for (const x of ligne.replace(/(\d)[.,]\d{1,2}(?!\d)/g, '$1').match(/\d{1,3}(?:[.,\u00a0\u202f]\d{3})+(?!\d)|\d+(?: \d+)*/g) ?? []) {
      const v = Number(x.replace(/\D/g, ''));
      const t = String(v);
      if (!Number.isFinite(v) || t.length < 3 || Math.abs(t.length - ref.length) > 2) continue;
      // Chiffres en commun à leur place, comptés depuis la droite ou depuis la gauche (un chiffre perdu d'un côté ou de l'autre).
      let droite = 0, gauche = 0;
      for (let i = 1; i <= Math.min(t.length, ref.length); i++) if (t[t.length - i] === ref[ref.length - i]) droite++;
      for (let i = 0; i < Math.min(t.length, ref.length); i++) if (t[i] === ref[i]) gauche++;
      // Ou bien l'une est un morceau de l'autre (« 2629 » dans « 826299 »), ou la relue n'a que des segments déjà dans la valeur
      // (« 2210 » pour « 22488 » : segments éteints en plus dans la valeur).
      const morceau = Math.min(t.length, ref.length) >= 4 && (ref.includes(t) || t.includes(ref));
      const sousSegments = (d: string, e: string) => [...d].every((c, i) => (SEGMENTS[+e[i]!]! & SEGMENTS[+c]!) === SEGMENTS[+c]!);
      const n = Math.min(t.length, ref.length);
      const traits = n >= 4 && (sousSegments(t.slice(0, n), ref.slice(0, n)) || sousSegments(t.slice(t.length - n), ref.slice(ref.length - n)));
      if (Math.max(droite, gauche) * 2 >= ref.length || morceau || traits) proches.push(v);
    }
  }
  return proches;
}

/** Nombres entiers d'une page relue (« 2 72 » recollé), sans décimales ni heure. */
function nombresSurPage(page: PageOcr): number[] {
  return (page.texte.replace(/\d{1,2}:\d{2}/g, ' ').replace(/(\d)[.,]\d(?!\d)/g, '$1').match(/\d+(?: \d+)*/g) ?? []).map((x) => Number(x.replace(/\D/g, ''))).filter(Number.isFinite);
}

/** Segments allumés de chaque chiffre sur un afficheur à sept segments (a à g). */
const SEGMENTS = [0b1111110, 0b0110000, 0b1101101, 0b1111001, 0b0110011, 0b1011011, 0b1011111, 0b1110000, 0b1111111, 0b1111011];
/** `lu` est-il `vrai` vu avec des segments éteints en plus (chiffres de tête fantômes compris) ? */
export function fantomeDe(lu: number, vrai: number, memeLongueur = false): boolean {
  const a = String(lu), b = String(vrai);
  if (a === b || a.length < b.length || (memeLongueur && a.length !== b.length)) return false;
  const tete = a.slice(0, a.length - b.length);
  if (!/^[18]*$/.test(tete)) return false;
  const queue = a.slice(a.length - b.length);
  return [...b].every((c, i) => (SEGMENTS[+queue[i]!]! & SEGMENTS[+c]!) === SEGMENTS[+c]!);
}

/**
 * Lecture d'un tableau de bord : pas de remise à plat (ce n'est pas une feuille), détection à 1 280 px. Mesuré : la détection
 * plus fine des documents (1 600) ne lit pas mieux les compteurs, coûte moitié plus de temps et coupe un total de sept segments
 * flou (« 300 » pour « 30011 »).
 */
const LECTURE_COMPTEUR = { sansAplanir: true, cote: 1280 } as const;

/**
 * Photo du compteur : lue telle quelle (contraste étiré), puis en négatif si rien de sûr n'en sort ; les deux lectures
 * sont mises en commun. Une photo floue n'est jamais lue avec assurance : la reprendre vaut mieux qu'un chiffre deviné.
 */
export async function lireCompteurImage(photo: ImageRgba, lirePage: LecteurDePage, options: { precedent?: number | null } = {}): Promise<LectureCompteur> {
  const g = reduire(versGris(photo), 1600).image;
  const qualite = qualitePhoto(nettete(g));
  const lues: PageOcr[] = [];
  let lecture: LectureCompteur | null = null;
  let analyse: ReturnType<typeof analyser> | null = null;
  for (const inverser of [false, true]) {
    lues.push(await lirePage(etirer(g, inverser), LECTURE_COMPTEUR));
    analyse = analyser(lues, options);
    lecture = analyse.lecture;
    if (lecture.km !== null && lecture.confiance >= 0.8) break;
  }
  let l = lecture!;
  let teteRelue = false;
  // Libellé collé aux chiffres (« oD73033 ») : les chiffres sont relus seuls, découpés depuis la dernière lettre du libellé.
  // Une valeur plus longue qui finit par la lue (« 173033 ») passe en tête des propositions.
  const m = analyse?.meilleur;
  if (m?.colle && m.boite && !l.raison && l.km === null) {
    const b = m.boite, largeur = b.x1 - b.x0, haut = b.y1 - b.y0;
    const x0 = Math.max(0, Math.round(b.x0 + largeur * b.debut - 1.5 * b.car)), x1 = Math.min(g.largeur, Math.round(b.x1 + haut * 0.3));
    const y0 = Math.max(0, Math.round(b.y0 - haut * 0.25)), y1 = Math.min(g.hauteur, Math.round(b.y1 + haut * 0.25));
    // Sur l'image telle quelle : étirée sur toute la photo, la découpe perd le « 1 » fin collé au libellé (mesuré).
    const decoupe = recadrer(g, x0, y0, x1, y1);
    const relu = (await lirePage(decoupe, LECTURE_COMPTEUR)).texte.replace(/[OoD](?=\d)/g, '0').match(/\d(?:[\d .\u202f]*\d)?/)?.[0]?.replace(/\D/g, '');
    const valeur = relu ? Number(relu) : NaN;
    // La relecture ne confirme jamais la valeur lue : mesuré, elle refait parfois la même erreur.
    if (Number.isFinite(valeur) && valeur > m.valeur && String(valeur).endsWith(String(m.valeur))) {
      l = { ...l, candidats: [valeur, ...l.candidats.filter((c) => c !== valeur)].slice(0, 3) };
      // Elle rend en revanche le chiffre de tête perdu contre le libellé (« oD173033 » pour « oD73033 ») : sur 60 relectures
      // forcées (16/11), elle n'a jamais ajouté de chiffre à une valeur juste (« oDo39043 », « 039043 » pour 39043).
      // Un seul chiffre de plus, cohérent avec le relevé précédent : la valeur est affirmée.
      const precedent = options.precedent ?? null;
      const coherent = precedent === null || (valeur >= precedent && valeur - precedent <= BOND_INVRAISEMBLABLE);
      if (String(valeur).length === String(m.valeur).length + 1 && coherent) {
        l = { ...l, km: valeur, confiance: Math.max(l.confiance, RELECTURE_TETE) };
        teteRelue = true;
      }
    }
  }
  // Une valeur sûre est relue en deux tons. Lue autrement (segments éteints pris pour des « 8 », chiffre perdu dans un
  // reflet), elle n'est plus que proposée, avec la relecture. Rien de relu : elle reste sûre, sauf si l'écran porte la marque
  // des segments éteints (trois « 8 » ou plus dans la valeur, jamais affirmée à partir de quatre ; quatre ailleurs) ou si son chiffre de tête vient de la relecture (un « 1 » fantôme).
  if (l.km !== null && qualite !== 'floue') {
    const relues = [await lirePage(deuxTons(g), LECTURE_COMPTEUR)];
    let autres = nombresProches(relues[0]!, l.km);
    // Rien d'approchant : le sens du texte a pu être mal choisi (reflet fort sur un LCD) ; l'autre sens est lu aussi.
    if (!autres.length) { relues.push(await lirePage(deuxTons(g, true), LECTURE_COMPTEUR)); autres = nombresProches(relues[1]!, l.km); }
    // Chiffre de tête rendu par la relecture découpée, que la relecture en deux tons avale encore (« 73033 » pour 173033) : elle
    // ne confirme pas, car un segment éteint devant un total plus court donne la même chose (« 135389 » pour 35389).
    const confirme = autres.includes(l.km);
    const autre = autres.find((v) => v !== l.km);
    const huit = (String(l.km).match(/8/g) ?? []).length;
    // Ailleurs sur l'écran, un nombre presque tout en « 8 » (« TRIP 8888 8808 », « 888.8 ») : les segments éteints se voient,
    // une valeur non relue peut en porter aussi.
    const fantomesAilleurs = lues.some((p) => (p.texte.match(/\d[\d.]{2,}/g) ?? []).some((x) => {
      const chiffres = x.replace(/\D/g, '');
      return x !== String(l.km) && chiffres.length >= 3 && (chiffres.match(/8/g) ?? []).length >= 0.75 * chiffres.length;
    }));
    const marque = huit >= 3 || teteRelue || fantomesAilleurs;
    // Quatre « 8 » ou plus : un afficheur de segments éteints, même relu pareil (de loin, les deux lectures les voient).
    if ((!confirme && (autre !== undefined || marque)) || huit >= 4) {
      // Les segments éteints n'ajoutent que des traits : la relecture qui en a moins passe devant.
      // Le chiffre de tête relu reste devant : mesuré, il est plus souvent juste qu'un « 1 » fantôme.
      const candidats = autre === undefined ? [l.km] : fantomeDe(l.km, autre) && !teteRelue ? [autre, l.km] : [l.km, autre];
      l = { ...l, km: null, confiance: Math.min(l.confiance, PROPOSE), candidats: [...new Set([...candidats, ...l.candidats])].slice(0, 3), raison: 'ambigu' };
    }
  }
  // Rien de sûr, mais la meilleure proposition porte la marque des segments éteints (deux « 8 » ou plus : « 888 » pour 272 sur
  // le petit total d'une voiture neuve) : relue en deux tons, la valeur aux segments en moins passe devant, toujours proposée.
  const tete = l.candidats[0];
  if (l.km === null && tete !== undefined && qualite !== 'floue' && (String(tete).match(/8/g) ?? []).length >= 2) {
    const t = String(tete);
    const relus = nombresSurPage(await lirePage(deuxTons(g), LECTURE_COMPTEUR))
      .filter((v) => v !== tete && String(v).length === t.length && fantomeDe(tete, v, true));
    if (relus.length) l = { ...l, candidats: [...new Set([relus[0]!, ...l.candidats])].slice(0, 3) };
  }
  // « 888 », « 88888 » : les segments éteints d'un afficheur lus en entier. Utiles à la relecture (qui retrouve le vrai total),
  // jamais montrés comme proposition.
  l = { ...l, candidats: l.candidats.filter((c) => !/^8{3,}$/.test(String(c))) };
  if (qualite === 'floue') return { ...l, km: null, confiance: Math.min(l.confiance, PROPOSE), raison: 'flou' };
  // Rien de lisible sur une photo à peine nette, ou des lignes vues mais presque toutes illisibles : c'est le flou, à reprendre.
  if (!l.candidats.length && l.raison !== 'journalier_seul' && (qualite === 'limite' || lues.every((p) => photoIllisible(p)))) return { ...l, raison: 'flou' };
  if (qualite === 'limite' && l.confiance >= SEUIL_COMPTEUR) return { ...l, km: null, confiance: PROPOSE };
  return l;
}
