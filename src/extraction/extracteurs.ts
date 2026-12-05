import type { MotOcr, TypeDocument, Valeur } from '../core/types.js';
import { AUTRE_DEVISE, EN_MILES, langueDe, traduire } from './langues.js';
import { extraireCsvEnergie, extraireLangageNaturel, mesuresConstatees } from './langage.js';
import { detecterVehicule, MARQUES } from './reperage.js';
import { faitsCoordonnees, nomEnTete } from './coordonnees.js';
import {
  chercher,
  chercherTout,
  contexte,
  lireDate,
  lireEntier,
  lireMontant,
  normaliserPlaque,
  preuveDe,
  vinValide,
  DATE_LONGUE,
  DATE_SOUPLE,
  MOTIF_PLAQUE,
  type FaitExtrait,
  type Trouvaille,
} from './outils.js';

/**
 * Extracteurs déterministes par type de document (pack France).
 * Règle d'or : chaque valeur pointe vers l'extrait exact qui la justifie.
 * Une valeur qu'on ne sait pas justifier n'est pas produite.
 */

const fait = (
  predicat: string,
  valeur: FaitExtrait['valeur'],
  t: Trouvaille,
  confiance: number,
  dateEffet: string | null = null,
  nature: FaitExtrait['nature'] = 'releve',
): FaitExtrait => ({ predicat, valeur, dateEffet, nature, confiance, preuve: preuveDe(t) });

/** Ligne étiquetée façon carte grise : « D.1 RENAULT ». */
const champ = (code: string) =>
  // En début de ligne ou au milieu (carte grise lue sur deux colonnes : « A. GH-482-KT B. 15/03/2017 ») ;
  // la valeur s'arrête au code suivant, même écrit sans point quand sa valeur le trahit (« E » et un numéro de série, « B » ou « I » et une date).
  new RegExp(`(?:^|\\n|[ \\t])${code.replace('.', '\\.')}[.:,]?[ \\t]+([^\\n]+?)(?=[ \\t]+(?:[A-Z]\\.\\d|[A-Z][.:])[ \\t]|[ \\t]+(?:E[ \\t]+[A-HJ-NPR-Z0-9]{17}\\b|[BI][ \\t]+\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4})|[ \\t]*(?:\\n|$))`);

/** Certificat provisoire, duplicata en PDF : le libellé du champ est écrit entre le code et la valeur (« D.1  Marque  TOYOTA »). */
const sansLibelle = (valeur: string) =>
  valeur.trim().replace(/^(?:marque|d[ée]nomination commerciale|type de carburant(?: ou source d.[ée]nergie)?|source d.[ée]nergie|[ée]nergie|nom,? pr[ée]noms?(?: ou raison sociale)?|raison sociale)\s*:?\s+/i, '').trim();

/**
 * Case de carte grise dont le code peut être mal lu sur une photo : « D.3 » lu « 0.3 » ou « O.3 », « P.3 » lu « P3 ».
 * `sur` : le code a été lu tel quel.
 */
function chercherCase(pages: string[], lettre: string, chiffre: string): { t: Trouvaille; sur: boolean } | null {
  const exact = chercher(pages, champ(`${lettre}.${chiffre}`));
  if (exact) return { t: exact, sur: true };
  const variantes = lettre === 'D' ? '([D0O])' : `(${lettre})`;
  const t = chercher(pages, new RegExp(`(?:^|\\n|[ \\t])${variantes}(?:\\.?${chiffre}[.:,]?[ \\t]+|\\.?${chiffre}(?=[A-Z]{2}))([^\\n]+?)(?=[ \\t]+(?:[A-Z0-9]\\.\\d|[A-Z][.:])[ \\t]|[ \\t]*(?:\\n|$))`));
  // Code collé à sa valeur (« P.3ES ») ou sans son point (« P3 ») : reste sûr ; une lettre lue chiffre (« 0.3 ») ne l'est pas.
  return t ? { t: { ...t, groupes: t.groupes.slice(1) }, sur: t.groupes[0] === lettre } : null;
}

/** Libellés imprimés entre le code et la valeur, même mal lus : la valeur d'une carte grise est toujours en capitales. */
const LIBELLE_CASE = /[a-zà-ÿ]{3}/;

/**
 * Valeur d'une case de carte grise : le premier morceau en capitales, sans libellé (« Dénomination commerciale  ASTRA ») ni
 * code voisin (« SKODA D.2NJAAEX », « BMW  02 1K51 »). Rien quand il ne reste que le libellé (valeur lue sur une autre ligne).
 */
function valeurCase(brute: string): string | null {
  const morceau = brute.trim().split(/\s{2,}/).find((m) => !LIBELLE_CASE.test(m));
  const valeur = morceau?.replace(/\s+[A-Z0-9][.,]\d.*$/, '').trim();
  return valeur && /[A-Z0-9]/.test(valeur) ? valeur : null;
}

/**
 * Modèles en plusieurs mots dont la photo a mangé l'espace (« MODELY », « CLASSEC », « SERIE1 ») : l'espace est remis,
 * seulement pour des noms connus, découpés au même endroit que sur la carte.
 */
const MODELES_COLLES: RegExp[] = [
  /^(MODEL)([3SXY])$/, /^(CLASSE)([A-Z]{1,3})$/, /^(SERIE)(\d)$/, /^(DS)(\d)(CROSSBACK)?$/, /^(C\d)(PICASSO|AIRCROSS|CACTUS|SPACETOURER)$/,
  /^(GRAND)(SCENIC|C4|C-MAX|CHEROKEE)$/, /^(RANGE)(ROVER)(EVOQUE|SPORT|VELAR)?$/, /^(YARIS|AURIS|COROLLA|JAZZ)(HYBRID|CROSS)$/,
  /^(\d{3,4})(SW|GT|CC|GTI)$/, /^(SCENIC|MEGANE|CLIO)(IV|V|III|II|ESTATE|E-TECH)$/, /^(MEGANE)(SCENIC)$/, /^(ID\.?\d)(GTX)?$/,
];
function espacesDuModele(modele: string): string {
  if (/\s/.test(modele)) return modele;
  for (const re of MODELES_COLLES) {
    const m = modele.match(re);
    if (m) return m.slice(1).filter(Boolean).join(' ');
  }
  return modele;
}

/** Codes de la case P.3 (source d'énergie) : seul un code connu est repris, jamais un morceau de ligne. */
const CODES_ENERGIE = new Set(['ES', 'GO', 'EL', 'EE', 'EH', 'EG', 'EM', 'EN', 'ET', 'FE', 'FG', 'FH', 'FL', 'FN', 'GA', 'GE', 'GF', 'GG', 'GH', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GZ', 'H2', 'HE', 'HH', 'NE', 'NH', 'PE', 'PH']);
const ENERGIE_EN_MOTS: [RegExp, string][] = [[/^ESSENCE$/, 'ES'], [/^(?:GAZOLE|GASOIL|DIESEL)$/, 'GO'], [/^[EÉ]LECTRI(?:QUE|C)$/, 'EL'], [/^GPL$/, 'GP'], [/^SUPER[EÉ]THANOL$/, 'FE']];
function codeEnergie(brute: string): string | null {
  const valeur = valeurCase(brute);
  const premier = valeur?.split(/\s+/)[0]?.toUpperCase();
  if (!premier) return null;
  if (CODES_ENERGIE.has(premier)) return premier;
  return ENERGIE_EN_MOTS.find(([re]) => re.test(premier))?.[1] ?? null;
}

/** Même longueur et un seul signe différent, ou un seul signe en plus ou en moins. */
function unSigneDifferent(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const finA = a.slice(i + (a.length >= b.length ? 1 : 0)), finB = b.slice(i + (b.length >= a.length ? 1 : 0));
  return finA === finB;
}

const sansAccents = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[-\s]+/g, ' ');

/** Toutes les dates du document, dans l'ordre. */
function toutesDates(pages: string[]): { date: string; t: Trouvaille }[] {
  return chercherTout(pages, /(?<!\d)(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})(?!\d)/).flatMap((t) => {
    const date = lireDate(t.groupes[0]);
    return date ? [{ date, t }] : [];
  });
}

/** Plaque et VIN de n'importe quel document : repérage tolérant aux erreurs de lecture optique (voir reperage.ts). */
function identifiants(pages: string[], dateDoc: string | null): FaitExtrait[] {
  const faits = detecterVehicule(pages, dateDoc);
  if (faits.some((f) => f.predicat === 'vehicule.plaque')) return faits;
  // Ancienne plaque (FNI, « 4512 RT 29 », voitures de collection) : seulement après le libellé « Immatriculation » (« Imatriculation »
  // sur une photo de basse définition), sur sa
  // ligne ou dans la case de tête du dessous. Ailleurs, chiffres-lettres-chiffres peuvent être n'importe quoi.
  const FNI = String.raw`(\d{1,4}[ -]?[A-Z]{1,3}[ -]?(?:\d{2}|2A|2B|97[1-6]))`;
  const t = chercher(pages, new RegExp(String.raw`imm?at\w*\.?(?:[ \t]+et[ \t]+pays)?[ \t]*[:.]?[ \t]*${FNI}(?=\s{2}|\s*$|\s*\n)`, 'i'))
    ?? chercher(pages, new RegExp(String.raw`(?:^|\n)[ \t]*imm?at\w*\.?(?:[ \t]+et[ \t]+pays)?(?:[ \t]{2,}[^\n]*)?\n[ \t]*${FNI}(?=[ \t]{2}|[ \t]*\n|[ \t]*$)`, 'i'));
  const plaque = t?.groupes[0] ? plaqueFni(t.groupes[0]) : null;
  if (t && plaque) faits.push(fait('vehicule.plaque', { type: 'texte', texte: plaque }, t, 0.85, dateDoc));
  return faits;
}

const NOMBRE_KM = String.raw`\d{1,3}(?:[   .]\d{3})+|\d{1,7}`;
const ETIQUETTE_KM = String.raw`(?:kilom[eé]{1,2}trage|\bkms?\b|\bcompteur\b)(?:[ \t]+(?:relev[ée]|lu\b|inscrit|(?:au|du)[ \t]+comp[a-zé]{2,6}|au|du|compteur|v[ée]hicule))*`;
/** Un procès-verbal qui rappelle la visite d'avant (colonne « Contrôle précédent ») : deux dates, deux kilométrages. */
const PRECEDENT = /(?:contr[ôo]le|visite)\s+pr[ée]c[ée]dente?|pr[ée]c[ée]dente?\s+(?:contr[ôo]le|visite)|dernier\s+contr[ôo]le/i;
/** Lignes qui citent un kilométrage à venir ou une règle, pas le compteur du jour. */
const KM_A_VENIR = /prochain|pr[ée]voir|garanti|tous les|[ée]ch[ée]ance|\bou\b/i;

/** « 208 500 km ou 06/10/2027 » : un kilométrage suivi d'une date, c'est une échéance, même quand son libellé est illisible. */
const KM_OU_DATE = /\d\s*kms?\s*\S{0,3}\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/i;

/**
 * Kilométrage au compteur. Deux présentations : « Km : 84 512 km » sur une ligne, ou un tableau dont une case
 * d'en-tête dit « Kilométrage » et la valeur se trouve sur la ligne du dessous, parmi la plaque et les dates.
 */
function kilometrage(pages: string[], dateDoc: string | null): FaitExtrait[] {
  const releve = (t: Trouvaille, confiance: number): FaitExtrait[] => {
    const km = lireEntier(t.groupes[0]);
    // Moins de 1 000 km sur une facture ou un contrôle : presque toujours un nombre coupé à la lecture (« 243  918 km »,
    // « C 204 km » pour « 98204 km »). Proposé, à confirmer.
    return km === null || km > 2_000_000 || km < 10 ? [] : [fait('odometre.releve', { type: 'nombre', nombre: km, unite: 'km' }, t, km < 1000 ? Math.min(confiance, CONFIANCE_REPAREE) : confiance, dateDoc)];
  };
  // « Kilométrage ......... 87.412 » : des points de conduite entre le libellé et la valeur.
  for (const t of chercherTout(pages, new RegExp(`${ETIQUETTE_KM}[ \\t]*(?:[:;]|[.…][ \\t.…]*)?[ \\t]*(${NOMBRE_KM})(?:,0{1,2})?(?![\\d/,'’-]|[ \u00a0\u202f.]\\d{3})[ \\t]*(?:kms?)?`, 'i'))) {
    // Le mot qui annonce un kilométrage à venir est dans la même case que lui : « Kilométrage : 91 200 km   Prochaine
    // vidange à 106 200 km » porte les deux, séparés par un grand blanc.
    const { ligne, avant } = contexte(pages, t);
    const caseDuNombre = (avant.split(/\s{2,}|\t|\|/).at(-1) ?? '') + ligne.slice(avant.length).split(/\s{2,}|\t|\|/)[0];
    if (KM_A_VENIR.test(caseDuNombre)) continue;
    // « Kilométrage  164 210  187 044 » : une autre case de la ligne porte un second compteur (colonne « contrôle
    // précédent »). Le relevé du jour est le plus grand ; l'ordre des colonnes n'est pas sûr, il est seulement proposé.
    const debutLigne = t.debut - avant.length;
    const brut = ligne.slice(avant.length, avant.length + t.fin - t.debut);
    const finNombre = avant.length + brut.lastIndexOf(t.groupes[0] ?? '') + (t.groupes[0] ?? '').length;
    const reste = ligne.slice(finNombre).replace(/^[ \t]*kms?\b/i, (x) => ' '.repeat(x.length));
    // Seule une case séparée par un grand blanc compte : « 9 1 200 km » est un nombre coupé, pas deux compteurs.
    // Les cases suivent le nombre sans libellé entre elles : « Kilométrage  84 500   Prochain entretien  99 500 » ou
    // « Réf  20260 » plus loin sur la ligne sont autre chose qu'un second compteur.
    const caseSuivante = new RegExp(`(?:\\s{2,}|\\t|\\|)[ \\t]*(${NOMBRE_KM})(?:[ \\t]*kms?)?[ \\t]*(?=\\s{2,}|\\t|\\||$)`, 'iy');
    const suivantes: RegExpExecArray[] = [];
    for (let m = caseSuivante.exec(reste); m; m = caseSuivante.exec(reste)) suivantes.push(m);
    const autres = suivantes
      .map((m) => ({ km: lireEntier(m[1]) ?? 0, debut: debutLigne + finNombre + (m.index ?? 0), fin: debutLigne + finNombre + (m.index ?? 0) + m[0].length }))
      .filter((x) => x.km >= 1000);
    if (autres.length) {
      const plus = autres.reduce((a, b) => (b.km > a.km ? b : a));
      const choisi = plus.km > (lireEntier(t.groupes[0]) ?? 0) ? { ...t, extrait: ligne.trim(), debut: plus.debut, fin: plus.fin, groupes: [String(plus.km)] } : t;
      return releve(choisi, CONFIANCE_REPAREE);
    }
    const f = releve(t, 0.92);
    if (f.length) return f;
  }
  // « 91,200 km », « 91'200 km » : un séparateur de milliers inhabituel, ou un point mal lu. Proposé, à confirmer.
  for (const t of chercherTout(pages, new RegExp(`${ETIQUETTE_KM}[ \\t]*[:;.]?[ \\t]*(\\d{1,3}[,'’]\\d{3})(?![\\d/,'’-])[ \\t]*(?:kms?)?`, 'i'))) {
    if (KM_A_VENIR.test(contexte(pages, t).ligne)) continue;
    const f = releve({ ...t, groupes: [t.groupes[0]!.replace(/[,'’]/, '')] }, CONFIANCE_REPAREE);
    if (f.length) return f;
  }
  // Tableau : l'en-tête au-dessus, la valeur dessous. On retire plaque et dates de la ligne de valeurs ; il reste le compteur.
  for (const texte of pages) {
    const lignes = texte.split('\n');
    let position = 0;
    for (let i = 0; i < lignes.length; position += lignes[i]!.length + 1, i++) {
      const ligne = lignes[i]!;
      // « Ripage essieu avant : 2 m/km » : une unité de mesure, pas l'en-tête de la case du compteur.
      if (/\d{3}/.test(ligne) || !new RegExp(`(?<![/\\d]\\s?)${ETIQUETTE_KM}`, 'i').test(ligne) || KM_A_VENIR.test(ligne)) continue;
      let debut = position + ligne.length + 1;
      for (let j = i + 1; j < Math.min(lignes.length, i + 4); debut += lignes[j]!.length + 1, j++) {
        const valeurs = lignes[j]!;
        if (!/\d{3}/.test(valeurs)) continue;
        // Les caractères retirés sont remplacés par des espaces, pour garder la position de la preuve.
        const nettoyee = valeurs.replace(new RegExp(`${DATE_SOUPLE}|${MOTIF_PLAQUE.source}`, 'gi'), (x) => ' '.repeat(x.length));
        const avecUnite = nettoyee.match(new RegExp(`(?<![\\d,./])(${NOMBRE_KM})[ \\t]*kms?\\b`, 'i'));
        // Un nombre accroché à un tiret ou à un « n° » (« Facture n° 25-004127 ») est un numéro de pièce, pas un compteur.
        const nus = [...nettoyee.matchAll(new RegExp(`(?<![\\d,./A-Za-z-])(?<!n[°o]\\s?)(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+|\\d{4,7})(?![\\d,.A-Za-z-])`, 'gi'))];
        const m = avecUnite ?? (nus.length === 1 ? nus[0]! : null);
        if (!m?.[1]) break;
        const d = debut + (m.index ?? 0);
        // Un numéro d'identification amputé sur la même ligne (16 caractères au lieu de 17) : la ligne a perdu des caractères,
        // le compteur aussi peut-être (« 2 870 » pour « 23 870 »). Proposé, à confirmer.
        const amputee = /(?<![A-Z0-9])(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{14,16}(?![A-Z0-9])/.test(valeurs);
        const f = releve({ page: pages.indexOf(texte) + 1, extrait: `${ligne.trim()} / ${valeurs.trim()}`, debut: d, fin: d + m[0].length, groupes: [m[1]] }, amputee ? CONFIANCE_REPAREE : 0.85);
        if (f.length) return f;
        break;
      }
    }
  }
  // Libellé illisible : un nombre suivi de « km », s'il est le seul du document, est proposé comme relevé (à confirmer).
  const nus = chercherTout(pages, new RegExp(`(?<![\\d,.A-Za-z])(?<!\\d[ \\u00a0\\u202f])(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+|\\d{4,7})[ \\t]*kms?\\b`, 'i')).filter((t) => !KM_A_VENIR.test(contexte(pages, t).ligne) && !/(?:^|[^a-zà-ÿ0-9-])[àa]\s*$/i.test(contexte(pages, t).avant) && !KM_OU_DATE.test(contexte(pages, t).ligne));
  if (nus.length && new Set(nus.map((t) => lireEntier(t.groupes[0]))).size === 1) return releve(nus[0]!, 0.8);
  // « 20315o km » écrit à la main : un seul chiffre lu comme une lettre, au milieu de quatre vrais chiffres au moins. Proposé, à confirmer.
  if (!nus.length) {
    const lus = chercherTout(pages, /(?<![\dA-Za-zÀ-ÿ,.])((?=(?:[OoIl]*\d){4})[\dOoIl]{5,7})[ \t]*kms?\b/i).filter((t) => (t.groupes[0]!.match(/[OoIl]/g) ?? []).length === 1 && !KM_A_VENIR.test(contexte(pages, t).ligne) && !/(?:^|[^a-zà-ÿ0-9-])[àa]\s*$/i.test(contexte(pages, t).avant));
    const valeurs = new Set(lus.map((t) => enChiffres(t.groupes[0]!)));
    if (lus.length && valeurs.size === 1) return releve({ ...lus[0]!, groupes: [enChiffres(lus[0]!.groupes[0]!)] }, CONFIANCE_REPAREE);
  }
  return [];
}

/** Ancienne plaque FNI du champ A : « 3456 RS 29 », « 123 ABC 75 », « 45 AB 2A ». */
function plaqueFni(brut: string): string | null {
  const m = brut.toUpperCase().trim().match(/^(\d{1,4})[ -]?([A-Z]{1,3})[ -]?(\d{2}|2A|2B|97[1-6])\b/);
  if (!m || m[1]!.length + m[2]!.length < 3) return null;
  const dep = Number(m[3]);
  if (!Number.isNaN(dep) && (dep < 1 || dep > 95 || dep === 20)) return null;
  return `${m[1]} ${m[2]} ${m[3]}`;
}

/** Règlements modificatifs du règlement 715/2007 propres à la norme Euro 6 ; les autres (692/2008, 566/2011…) valent Euro 5, par prudence. */
const EURO6_715 = /(?:459\/2012|630\/2012|136\/2014|2015\/45|2016\/427|2016\/646|2017\/1151|2017\/1221|2017\/1347|2018\/1832|2020\/49)/;

/**
 * Norme Euro du champ V.9 : écrite en clair (« EURO 5 »), ou déduite de la directive citée.
 * 98/69 et ses modifications (1999/102, 2001/1, 2001/100, 2002/80, 2003/76, 2006/96) : lettre A = Euro 3, B = Euro 4.
 * 715/2007 : Euro 5, ou Euro 6 selon le règlement modificatif. Pour un deux-roues, seul 168/2013 (Euro 4 au moins) est reconnu.
 * Toute autre mention : on s'abstient.
 */
export function normeEuroV9(brut: string, deuxRoues = false): { norme: number; confiance: number } | null {
  const t = brut.toUpperCase().replace(/\s+/g, '');
  const clair = t.match(/EURO([1-6])/);
  if (clair) return { norme: Number(clair[1]), confiance: 0.9 };
  if (deuxRoues) return /168\/2013/.test(t) ? { norme: 4, confiance: 0.86 } : null;
  if (/715\/2007/.test(t)) return { norme: EURO6_715.test(t) ? 6 : 5, confiance: 0.86 };
  const directive = t.match(/(?:98\/69|1999\/102|2001\/0?1|2001\/100|2002\/80|2003\/76|2006\/96)(?:\/CE)?(?:\*?[A-Z]*?)?([AB])(?![A-Z0-9])/);
  if (directive) return { norme: directive[1] === 'B' ? 4 : 3, confiance: 0.86 };
  return null;
}

/** Ce qui précède une date sur sa ligne quand elle est l'échéance X.1 du contrôle technique. */
const SUR_LA_LIGNE_X1 = /\bX\.?\s?1\b|visite\s+avant/i;

function extraireCarteGrise(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  let b = chercher(pages, champ('B'));
  let dateB = lireDate(b?.groupes[0]);
  const i = chercher(pages, champ('I'));
  let confianceB = 0.95;
  if (!dateB) {
    // « B » lu « 8 » et collé à sa date sur une photo : « 8.25/10/2021 ».
    const huit = chercher(pages, new RegExp(`(?:^|[ \\t]{2,}|\\n)8[ \\t]?[.,:][ \\t]?(${DATE_LONGUE})(?![\\d/])`));
    const dateHuit = lireDate(huit?.groupes[0]), dateI = lireDate(i?.groupes[0]);
    // Une première immatriculation postérieure à la date du certificat (champ I) est impossible : ce « 8. » est autre chose.
    if (huit && dateHuit && (!dateI || dateHuit <= dateI)) { b = huit; dateB = dateHuit; confianceB = 0.85; }
  }
  if (!dateB) {
    // Code « B. » illisible : la première immatriculation est la plus ancienne date de la carte grise, sauf si c'est celle
    // du champ I (date du certificat) : la date du champ B n'a alors pas été lue, et rien n'est affirmé.
    // Une seule date lisible sur toute la carte : rien ne dit si c'est la première immatriculation ou la date du certificat
    // (« 1.01/08/2025 », champ I lu « 1 » sur une photo floue) : on s'abstient plutôt que d'affirmer une date fausse.
    // La date de la ligne X.1 (« visite avant le … ») n'est ni B ni I : elle ne compte pas.
    const dates = toutesDates(pages).filter(({ t }) => !SUR_LA_LIGNE_X1.test(contexte(pages, t).avant)).sort((x, y) => x.date.localeCompare(y.date));
    const plusAncienne = dates[0];
    // Sans le code I lu non plus, la plus ancienne date peut être celle du certificat (B effacé par un reflet) : proposée.
    if (plusAncienne && new Set(dates.map((x) => x.date)).size > 1 && plusAncienne.date !== lireDate(i?.groupes[0])) { b = plusAncienne.t; dateB = plusAncienne.date; if (!i) confianceB = CONFIANCE_REPAREE; }
    // Une seule date, lue à deux endroits : B et I sont le même jour (voiture neuve, jamais revendue). Proposée.
    else if (plusAncienne && new Set(dates.map((x) => x.date)).size === 1 && dates.length >= 2) { b = plusAncienne.t; dateB = plusAncienne.date; confianceB = CONFIANCE_REPAREE; }
  }
  if (!dateB) {
    // « 8  21/06/2016 » en tête de ligne : « B » lu « 8 », sans ponctuation. Proposée, à confirmer.
    const seul = chercher(pages, new RegExp(`(?:^|\\n)[ \\t]*8[ \\t]+(${DATE_LONGUE})(?![\\d/])`));
    const dateSeul = lireDate(seul?.groupes[0]), dateI = lireDate(i?.groupes[0]);
    if (seul && dateSeul && (!dateI || dateSeul <= dateI)) { b = seul; dateB = dateSeul; confianceB = CONFIANCE_REPAREE; }
  }
  if (!dateB) {
    // « 8.1605/2016 » : « B » lu « 8 » et première barre de la date perdue. Date reconstituée, proposée à confirmer.
    const colle = chercher(pages, /(?:^|[ \t]{2,}|\n)[B8][ \t]?[.,:][ \t]?(\d{2})(\d{2})\/((?:19|20)\d{2})(?![\d/])/);
    const dateColle = colle ? lireDate(`${colle.groupes[0]}/${colle.groupes[1]}/${colle.groupes[2]}`) : null, dateI = lireDate(i?.groupes[0]);
    if (colle && dateColle && (!dateI || dateColle <= dateI)) { b = colle; dateB = dateColle; confianceB = CONFIANCE_REPAREE; }
  }
  if (!dateB) {
    // « DJ-905-MK  3009/2014  06/01/2026 », « Date de 1re immatriculation  1705/2004 » : code B perdu avec la première
    // barre de la date (photo du soir). Une seule date ainsi collée sur la carte, antérieure au certificat : proposée.
    const colles = chercherTout(pages, /(?<![\d/.,A-Za-z])(\d{2})(\d{2})\/((?:19|20)\d{2})(?![\d/])/).filter((t) => !SUR_LA_LIGNE_X1.test(contexte(pages, t).avant));
    const dates = colles.map((t) => lireDate(`${t.groupes[0]}/${t.groupes[1]}/${t.groupes[2]}`));
    const dateI = lireDate(i?.groupes[0]);
    if (colles.length === 1 && dates[0] && (!dateI || dates[0] < dateI)) { b = colles[0]!; dateB = dates[0]; confianceB = CONFIANCE_REPAREE; }
  }
  const dateDoc = lireDate(i?.groupes[0]) ?? dateB;
  // Plaque SIV (AB-123-CD) ou ancienne plaque FNI (3456 RS 29), toujours dans le champ A. Une carte barrée
  // (« Vendu le 12/10/2026 à 14H30 ») porte un autre « A » : la plaque au format actuel l'emporte sur toute autre lecture.
  const candidatsA = chercherTout(pages, champ('A'));
  const a = candidatsA.find((t) => normaliserPlaque(t.groupes[0] ?? '')) ?? candidatsA.find((t) => !/^\d{1,2}\s?h\s?\d{2}$/i.test((t.groupes[0] ?? '').trim()) && plaqueFni(t.groupes[0] ?? '')) ?? null;
  const plaque = a?.groupes[0] ? normaliserPlaque(a.groupes[0]) ?? plaqueFni(a.groupes[0]) : null;
  if (a && plaque) faits.push(fait('vehicule.plaque', { type: 'texte', texte: plaque }, a, 0.98, dateDoc));
  // Code A collé à la plaque sur une photo (« AFW-294-VC ») : trois lettres avant le tiret ne sont jamais une plaque.
  const colleeA = plaque ? null : chercher(pages, /(?:^|\n|[ \t])A([A-HJ-NP-TV-Z]{2}-\d{3}-[A-HJ-NP-TV-Z]{2})(?![\w-])/);
  const plaqueCollee = colleeA ? normaliserPlaque(colleeA.groupes[0]!) : null;
  if (colleeA && plaqueCollee) faits.push(fait('vehicule.plaque', { type: 'texte', texte: plaqueCollee }, colleeA, 0.9, dateDoc));
  const e = chercher(pages, champ('E'));
  const vin = e?.groupes[0]?.trim().toUpperCase();
  if (e && vin && vinValide(vin)) faits.push(fait('vehicule.vin', { type: 'texte', texte: vin }, e, 0.98, dateDoc));
  // Code E collé au numéro de série (« EWDD2040021A123456 ») : dix-huit signes ne sont jamais un VIN.
  const colleeE = faits.some((f) => f.predicat === 'vehicule.vin') ? null : chercher(pages, /(?:^|\n|[ \t])E([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/);
  if (colleeE && vinValide(colleeE.groupes[0]!)) faits.push(fait('vehicule.vin', { type: 'texte', texte: colleeE.groupes[0]! }, colleeE, 0.9, dateDoc));
  // Champs A et E mal lus sur une photo (« Es VF1… », « A, GH-482-KT ») : repérage tolérant en secours.
  for (const f of detecterVehicule(pages, dateDoc)) if (!faits.some((x) => x.predicat === f.predicat)) faits.push(f);
  if (b && dateB) faits.push(fait('vehicule.date_premiere_immatriculation', { type: 'date', date: dateB }, b, confianceB, dateB));
  // Marque, modèle et énergie s'affichent sur « C'est bien votre voiture ? » : la valeur seule, sans le libellé ni le code
  // voisin qu'une photo y colle (« LAND ROVER  0.2 LVA1H7 »). Code mal lu (« 0.3 », « P3 ») : la valeur est seulement proposée.
  const d1 = chercherCase(pages, 'D', '1');
  let marqueSure = false;
  const marqueLue = d1 && valeurCase(d1.t.groupes[0]!);
  if (d1 && marqueLue) {
    const lue = sansAccents(marqueLue);
    const exacte = MARQUES.find((x) => lue === sansAccents(x));
    // Une lettre mal lue dans une marque connue d'au moins cinq lettres (« TOYO1A », « MERCEDES-BENZ1 ») : la marque est proposée.
    const proche = exacte ? null : MARQUES.find((x) => x.length >= 5 && unSigneDifferent(lue.split(' ').slice(0, sansAccents(x).split(' ').length).join(' '), sansAccents(x)));
    // Une marque connue suivie d'autre chose (« SKODA r ») : seulement la marque, proposée, puisque la suite n'a pas été comprise.
    const debut = exacte || proche ? null : MARQUES.find((x) => lue.startsWith(`${sansAccents(x)} `));
    marqueSure = !!exacte && d1.sur;
    faits.push(fait('vehicule.marque', { type: 'texte', texte: exacte ?? proche ?? debut ?? marqueLue }, d1.t, marqueSure ? 0.9 : CONFIANCE_REPAREE, dateDoc));
  }
  const d3 = chercherCase(pages, 'D', '3');
  const modele = d3 && valeurCase(d3.t.groupes[0]!);
  // Aucun dictionnaire des modèles : le modèle n'est affirmé que si la marque de la même carte a été lue sans faute.
  if (d3 && modele) faits.push(fait('vehicule.modele', { type: 'texte', texte: espacesDuModele(modele) }, d3.t, d3.sur && marqueSure ? 0.9 : CONFIANCE_REPAREE, dateDoc));
  const p3 = chercherCase(pages, 'P', '3');
  const energie = p3 && codeEnergie(p3.t.groupes[0]!);
  if (p3 && energie) faits.push(fait('vehicule.energie', { type: 'texte', texte: energie }, p3.t, p3.sur ? 0.9 : CONFIANCE_REPAREE, dateDoc));
  // Catégorie européenne (J) et genre national (J.1) : un deux-roues ou un utilitaire n'a pas les règles d'une voiture.
  const j = chercher(pages, champ('J'));
  const categorie = j?.groupes[0]?.trim().split(/\s+/)[0]?.toUpperCase();
  if (j && categorie && /^[MNLOT]\d[A-Z]?(?:-[A-Z0-9]+)?$/.test(categorie)) faits.push(fait('vehicule.categorie', { type: 'texte', texte: categorie }, j, 0.9, dateDoc));
  const j1 = chercher(pages, champ('J.1'));
  const genre = j1?.groupes[0]?.trim().split(/\s+/)[0]?.toUpperCase();
  if (j1 && genre && /^[A-Z][A-Z0-9.-]{1,9}$/.test(genre)) faits.push(fait('vehicule.genre', { type: 'texte', texte: genre }, j1, 0.9, dateDoc));
  // Mention « véhicule de collection » (champ Z ou texte libre) : contrôle tous les 5 ans, ou dispense avant 1960.
  const coll = chercher(pages, /(?:^|\n)[^\n]*\bv[ée]hicule\s+de\s+collection\b[^\n]*/i);
  if (coll) faits.push(fait('vehicule.collection', { type: 'texte', texte: 'oui' }, coll, 0.88, dateDoc));
  const v9 = chercher(pages, champ('V.9'));
  const euro = v9?.groupes[0] ? normeEuroV9(v9.groupes[0], /^L/.test(categorie ?? '')) : null;
  if (v9 && euro) faits.push(fait('vehicule.norme_euro', { type: 'nombre', nombre: euro.norme, unite: 'euro' }, v9, euro.confiance, dateDoc));
  const c1 = chercher(pages, champ('C.1'));
  if (c1?.groupes[0]) faits.push(fait('titulaire.nom', { type: 'texte', texte: sansLibelle(c1.groupes[0]) }, c1, 0.9, dateDoc));
  return faits;
}

/** Dimension d'un pneu : « 205/55 R16 », « 195/65R15 », « 225/45 ZR17 ». */
const DIMENSION_PNEU = /\b[1-3]\d5\/[2-8][05]\s?Z?R\s?[12]\d\b/i;
/** Abréviations courantes des factures de centres auto, développées dans le libellé, et « l » lu « i » (« Piaquettes »). */
const ABREVIATIONS: [RegExp, string][] = [[/\bplaq\b\.?/i, 'Plaquettes'], [/\bp[i1|]aquettes?\b/i, 'Plaquettes'], [/\bdisq\b\.?/i, 'Disques'], [/\bvid\b\.?/i, 'Vidange'], [/\bfilt\b\.?/i, 'Filtre']];

const MOTS_OPERATIONS =
  /\bplaq\b|\bdisq\b|\b[1-3]\d5\/[2-8][05]\s?Z?R\s?[12]\d\b|vidange|\bvid\.\s|huile\b[^\n]{0,40}?\b\d{1,2}\s?w[\s-]?\d{2}|forfait entretien|entretien\s+p[ée]riodique|filtre|p[li1|]aquette|disque|pneu|courroie|distribution|batterie|amortisseur|essuie|l\w{0,2}quide de frein|purge|refroidissement|antigel|g[ée]om[ée]trie|parall[ée]lisme|embrayage|bougie|climatisation|r[ée]vision|rotule|silentbloc|[ée]chappement/i;

/** Lignes d'en-tête ou de pied qui citent un mot d'atelier sans être une opération (raison sociale, adresse, mentions). */
const PAS_UNE_OPERATION = /^(garage|atelier|centre auto|carrosserie)\b|siret|\bt[ée]l\b|\brue\b|www\.|@|conditions|(?<!\b(?:sous|en) )garantie|r[èe]glement/i;
/** Ce qui est constaté sans être fait : « à remplacer prochainement », « plaquettes AV à 40 %, à surveiller ». */
const BIENTOT = '[àa] (?:surve[a-z]{1,3}er|(?:r[ea][nm]pla[cç]er|pr[ée]voir|changer|contr[ôo]ler)(?: (?:prochainement|rapidement|bient[ôo]t|sous peu|avant\\b|d.ici\\b|dans (?:les |un |\\d)|sous \\d|au plus (?:vite|t[ôo]t)|au prochain|lors d|d[èe]s que|en urgence|d.urgence|urgent)|(?=\\s*[.!]?\\s*(?:\\n|$))))';
const A_VENIR = new RegExp(`^\\W*(?:prochaine?s?|recommandation|[àa] pr[ée]voir|conseil|pr[ée]conisation|observations?|remarques?)\\b|(?:^|[\\s,;:(])${BIENTOT}`, 'i');

const USURE_RELEVEE = /\b(?:pneus?|plaquettes?|disques?)\b[^\n]*\d\s*mm\b/i;
/**
 * « Remplacement plaquettes AV refusé par le client », « Vidange non effectuée », « Montage pneus : reporté », « Acompte sur
 * commande de 4 pneus », « Aucune vidange : moteur électrique », « Contrôle niveaux et pression des pneus » : écrit sur la
 * facture, mais rien n'a été remplacé.
 */
// « CONTROLE DISQUES AV  0,00 » : un contrôle offert, pas un remplacement (il ne doit pas remettre l'échéance des disques à zéro).
// Une pièce nommée après (« Contrôle freins, plaquettes AV  65,00 ») : c'est un remplacement, il reste compté. Mais un contrôle
// conclu « bon état », « conforme », « OK », « RAS » (« Contrôle des plaquettes et des disques : bon état ») n'a rien remplacé.
// La conclusion doit fermer la ligne (au plus un prix nul derrière) : « Contrôle freins OK, plaquettes AV  65,00 » ou
// « Contrôle niveaux et vidange : OK  89,00 » restent comptés, comme toute ligne qui cite une vidange, une huile ou un filtre.
const NON_FAIT = /\baucune?\s+(?:vidange|remplacement|changement|intervention)|\bpas\s+de\s+(?:vidange|remplacement|changement)|^(?![^\n]*(?:remplac|chang|mont|vidange|huile|filtre|plaquette|disque|courroie|batterie|balai|liquide|bougie|pneus?\s+neufs?|\d\s+pneus))\W*(?:contr[ôo]le|v[ée]rif\w*)\b[^\n]{0,30}\b(?:pression|niveaux?)\b|^\W*(?:contr[ôo]le|v[ée]rif\w*)\s+(?:(?:de\s+l.|des?\s+|du\s+)?(?:usure|[ée]paisseur|[ée]tat)\s+)?(?:des?\s+|du\s+)?(?:disques?|plaquettes?|pneus?|pneumatiques?|amortisseurs?|freins?|batterie|courroie)\b(?![^\n]*(?:remplac|chang|neu(?:f|ve)s?|mont[ée]|pos[ée]|\bkit\b|plaquette|disque|batterie|courroie|pneu|amortisseur|\d\s*ah\b))|^\W*(?:contr[ôo]le|con\w{1,3}le|v[ée]rif\w*)\b(?![^\n]*(?:remplac|chang|neu(?:f|ve)s?|mont[ée]|pos[ée]|vidange|huile|filtre|liquide|bougie|balai))[^\n]*(?:bon\s+[ée]?t?at\b|\bconformes?\b|\bok\b|\br\.?a\.?s\b|rien\s+[àa]\s+signaler)[\s.:;-]*(?:0+[,.]0{2}\s*€?\s*)?$|\bacompte\b|\barrhes\b|refus[ée]e?s?(?![a-zà-ÿ])|\bnon\s+(?:e[a-z]{0,2}fectu|r[ée]alis|remplac|chang|fait|mont)|\([^)\n]*\b[àa]\s+pr[ée]voir\b[^)\n]*\)|report[ée]e?s?(?![a-zà-ÿ])|annul[ée]e?s?(?![a-zà-ÿ])/i;
/** Constat sans prix : « Plaquettes : RAS », « Pneus AR usés à 50 % », « Plaquettes avant à 40 % », « Devis remis pour 2 pneus ». Rien n'a été changé. */
// « Liquide de frein contrôlé, correct », « Niveaux vérifiés : OK » : contrôlé, pas changé.
const CONSTAT = /:\s*(?:r\.?\s?a\.?\s?s\b|ok\b|bon(?:ne)?s?\s+[ée]t?at?(?![a-zà-ÿ])|correct|conforme)|\b(?:contr[ôo]l|v[ée]rifi)[ée]e?s?(?![a-zà-ÿ])[\s,:;-]*(?:correcte?s?|conformes?|ok\b|bon(?:ne)?s?\b|r\.?a\.?s\b|en\s+bon\s+[ée]tat)|\bus[ée]e?s?\s+[àa]\s+\d|\busure\s*:?\s*(?:de\s+)?\d+\s?%|\d+\s?%\s*d.usure|(?:^|\s)[àa]\s*\d{1,3}\s?%|\bdevis\b/i;
/** Conseil du garage, sans prix : « Remplacement des pneus avant nécessaire », « Vidange conseillée dans 2 000 km », « Prévoir… », « Penser à… ». */
const CONSEILLE = '(?:conseillons|recommandons|pr[ée]conisons|n[ée]cessaires?|conseill[ée]e?s?|recommand[ée]e?s?|pr[ée]conis[ée]e?s?)(?![a-zà-ÿ])';
const CONSEIL = new RegExp(`^\\W*(?:pr[ée]voir|penser\\s+[àa]|pensez\\s+[àa])(?![a-zà-ÿ])|${CONSEILLE}`, 'i');
/** Case d'un cadre de totaux, à droite d'un autre texte sur la même ligne. */
const CASE_DE_TOTAL = /\s{2,}(?:(?:montant\s+)?total\b|sous[- ]total|t\.?v\.?a\.?\b|net\s+[àa]\s+payer|r[ée]gl[ée]\s+(?:par|le|en)\b|solde\b|reste\s+d[ûu])[^\n]*$/i;
const PRIX_EN_FIN = /\d[.,]\d{2}\s*(?:€|eur)?\s*$/i;

/** Libellé d'une ligne de facture, débarrassé de la référence, des quantités, des prix et des traits de tableau. */
/** Un nom s'arrête au grand blanc qui le sépare de la colonne voisine (« AUTO BILAN LYON  N° PV : 2510 »). */
const avantColonne = (s: string) => s.trim().split(/\s{2,}|\t/)[0]!.trim();

/**
 * Mots d'atelier abîmés par une photo sombre ou floue (« Hule moteur (vadange) », « Fatre à air », « Fikre à huile ») :
 * un mot proche d'un mot du métier, même première et dernière lettre, à une lettre près (deux pour un mot long), est
 * remis d'aplomb. Seulement sur une ligne qui porte un prix non nul ; l'opération ainsi lue n'est que proposée.
 */
const MOTS_ATELIER = ['filtre', 'huile', 'vidange', 'habitacle', 'plaquettes', 'disques', 'révision', 'entretien', 'contrôle', 'courroie', 'distribution', 'batterie', 'amortisseurs', 'géométrie'];
const sansAccent = (m: string) => m.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Vrais mots voisins d'un mot du métier, jamais « réparés » : « Vidage réservoir lave-glace » n'est pas une vidange. */
const MOTS_VRAIS = new Set(['vidage', 'vidages', 'feutre', 'feutres', 'console', 'consoles', 'houle', 'disque', 'dosses']);
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prec = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cour = [i];
    for (let j = 1; j <= b.length; j++) cour[j] = Math.min(prec[j]! + 1, cour[j - 1]! + 1, prec[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cour) > max) return max + 1;
    prec = cour;
  }
  return prec[b.length]!;
}
function motsAtelierRepares(ligne: string): string {
  const repare = ligne.replace(/\p{L}{4,}/gu, (mot) => {
    const m = sansAccent(mot);
    for (const cible of MOTS_ATELIER) {
      const c = sansAccent(cible);
      if (m === c || MOTS_VRAIS.has(m)) return mot;
      if (m[0] !== c[0] || m[m.length - 1] !== c[c.length - 1]) continue;
      if (distance(m, c, c.length >= 6 ? 2 : 1) > (c.length >= 6 ? 2 : 1)) continue;
      if (mot === mot.toUpperCase()) return cible.toUpperCase();
      return mot[0] === mot[0]!.toUpperCase() ? cible[0]!.toUpperCase() + cible.slice(1) : cible;
    }
    return mot;
  });
  // « Filtre à ait », « Filtre à aie » : l'air, une fois le mot filtre reconnu.
  return repare.replace(/\b(filtre\s+[àa]\s+)a[il1][a-z]?\b/gi, '$1air');
}

function libelleOperation(ligne: string): string {
  let libelle = ligne
    .replace(/[|_—]+/g, ' ')
    .replace(/^\W*(?:(?:\d{5,}|\d{4}(?=\s+\p{Lu}{3})|[A-Z]{1,3}\d{2,4}|MO\d?)\s+)?/u, '')
    // Quantité, prix et taux en fin de ligne, la devise devant (« £64.00 », « CHF 119.00 ») ou derrière.
    .replace(/(?:\s+(?:£|\$|chf\s?|sfr\.?\s?)?\d{1,4}(?:[.,]\d{1,2})?\s*(?:€|eur|h|%)?)+\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  for (const [abrege, entier] of ABREVIATIONS) libelle = libelle.replace(abrege, entier);
  // Un pneu facturé par sa seule dimension (« PN MICHELIN PRIMACY 4 205/55 R16 91V ») : c'est un pneu neuf, dit en clair.
  if (DIMENSION_PNEU.test(libelle) && !/pneu/i.test(libelle)) libelle = `Pneus neufs ${libelle.replace(/^(?:pn|pneum?|env|enveloppe)\b\.?\s*/i, '').replace(/\s+\d\s*x$/i, '')}`;
  return typographique(libelle);
}

/** Libellé montré à l'écran : apostrophe typographique, comme le reste de l'interface. Les textes lus, eux, ne sont pas touchés. */
const typographique = (t: string) => t.replace(/'/g, '\u2019');

function lignesOperations(pages: string[], predicat: 'operation.realisee' | 'recommandation.atelier', dateDoc: string | null): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const vus = new Set<string>();
  let premiere = true;
  // Encadré « Observations du technicien », « Nos conseils » : les lignes sans prix qui suivent ce titre disent ce qui a
  // été vu, pas ce qui a été fait.
  let sousObservations = 0;
  // « Historique de votre véhicule » sous la facture : les interventions des années passées, ni faites ce jour ni à prévoir.
  let historique = 0;
  const sansVidange = /\b(?:aucune|sans|pas\s+de)\s+vidange\b/i.test(pages.join('\n'));
  // Une ligne facturée (un prix en fin de ligne) existe-t-elle, et l'a-t-on déjà passée ?
  const avecPrix = pages.some((p) => p.split('\n').some((l) => PRIX_EN_FIN.test(l.trim())));
  let prixVu = false;
  for (const t of chercherTout(pages, /(?:^|\n)([^\n]+)/)) {
    if (historique && historique !== t.page) historique = 0;
    // Un titre seul, sans chiffre : « Historique : dernier passage le 14/06/2025 » ou « Dernier entretien : 14/06/2025 à
    // 70 300 km » en tête de facture renseignent une ligne, ils n'ouvrent pas un encadré d'historique.
    if (!/\d/.test(t.groupes[0] ?? '') && /^\W*(?:historique\b|(?:interventions?|entretiens?|passages?)\s+pr[ée]c[ée]dent|derni(?:er|ère)s?\s+(?:interventions?|entretiens?|passages?)\b)/i.test((t.groupes[0] ?? '').trim())) historique = t.page;
    if (historique) continue;
    // Ligne d'historique sans son titre : « 14/06/2025  84 300  Plaquettes de frein avant », une date puis un kilométrage.
    // Une ligne datée du jour de la facture (« 12/03/2026  84 500 km  Vidange  89,00 ») est une ligne de la facture.
    const dateKmEnTete = (t.groupes[0] ?? '').trim().match(/^\W*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\s+\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?:\s*km)?\s+[A-Za-zÀ-ÿ]/i);
    if (dateKmEnTete && !(dateDoc && lireDate(dateKmEnTete[1]) === dateDoc)) continue;
    // Encadré d'observations à gauche du cadre des totaux : « Pneus avant 4 mm.  TOTAL TTC en euros  412,38 » est lu sur une
    // seule ligne. Le total n'est pas le prix de l'observation : la ligne s'arrête à la case du total.
    const lue = (t.groupes[0] ?? '').trim().replace(CASE_DE_TOTAL, '').trim();
    if (!lue) continue;
    // Une ligne à 0,00 est souvent un contrôle offert ou une opération non faite (« Géométrie (non effectuée) 0,00 ») :
    // elle n'est pas réparée, une lettre perdue suffirait à la changer en opération.
    const ligne = PRIX_EN_FIN.test(lue) && !/(?:^|[^\d.,])0+[.,]00\s*(?:€|eur)?\s*$/i.test(lue) ? motsAtelierRepares(lue) : lue;
    const reparee = ligne !== lue;
    if (PRIX_EN_FIN.test(lue)) prixVu = true;
    if (/^\W*(?:observations?|remarques?|(?:nos\s+)?conseils?|pr[ée]conisations?|[àa]\s+pr[ée]voir)\b/i.test(ligne)) sousObservations = 4;
    else if (PRIX_EN_FIN.test(ligne)) sousObservations = 0;
    else if (sousObservations > 0 && sousObservations-- > 0 && predicat === 'operation.realisee') continue;
    // La première ligne d'une facture est la raison sociale (« PNEUS SERVICES », « Speedy Vidange ») : jamais une opération.
    const enTete = premiere;
    premiere = false;
    if (!MOTS_OPERATIONS.test(ligne) || enTete || PAS_UNE_OPERATION.test(ligne)) continue;
    // Slogan de l'enseigne sous son nom : « Montage - Gardiennage - Parallélisme », « Mécanique - Carrosserie - Pneus » ; une
    // liste de services sans un chiffre n'est pas une ligne facturée.
    // Mais une facture écrite à la main liste ses travaux ainsi, sans prix par ligne (« Vidange - filtre à huile - filtre à
    // air », puis « Total 175 € ») : une liste qui nomme une pièce ou une vidange n'est écartée qu'au-dessus de la première
    // ligne facturée d'une facture qui en a.
    if (!/\d/.test(ligne) && (ligne.match(/\s[-–·•|]|[-–·•|]\s|\p{Ll}[-–·•|](?=\p{Lu})/gu) ?? []).length >= 2 &&
      (!/vidange|filtre|huile|plaquette|disque|courroie|batterie|remplac|bougie|balai|liquide|amortisseur|\bkit\b/i.test(ligne) || (avecPrix && !prixVu))) continue;
    // « Prochaine vidange à … », « À prévoir : … » : ce qui reste à faire, traité à part comme recommandation.
    if (predicat === 'operation.realisee' && A_VENIR.test(ligne)) continue;
    // « Plaquettes AV : 4 mm restants » : une usure relevée, sans prix, n'est pas un remplacement.
    if (predicat === 'operation.realisee' && (USURE_RELEVEE.test(ligne) || /\d\s*mm\b[^\n]*\(\s*mini/i.test(ligne)) && !PRIX_EN_FIN.test(ligne)) continue;
    // Un constat facturé 0,00 (« Contrôle des plaquettes et des disques : bon état  0,00 ») reste un constat ; un « I » ou
    // un trait lu en tête de ligne (bord du tableau) ne cache pas le mot « Contrôle ».
    const prixNul = /(?:^|[^\d.,])0+[.,]00\s*(?:€|eur)?\s*$/i.test(ligne);
    const sansBord = ligne.replace(/^[Il|]\s+(?=\p{Lu})/u, '');
    if (predicat === 'operation.realisee' && (NON_FAIT.test(sansBord) || ((!PRIX_EN_FIN.test(ligne) || prixNul) && (CONSTAT.test(ligne) || CONSEIL.test(ligne))))) continue;
    let libelle = libelleOperation(ligne);
    // « Révision constructeur … » sur la facture d'une voiture électrique qui précise « Aucune vidange » : la révision ne
    // compte pas comme vidange, même si l'appli ne sait pas encore que la voiture est électrique.
    if (sansVidange && /r[ée]vision|forfait\s+entretien|entretien\s+p[ée]riodique/i.test(libelle) && !/vidange|huile/i.test(libelle)) libelle = `${libelle} (sans vidange)`;
    if (libelle.length < 4 || vus.has(libelle.toLowerCase())) continue;
    vus.add(libelle.toLowerCase());
    faits.push(fait(predicat, { type: 'operation', libelle }, t, reparee ? 0.55 : 0.75, dateDoc));
  }
  return faits;
}

/** Lignes d'exclusion pour la date d'un document : elles portent une autre date (mise en circulation, échéance de paiement, prochain entretien…). */
const AUTRE_DATE = /mise\s+en\s+circ|\bmec\b|1\s*[èe]?re\s+immat|premi[èe]re\s+immat|[ée]ch[ée]ance|r[èe]glement|prochain|pr[ée]voir|valable|validit|livraison|commande|naissance|au plus tard/i;

/**
 * Date d'une facture ou d'un devis. Chaque date du document est notée : une étiquette « Date de facture », « Facture du »
 * ou « Date » juste devant la désigne ; une date de mise en circulation, d'échéance ou de prochain entretien est écartée.
 */
/** Sur une facture, ces dates-là sont celles d'autre chose : le devis accepté, l'acompte, le dépôt et la restitution de la voiture. */
const AUTRE_DATE_DE_FACTURE = /\bdevis\b|\bacompte\b|\bd[ée]pos[ée]e?\b|\brestitu[ée]e?\b|\bentr[ée]e?\b|limite\s+de\s+paiement|\bre[çc]u\b|ordre\s+de\s+r[ée]paration|^\W*o\.?r\.?\s*(?:n\S{0,2}|num\S*)\s/i;

function dateDocument(pages: string[], estDevis = false): { t: Trouvaille; note: number } | null {
  let meilleure: { t: Trouvaille; note: number } | null = null;
  for (const t of chercherTout(pages, new RegExp(`(?<![\\d/.-])(${DATE_SOUPLE})`, 'i'))) {
    if (!lireDate(t.groupes[0])) continue;
    const { avant, dessus, ligne } = contexte(pages, t);
    // Ce qui précède sur la ligne, depuis la date ou la case d'avant.
    const etiquette = avant.split(new RegExp(`${DATE_SOUPLE}|\\|| {3,}`, 'i')).at(-1) ?? '';
    let note = 1;
    // Tableau lu ligne à ligne, autant de valeurs que d'en-têtes (« N° facture | Date facture | N° OR | Date d'entrée »
    // au-dessus de « FA2509 | 02/09/2025 | OR1187 | 01/09/2025 ») : chaque date porte le libellé de sa colonne.
    const cases = (l: string) => l.split(/\s{2,}|\t|\|/).map((c) => c.trim()).filter(Boolean);
    const enTetes = cases(dessus), rang = cases(avant).length - (/\s{2,}$|\t$|\|\s*$/.test(avant) || avant.trim() === '' ? 0 : 1);
    const colonne = enTetes.length >= 3 && enTetes.length === cases(ligne).length && !new RegExp(DATE_SOUPLE, 'i').test(dessus) ? enTetes[rang] : undefined;
    const dateDeFacture = colonne !== undefined && /^date(?:\s+(?:de\s+)?(?:la\s+)?factur\w*)?$|^factur[ée]e?\s+le$|^date\s+d.[ée]mission$/i.test(colonne);
    // Une autre date du tableau (« Date d'entrée », mise en circulation, échéance…), même au libellé abîmé : jamais celle du document.
    const autreColonne = colonne !== undefined && !dateDeFacture && (/^date\s+(?:d['’ ]|de\b|du\b|des\b)/i.test(colonne) || AUTRE_DATE.test(colonne) || (!estDevis && AUTRE_DATE_DE_FACTURE.test(colonne)));
    if (dateDeFacture) note = /factur|mission/i.test(colonne!) ? 5 : 3;
    else if (autreColonne) note = -5;
    else if (etiquette.trim() !== '') {
      if (AUTRE_DATE.test(etiquette) || (!estDevis && AUTRE_DATE_DE_FACTURE.test(etiquette))) note = -5;
      // « Courroie remplacée à 180 000 km (facture du 12/03/2023) » : le rappel d'une autre facture, entre parenthèses.
      else if (/\(\s*(?:voir\s+|cf\.?\s+)?(?:notre\s+|votre\s+)?facture\s+(?:n\S*\s+\S+\s+)?du\s*$/i.test(etiquette)) note = 0;
      else if (/(?:da[a-z]{1,2}\s+(?:de\s+(?:la\s+)?)?factur\w*|facture\s+du|date\s+d.[ée]mission|factur[ée]e?\s+le|[ée]mise\s+le|[ée]dit[ée]e?\s+le)\s*[:.]?\s*$/i.test(etiquette)) note = 5;
      // « Cholet, le 18 décembre 2025 » : la ville puis la date, en tête de lettre, datent le document. Après d'autres cases
      // sur la ligne (« Total HT  571,30  Bordeaux, le 20/08/2026 »), c'est peut-être la lettre posée à côté de la facture :
      // moins sûr qu'une date désignée par « Date : ».
      else if (/\p{Lu}[\p{L}' -]{1,30},\s+le\s*$/u.test(etiquette)) note = /^\W*(?:fait\s+[àa]\s+)?\p{Lu}[\p{L}' -]{1,30},\s+le\s*$/u.test(etiquette) ? 4 : 2;
      else if (/(?:\bdate|^\W*le|\bdu)\s*[:.]?\s*$/i.test(etiquette)) note = 3;
    } else if (avant.trim() === '' && /^\W*date\b(?!\s+(?:de\s+)?(?:1|premi|mise|d.[ée]ch))/i.test(dessus)) {
      // Tableau : « Date | Immatriculation | Km » au-dessus, les valeurs dessous ; la première case est la date du document.
      note = 3;
    } else if (avant.trim() === '' && new RegExp(`^\\W*(?:${DATE_SOUPLE})\\s+\\d{1,2}[:h]\\d{2}\\b`, 'i').test(ligne)) {
      // « 03/05/2025 11:08 CAISSE 2 » : l'horodatage d'un ticket de caisse, en tête de ligne, date le document, même sous
      // « Prochaine vidange : … ».
      note = 3;
    } else if (AUTRE_DATE.test(dessus)) note = -5;
    if (note > (meilleure?.note ?? 0)) meilleure = { t, note };
  }
  return meilleure;
}

const MONTANT = '(\\d{1,3}(?:[ \\t  .]\\d{3})*(?:,\\d{2})|\\d+(?:[.,]\\d{2}))';

/**
 * Total d'une facture retrouvé par le calcul : trois montants qui se suivent où HT + TVA = TTC, avec une TVA à un taux français
 * ou belge (21 %, 6 %).
 * Sert quand les libellés et les montants ont été lus en colonnes séparées, ou que le libellé du total est illisible.
 */
function totalParLeCalcul(pages: string[]): { ttc: Trouvaille; centimes: number } | null {
  const montants = chercherTout(pages, new RegExp(`(?<![\\d,.])${MONTANT}(?![\\d,.]|[ \\t]*%)`)).flatMap((t) => {
    const c = /[,.]\d{2}$/.test(t.groupes[0] ?? '') ? lireMontant(t.groupes[0]) : null;
    return c === null ? [] : [{ t, c }];
  });
  for (let i = 0; i + 2 < montants.length; i++) {
    const [ht, tva, ttc] = [montants[i]!, montants[i + 1]!, montants[i + 2]!];
    if (ht.c < 500 || ht.t.page !== ttc.t.page || ttc.t.debut - ht.t.debut > 400) continue;
    if (Math.abs(ht.c + tva.c - ttc.c) > 1) continue;
    if (![0.2, 0.1, 0.055, 0.21, 0.06].some((taux) => Math.abs(ht.c * taux - tva.c) <= 2)) continue;
    return { ttc: ttc.t, centimes: ttc.c };
  }
  return null;
}

function extraireFactureOuDevis(pages: string[], estDevis: boolean): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const datee = dateDocument(pages, estDevis);
  const d = datee?.t ?? null;
  const dateDoc = lireDate(d?.groupes[0]);
  // Une date que rien ne désigne (ni libellé, ni colonne) est seulement la plus plausible : mesurée fausse une fois sur dix
  // (la mise en circulation, quand la vraie date est illisible), contre jamais pour une date désignée. Elle est donc
  // proposée, à confirmer d'un geste, et non appliquée d'office.
  if (d && dateDoc) faits.push(fait('document.date', { type: 'date', date: dateDoc }, d, datee!.note > 1 ? 0.9 : CONFIANCE_REPAREE, dateDoc));
  faits.push(...identifiants(pages, dateDoc));
  faits.push(...kilometrage(pages, dateDoc));
  const atelier = chercher(pages, /(?:^|\n)[ \t]*((?:garage|atelier|centre auto|carrosserie|norauto|feu vert|midas|speedy|point s|euromaster|vulco|eurorepar|motrio|bosch car service)\b[^\n]{0,60})/i);
  if (atelier?.groupes[0]) faits.push(fait('atelier.nom', { type: 'texte', texte: avantColonne(atelier.groupes[0]) }, atelier, 0.8, dateDoc));
  const total = chercher(pages, new RegExp(`(?:total\\s+(?:t\\.?t\\.?c\\.?|t\\.?v\\.?a\\.?c\\.?|net(?:\\s+[àa]\\s+payer)?|[àa]\\s+(?:payer|r[ée]gler)|g[ée]n[ée]ral)|net\\s+[àa]\\s+payer|montant\\s+(?:estim[ée]\\s+)?(?:t\\.?t\\.?c\\.?|total|[àa]\\s+(?:payer|r[ée]gler))|[àa]\\s+payer)[ \\t]*(?:t\\.?t\\.?c\\.?)?[ \\t]*(?:\\([^)\\n]{0,40}\\))?[ \\t]*(?:€|eur(?:os?)?\\b)?[ \\t]*(?:[.…]{2,}|[:.])?[ \\t]*${MONTANT}(?![ \\t]*%)[ \\t]*(?:€|eur)?`, 'i'));
  let centimes = lireMontant(total?.groupes[0]);
  // (« TOTAL TTC .......... 89,90 » : les points de conduite d'un ticket imprimé en PDF sont admis.)
  // Contrôle de cohérence : total HT + TVA = TTC. Un total qui ne tombe pas juste reste « à vérifier ».
  const ht = lireMontant(chercher(pages, new RegExp(`(?:total|montant)[ \\t]+h\\.?t\\.?[ \\t]*[:.]?[ \\t]*${MONTANT}`, 'i'))?.groupes[0]);
  const tva = lireMontant(chercher(pages, new RegExp(`(?:total\\s+)?t\\.?v\\.?a\\.?[^\\n\\d]{0,12}(?:\\d{1,2}(?:[.,]\\d{1,2})?\\s*%)?[^\\n\\d]{0,6}${MONTANT}(?![ \\t]*%)`, 'i'))?.groupes[0]);
  // TVA illisible (« 6412 », virgule perdue) : le total doit encore tomber juste sur le HT à un taux français ou belge, sinon
  // un chiffre du total a pu être mal lu (« 394,70 » pour 384,70) et il n'est que proposé.
  const coherent = ht !== null && tva !== null && centimes !== null ? Math.abs(ht + tva - centimes) <= 1
    : ht !== null && centimes !== null && ht >= 500 ? [0.2, 0.1, 0.055, 0.21, 0.06].some((taux) => Math.abs(Math.round(ht * (1 + taux)) - centimes!) <= 2)
    : null;
  const calcule = coherent === true ? null : totalParLeCalcul(pages);
  const predicatCout = estDevis ? 'cout.devis' : 'cout.facture';
  if (calcule) {
    // Trois montants qui tombent juste valent mieux qu'un libellé : le total est prouvé par le calcul.
    faits.push(fait(predicatCout, { type: 'montant', centimes: calcule.centimes, devise: 'EUR' }, calcule.ttc, 0.93, dateDoc));
  } else if (total && centimes !== null) {
    faits.push(fait(predicatCout, { type: 'montant', centimes, devise: 'EUR' }, total, coherent === false ? 0.6 : 0.93, dateDoc));
  } else if (ht !== null && tva !== null) {
    centimes = ht + tva;
    const preuve = chercher(pages, /(?:total|montant)\s+h\.?t\.?[^\n]*/i)!;
    faits.push(fait(predicatCout, { type: 'montant', centimes, devise: 'EUR' }, preuve, 0.7, dateDoc));
  } else {
    // Facture écrite à la main : « Total   175 € », seul sur sa ligne, sans « TTC » ni centimes.
    // Rien d'autre après le montant : « Total 175 € HT » ou « Total 30 € de remise » ne sont pas un total à payer.
    const simple = chercher(pages, /(?:^|\n)[ \t]*total[ \t]*[:.]?[ \t]*(\d{1,5}(?:[.,]\d{2})?)[ \t]*(?:€|euros?\b)[ \t]*(?:t\.?t\.?c\.?)?[ \t]*(?:\((?=[^)\n]*\b(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille)\b)[a-zà-ÿ \t-]{3,60}\)[ \t]*)?(?=\n|$)/i);
    // Montant en toutes lettres, puis en chiffres entre parenthèses : « Montant : deux cent dix euros (210,00 €) ».
    const enLettres = simple ? null : chercher(pages, /(?:^|\n)[ \t]*(?:montant|total)(?:[ \t]+(?:total|t\.?t\.?c\.?|net))?[ \t]*:[ \t]*(?=[^(\n]*\b(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille)\b)[a-zà-ÿ \t'’-]{3,80}\([ \t]*(\d{1,5}(?:[.,]\d{2})?)[ \t]*(?:€|euros?)[ \t]*\)/i);
    const trouve = simple ?? enLettres;
    const c = lireMontant(trouve?.groupes[0]);
    // Photo floue : « TealT.TC. 462,80€ », « Tatal TTC 359,60 », le libellé du total abîmé d'une lettre ou deux. Proposé
    // seulement : un libellé deviné ne vaut pas un libellé lu.
    const abime = trouve ? null : chercher(pages, new RegExp(`(?:^|\\n)[ \\t]*t[a-z]{1,3}l\\.?[ \\t]*t\\.?[ \\t]?t\\.?[ \\t]?c\\b\\.?[ \\t]*[:.]?[ \\t]*${MONTANT}[ \\t]*(?:€|eur)?[ \\t]*(?=\\n|$)`, 'i'));
    const ca = lireMontant(abime?.groupes[0]);
    if (trouve && c !== null && c > 0) faits.push(fait(predicatCout, { type: 'montant', centimes: c, devise: 'EUR' }, trouve, 0.7, dateDoc));
    else if (abime && ca !== null && ca > 0) faits.push(fait(predicatCout, { type: 'montant', centimes: ca, devise: 'EUR' }, abime, CONFIANCE_REPAREE, dateDoc));
  }
  if (!estDevis) {
    const acq = chercher(pages, /\b(acquitt[ée]e|pay[ée]e le|r[ée]gl[ée]e le)\b[^\n]*/i);
    if (acq) faits.push(fait('facture.mention_acquittee', { type: 'texte', texte: acq.extrait }, acq, 0.9, dateDoc, 'declaration_tiers'));
    faits.push(...lignesOperations(pages, 'operation.realisee', dateDoc));
    for (const t of chercherTout(pages, new RegExp(`(?:^|\\n)[ \\t|]*((?:prochaine?s?\\s+(?:r[ée]vision|vidange|entretien|visite|passage|ct\\b|contr[ôo]le)|recommandation|[àa] pr[ée]voir|conseils?\\b(?!\\s+client)|pr[ée]conisation|(?:observations?|remarques?)\\s*:|contr[ôo]le\\s+technique\\s+[àa]\\s+(?:pr[ée]voir|effectuer|passer))\\s*[:.-]?\\s*[^\\n]+|[^\\n]*(?:^|[\\s,;:(])${BIENTOT}[^\\n]*|(?:pr[ée]voir|penser\\s+[àa]|pensez\\s+[àa])\\s[^\\n]+|[^\\n]*${CONSEILLE}[^\\n]*)`, 'i'))) {
      // Conseil glissé dans une ligne : seulement s'il parle d'entretien et que la ligne n'est pas facturée.
      const entiere = t.groupes[0] ?? '';
      if (CONSEIL.test(entiere) && !A_VENIR.test(entiere) && (PRIX_EN_FIN.test(entiere) || !MOTS_OPERATIONS.test(entiere))) continue;
      // La ligne voisine d'un pavé de totaux (« Prochain entretien : 78 000 km  Total HT 307,56 ») s'arrête au grand blanc.
      const libelle = avantColonne(t.groupes[0] ?? '');
      // « Prochaine révision à 2 150 km » sur une voiture qui en a 185 000 : chiffres perdus à la lecture, mieux vaut ne rien dire.
      const compteur = faits.find((f) => f.predicat === 'odometre.releve')?.valeur;
      const kmAnnonce = /^prochain/i.test(libelle) ? libelle.match(/(\d{1,3}(?:[\s\u00a0\u202f.]\d{3})+|\d{4,7})\s*km/i)?.[1]?.replace(/\D/g, '') : undefined;
      if (kmAnnonce && compteur?.type === 'nombre' && Number(kmAnnonce) <= compteur.nombre) continue;
      faits.push(fait('recommandation.atelier', { type: 'operation', libelle: typographique(libelle) }, t, 0.75, dateDoc, 'declaration_tiers'));
    }
    // Usure relevée par le garage : « pneus arrière à 3 mm », « plaquettes AV : 4 mm restants ». Une ligne facturée
    // (elle finit par un prix) décrit une pièce vendue, pas une mesure ; une dimension de pneu n'en est pas une non plus.
    for (const t of chercherTout(pages, /(?:^|\n)([^\n]+)/)) {
      // « PNEUS AV 5 MM  AR 3 MM » : le grand blanc sépare ici deux mesures, pas deux colonnes.
      const entiere = (t.groupes[0] ?? '').trim();
      const ligne = /\s{2,}[^\n]*\d\s*mm\b/i.test(entiere) ? entiere.replace(/\s{2,}/g, ' ') : avantColonne(entiere);
      if (!USURE_RELEVEE.test(ligne) || PRIX_EN_FIN.test(ligne) || /\d{3}\/\d{2}/.test(ligne)) continue;
      // Mesurés puis remplacés sur la même facture : l'usure relevée est celle des pièces déposées, plus celle de la voiture.
      const remplace = (mot: RegExp) => faits.some((f) => f.predicat === 'operation.realisee' && f.valeur.type === 'operation' && mot.test(f.valeur.libelle));
      for (const m of mesuresConstatees(ligne, { dateEffet: dateDoc, nature: 'declaration_tiers', preuve: preuveDe(t) })) {
        if (!remplace(m.valeur.type === 'pneu' ? /pneu/i : /plaquette/i)) faits.push(m);
      }
    }
  } else {
    faits.push(...lignesOperations(pages, 'recommandation.atelier', dateDoc).map((f) => ({ ...f, nature: 'declaration_tiers' as const })));
  }
  return faits;
}

type GraviteCt = 'mineure' | 'majeure' | 'critique';

const DATE_4 = new RegExp(String.raw`(?<![\d/.-])(${DATE_LONGUE})(?!\d)`, 'gi');

/** Dates de la première ligne de valeurs située sous une ligne d'en-têtes (tableau lu ligne à ligne). */
function datesSousEnTete(pages: string[], enTete: RegExp): Trouvaille[] {
  for (const [p, texte] of pages.entries()) {
    const lignes = texte.split('\n');
    let position = 0;
    for (let i = 0; i < lignes.length; position += lignes[i]!.length + 1, i++) {
      // L'en-tête peut tenir sur deux lignes (cases étroites) ; il ne porte pas de date lui-même.
      // Jusqu'à trois lignes quand les cases sont très étroites (« Date de 1re mise en  Date du » / « Immatriculation » /
      // « circulation  contrôle ») : les lignes d'en-tête ne portent aucune date.
      const sansDate = (l: string) => { DATE_4.lastIndex = 0; const r = !DATE_4.test(l); DATE_4.lastIndex = 0; return r; };
      const suite: string[] = [];
      for (const l of [lignes[i + 1], lignes[i + 2]]) { if (l === undefined || !sansDate(l)) break; suite.push(l); }
      const titre = [lignes[i]!, ...suite].join(' ');
      if (!enTete.test(titre) || DATE_4.test(lignes[i]!)) { DATE_4.lastIndex = 0; continue; }
      let debut = position + lignes[i]!.length + 1;
      for (let j = i + 1; j < Math.min(lignes.length, i + 5); debut += lignes[j]!.length + 1, j++) {
        const dates = [...lignes[j]!.matchAll(DATE_4)].filter((m) => lireDate(m[1]));
        if (!dates.length) continue;
        // Une phrase qui annonce une échéance (« Contre-visite à effectuer avant le … ») n'est pas la ligne de valeurs du tableau.
        if (/avant\s+le|jusqu|[àa]\s+effectuer|prochain|au\s+plus\s+tard/i.test(lignes[j]!)) break;
        return dates.map((m) => ({ page: p + 1, extrait: `${lignes[i]!.trim()} / ${lignes[j]!.trim()}`, debut: debut + (m.index ?? 0), fin: debut + (m.index ?? 0) + m[0].length, groupes: [m[1]] }));
      }
    }
  }
  return [];
}

/**
 * Tableau lu ligne à ligne : la case d'en-tête qui porte `libelle`, et la case de même rang sur la ligne du dessous, quand
 * les deux lignes ont le même nombre de cases (« Nature | Date du contrôle | Résultat | Limite de validité » au-dessus de
 * « Visite périodique | 17/06/2025 | A - FAVORABLE | 16/06/2027 »). Rend la date de cette case.
 */
/** `premiereColonne` : la case de tête suffit même si une case de la ligne du dessous n'a pas été lue (elles ne peuvent pas glisser avant elle). */
function dateDansLaColonne(pages: string[], libelle: RegExp, premiereColonne = false): Trouvaille | null {
  for (const [p, texte] of pages.entries()) {
    const lignes = texte.split('\n');
    let position = 0;
    for (let i = 0; i + 1 < lignes.length; position += lignes[i]!.length + 1, i++) {
      const enTetes = lignes[i]!.split(/\s{2,}|\t|\|/), valeurs = [...lignes[i + 1]!.matchAll(/\S+(?:\s\S+)*/g)];
      const rang = enTetes.findIndex((c) => libelle.test(c));
      if (rang < 0 || enTetes.length < 2 || (valeurs.length !== enTetes.filter((c) => c.trim()).length && !(premiereColonne && enTetes.slice(0, rang).every((c) => !c.trim())))) continue;
      const cellule = valeurs[enTetes.slice(0, rang + 1).filter((c) => c.trim()).length - 1];
      const m = cellule?.[0].match(new RegExp(String.raw`^(${DATE_LONGUE})$`, 'i'));
      if (!cellule || !m || !lireDate(m[1])) continue;
      const debut = position + lignes[i]!.length + 1 + (cellule.index ?? 0);
      return { page: p + 1, extrait: `${lignes[i]!.trim()} / ${lignes[i + 1]!.trim()}`, debut, fin: debut + cellule[0].length, groupes: [m[1]] };
    }
  }
  return null;
}

/**
 * Date qui suit un libellé : sur la même ligne, sinon sur l'une des trois lignes du dessous (case de tableau, retour à la ligne).
 * Dessous, on prend la dernière date de la ligne : dans un procès-verbal, l'échéance est toujours la date la plus à droite.
 */
function dateApresLibelle(pages: string[], libelle: RegExp, saufSi?: RegExp): Trouvaille | null {
  for (const t of chercherTout(pages, libelle)) {
    const texte = pages[t.page - 1] ?? '';
    const finLigne = texte.indexOf('\n', t.fin) < 0 ? texte.length : texte.indexOf('\n', t.fin);
    const { ligne } = contexte(pages, t);
    if (saufSi?.test(t.extrait)) continue;
    const trouve = (debut: number, m: RegExpMatchArray): Trouvaille => ({ page: t.page, extrait: texte.slice(t.debut, debut + (m.index ?? 0) + m[0].length).replace(/\s+/g, ' ').trim(), debut: t.debut, fin: debut + (m.index ?? 0) + m[0].length, groupes: [m[1]] });
    const reste = texte.slice(t.fin, finLigne);
    const surLaLigne = [...reste.matchAll(DATE_4)].filter((m) => lireDate(m[1]))[0];
    // Sur la ligne, un autre libellé entre les deux (« … avant le Nature du contrôle ») n'empêche rien ; un texte en phrase (« n'exonère pas ») si.
    if (surLaLigne) return trouve(t.fin, surLaLigne);
    if (/[a-zà-ÿ]{3,}\s+[a-zà-ÿ]{2,}\s+[a-zà-ÿ]{3,}[^\n]*[.;]\s*$/i.test(reste) || /n.exon[èe]re/i.test(ligne)) continue;
    let debut = finLigne + 1;
    for (const suivante of texte.slice(debut).split('\n').slice(0, 3)) {
      const dates = [...suivante.matchAll(DATE_4)].filter((m) => lireDate(m[1]));
      if (dates.length) return trouve(debut, dates.at(-1)!);
      debut += suivante.length + 1;
    }
  }
  return null;
}

/** Procès-verbal qui n'est pas celui d'un contrôle périodique : visite volontaire, contrôle complémentaire pollution, annoncé dans le titre ou la nature. Rien ne lève ce signal. */
const HORS_PERIODIQUE = /(?:visite|contr[ôo]le)\s+(?:technique\s+)?volontaire|proc[èe]s[- ]verbal\s+de\s+contr[ôo]le\s+(?:technique\s+)?compl[ée]mentaire|nature\s+du\s+contr[ôo]le\s*:[^\n]*(?:compl[ée]mentaire|volontaire)/i;
/** Signal plus faible : une ligne qui commence par « contrôle complémentaire », sauf l'annonce d'un contrôle à venir (« à effectuer avant le … »). */
const HORS_PERIODIQUE_PROBABLE = /(?:^|\n)[ \t]*contr[ôo]le\s+(?:technique\s+)?compl[ée]mentaire(?![^\n]*(?:[àa]\s+effectuer|avant\s+le))/i;
/** Le procès-verbal dit lui-même qu'il est périodique (nature, ou titre en début de ligne) : seul le signal faible est alors écarté. */
const PERIODIQUE_DIT = /nature\s+du\s+contr[ôo]le\s*:(?![^\n]*(?:hors|non|volontaire|compl[ée]mentaire))[^\n]*p[ée]riodique|(?:^|\n)[ \t]*(?:proc[èe]s[- ]verbal\s+de\s+)?visite\s+technique\s+p[ée]riodique/i;

/** Un rappel de sécurité : l'airbag, ou une campagne de rappel nommée comme telle. */
const RAPPEL = /(?:airbag|coussin\s+gonflable|takata)[^\n]{0,80}\brappel|\brappel[^\n]{0,80}(?:airbag|coussin\s+gonflable|takata)|campagne\s+de\s+rappel|rappel\s+(?:grave|de\s+s[ée]curit[ée])/i;
/** Ordre du constructeur de cesser d'utiliser la voiture (« stop drive »). */
const ARRET_IMMEDIAT = /stop[- ]?drive|cesser\s+imm[ée]diatement\s+(?:l.|son\s+)?utilisation|ne\s+(?:doit|peut)\s+plus\s+(?:circuler|[êe]tre\s+utilis[ée])/i;
/** Texte d'information imprimé sur tous les procès-verbaux (« Vérifiez si votre véhicule est concerné… ») : rien sur cette voiture. */
/** Rappel absent ou déjà fait (« néant », « aucun rappel », « réalisé le … ») : rien n'est dit, jamais « contactez la marque ». */
const RAPPEL_ECARTE = /n[ée]ant|\baucun|\bpas\s+de\s+(?:campagne|rappel)|sans\s+objet|non\s+concern|(?<!non\s)(?<!pas\s)\b(?:r[ée]alis|effectu|sold|r[ée]par)[ée]e?s?(?![a-zà-ÿ])/i;
const RAPPEL_GENERIQUE = /v[ée]rifie[zr]|pensez|renseignez|si\s+votre\s+v[ée]hicule|est[- ]il\s+concern|concern[ée]\s+ou\s+non|www\.|\.gouv|\.fr\b|en\s+savoir\s+plus/i;

/**
 * Rappel grave du constructeur relevé au contrôle (depuis le 1er janvier 2026, airbags Takata d'abord) : une défaillance
 * critique quand le constructeur a ordonné de cesser d'utiliser la voiture et qu'elle n'est pas réparée, sinon une mention
 * d'information. On ne le dit que si le procès-verbal l'écrit pour cette voiture : jamais d'après une phrase générale.
 * Le libellé exact du point de contrôle n'a pas pu être relu sur le texte officiel : une mention vague n'est que proposée.
 */
function rappelConstructeur(pages: string[], dateCt: string | null, defauts: FaitExtrait[]): FaitExtrait[] {
  for (const t of chercherTout(pages, new RegExp(RAPPEL.source, 'i'))) {
    const { ligne } = contexte(pages, t);
    if (RAPPEL_GENERIQUE.test(ligne) || RAPPEL_ECARTE.test(ligne)) continue;
    const defaut = defauts.find((f) => f.preuve && f.preuve.page === t.page && f.preuve.debut <= t.debut && t.fin <= f.preuve.fin);
    const critique = defaut?.valeur.type === 'defaut_ct' && defaut.valeur.gravite === 'critique';
    const arret = ARRET_IMMEDIAT.test(ligne) || critique;
    // Une défaillance critique listée, ou l'ordre écrit en clair : affirmé. Une simple mention : proposée, à confirmer.
    return [fait('ct.rappel_constructeur', { type: 'texte', texte: arret ? 'arret_immediat' : 'rappel_grave' }, t, arret ? 0.9 : CONFIANCE_REPAREE, dateCt)];
  }
  return [];
}

/** Date du contrôle trouvée par sa seule échéance : la veille d'un anniversaire (1, 2, 3 ou 5 ans, ou 2 mois). Une seule paire, ou rien. */
function paireControleEcheance(pages: string[]): Trouvaille | null {
  // « 22.07 2025 » : le second point perdu par la lecture.
  const valide = (j: string, m: string, a: string) => {
    const iso = `${a}-${m}-${j}`;
    const ms = Date.parse(iso);
    return Number(a) >= 1950 && Number(a) <= 2100 && !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === iso ? iso : null;
  };
  // Photo floue : un 0 lu 6 (« 17/62/2626 »). Une date impossible n'est réparée ainsi que pour être le jour du contrôle, et
  // seulement si elle tombe alors pile la veille d'un anniversaire d'une date lue telle quelle.
  const reparations = (texte: string): string[] => {
    const six = [...texte].flatMap((c, i) => (c === '6' ? [i] : []));
    if (!six.length || six.length > 4) return [];
    return Array.from({ length: (1 << six.length) - 1 }, (_, k) => [...texte].map((c, i) => (six.includes(i) && ((k + 1) >> six.indexOf(i)) & 1 ? '0' : c)).join(''));
  };
  const dates = chercherTout(pages, /(?<![\d/.-])(\d{2})[/.-](\d{2})[/. -](\d{4})(?![\d/.-])/).flatMap((t) => {
    const [j, m, a] = t.groupes as [string, string, string];
    const iso = valide(j, m, a);
    if (iso) return [{ iso, t, repare: false }];
    return reparations(`${j}${m}${a}`).flatMap((r) => {
      const isoR = valide(r.slice(0, 2), r.slice(2, 4), r.slice(4));
      return isoR ? [{ iso: isoR, t: { ...t, groupes: [r.slice(0, 2), r.slice(2, 4), r.slice(4)] }, repare: true }] : [];
    });
  });
  const veille = (iso: string, ans: number, mois: number) => {
    const [a, m, j] = iso.split('-').map(Number) as [number, number, number];
    const x = new Date(Date.UTC(a + ans, m - 1 + mois, j));
    if (x.getUTCDate() !== j) return null; // 29 février, 31 du mois : pas d'anniversaire exact
    return new Date(x.getTime() - 864e5).toISOString().slice(0, 10);
  };
  // Un an (utilitaire), deux (voiture), trois (deux-roues), cinq (collection), ou deux mois (contre-visite).
  const paires = dates.filter((a) => dates.some((b) => !b.repare && [[1, 0], [2, 0], [3, 0], [5, 0], [0, 2]].some(([n, m]) => veille(a.iso, n!, m!) === b.iso)));
  if (new Set(paires.map((p) => p.iso)).size !== 1) return null;
  const t = paires[0]!.t;
  return { ...t, groupes: [`${t.groupes[0]}/${t.groupes[1]}/${t.groupes[2]}`] };
}

function extrairePvCt(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  // Sur la même ligne : sous un en-tête « Date de 1re mise en circulation  Date du contrôle », la première date du dessous
  // est la mise en circulation.
  let d = chercher(pages, new RegExp(String.raw`date[ \t]+(?:(?:du|de[ \t]+la|de)[ \t]+)?(?:contr[ôo6]le|visite)[ \t]*[:.]?[ \t]*(${DATE_LONGUE})`, 'i'))
    // PV de contre-visite : sa date est celle de la contre-visite, pas celle du contrôle périodique qu'il rappelle.
    // Seulement sur un procès-verbal qui se dit de contre-visite : ailleurs, « date de la contre-visite » peut être l'échéance.
    ?? (/proc[èe]s[- ]verbal\s+de\s+contre[- ]?visite|nature\s+du\s+contr[ôo]le\s*:[^\n]*contre[- ]?visite/i.test(pages.join('\n'))
      ? chercher(pages, new RegExp(String.raw`date\s+de\s+la\s+contre[- ]?visite\s*[:.]?\s*(${DATE_LONGUE})`, 'i'))
      : null);
  // « Contre-visite du 20/06/2025 suite au contrôle du 05/05/2025 », « Visite technique périodique du 14/02/2017 ».
  d ??= chercher(pages, new RegExp(String.raw`(?:contre[- ]visite|visite\s+technique(?:\s+p[ée]riodique)?)\s+(?:effectu[ée]e\s+)?(?:du|le)\s+(${DATE_LONGUE})`, 'i'));
  // Case « Date » nue, suivie de sa date sur la même ligne (« Immatriculation  EB-662-JR  Date  27/01/2026 ») : sur un
  // procès-verbal, le jour du contrôle. Seulement si c'est la seule case ainsi nommée.
  let caseNue = false;
  if (!d) {
    const nues = chercherTout(pages, new RegExp(String.raw`(?:^|\n|[ \t]{2,}|\t|\|)[ \t]*date[ \t]*[:.]?[ \t]+(${DATE_LONGUE})`, 'i'));
    if (nues.length === 1) { d = nues[0]!; caseNue = true; }
  }
  // « Date de la visite 17/62/2626 » : le libellé est là mais la date est impossible ; les autres pistes restent ouvertes.
  if (d && !lireDate(d.groupes[0])) { d = null; caseNue = false; }
  let confianceDate = caseNue ? 0.88 : 0.95;
  // Procès-verbal en cases, autant de valeurs que d'en-têtes : la date est celle de la colonne « Date du contrôle ».
  // « Date do contrle » : l'en-tête de la case abîmé par la lecture (petits caractères), reconnu tant qu'il en reste la forme.
  d ??= dateDansLaColonne(pages, /^\s*date\s+(?:d[uo]|de(?:\s+la)?)\s+(?:contr[ôo]?l\w{0,2}|cont[a-zô]{2,5}|visite)\s*$/i);
  // Case de tête « Date du contrôle » dont une case voisine de l'en-tête n'a pas été lue (« Résultat » perdu) : la première
  // case du dessous reste la sienne.
  if (!d) {
    d = dateDansLaColonne(pages, /^\s*date\s+(?:d[uo]|de(?:\s+la)?)\s+(?:contr[ôo]?l\w{0,2}|cont[a-zô]{2,5})\s*$/i, true);
    if (d) confianceDate = 0.88;
  }
  // « Contrôle du | Résultat | Prochain contrôle avant le » : l'en-tête de la case sans le mot « date ».
  d ??= dateDansLaColonne(pages, /^\s*(?:contr[ôo]le|visite)\s+du\s*$/i);
  // Procès-verbal de contre-visite en cases : « Date de la contre-visite | Date du contrôle initial ». La colonne voisine
  // prouve que la première est bien le jour de la contre-visite, pas son échéance.
  if (!d && /date\s+du\s+contr[ôo]le\s+initial|visite\s+initiale\s+du|contr[ôo]le\s+initial\s+du/i.test(pages.join('\n'))) d = dateDansLaColonne(pages, /^\s*date\s+de\s+la\s+contre[- ]?visite\s*$/i);
  // Même en-tête, une case du dessous perdue (kilométrage illisible) : la case de tête garde sa date.
  if (!d && /proc[èe]s[- ]verbal\s+de\s+contre[- ]?visite/i.test(pages.join('\n'))) {
    d = dateDansLaColonne(pages, /^\s*date\s+de\s+la\s+contre[- ]?v[a-z]{0,6}\s*$/i, true);
    if (d) confianceDate = 0.88;
  }
  if (!d) {
    // Procès-verbal en cases : « Date de 1re mise en circulation | Date du contrôle » au-dessus, les deux dates dessous.
    // La mise en circulation précède toujours le contrôle : la date du contrôle est la plus récente de la ligne.
    // En-tête sur plusieurs lignes : « Date du » en haut de la case, « contrôle » deux lignes plus bas, d'autres cases entre.
    const dates = datesSousEnTete(pages, /date\s+du\s*\|?\s*(?:contr[ôo]le|visite)|\bdate\s+du\b(?:\s+\S+){1,6}?\s+contr[ôo]le\b|\bcontr[ôo]le\b[^\n]*\bcompteur\b/i)
      .sort((a, b) => (lireDate(b.groupes[0]) ?? '').localeCompare(lireDate(a.groupes[0]) ?? ''))
      // La date de la colonne « Prochain contrôle … avant le » ou « Limite de validité » n'est jamais celle du contrôle, même
      // quand la case du contrôle est illisible (« 1104/2025 ») et qu'elle reste seule sur la ligne.
      .filter((t) => { const v = dateDansLaColonne(pages, /prochain|validit[ée]|limite/i); return !v || v.page !== t.page || v.debut !== t.debut; })
      // Une date posée sous son propre libellé de validité (« Date limite de validité » seul sur la ligne du dessus), lue
      // quand la case du contrôle est illisible (« 14105/2025 »), n'est pas celle du contrôle.
      .filter((t) => !/prochain|vali?d?it[ée]|limite/i.test((pages[t.page - 1] ?? '').slice(0, t.debut).split('\n').slice(-2, -1)[0] ?? ''));
    confianceDate = 0.88;
    // Une case « Limite de validité » dans l'en-tête (parfois lue sur la ligne du dessus) : la date la plus récente de la
    // ligne peut être l'échéance, pas le contrôle. Elle est écartée si elle tombe dans la fenêtre d'une validité, et la date
    // retenue n'est que proposée : rien ne prouve plus quelle case est laquelle.
    const enTete = dates[0] ? (pages[dates[0].page - 1] ?? '').slice(0, dates[0].debut).split('\n').slice(-4).join('\n') : '';
    if (dates.length >= 2 && /validit[ée]|\blimite\b|prochain/i.test(enTete)) {
      const j = (Date.parse(lireDate(dates[0]!.groupes[0])!) - Date.parse(lireDate(dates[1]!.groupes[0])!)) / 864e5;
      if (j > 150 && j <= 5 * 366) dates.shift();
      confianceDate = CONFIANCE_REPAREE;
    }
    // Une seule date sous l'en-tête, mais pas dans la case « Date du … » : cette case est illisible (pli, tache) et la date
    // lue appartient à une colonne plus à droite (souvent la limite de validité, même quand son en-tête est mal lu).
    const seule = dates.length === 1 ? dates[0]! : null;
    if (seule) {
      const texte = pages[seule.page - 1] ?? '';
      const dessus = texte.slice(0, seule.debut).split('\n');
      const bas = (dessus.pop() ?? '') + texte.slice(seule.debut).split('\n')[0];
      const haut = dessus.slice(-3).reverse().find((l) => /\bdate\s+du\b/i.test(l)) ?? '';
      const cases = (l: string) => l.split(/\s{2,}|\t|\|/).map((c) => c.trim()).filter(Boolean);
      const rang = cases(haut).findIndex((c) => /\bdate\s+du\b/i.test(c));
      const caseDate = cases(bas).findIndex((c) => c.includes(seule.groupes[0]!));
      if (rang >= 0 && cases(haut).length >= 2 && caseDate > rang) confianceDate = CONFIANCE_REPAREE;
      // « 19/05/2010  27/03/20 » sous « Date de 1re mise en circulation | Date du contrôle » : la date du contrôle, plus à
      // droite, a perdu son année (reflet). La seule date entière est la mise en circulation : rien n'est retenu.
      const apres = texte.slice(seule.fin).split('\n')[0] ?? '';
      const avantEnTete = dessus.slice(-4).join('\n');
      if (/(?<![\d/.-])\d{1,2}[/.-]\d{1,2}[/.-]\d{0,3}(?![\d/.-])/.test(apres) && /circulation|1\s?[eè]?re?\s+mise/i.test(avantEnTete)) dates.length = 0;
    }
    d = dates[0] ?? null;
  }
  if (!d) {
    // « Contrôle effectué le 12/03/2026 », ou une ligne « Date : 12/03/2026 » seule : sur un procès-verbal, c'est le jour du contrôle.
    // « Fait à La Rochelle, le 09/09/2025 » : le procès-verbal est signé le jour du contrôle.
    d = chercher(pages, new RegExp(String.raw`contr[ôo]le\s+(?:effectu[ée]|r[ée]alis[ée])\s+le\s+(${DATE_LONGUE})`, 'i')) ?? chercher(pages, new RegExp(String.raw`(?:^|\n)[ \t]*date\s*[:.]?\s*(${DATE_LONGUE})`, 'i'))
      ?? chercher(pages, new RegExp(String.raw`(?:^|\n)[ \t]*fait\s+[àa]\s+[A-ZÀ-Ý][^\n,\d]{1,40},?\s+le\s+(${DATE_LONGUE})`, 'i'));
    confianceDate = 0.85;
  }
  // Libellés des cases illisibles (photo floue, petits caractères) : deux dates dont la seconde tombe exactement la veille
  // d'un anniversaire de la première (un, deux ou cinq ans, ou deux mois pour une contre-visite) sont le jour du contrôle et
  // son échéance. Rien d'autre sur un procès-verbal ne tombe ainsi ; les deux sont seulement proposées.
  let parPaire = false;
  if (!d) {
    const paire = paireControleEcheance(pages);
    // PV de contre-visite : l'échéance court depuis le contrôle initial, pas depuis la contre-visite. Le jour de la contre-visite
    // est la seule autre date dans les cent jours qui suivent ; sinon rien n'est retenu.
    if (paire && /proc[èe]s[- ]verbal\s+de\s+contre[- ]?visite/i.test(pages.join('\n'))) {
      const initial = Date.parse(lireDate(paire.groupes[0])!);
      const apres = [...new Set(toutesDates(pages).map((x) => x.date).filter((x) => { const j = (Date.parse(x) - initial) / 864e5; return j > 0 && j <= 100; }))];
      const cv = apres.length === 1 ? toutesDates(pages).find((x) => x.date === apres[0]) : undefined;
      if (cv) { d = cv.t; confianceDate = CONFIANCE_REPAREE; parPaire = true; }
    } else if (paire) { d = paire; confianceDate = CONFIANCE_REPAREE; parPaire = true; }
  }
  // « Contrôle précédent | Ce contrôle » : une colonne rappelle la visite d'avant. Sur la ligne de la date, le contrôle du
  // jour est la date la plus récente ; l'ordre des colonnes n'est pas sûr, elle est seulement proposée.
  if (d && PRECEDENT.test(pages.join('\n'))) {
    // Position de la date elle-même : la trouvaille peut commencer par le saut de ligne qui précède son libellé.
    const texte = pages[d.page - 1] ?? '';
    const ici = Math.max(d.debut, texte.indexOf(d.groupes[0] ?? '', d.debut));
    const debutLigne = texte.lastIndexOf('\n', ici - 1) + 1, finLigne = texte.indexOf('\n', ici) < 0 ? texte.length : texte.indexOf('\n', ici);
    const memeLigne = toutesDates(pages).filter((x) => x.t.page === d!.page && x.t.debut >= debutLigne && x.t.debut < finLigne);
    const recente = [...memeLigne].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (recente && new Set(memeLigne.map((x) => x.date)).size > 1) { d = recente.t; confianceDate = Math.min(confianceDate, CONFIANCE_REPAREE); }
  }
  const dateCt = lireDate(d?.groupes[0]) ?? lireDate(chercher(pages, new RegExp(String.raw`\bdate\b[^\n\d]{0,24}?(${DATE_LONGUE})`, 'i'))?.groupes[0]);
  if (d && dateCt) faits.push(fait('ct.date', { type: 'date', date: dateCt }, d, confianceDate, dateCt));
  faits.push(...identifiants(pages, dateCt));
  faits.push(...kilometrage(pages, dateCt));
  const cv = chercher(pages, /proc[eè]s[- ]verbal de contre[- ]visite|nature du contr[ôo]le\s*:\s*contre[- ]visite/i);
  if (cv) faits.push(fait('ct.nature', { type: 'texte', texte: 'contre_visite' }, cv, 0.95, dateCt));
  const centre = chercher(pages, /(?:^|\n)[ \t]*centre\s*(?:de\s+contr[ôo]le)?\s*[:.]\s*([^\n]+)/i);
  if (centre?.groupes[0]) faits.push(fait('ct.centre', { type: 'texte', texte: avantColonne(centre.groupes[0]) }, centre, 0.8, dateCt));

  // Le résultat suit son libellé, sur la ligne ou, dans un procès-verbal en cases, sur les lignes du dessous.
  const res = chercher(pages, /r[ée]su[il]?t?at(?:\s+du\s+contr[ôo]le|\s+de\s+la\s+contre[- ]?visite)?\s*[:.|]?\s*([^\n]*(?:\n[^\n]*){0,3})/i);
  let resultatLu: string | null = null;
  let abstenu = false;
  if (res?.groupes[0]) {
    const [brute = '', ...dessous] = res.groupes[0].split('\n');
    // Libellé abîmé par la lecture (« Résultat du cor vre : A ») : on repart après les deux-points.
    // Sauf quand la ligne commence déjà par le résultat : « A  Limite de validité : 11/03/2028 » porte un autre libellé plus loin.
    const surLaLigne = /^\s*(?:\(?[ASR]\)?(?:\s|$)|d[ée]fav|fav|accept)/i.test(brute) ? brute : brute.replace(/^[^:|\n]{0,24}:/, '');
    // Code du procès-verbal : A = favorable, S = défavorable (défaillance majeure, contre-visite), R = défavorable (défaillance critique).
    const code = surLaLigne.replace(/^\s*À/, 'A').match(/^\s*\(?([ASR])\)?(?=\s*$|\s*[-–—:(|]|\s+(?:date|limite|prochain|contre|validit|nature)\b)/i)?.[1]?.toUpperCase();
    const lire = (brut: string): string | null => {
      if (/d[ée]fav[o0]rable[^\n]*critique/.test(brut)) return 'defavorable_critique';
      if (/d[ée]fav[o0]rable/.test(brut)) return 'defavorable_majeure';
      // « DE FAV0RABLE », « DÉ-FAVORABLE » : le mot coupé par la lecture reste défavorable ; « non favorable », « pas favorable » : on s'abstient.
      if (/\bd[ée][\s.-]{1,3}fav[o0]rable/.test(brut)) return 'defavorable_majeure';
      if (/\b(?:non|pas|in)[\s.-]{0,3}fav[o0]rable/.test(brut)) return null;
      // « FAV0RABLE » : un O lu zéro.
      if (/\bfav[o0]rable/.test(brut)) return 'favorable';
      // Anciens procès-verbaux : « ACCEPTE (A) ».
      if (/\baccept[ée]/.test(brut)) return 'favorable';
      return null;
    };
    // Résultat en cases à cocher (« ☐ A Favorable  ☒ S Défavorable … ☐ R Défavorable … ») : les trois libellés sont imprimés,
    // seule la case cochée compte. Plusieurs résultats sur la ligne sans une seule case cochée lisible : on s'abstient.
    const enCases = (brut: string): string | null | undefined => {
      if ((brut.match(/(?:^|[^a-zà-ÿ])(?:d[ée][\s.-]{0,3})?fav[o0]rable/g) ?? []).length < 2) return undefined;
      const morceaux = brut.split(/(?=[☐☑☒□▢■▣⊠✓✔✗✘]|\[\s*[x✓]?\s*\]|(?:^|\s)x\s)/);
      const coches = morceaux.filter((m) => /^\s*(?:[☑☒■▣⊠✓✔✗✘]|\[\s*[x✓]\s*\]|x\s)/.test(m));
      if (coches.length !== 1) return null;
      const choix = coches[0]!.replace(/^\s*(?:[☑☒■▣⊠✓✔✗✘]|\[\s*[x✓]\s*\]|x\s)\s*/, '');
      return lire(choix) ?? ({ a: 'favorable', s: 'defavorable_majeure', r: 'defavorable_critique' } as Record<string, string>)[choix.match(/^\(?([asr])\b/)?.[1] ?? ''] ?? null;
    };
    const coche = enCases(surLaLigne.toLowerCase());
    abstenu = coche === null;
    resultatLu = coche !== undefined ? coche : lire(surLaLigne.toLowerCase()) ?? (code === 'R' ? 'defavorable_critique' : code === 'S' ? 'defavorable_majeure' : code === 'A' ? 'favorable' : null);
    // Sur la ligne : « contre-visite » sans le mot « défavorable » suffit. Dessous : seul le mot du résultat compte.
    if (!resultatLu && !abstenu && /contre[- ]visite/.test(surLaLigne.toLowerCase()) && !/^[^:]*\|/.test(surLaLigne)) resultatLu = 'defavorable_majeure';
    if (!resultatLu && !abstenu) {
      const suite = dessous.join('\n').toLowerCase();
      resultatLu = lire(suite) ?? (suite.match(/(?:^|\n)[\s|]*\(?([asr])\)?(?=\s*[-–—|]|\s+\d{1,2}[/.-]\d)/)?.[1] === 'a' ? 'favorable' : null);
      if (resultatLu === 'defavorable_majeure' && /d[ée]favorable[^]*critique/.test(suite) && !/majeure/.test(suite)) resultatLu = 'defavorable_critique';
    }
  }

  // Libellé de la case non lu (petits caractères) : « A - FAVORABLE », « S - DÉFAVORABLE … » en début de ligne, la lettre
  // du code puis le mot qui lui correspond, ne se trouvent que dans la case du résultat.
  let resSansLibelle: Trouvaille | null = null;
  if (!resultatLu && !abstenu) {
    // En début de ligne ou en tête d'une case (« 14/05/2025  87 650 km  A - FAVORABLE »).
    resSansLibelle = chercher(pages, /(?:^|\n|[ \t]{2,}|\|)[ \t|]*(?:(A)\s*[-–—]\s*FAV[O0]RABLE|([SR])\s*[-–—]\s*D[ÉE]FAV[O0]RABLE([^\n]*))/)
      // « Favorable (A) », « Défavorable (S) » : le mot puis la lettre du code entre parenthèses, en début de ligne.
      ?? (() => {
        const t = chercher(pages, /(?:^|\n)[ \t|]*(?:(FAV[O0]RABLE)\s*\(A\)|D[ÉE]FAV[O0]RABLE\s*\(([SR])\)([^\n]*))/i);
        return t ? { ...t, groupes: [t.groupes[0] ? 'A' : undefined, t.groupes[1]?.toUpperCase(), t.groupes[2]] } : null;
      })();
    // Une légende des codes (« A - FAVORABLE  S - DÉFAVORABLE …  R - … », sur une ou plusieurs lignes) cite les trois :
    // dès que deux codes différents sont écrits ainsi, rien ne dit lequel est le résultat, on s'abstient.
    const codes = new Set([...pages.join('\n').matchAll(/(?:^|\n|[ \t]{2,}|\|)[ \t]*([ASR])\s*[-–—]\s*(?:D[ÉE])?FAV[O0]RABLE/g)].map((m) => m[1]));
    if (codes.size > 1) resSansLibelle = null;
    const g = resSansLibelle?.groupes;
    if (g?.[0]) resultatLu = 'favorable';
    else if (g?.[1]) resultatLu = g[1] === 'R' || /critique/i.test(g[2] ?? '') ? 'defavorable_critique' : 'defavorable_majeure';
  }

  // Défaillances : lignes « 1.2.3.a.1 Libellé » rangées sous un intertitre de gravité,
  // ou portant la gravité sur la ligne elle-même.
  pages.forEach((texte, p) => {
    let gravite = null as GraviteCt | null;
    let position = 0;
    for (const ligneEntiere of texte.split('\n')) {
      let debut = position;
      position += ligneEntiere.length + 1;
      let ligne = ligneEntiere;
      // « Défadiances majeures », « Défalances mineures » : le titre abîmé par une photo du soir reste un titre.
      const titre = ligne.match(/d[ée]fa[a-z]{2,5}nces?\s+(mineure|majeure|critique)s?/i);
      if (titre?.[1]) {
        gravite = titre[1].toLowerCase() as GraviteCt;
        // « Défaillances majeures : 1.4.1.a Frein de stationnement … » : la première défaillance suit son titre sur la ligne.
        const suite = ligne.match(/d[ée]fa[a-z]{2,5}nces?\s+(?:mineure|majeure|critique)s?\s*:\s*(?=\d+\.\d)/i);
        if (!suite) continue;
        debut += (suite.index ?? 0) + suite[0].length;
        ligne = ligne.slice((suite.index ?? 0) + suite[0].length);
      }
      const m = ligne.match(/^\s*(\d+\.\d+(?:\.\d+)*(?:\.?[a-z])?(?:\.\d+)?)\s+(.+?)\s*(?:\((mineure|majeure|critique)\))?\s*$/i);
      if (!m?.[1] || !m[2]) continue;
      const g = (m[3]?.toLowerCase() as GraviteCt | undefined) ?? gravite;
      if (!g) continue;
      faits.push({
        predicat: 'ct.defaut',
        valeur: { type: 'defaut_ct', code: m[1], libelle: typographique(m[2].trim()), gravite: g },
        dateEffet: dateCt,
        nature: 'releve',
        confiance: 0.9,
        preuve: { page: p + 1, extrait: ligne.trim(), debut, fin: debut + ligne.length },
      });
    }
  });

  // Résultat : celui du procès-verbal ; s'il manque, une défaillance majeure ou critique le rend défavorable,
  // mais seulement proposé (confiance sous le seuil) : l'utilisateur le confirme.
  const defauts = faits.filter((f) => f.valeur.type === 'defaut_ct');
  const graves = defauts.filter((f) => f.valeur.type === 'defaut_ct' && f.valeur.gravite !== 'mineure');
  const critique = defauts.some((f) => f.valeur.type === 'defaut_ct' && f.valeur.gravite === 'critique');
  // Un « défavorable » sans précision, avec une défaillance critique listée, est traité comme critique : c'est le plus prudent.
  if (resultatLu === 'defavorable_majeure' && critique) resultatLu = 'defavorable_critique';
  if (res && resultatLu && !resSansLibelle) faits.push(fait('ct.resultat', { type: 'texte', texte: resultatLu }, res, 0.95, dateCt));
  else if (resSansLibelle && resultatLu) faits.push(fait('ct.resultat', { type: 'texte', texte: resultatLu }, resSansLibelle, 0.9, dateCt));
  else if (graves[0]?.preuve) {
    faits.push({
      predicat: 'ct.resultat', valeur: { type: 'texte', texte: critique ? 'defavorable_critique' : 'defavorable_majeure' },
      dateEffet: dateCt, nature: 'releve', confiance: 0.6, preuve: graves[0].preuve,
    });
  }

  // La date limite de contre-visite n'est lue qu'après un libellé qui parle de contre-visite :
  // le « prochain contrôle avant le … » d'un procès-verbal favorable est une date de validité, pas une contre-visite.
  // La date suit le libellé sur la ligne, ou se trouve dessous dans un procès-verbal en cases.
  const jours = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5;
  const DANS_LA_CASE = String.raw`(?:(?! {2}|\t|\|)[^\n\d])*?`;
  // « Validité du visa en cas de contre-visite favorable : jusqu'au … » est l'échéance promise après la contre-visite, pas sa limite.
  const limite = dateApresLibelle(pages, new RegExp(`contre[- ]visite${DANS_LA_CASE}(?:limite|avant|plus\\s+tard|jusqu)|(?:limite|avant|plus\\s+tard|jusqu)${DANS_LA_CASE}contre[- ]visite`, 'i'), /contre[- ]visite\s+favorable/i);
  const dateLimite = lireDate(limite?.groupes[0]);
  // Une contre-visite se fait dans les deux mois : une date hors de cette fenêtre est une erreur de lecture, on s'abstient.
  if (limite && dateLimite && (!dateCt || (jours(dateCt, dateLimite) > 0 && jours(dateCt, dateLimite) <= 100))) {
    // Sans date du contrôle, la fenêtre des deux mois ne peut pas être vérifiée : la limite est proposée, à confirmer.
    faits.push(fait('ct.date_limite_contre_visite', { type: 'date', date: dateLimite }, limite, dateCt ? 0.9 : CONFIANCE_REPAREE, dateCt));
  }
  const validite = dateDansLaColonne(pages, /^\s*(?:date\s+)?li(?:m|rn)ite\s+de\s+validit[ée](?:\s+du\s+(?:contr[ôo]le|visa))?\s*$/i) ?? dateApresLibelle(pages, /(?:prochain|pro[a-z]{2,4}n)\s+contr[ôo]le\s+(?:technique\s+)?(?:p[ée]riodique\s+)?(?:[àa]\s+effectuer\s+)?(?:avant|au\s+plus\s+tard)|prochaine\s+visite\s+(?:technique\s+)?(?:p[ée]riodique\s+)?(?:avant|au\s+plus\s+tard)|prochain\s+contr[ôo]le\s*:|(?:date\s+)?limite\s+du\s+(?:prochain\s+contr[ôo]le|pro(?:c|ch\w*)?[ \t]*(?=\n))|li(?:m|rn)ite\s+de\s+validit[ée]|(?:^|\n)[ \t]*validit[ée]\s*:|validit[ée]\s+du\s+(?:contr[ôo]le|visa)|valable\s+jusqu.au|validit[ée]\s+jusqu.au/i, /contre[- ]visite/i);
  const dateValidite = lireDate(validite?.groupes[0]);
  // Validité : entre six mois et cinq ans après le contrôle (un an pour un utilitaire, deux pour une voiture, cinq pour une collection).
  // Un contrôle défavorable n'a pas de validité : « validité du visa en cas de contre-visite favorable : jusqu'au … » est une
  // promesse sous condition, pas une échéance.
  const defavorable = faits.some((f) => f.predicat === 'ct.resultat' && f.valeur.type === 'texte' && f.valeur.texte !== 'favorable');
  const sousCondition = /\ben\s+cas\s+de\b|\bsi\s+(?:la\s+)?contre[- ]visite|contre[- ]visite\s+favorable/i.test(validite?.extrait ?? '');
  if (validite && dateValidite && !defavorable && !sousCondition && (!dateCt || (jours(dateCt, dateValidite) > 150 && jours(dateCt, dateValidite) <= 5 * 366))) {
    faits.push(fait('ct.date_validite', { type: 'date', date: dateValidite }, validite, 0.9, dateCt));
  }
  // Libellé illisible : si une seule date du document tombe dans la fenêtre que le résultat impose, c'est l'échéance.
  // Elle est seulement proposée (confiance sous le seuil), l'utilisateur la confirme.
  const resultatRetenu = faits.find((f) => f.predicat === 'ct.resultat')?.valeur;
  const resultatEffectif = resultatRetenu?.type === 'texte' ? resultatRetenu.texte : null;
  if (dateCt && resultatEffectif && !faits.some((f) => f.predicat === 'ct.date_validite' || f.predicat === 'ct.date_limite_contre_visite')) {
    const favorable = resultatEffectif === 'favorable';
    // La date du prochain contrôle complémentaire pollution (utilitaires) n'est pas l'échéance du contrôle périodique.
    const candidates = toutesDates(pages).filter(({ date, t }) => { const j = jours(dateCt, date); return !/compl[ée]mentaire/i.test(contexte(pages, t).ligne) && (favorable ? j > 150 && j <= 5 * 366 : j > 0 && j <= 100); });
    if (candidates.length && new Set(candidates.map((c) => c.date)).size === 1) {
      faits.push(fait(favorable ? 'ct.date_validite' : 'ct.date_limite_contre_visite', { type: 'date', date: candidates[0]!.date }, candidates[0]!.t, parPaire ? CONFIANCE_REPAREE : 0.8, dateCt));
    }
  }
  // « Contre-visite à effectuer avant le 0/os/z026 » : la date imprimée est illisible, mais la loi la fixe à deux mois du
  // contrôle (la veille de l'anniversaire, comme sur les procès-verbaux). Seulement proposée, seulement si le libellé est lu
  // et qu'aucune date n'y est lue : une date lue mais impossible reste une erreur de lecture, on s'abstient.
  // « Conte-viste à efectuer avant le assé ce dél » : libellé abîmé lui aussi.
  const limiteIllisible = /\bco\w{0,3}e[- ]?vi(?:si|s|i)te\b[^\n]{0,40}?(?:avant|limite|plus\s+tard)\b[^\n\d]{0,12}[\dOoSsZz/]/i;
  // Sans libellé du tout (ligne de suite à donner illisible), un résultat défavorable lu en toutes lettres suffit : la loi fixe
  // la contre-visite dans les deux mois, quelle que soit la gravité.
  const defavorableLu = faits.some((f) => f.predicat === 'ct.resultat' && f.confiance >= 0.9 && f.valeur.type === 'texte' && f.valeur.texte !== 'favorable');
  const sansLibelle = defavorableLu && !/\bco\w{0,3}e[- ]?vi(?:si|s|i)te\b[^\n]{0,40}?(?:avant|limite|plus\s+tard)\b/i.test(pages.join('\n'));
  if (dateCt && defavorable && !cv && !dateLimite && !faits.some((f) => f.predicat === 'ct.date_limite_contre_visite') && (limiteIllisible.test(pages.join('\n')) || sansLibelle)) {
    const [a, m, j] = dateCt.split('-').map(Number) as [number, number, number];
    const x = new Date(Date.UTC(a, m - 1 + 2, j));
    if (x.getUTCDate() === j) {
      const t = chercher(pages, /(co\w{0,3}e[- ]?vi(?:si|s|i)te[^\n]*)/i) ?? (sansLibelle ? faits.find((f) => f.predicat === 'ct.resultat') && chercher(pages, /((?:d[ée]favorable|\b[RS]\s?-\s?d)[^\n]*)/i) : null);
      // « avant le 32/13/2026 » : une date entière lue, mais impossible ; ce n'est pas un libellé sans date, on s'abstient.
      // La date proposée est calculée, pas lue : elle le dit (nature « calcul »).
      if (t && !/\d{1,2}\s?[/.-]\s?\d{1,2}\s?[/.-]\s?\d{4}/.test(t.groupes[0] ?? '')) faits.push(fait('ct.date_limite_contre_visite', { type: 'date', date: new Date(x.getTime() - 864e5).toISOString().slice(0, 10) }, t, CONFIANCE_REPAREE, dateCt, 'calcul'));
    }
  }
  // Un procès-verbal périodique est valable un, deux, trois (deux-roues) ou cinq ans, jusqu'à la veille de la date anniversaire (ou ce jour-là).
  // Quand une date du document est exactement la validité d'un contrôle daté à un chiffre près de celui retenu
  // (« 21/07/2024 » pour un contrôle lu « 22/01/2022 » au lieu de « 22/07/2022 »), ce chiffre est probablement mal lu :
  // la date du contrôle n'est que proposée. Pas après une contre-visite, dont la validité part du contrôle initial.
  const ctDate = faits.find((f) => f.predicat === 'ct.date');
  if (ctDate?.valeur.type === 'date' && !cv) {
    const debut = ctDate.valeur.date;
    const unChiffre = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
    const douteuse = toutesDates(pages).filter(({ date }) => date > debut).some(({ date }) => {
      const lendemain = new Date(Date.parse(date) + 864e5).toISOString().slice(0, 10);
      // Le contrôle que cette date validerait, pour chaque durée de validité.
      const origines = [1, 2, 3, 5].flatMap((ans) => [date, lendemain].map((x) => `${Number(x.slice(0, 4)) - ans}${x.slice(4)}`));
      return !origines.includes(debut) && origines.some((x) => unChiffre(debut, x));
    });
    if (douteuse) ctDate.confiance = Math.min(ctDate.confiance, CONFIANCE_REPAREE);
  }
  faits.push(...rappelConstructeur(pages, dateCt, defauts));
  // Visite volontaire ou contrôle complémentaire pollution : ni l'une ni l'autre ne repousse l'échéance du contrôle
  // périodique. On garde la voiture, le compteur et l'échéance si elle est imprimée ; jamais « contrôle favorable ce jour ».
  const texte = pages.join('\n');
  if (HORS_PERIODIQUE.test(texte) || (HORS_PERIODIQUE_PROBABLE.test(texte) && !PERIODIQUE_DIT.test(texte))) {
    return faits.filter((f) => !f.predicat.startsWith('ct.') || (f.predicat === 'ct.date_validite' && f.confiance >= 0.9));
  }
  return faits;
}

/** Saisie en langage naturel : voir langage.ts. */
export function extraireTexteLibre(texte: string, aujourdhui: string, sansCompteur = false): FaitExtrait[] {
  return extraireLangageNaturel(texte, aujourdhui, sansCompteur);
}

/** Ticket de station ou reçu de recharge. */
function extraireTicketEnergie(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  // « LE 27/12/25 A 18:04:51 » : sur un ticket de caisse l'année tient souvent sur deux chiffres ; l'heure qui suit la désigne.
  const d = chercher(pages, /(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/) ?? chercher(pages, /(?<![\d/.-])(\d{1,2}[/.-]\d{1,2}[/.-]\d{2})(?!\d)\s*(?:[àa]\s*)?\d{1,2}\s?[h:]\s?\d{2}/i);
  const date = lireDate(d?.groupes[0]);
  const kwh = chercher(pages, /(\d+(?:[.,]\d+)?)\s*kwh\b/i);
  const litres = chercher(pages, /(?:volume|quantit[ée])?\s*[:.]?\s*(\d+(?:[.,]\d+)?)\s*(?:l|litres?)\b/i);
  // « TOTAL 29, 68 EUR » : une espace lue après la virgule, tolérée seulement quand la monnaie suit et qu'aucun total ordinaire n'est lu.
  const total = chercher(pages, /(?:total|montant|[àa] payer)\s*(?:ttc)?\s*[:.]?\s*(\d+(?:[.,]\d{2}))\s*(?:€|eur)?/i) ?? chercher(pages, /(?:total|montant|[àa] payer)\s*(?:ttc)?\s*[:.]?\s*(\d+, \d{2})\s*(?:€|eur)/i);
  const q = kwh ?? litres;
  if (!q?.groupes[0]) return faits;
  const quantite = Number(q.groupes[0].replace(',', '.'));
  // Total décalé d'une ligne par un pli : le montant égal à quantité × prix unitaire, écrit sur le ticket, est le total.
  let centimes = lireMontant(total?.groupes[0]);
  const prixUnitaire = Number(chercher(pages, /(\d[.,]\d{3})\s*(?:€|eur)?\s*\/\s*(?:l|kwh)\b/i)?.groupes[0]?.replace(',', '.'));
  if (centimes === null && prixUnitaire > 0) {
    const calcule = chercherTout(pages, /(?<![\d.,])(\d{1,3}[.,]\d{2})(?![\d.,])/).find((t) => Math.abs((lireMontant(t.groupes[0]) ?? -9) - quantite * prixUnitaire * 100) <= 1);
    centimes = lireMontant(calcule?.groupes[0]);
  }
  const texte = pages.join('\n').toLowerCase();
  const vecteur = kwh ? 'electricite' : /gazole|diesel|b7/.test(texte) ? 'gazole' : /e85/.test(texte) ? 'e85' : /gpl/.test(texte) ? 'gpl' : /sp95|sp98|e10|sans plomb/.test(texte) ? 'essence' : 'carburant';
  faits.push({
    predicat: 'energie.plein', dateEffet: date, nature: 'releve', confiance: date ? 0.88 : 0.6, preuve: preuveDe(q),
    valeur: { type: 'plein', vecteur, quantite, unite: kwh ? 'kWh' : 'L', centimes, complet: !kwh, lieu: kwh ? 'public' : 'station' },
  });
  return faits;
}

/**
 * Attestation d'assurance (ou avis d'échéance) : assureur, numéro de contrat, période de validité.
 * La cotisation indiquée n'est pas une dépense : rien ne prouve qu'elle a été payée.
 */
const HEURE = String.raw`(?:\s+[àa]\s+\d{1,2}\s?[h:]\s?\d{0,2})?`;

function extraireAttestationAssurance(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  let periode =
    // « du 01/04/2025 à 0 h 00 au 31/03/2026 à 24 h 00 » : l'heure peut suivre chaque date.
    chercher(pages, new RegExp(String.raw`(?:valable|validit[ée]|p[ée]riode|garanti)[^\n]{0,40}?du\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})${HEURE}\s+au\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})`, 'i')) ??
    chercher(pages, new RegExp(String.raw`\bdu\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})${HEURE}\s+au\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})`, 'i'));
  // « Période  01/01/2026 - 31/12/2026 » : les deux dates séparées d'un tiret, juste après le libellé.
  periode ??= chercher(pages, new RegExp(String.raw`(?:valable|validit[ée]|p[ée]riode)[^\n\d]{0,25}?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})${HEURE}\s*[-–—]\s*(?:au\s+)?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})`, 'i'));
  // Carte verte en cases : « 1. Valable du / Valid from   au / to » en en-tête, les deux dates seules en tête de la ligne du dessous.
  periode ??= chercher(pages, new RegExp(String.raw`valable\s+du\b(?![^\n]*\d{1,2}[/.-]\d{1,2}[/.-]\d{4})[^\n]*?\bau\b[^\n]*\n[ \t]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})[ \t]+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})(?![\d/.-])`, 'i'));
  // Mémo en colonnes : « Date d'effet 15/09/2025    Date d'échéance 14/09/2026 », sur la même ligne ou la suivante.
  periode ??= chercher(pages, new RegExp(String.raw`(?:date d.?\s?effet|prise d.?\s?effet|effet\s+le)\s*[:.]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})[^\n]{0,60}?(?:\n[^\n]{0,40}?)?(?:date d.?\s?)?[ée]ch[ée]ance\s*[:.]?\s*(?:le\s+)?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})`, 'i'));
  // Même ligne, libellé de gauche abîmé (« Dase d'eter 15/09/2025    Date d'échéance 14/09/2026 ») : rien ne dit que c'est
  // la date d'effet plutôt que celle d'édition, la période n'est que proposée.
  let sure = true;
  if (!periode) {
    periode = chercher(pages, new RegExp(String.raw`(?:^|\n)[ \t]*da\w{2}\s+d\S{0,7}\s*[:.]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})[ \t]{2,}date\s+d.?\s?[ée]ch[ée]ance\s*[:.]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})`, 'i'));
    sure = false;
  }
  const debut = lireDate(periode?.groupes[0]);
  const fin = lireDate(periode?.groupes[1]);
  // Une période incohérente n'est pas retenue : mieux vaut s'abstenir que dater faux.
  if (periode && debut && fin && fin > debut) {
    const confiance = sure ? 0.92 : CONFIANCE_REPAREE;
    faits.push(fait('assurance.debut', { type: 'date', date: debut }, periode, confiance, debut));
    faits.push(fait('assurance.fin', { type: 'date', date: fin }, periode, confiance, debut));
  }
  faits.push(...identifiants(pages, debut));
  const assureur = chercher(pages, /(?:^|\n)[ \t]*(?:assureur|soci[ée]t[ée] d.assurance|compagnie)\s*[:.]\s*([^\n]+)/i);
  if (assureur?.groupes[0]) faits.push(fait('assurance.assureur', { type: 'texte', texte: assureur.groupes[0].trim() }, assureur, 0.85, debut));
  const contrat = chercher(pages, /(?:n°|num[ée]ro|no)\s*(?:de\s+)?(?:contrat|police|soci[ée]taire)\s*[:.]?\s*([A-Z0-9][A-Z0-9 /-]{3,24}[A-Z0-9])/i);
  if (contrat?.groupes[0]) faits.push(fait('assurance.contrat', { type: 'texte', texte: contrat.groupes[0].trim() }, contrat, 0.88, debut));
  const cotisation = chercher(pages, /(?:cotisation|prime)\s*(?:annuelle)?\s*(?:ttc)?\s*[:.]?\s*(\d[\d\s .]*[.,]\d{2})\s*(?:€|eur)/i);
  const centimes = lireMontant(cotisation?.groupes[0]);
  if (cotisation && centimes !== null) faits.push(fait('assurance.cotisation', { type: 'montant', centimes, devise: 'EUR' }, cotisation, 0.85, debut, 'declaration_tiers'));
  return faits;
}

/**
 * Avis de contravention (amende forfaitaire) : dates, montants indiqués, points, infraction, plaque.
 * Aucun montant n'est une dépense : seul l'utilisateur indique ensuite qu'il a payé.
 */
function extraireAvisContravention(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const DATE = '(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4})';
  let infraction = chercher(pages, new RegExp(`(?:date (?:et heure )?de l.?infraction|infraction (?:constat[ée]e|commise|relev[ée]e)|infraction du|constat[ée]e)[^\\n]{0,30}?(?:le\\s+|:\\s*|[ \\t]{2,}|\\t|(?<=infraction)[ \\t])${DATE}`, 'i'));
  const envoi = chercher(pages, new RegExp(`(?:date d.envoi(?: de l.avis)?|date de l.avis|avis envoy[ée] le|envoy[ée] le|date d.[ée]dition|[ée]dit[ée] le)\\s*[:.]?\\s*(?:le\\s+)?${DATE}`, 'i'));
  const dateEnvoi = lireDate(envoi?.groupes[0]);
  // Avis en rubriques : « DESCRIPTION DE L'INFRACTION » puis, dessous, « Le 23/08/2025 à 16 h 47 ». Un jour et une heure,
  // sous ce titre : le moment de l'infraction. Jamais après l'envoi de l'avis.
  if (!infraction) {
    const sousTitre = chercher(pages, new RegExp(`infraction[ \\t]*\\n[ \\t]*le\\s+${DATE}\\s+[àa]\\s+\\d{1,2}\\s?[h:]`, 'i'));
    const jour = lireDate(sousTitre?.groupes[0]);
    if (sousTitre && jour && (!dateEnvoi || jour <= dateEnvoi)) infraction = sousTitre;
  }
  // « 1 L'INFRACTION » puis « Date et heure : le 14/03/2026 à 08 h 12 » sur la ligne suivante : même chose.
  if (!infraction) {
    const rubrique = chercher(pages, new RegExp(`infraction[ \\t]*\\n[ \\t]*date et heure\\s*:?\\s*(?:le\\s+)?${DATE}\\s+[àa]\\s+\\d{1,2}\\s?[h:]`, 'i'));
    const jour = lireDate(rubrique?.groupes[0]);
    if (rubrique && jour && (!dateEnvoi || jour <= dateEnvoi)) infraction = rubrique;
  }
  const dateInfraction = lireDate(infraction?.groupes[0]);
  // Un envoi antérieur à l'infraction est incohérent : on s'abstient plutôt que de dater faux.
  const envoiValide = dateEnvoi && (!dateInfraction || dateEnvoi >= dateInfraction);
  const dateDoc = dateInfraction ?? (envoiValide ? dateEnvoi : null);
  if (infraction && dateInfraction) faits.push(fait('contravention.date_infraction', { type: 'date', date: dateInfraction }, infraction, 0.9, dateInfraction));
  if (envoi && dateEnvoi && envoiValide) faits.push(fait('contravention.date_envoi', { type: 'date', date: dateEnvoi }, envoi, 0.9, dateDoc));
  const numero = chercher(pages, /(?:n°|num[ée]ro|no)\s*(?:de\s+l.)?avis\s*[:.]?\s*(\d(?:[\d ]{8,16})\d)/i);
  if (numero?.groupes[0]) faits.push(fait('contravention.numero', { type: 'texte', texte: numero.groupes[0].replace(/\s+/g, '') }, numero, 0.88, dateDoc));
  const libelle = chercher(pages, /(?:nature de l.infraction|infraction|motif)\s*:\s*([^\n]{5,140})/i);
  if (libelle?.groupes[0]) faits.push(fait('contravention.infraction', { type: 'texte', texte: libelle.groupes[0].trim() }, libelle, 0.82, dateDoc));
  const MONTANT = '(\\d{1,4}(?:[.,]\\d{2})?)\\s*(?:€|eur(?:os)?)';
  const montant = (predicat: string, motif: RegExp) => {
    const t = chercher(pages, motif);
    const centimes = lireMontant(t?.groupes[0]);
    if (t && centimes !== null && centimes > 0) faits.push(fait(predicat, { type: 'montant', centimes, devise: 'EUR' }, t, 0.88, dateDoc, 'declaration_tiers'));
    return centimes;
  };
  const mi = montant('contravention.montant_minore', new RegExp(`(?:amende|montant)?\\s*(?:forfaitaire\\s+)?minor[ée]e?[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
  const fo = montant('contravention.montant_forfaitaire', new RegExp(`(?:amende|montant)\\s+[ft]orfaitaire(?!\\s+(?:minor|major))[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
  const ma = montant('contravention.montant_majore', new RegExp(`(?:amende|montant)?\\s*(?:forfaitaire\\s+)?major[ée]e?[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
  // Barème en tableau : les trois intitulés sur une ligne, les trois montants sur la suivante, dans le même ordre
  // (« Amende forfaitaire minorée  Amende forfaitaire  Amende forfaitaire majorée » puis « 45 €  68 €  180 € »).
  if (fo === null) {
    const M = `(?<![\\d.,])${MONTANT}`;
    const bareme = chercher(pages, new RegExp(`minor[ée]e?[ \\t]{2,}(?:amende\\s+)?forfaitaire[ \\t]{2,}(?:amende\\s+)?(?:forfaitaire\\s+)?major[ée]e?[ \\t]*\\n[ \\t]*${M}[^\\n€]{0,30}?${M}[^\\n€]{0,30}?${M}`, 'i'));
    const [a, b, c] = (bareme?.groupes ?? []).map((g) => lireMontant(g));
    if (bareme && a && b && c && a < b && b < c) {
      faits.push(fait('contravention.montant_forfaitaire', { type: 'montant', centimes: b, devise: 'EUR' }, bareme, 0.88, dateDoc, 'declaration_tiers'));
      if (mi === null) faits.push(fait('contravention.montant_minore', { type: 'montant', centimes: a, devise: 'EUR' }, bareme, 0.88, dateDoc, 'declaration_tiers'));
      if (ma === null) faits.push(fait('contravention.montant_majore', { type: 'montant', centimes: c, devise: 'EUR' }, bareme, 0.88, dateDoc, 'declaration_tiers'));
    }
  }
  // Montants incohérents entre eux : on retire ceux qui ne respectent pas minorée < forfaitaire < majorée.
  if ((mi !== null && fo !== null && mi >= fo) || (fo !== null && ma !== null && fo >= ma) || (mi !== null && ma !== null && mi >= ma)) {
    for (let i = faits.length - 1; i >= 0; i--) if (faits[i]!.predicat.startsWith('contravention.montant_')) faits.splice(i, 1);
  }
  const points = chercher(pages, /(?:retrait\s+(?:de\s+)?(\d{1,2})\s+points?|(\d{1,2})\s+points?\s+(?:retir[ée]s?|en jeu))/i);
  const nbPoints = points ? Number(points.groupes[0] ?? points.groupes[1]) : NaN;
  if (points && nbPoints >= 1 && nbPoints <= 12) faits.push(fait('contravention.points', { type: 'nombre', nombre: nbPoints, unite: 'points' }, points, 0.85, dateDoc));
  faits.push(...identifiants(pages, dateDoc));
  return faits;
}

/**
 * Avis de paiement d'un forfait post-stationnement (FPS) : une redevance de la commune, pas une amende.
 * Ses délais courent depuis la réception de l'avis : la date limite imprimée sur l'avis est lue quand elle y figure.
 */
function extraireAvisFps(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const DATE = '(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4})';
  const lire = (motif: RegExp) => { const t = chercher(pages, motif); const d = lireDate(t?.groupes[0]); return t && d ? { t, d } : null; };
  const constat = lire(new RegExp(`(?:date (?:et heure )?(?:du constat|du stationnement)|constat[ée] le|stationnement (?:constat[ée] )?le|constat d.(?:absence|insuffisance)[^\\n\\d]{0,50}?\\ble)[^\\n\\d]{0,20}?${DATE}`, 'i'));
  const avis = lire(new RegExp(`(?:date (?:de l.avis|d.[ée]mission|d.envoi)(?: de paiement)?|avis (?:[ée]mis|envoy[ée]) le|[ée]mis le)[^\\n\\d]{0,20}?${DATE}`, 'i'));
  const limite = lire(new RegExp(`(?:date limite(?: de paiement)?|[àa] payer avant le|avant le|au plus tard le)[^\\n\\d]{0,20}?${DATE}`, 'i'));
  const dateDoc = constat?.d ?? avis?.d ?? toutesDates(pages)[0]?.date ?? null;
  if (constat) faits.push(fait('stationnement.date_constat', { type: 'date', date: constat.d }, constat.t, 0.88, constat.d));
  // Un avis daté d'avant le stationnement, ou une limite d'avant l'avis, est une lecture fausse : on s'abstient.
  if (avis && (!constat || avis.d >= constat.d)) faits.push(fait('stationnement.date_avis', { type: 'date', date: avis.d }, avis.t, 0.88, dateDoc));
  if (limite && (!avis || limite.d > avis.d) && (!constat || limite.d > constat.d)) faits.push(fait('stationnement.date_limite', { type: 'date', date: limite.d }, limite.t, 0.85, dateDoc));
  const lieu = chercher(pages, /(?:lieu|adresse)(?: du (?:constat|stationnement))?\s*:\s*([^\n]{4,80})/i);
  if (lieu?.groupes[0]) faits.push(fait('stationnement.lieu', { type: 'texte', texte: lieu.groupes[0].trim() }, lieu, 0.8, dateDoc));
  const numero = chercher(pages, /(?:n°|num[ée]ro|no)\s*(?:de\s+l.)?(?:avis|fps)\s*[:.]?\s*(\d(?:[\d ]{8,24})\d)/i);
  if (numero?.groupes[0]) faits.push(fait('stationnement.numero', { type: 'texte', texte: numero.groupes[0].replace(/\s+/g, '') }, numero, 0.85, dateDoc));
  const MONTANT = '(\\d{1,4}(?:[.,]\\d{2})?)\\s*(?:€|eur(?:os)?)';
  const somme = (motif: RegExp) => { const t = chercher(pages, motif); const c = lireMontant(t?.groupes[0]); return t && c !== null && c > 0 ? { t, c } : null; };
  const minore = somme(new RegExp(`(?:montant|forfait|tarif)?[^\\n\\d]{0,30}minor[ée][^\\n]{0,50}?${MONTANT}`, 'i'));
  // Tolère un « forfait de » mal lu (feuille froissée) : « Montant du foait d post-stationnemen: 35,00 € ».
  const forfait = somme(new RegExp(`(?:montant|forfait)\\b(?:(?!minor)[^\\n\\d]){0,25}?(?:post[- ]?station\\w*|fps|à payer|dû)(?!\\s*minor)[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
  // Paiement déjà fait déduit (horodateur, paiement immédiat) : « Forfait 50,00 € … Montant dû 46,00 € ». La somme à payer est
  // celle qui reste due, plus petite que le forfait.
  const reste = somme(new RegExp(`(?:^|\\n|\\s{2})[ \\t]*montant\\s+(?:restant\\s+)?(?:d[ûùu]|[àa] payer|[àa] r[ée]gler)(?![\\p{L}])(?!\\s*minor)[^\\n\\d]{0,20}?${MONTANT}`, 'iu'));
  const fps = forfait && reste && reste.c < forfait.c ? reste : forfait;
  // Une déduction lue (« Déduction … - 4,00 € », « déjà réglé … 2,50 € ») sans le montant restant dû : le forfait n'est pas la
  // somme à payer, il n'est que proposé.
  const deduction = fps === forfait && somme(new RegExp(`(?:d[ée]duction|d[ée]j[àa] (?:r[ée]gl[ée]|pay[ée]))[^\\n\\d]{0,40}?-?\\s?${MONTANT}`, 'i'));
  // Feuille froissée : « Montant à régler » seul sur sa ligne, puis une ligne au libellé illisible qui finit par le montant
  // (« Mtan40,00€ »). Proposé à confirmer, et seulement s'il dépasse le montant minoré lu par ailleurs.
  const suite = fps ? null : somme(new RegExp(`(?:^|\\n)[ \\t]*montant [àa] r[ée]gler[ \\t]*\\n(?!.*(?:minor|major))[^\\n\\d]{0,60}?${MONTANT}[ \\t]*(?:\\n|$)`, 'i'));
  if (suite && (!minore || suite.c > minore.c)) faits.push(fait('stationnement.montant', { type: 'montant', centimes: suite.c, devise: 'EUR' }, suite.t, CONFIANCE_REPAREE, dateDoc, 'declaration_tiers'));
  if (fps) faits.push(fait('stationnement.montant', { type: 'montant', centimes: fps.c, devise: 'EUR' }, fps.t, deduction ? CONFIANCE_REPAREE : 0.88, dateDoc, 'declaration_tiers'));
  if (minore && (!fps || minore.c < fps.c)) faits.push(fait('stationnement.montant_minore', { type: 'montant', centimes: minore.c, devise: 'EUR' }, minore.t, 0.88, dateDoc, 'declaration_tiers'));
  faits.push(...identifiants(pages, dateDoc));
  return faits;
}

/** Prédicats qui portent la date du document lui-même : elle ne peut pas être dans l'avenir. */
// La première immatriculation non plus ne peut pas être à venir (« X.1 1803/2027 » pris pour elle sur une photo du soir).
const DATES_DU_DOCUMENT = new Set(['document.date', 'ct.date', 'vehicule.date_premiere_immatriculation']);

/**
 * Faits d'un document. Avec la date du jour, une date de document située dans l'avenir est écartée : c'est un
 * chiffre mal lu (« 2025 » lu « 2028 »). Les travaux restent, sans date, plutôt que datés d'un jour qui n'a pas eu lieu.
 */
/** Sous le seuil d'acceptation d'office (0,6) : une valeur réparée reste à confirmer. */
const CONFIANCE_REPAREE = 0.55;
const enChiffres = (s: string) => s.replace(/[Oo]/g, '0').replace(/[Il]/g, '1');

/**
 * Un seul chiffre mal lu (« 3 410 » pour « 8 410 », « 2028 » pour « 2026 ») ne baisse guère l'assurance du morceau de ligne,
 * mais le moteur doute de ce chiffre-là (`doutes`, voir paddle.ts) : la valeur n'est alors que proposée.
 */
function chiffreDouteux(m: MotOcr, p: { debut: number; fin: number }, texte: string | undefined, valeur: Valeur): boolean {
  if (!m.doutes?.length || !texte) return false;
  // Seuls les chiffres de la valeur elle-même comptent : pas ceux du libellé ni d'un nombre voisin pris dans la même preuve.
  const voulus = chiffresDeLaValeur(valeur);
  if (!voulus.length) return false;
  const debut = Math.max(m.debut, p.debut), fin = Math.min(m.fin, p.fin);
  for (const t of texte.slice(debut, fin).matchAll(/\d(?:[\d .,/\u00a0\u202f-]*\d)?/g)) {
    const chiffres = t[0].replace(/\D/g, '');
    if (!voulus.some((v) => v === chiffres || (chiffres.length >= 3 && v.includes(chiffres)) || (v.length >= 3 && chiffres.includes(v)))) continue;
    for (let i = debut + t.index!; i < debut + t.index! + t[0].length; i++) {
      if (/\d/.test(texte[i] ?? '') && m.doutes.includes(i - m.debut)) return true;
    }
  }
  return false;
}
/** Les chiffres sous lesquels une valeur peut être écrite : « 03/11/2028 » ou « 03/11/28 » pour le 2028-11-03, « 226,80 » pour 22 680 centimes. */
function chiffresDeLaValeur(v: Valeur): string[] {
  if (v.type === 'date') { const [a, mo, j] = v.date.split('-') as [string, string, string]; return [j + mo + a, j + mo + a.slice(2), String(Number(j)) + mo + a]; }
  if (v.type === 'nombre') return [String(Math.round(v.nombre))];
  if (v.type === 'montant') return [String(v.centimes), String(Math.round(v.centimes / 100))];
  if (v.type === 'texte') { const d = v.texte.replace(/\D/g, ''); return d ? [d] : []; }
  return [];
}

/** Assurance du moteur sous laquelle un morceau de ligne n'est pas sûr : sa valeur est proposée, jamais appliquée d'office. */
export const SCORE_MOT_SUR = 0.85;

/**
 * Valeurs lues dans un morceau de ligne dont le moteur n'est pas sûr (« 187644 » pour « 187604 » sur une feuille froissée,
 * page par ailleurs bien lue) : seulement proposées. La confiance moyenne de la page ne voit pas un chiffre douteux ;
 * l'assurance du morceau, si. Sans assurance par morceau (tesseract, texte numérique), rien ne change.
 */
export function selonLesMots(faits: FaitExtrait[], mots: MotOcr[][] | undefined, seuil = SCORE_MOT_SUR, pages?: string[]): FaitExtrait[] {
  if (!mots?.length) return faits;
  return faits.map((f) => {
    const p = f.preuve;
    const page = p ? mots[p.page - 1] : undefined;
    if (!p || !page) return f;
    const douteux = page.some((m) => m.debut < p.fin && m.fin > p.debut && ((m.score !== undefined && m.score < seuil) || chiffreDouteux(m, p, pages?.[p.page - 1], f.valeur)));
    return douteux && f.confiance > CONFIANCE_REPAREE ? { ...f, confiance: CONFIANCE_REPAREE } : f;
  });
}

/**
 * Lettres lues à la place de chiffres sur une photo (« 1O/09/2026 », « 91 2OO km », « 9l 200 ») : remises en chiffres
 * là où seul un chiffre a du sens, dans une date et sur la ligne du compteur. Même longueur : les preuves restent en place.
 */
export function chiffresRepares(page: string): string {
  const dates = page.replace(/(?<![\w/.-])[\dOoIl]{1,2}([/.-])[\dOoIl]{1,2}\1[\dOoIl]{4}(?![\w/-])/g, (d) => ((d.match(/\d/g) ?? []).length >= 4 ? enChiffres(d) : d));
  // Barres obliques lues comme des lettres (« 07l12i2025 ») : deux chiffres, deux chiffres, quatre chiffres, rien d'autre qu'une date.
  // « 07i1zizo25 » : un 2 lu « z » aussi. Quatre vrais chiffres au moins, sinon ce n'est pas une date.
  const chiffreLu = (x: string) => enChiffres(x).replace(/[Zz]/g, '2');
  const barres = dates.replace(/(?<![\w/.-])[\dZz]{2}[/lIi|][\dIlZz]{2}[/lIi|][\dOoZz]{4}(?![\w/-])/g, (d) => ((d.match(/\d/g) ?? []).length >= 4 ? `${chiffreLu(d.slice(0, 2))}/${chiffreLu(d.slice(3, 5))}/${chiffreLu(d.slice(6))}` : d));
  // Barre oblique lue deux fois (« 08/10//2025 ») : la seconde devient un blanc, la date garde sa place.
  const doubles = barres.replace(/(?<![\w/.-])(\d{2})(\/\/?)(\d{2})(\/\/?)(\d{4})(?![\w/-])/g, (d, j, s1, m, s2, a) => (s1.length + s2.length === 2 ? d : `${j}/${s1.length === 2 ? ' ' : ''}${m}/${s2.length === 2 ? ' ' : ''}${a}`));
  return doubles
    .split('\n')
    .map((ligne) => (new RegExp(ETIQUETTE_KM, 'i').test(ligne) ? ligne.replace(/(?<![A-Za-zÀ-ÿ\d])(?=[\dOoIl]*\d)[\dOoIl]{2,3}(?![A-Za-zÀ-ÿ\d])/g, enChiffres) : ligne))
    .join('\n');
}

/**
 * Facture d'un atelier allemand, italien, néerlandais ou anglais (frontaliers) : lue en mots français (langues.ts), puis
 * ses preuves sont replacées sur le texte d'origine. Tout reste proposé, jamais appliqué d'office : la traduction est
 * une déduction. Une somme en francs suisses ou en livres n'est pas un montant en euros, des miles pas des kilomètres :
 * rien n'est dit plutôt qu'une valeur fausse.
 */
/** Raison sociale d'un atelier étranger sur l'une des trois premières lignes, jusqu'à sa forme de société. */
const ATELIER_ETRANGER = /^(?:[^\n]*\n){0,2}[ \t]*((?:\p{Lu}[\p{L}'&.-]*[ \t]){1,5}(?:GmbH|AG|KG|Ltd\.?|Limited|S\.?r\.?l\.?|S\.?p\.?A\.?|B\.?V\.?))(?![\p{L}])/u;

export function extraire(type: TypeDocument, pagesLues: string[], aujourdhui?: string): FaitExtrait[] {
  const faits = extraireSansCoordonnees(type, pagesLues, aujourdhui);
  if (type !== 'facture' && type !== 'devis' && type !== 'pv_ct') return faits;
  // Centre de contrôle sans libellé « Centre : » : son nom est imprimé en tête du procès-verbal.
  if (type === 'pv_ct' && faits.some((f) => f.predicat === 'ct.date') && !faits.some((f) => f.predicat === 'ct.centre')) {
    const t = nomEnTete(pagesLues);
    const date = faits.find((f) => f.predicat === 'ct.date');
    if (t) faits.push(fait('ct.centre', { type: 'texte', texte: t.extrait }, t, 0.75, date?.valeur.type === 'date' ? date.valeur.date : null));
  }
  // Atelier sans mot du métier dans son nom (« MIDI AUTO RAPIDE », « PNEUS OUEST ») : son nom ouvre la facture, en capitales.
  if (type !== 'pv_ct' && !faits.some((f) => f.predicat === 'atelier.nom')) {
    const t = nomEnTete(pagesLues);
    const date = faits.find((f) => f.predicat === 'document.date');
    if (t) faits.push(fait('atelier.nom', { type: 'texte', texte: t.extrait }, t, 0.7, date?.valeur.type === 'date' ? date.valeur.date : null));
  }
  // Adresse, téléphone et site de l'atelier ou du centre, imprimés sous son nom.
  const nom = faits.find((f) => f.predicat === (type === 'pv_ct' ? 'ct.centre' : 'atelier.nom'));
  if (nom) faits.push(...faitsCoordonnees(pagesLues, nom, type === 'pv_ct' ? 'ct.centre' : 'atelier', preuveDe));
  // Papier étranger : tout ce qui en est lu reste proposé.
  return langueDe(pagesLues.join('\n')) ? faits.map((f) => ({ ...f, confiance: Math.min(f.confiance, CONFIANCE_REPAREE) })) : faits;
}

function extraireSansCoordonnees(type: TypeDocument, pagesLues: string[], aujourdhui?: string): FaitExtrait[] {
  const langue = langueDe(pagesLues.join('\n'));
  if (!langue) return extraireEnFrancais(type, pagesLues, aujourdhui);
  const traduites = pagesLues.map((p) => traduire(p, langue));
  const texte = pagesLues.join('\n');
  const faits = extraireEnFrancais(type, traduites.map((t) => t.texte), aujourdhui)
    .filter((f) => !(f.valeur.type === 'montant' && AUTRE_DEVISE.test(texte)) && !(f.predicat.startsWith('odometre.') && EN_MILES.test(texte)))
    .map((f) => {
      const p = f.preuve, t = p ? traduites[p.page - 1] : undefined;
      const origine = p && t ? (() => { const debut = t.versOrigine(p.debut), fin = Math.max(debut, t.versOrigine(p.fin)); return { ...p, debut, fin, extrait: (pagesLues[p.page - 1] ?? '').slice(debut, fin).trim() || p.extrait }; })() : p;
      return { ...f, preuve: origine, confiance: Math.min(f.confiance, CONFIANCE_REPAREE) };
    });
  // « Autohaus Saarblick GmbH », « Dover Road Motors Ltd » : l'atelier se nomme par sa forme de société, en tête de page.
  // Cherché sur le texte d'origine : sa preuve n'a pas à être remise en place.
  if ((type === 'facture' || type === 'devis') && !faits.some((f) => f.predicat === 'atelier.nom')) {
    const nom = chercher(pagesLues.slice(0, 1), ATELIER_ETRANGER);
    const date = faits.find((f) => f.predicat === 'document.date');
    if (nom?.groupes[0]) faits.push(fait('atelier.nom', { type: 'texte', texte: nom.groupes[0].trim() }, nom, CONFIANCE_REPAREE, date?.valeur.type === 'date' ? date.valeur.date : null));
  }
  return faits;
}

function extraireEnFrancais(type: TypeDocument, pagesLues: string[], aujourdhui?: string): FaitExtrait[] {
  const pages = pagesLues.map(chiffresRepares);
  // Une valeur dont l'extrait a dû être réparé est une déduction, pas une lecture nette : sa confiance passe sous le
  // seuil d'acceptation d'office, pour qu'elle reste à confirmer à l'écran.
  const faits = extraireSelonType(type, pages).map((f) => {
    const p = f.preuve as { page?: number; debut?: number; fin?: number } | undefined;
    if (!p || p.page === undefined || p.debut === undefined || p.fin === undefined) return f;
    // Seuls des chiffres sont réparés : un résultat en toutes lettres (« DÉFAVORABLE ») dont l'extrait couvre aussi une
    // date réparée n'en dépend pas.
    if (f.valeur.type === 'texte' && !f.predicat.startsWith('vehicule.')) return f;
    // Les pages des preuves sont numérotées à partir de 1.
    const repare = (pagesLues[p.page - 1] ?? '').slice(p.debut, p.fin) !== (pages[p.page - 1] ?? '').slice(p.debut, p.fin);
    return repare ? { ...f, confiance: Math.min(f.confiance, CONFIANCE_REPAREE) } : f;
  });
  if (!aujourdhui) return faits;
  if (type === 'carte_grise') {
    // Champ X.1 « Visite avant le … » : échéance du contrôle technique imprimée le jour où la carte a été éditée.
    // Encore à venir, elle est sûre (un contrôle passé depuis ne peut que la repousser) ; passée, elle a pu être
    // remplacée par un timbre collé dessus, donc on ne dit rien.
    const x1 = chercher(pages, new RegExp(String.raw`(?:\bX\.?\s?1\b[^\n\d]{0,30}|\bvisite\s+avant\s+le\s+)(${DATE_LONGUE})`, 'i'));
    const limite = lireDate(x1?.groupes[0]);
    if (x1 && limite && limite >= aujourdhui) faits.push(fait('ct.date_validite', { type: 'date', date: limite }, x1, 0.9, null));
  }
  const fausses = new Set(faits.filter((f) => DATES_DU_DOCUMENT.has(f.predicat) && f.valeur.type === 'date' && f.valeur.date > aujourdhui).map((f) => (f.valeur as { date: string }).date));
  if (fausses.size === 0) return faits;
  return faits
    .filter((f) => !(DATES_DU_DOCUMENT.has(f.predicat) && f.valeur.type === 'date' && fausses.has(f.valeur.date)))
    .map((f) => (f.dateEffet && fausses.has(f.dateEffet) ? { ...f, dateEffet: null } : f));
}

/**
 * Étiquette d'atelier collée dans la voiture : « PROCHAINE VIDANGE  Date : 03/2027  ou à : 113 450 km », souvent avec ce qui
 * vient d'être fait (« Vidange faite à 98 450 km le 14/03/2026 »). Une petite photo, une écriture parfois à la main : tout est
 * proposé (CONFIANCE_REPAREE), rien n'est appliqué d'office. Chaque ligne range ses valeurs du côté « à venir » ou « fait » :
 * selon ses propres mots, sinon selon la dernière ligne qui en disait.
 */
const A_VENIR_ETIQUETTE = /prochaine?s?\b|\bnext\b|suivante?\b|[àa]\s+faire|[àa]\s+pr[ée]voir|\bavant\b/i;
const FAIT_ETIQUETTE = /\bfaite?s?\b|effectu[ée]e?s?|r[ée]alis[ée]e?s?|remplac[ée]e?s?(?![a-z])|chang[ée]e?s?(?![a-z])|\bdone\b/i;
const KM_ETIQUETTE = /(?:\bkm\s*[:.]?\s*(\d{1,3}(?:[   .]\d{3})+|\d{4,6})(?![\d,.]))|(?<![\d,.])(\d{1,3}(?:[   .]\d{3})+|\d{4,6})\s*kms?\b/i;
const DATE_ETIQUETTE = /(?<![\d/.-])(?:(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*((?:19|20)\d{2})|(\d{1,2})\s*[/.|Il-]\s*((?:19|20)\d{2})|(?:\bou\s+(?:en\s+)?|\ben\s+)((?:19|20)\d{2}))(?![\d/])/i;

function extraireEtiquetteEntretien(pages: string[]): FaitExtrait[] {
  const texte = pages.join('\n');
  const composant = /distribution|courroie/i.test(texte) ? { id: 'distribution', libelle: 'Prochain remplacement de la distribution' }
    : /vidange|huile|oil/i.test(texte) ? { id: 'vidange', libelle: 'Prochaine vidange' }
    : { id: 'vidange', libelle: 'Prochain entretien' };
  type Releve = { km: number | null; date: string | null; precision: 'jour' | 'mois' | 'annee'; t: Trouvaille | null };
  const prochain: Releve = { km: null, date: null, precision: 'jour', t: null };
  const faitLe: Releve = { km: null, date: null, precision: 'jour', t: null };
  // Le titre dit de quel côté sont les lignes sans mot : « PROCHAINE VIDANGE » ou « KIT DE DISTRIBUTION REMPLACÉ ».
  let cote: Releve | null = null;
  for (const t of chercherTout(pages, /(?:^|\n)([^\n]+)/)) {
    const ligne = t.groupes[0] ?? '';
    if (A_VENIR_ETIQUETTE.test(ligne)) cote = prochain;
    else if (FAIT_ETIQUETTE.test(ligne)) cote = faitLe;
    if (!cote) continue;
    const km = ligne.match(KM_ETIQUETTE);
    const n = km ? Number((km[1] ?? km[2])!.replace(/\D/g, '')) : null;
    if (n !== null && n >= 1000 && n <= 999_999 && cote.km === null) { cote.km = n; cote.t ??= t; }
    const d = ligne.match(DATE_ETIQUETTE);
    if (d && cote.date === null) {
      const [, j, m, a, m2, a2, a3] = d;
      const date = a ? lireDate(`${j}/${m}/${a}`) : a2 && Number(m2) >= 1 && Number(m2) <= 12 ? `${a2}-${m2!.padStart(2, '0')}-01` : a3 ? `${a3}-01-01` : null;
      if (date) { cote.date = date; cote.precision = a ? 'jour' : a2 ? 'mois' : 'annee'; cote.t ??= t; }
    }
  }
  const faits: FaitExtrait[] = [];
  // Ce qui est annoncé vient après ce qui a été fait : sinon une des deux lectures est fausse, on s'abstient.
  const coherent = (faitLe.km === null || prochain.km === null || prochain.km > faitLe.km) && (faitLe.date === null || prochain.date === null || prochain.date > faitLe.date);
  if (!coherent) return detecterVehicule(pages);
  if (prochain.t && (prochain.km !== null || prochain.date !== null)) {
    faits.push(fait('entretien.prochain_annonce', { type: 'echeance_entretien', composant: composant.id, libelle: composant.libelle, km: prochain.km, date: prochain.date, precision: prochain.precision }, prochain.t, CONFIANCE_REPAREE, faitLe.precision === 'jour' ? faitLe.date : null));
  }
  if (faitLe.t && faitLe.date && faitLe.precision === 'jour') {
    faits.push(fait('operation.realisee', { type: 'operation', libelle: composant.id === 'distribution' ? 'Distribution remplacée (étiquette)' : 'Vidange (étiquette)' }, faitLe.t, CONFIANCE_REPAREE, faitLe.date));
    if (faitLe.km !== null) faits.push(fait('odometre.releve', { type: 'nombre', nombre: faitLe.km, unite: 'km' }, faitLe.t, CONFIANCE_REPAREE, faitLe.date));
  }
  return [...faits, ...detecterVehicule(pages)];
}

/**
 * Page de carnet d'entretien tamponnée : « Révision 60 000 km ou 4 ans | 58 912 | 02/04/2024 | cachet », « 11/10/2024 — 126 900 km
 * — vidange », « Annual service 23,410 04/02/2024 ». Seule la dernière révision ou vidange lisible est retenue (date au jour),
 * avec son kilométrage s'il est lu : tout est proposé (CONFIANCE_REPAREE), rien n'est appliqué d'office. Le kilométrage
 * préconisé (« Révision 30 000 km ou 2 ans », « 150 000 km ou 10 ans ») et ce qui est annoncé (« Prochaine visite ») ne comptent pas.
 */
const KM_CARNET = /(?<![\d,.])(\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+|\d{4,6})(?![\d,.]|\s*[\/-]\s*\d)/g;
const PRECONISE_CARNET = /(?:r[ée]vision|entretien|service|visite|vidange)\s+(?:des\s+|de\s+|à\s+)?\d{1,3}(?:[ .,]?\d{3})\s*(?:km|miles?)(?:\s+ou\s+\d{1,2}(?:\s*ans?)?)?|\d{1,3}(?:[ .,]?\d{3})\s*(?:km|miles?)\s+ou\s+\d{1,2}\s*(?:ans?|years?|mois)?/gi;
const OPERATION_CARNET = /\bv[il]d[a-z]{1,3}ge\b|\br[ée]v[a-zé]{2,5}on\b|\boil\s+change\b|\br[ée]vision\b|(?<!d['’ ]\s?)\bentretien\b|\bservice\b|\bvisite\b|\binspection\b/i;
const A_VENIR_CARNET = /prochaine?s?\b|\bnext\b|pr[ée]conis|[àa]\s+(?:faire|pr[ée]voir)|\bdue\b|mise\s+en\s+circulation|immatricul|garantie\s+jusqu/i;
function extraireCarnetEntretien(pages: string[]): FaitExtrait[] {
  const lignes = chercherTout(pages, /(?:^|\n)([^\n]+)/);
  type Entree = { date: string; km: number | null; sorte: 'vidange' | 'revision' | 'visite'; t: Trouvaille };
  // Le plus souvent l'opération précède ou accompagne la date (« Visite n° 3 — Vidange » au-dessus de « Date : … ») ; dans
  // une appli, la date et le kilométrage viennent d'abord et l'opération dessous (« 08/09/2026  61 204 km », « Vidange »).
  const lire = (dessous: boolean): Entree[] => {
  const entrees: Entree[] = [];
  let debutBloc = 0;
  lignes.forEach((t, i) => {
    const ligne = t.groupes[0] ?? '';
    const d = ligne.match(new RegExp(`(?<![\\d/.-])(${DATE_LONGUE})(?![\\d/])`));
    const date = d ? lireDate(d[1]) : null;
    if (!date || A_VENIR_CARNET.test(ligne)) { if (date) debutBloc = i + 1; return; }
    // Le bloc de l'entrée : sa ligne et les deux d'avant (« Visite n° 3 — Vidange », « Km au compteur : 74 205 »), sans
    // remonter au-delà de l'entrée précédente. Un bout de tampon isolé (« AN », « (fictif) ») ne compte pas parmi les deux.
    let haut = i;
    for (let pris = 0; haut > debutBloc && pris < 2; ) {
      haut -= 1;
      if ((lignes[haut]!.groupes[0] ?? '').replace(/[^\p{L}\d]/gu, '').length > 3) pris += 1;
    }
    const suivante = lignes[i + 1]?.groupes[0] ?? '';
    const bloc = dessous
      ? [ligne, ...(suivante && !new RegExp(DATE_LONGUE).test(suivante) && !A_VENIR_CARNET.test(suivante) ? [suivante] : [])]
      : lignes.slice(haut, i + 1).map((x) => x.groupes[0] ?? '');
    debutBloc = i + 1;
    const operation = [...bloc].reverse().find((l) => OPERATION_CARNET.test(l) && !A_VENIR_CARNET.test(l));
    if (!operation) return;
    // Sur la ligne datée, le kilométrage le plus proche avant la date (« Révision 60004 58 912 02/04/2024 »), sinon le premier
    // après (« 11/10/2024 — 126 900 km — vidange ») ; sur les lignes d'avant, le dernier.
    const kmsDe = (l: string) => (A_VENIR_CARNET.test(l) ? [] : [...l.replace(PRECONISE_CARNET, (x) => ' '.repeat(x.length)).replace(new RegExp(DATE_LONGUE, 'g'), (x) => ' '.repeat(x.length)).matchAll(KM_CARNET)])
      .filter((m) => !/^\d{5}$/.test(m[1]!) || !/^\s+[A-Z][A-Z-]{2,}\b/.test(m.input!.slice(m.index! + m[0].length)))
      // Code postal du tampon (« 35000 RENNES ») ; échéance ronde du plan d'entretien mal lue (« 60 000 »).
      .map((m) => ({ n: Number(m[1]!.replace(/\D/g, '')), i: m.index! })).filter(({ n }) => n >= 1000 && n <= 999_999 && n % 5000 !== 0);
    const surLaLigne = kmsDe(ligne), avantDate = surLaLigne.filter((k) => k.i < d!.index!);
    const choisi = avantDate.at(-1) ?? surLaLigne[0] ?? (dessous ? undefined : bloc.slice(0, -1).reverse().map((l) => kmsDe(l).at(-1)).find((k) => k));
    const kms = choisi ? [choisi.n] : [];
    // « Visite » ou « inspection » seule : un contrôle, pas une révision (qui vaut vidange pour le rappel).
    const mots = bloc.join(' ');
    const sorte = /v[il]d[a-z]{1,3}ge|\bhuile\b|\boil\b/i.test(mots) ? 'vidange' : /r[ée]v[a-zé]{2,5}on|(?<!d['’ ]\s?)\bentretien\b|\bservice\b/i.test(mots.replace(/carnet\s+d.?\s?entretien/gi, '')) ? 'revision' : 'visite';
    entrees.push({ date, km: kms[0] ?? null, sorte, t });
  });
  return entrees;
  };
  // La lecture qui rattache une opération au plus grand nombre de dates l'emporte ; à égalité, l'opération au-dessus.
  const avant = lire(false), dessous = lire(true);
  const entrees = dessous.length > avant.length ? dessous : avant;
  if (!entrees.length) return detecterVehicule(pages);
  // La dernière révision ou vidange ; une simple visite seulement s'il n'y a rien d'autre.
  const parDate = [...entrees].sort((a, b) => b.date.localeCompare(a.date));
  const derniere = parDate.find((e) => e.sorte !== 'visite') ?? parDate[0]!;
  // Une entrée plus ancienne à un kilométrage plus haut : une des lectures est fausse, le kilométrage n'est pas proposé.
  const dernierKm = derniere.km;
  const km = dernierKm !== null && entrees.every((e) => e.km === null || e.date >= derniere.date || e.km < dernierKm) ? dernierKm : null;
  const faits = [fait('operation.realisee', { type: 'operation', libelle: derniere.sorte === 'vidange' ? 'Vidange (carnet)' : derniere.sorte === 'revision' ? 'Révision (carnet)' : 'Visite (carnet)' }, derniere.t, CONFIANCE_REPAREE, derniere.date)];
  if (km !== null) faits.push(fait('odometre.releve', { type: 'nombre', nombre: km, unite: 'km' }, derniere.t, CONFIANCE_REPAREE, derniere.date));
  return [...faits, ...detecterVehicule(pages)];
}

function extraireSelonType(type: TypeDocument, pages: string[]): FaitExtrait[] {
  switch (type) {
    case 'carte_grise':
      return extraireCarteGrise(pages);
    case 'facture':
      return extraireFactureOuDevis(pages, false);
    case 'devis':
      return extraireFactureOuDevis(pages, true);
    case 'pv_ct':
      return extrairePvCt(pages);
    case 'attestation_assurance':
      return extraireAttestationAssurance(pages);
    case 'avis_contravention':
      return extraireAvisContravention(pages);
    case 'avis_fps':
      return extraireAvisFps(pages);
    case 'ticket_energie':
      return extraireTicketEnergie(pages);
    case 'releve_csv':
      return extraireCsvEnergie(pages.join('\n'));
    case 'etiquette_entretien':
      return extraireEtiquetteEntretien(pages);
    case 'carnet_entretien':
      return extraireCarnetEntretien(pages);
    default:
      return [];
  }
}
