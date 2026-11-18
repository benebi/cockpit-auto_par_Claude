import type { FaitExtrait } from './outils.js';

/**
 * Repérage robuste du véhicule dans n'importe quel document, même mal lu par l'OCR d'une photo :
 * plaques SIV (AB-123-CD) et anciennes plaques FNI (1234 AB 56), VIN, avec correction des confusions
 * typiques de la lecture optique (G/6, B/8, S/5, O/0, I/1, Z/2…).
 *
 * Chaque candidat garde l'extrait exact qui le justifie et une confiance : un candidat corrigé
 * ou trouvé hors de toute étiquette (« Immatriculation », « VIN »…) est moins sûr, il sera proposé, pas imposé.
 */

export interface Candidat {
  valeur: string;
  format: 'siv' | 'fni' | 'vin';
  confiance: number;
  page: number;
  debut: number;
  fin: number;
  extrait: string;
  /** Nombre de caractères corrigés (confusions OCR). */
  corrections: number;
  etiquete: boolean;
}

// Lettres jamais attribuées dans le SIV : I, O, U. « SS » et « WW » en tête existent (WW = provisoire), on les garde.
const LETTRE_SIV = /^[A-HJ-NP-TV-Z]$/;
const VERS_LETTRE: Record<string, string> = { '0': 'D', '1': 'L', '2': 'Z', '4': 'A', '5': 'S', '6': 'G', '7': 'T', '8': 'B', 'O': 'D', 'U': 'V', 'I': 'L' };
const VERS_CHIFFRE: Record<string, string> = { 'O': '0', 'D': '0', 'Q': '0', 'I': '1', 'L': '1', '|': '1', 'T': '7', 'Z': '2', 'S': '5', 'B': '8', 'G': '6', 'A': '4' };

/** Étiquettes qui annoncent une plaque, juste avant elle (même ligne). */
// Champ A de la carte grise : « A. », « A: », ou « A » suivi d'une espace juste avant la plaque.
const ETIQUETTE_PLAQUE = /(immat\w*|plaque|n°\s*d.immatriculation|v[ée]hicule|(?:^|\n)\s*a[.:]|(?:^|\n)[ \t]*a[ \t]+$)[^\n]{0,40}$/i;
const ETIQUETTE_VIN = /(\bvin\b|n°\s*(?:de\s*|dans\s*la\s*)?s[ée]rie(?:\s*du\s*type)?|num[ée]ro\s*(?:de\s*)?s[ée]rie|ch[aâ]ssis|n°\s*d.identification|num[ée]ro\s*d.identification|(?:^|\n)\s*e[.:,]?)[^\n]{0,25}$/i;

/**
 * Mise en page en tableau : l'étiquette est dans la ligne d'en-tête, juste au-dessus de la valeur
 * (« Immatriculation   Date 1ère mise en circulation » puis « EK-209-PD   15/06/2016 »).
 * La ligne d'en-tête ne porte elle-même aucune valeur (pas de suite de trois chiffres).
 */
function etiquetteAuDessus(texte: string, debut: number, etiquette: RegExp): boolean {
  const finLigne = texte.lastIndexOf('\n', debut - 1);
  if (finLigne < 0) return false;
  const ligne = texte.slice(texte.lastIndexOf('\n', finLigne - 1) + 1, finLigne);
  return etiquette.test(ligne) && !/\d{3}/.test(ligne);
}
// « Iemmatriculation » : l'en-tête de case mal lu (petits caractères).
const ENTETE_PLAQUE = /immat\w*|\w*mmatric\w*|\bplaque\b/i;
const ENTETE_VIN = /\bvin\b|n°\s*(?:de\s*|dans\s*la\s*)?s[ée]rie|ch[aâ]ssis|n°\s*d.identification|num[ée]ro\s*d.identification/i;

function corriger(brut: string, attendu: 'lettre' | 'chiffre'): { texte: string; corrections: number } | null {
  let texte = '';
  let corrections = 0;
  for (const c of brut.toUpperCase()) {
    if (attendu === 'chiffre') {
      if (/\d/.test(c)) texte += c;
      else if (VERS_CHIFFRE[c]) { texte += VERS_CHIFFRE[c]; corrections++; }
      else return null;
    } else {
      if (LETTRE_SIV.test(c)) texte += c;
      else if (VERS_LETTRE[c]) { texte += VERS_LETTRE[c]; corrections++; }
      else return null;
    }
  }
  return { texte, corrections };
}

/** Plaques SIV, y compris mal lues : « F6-417-RM », « EK 209 PD », « DX-731-1B ». */
export function repererPlaques(pages: string[]): Candidat[] {
  const candidats: Candidat[] = [];
  pages.forEach((texte, p) => {
    // Trois groupes 2-3-2 de caractères alphanumériques (ou confusables), séparés par tiret, espace, point ou rien.
    const motif = /(?:(?<![\p{L}\p{N}])|(?<=\p{Ll})(?=[A-HJ-NP-TV-Z]{2}-\d{3}-[A-HJ-NP-TV-Z]{2}(?![\p{L}\p{N}])))([\p{L}\p{N}|]{2})(\s?[-–—.]\s?|\s)?([\p{L}\p{N}|]{3})(\s?[-–—.]\s?|\s)?([\p{L}\p{N}|]{2})(?![\p{L}\p{N}])/gu;
    // Recherche à chaque position : un faux départ (« Immat FT » lu comme 2-3-2) ne doit pas avaler le début de la vraie plaque.
    const trouves: RegExpExecArray[] = [];
    for (let m = motif.exec(texte); m; m = motif.exec(texte)) { trouves.push(m); motif.lastIndex = m.index + 1; }
    for (const m of trouves) {
      const [extrait, g1, s1, g2, s2, g3] = m as unknown as [string, string, string | undefined, string, string | undefined, string];
      // Collée à un mot en minuscules (étiquette mal lue : « vécAD-643-JR ») : seule une plaque écrite sans faute, avec ses tirets, est acceptée.
      const collee = /\p{Ll}/u.test(texte[(m.index ?? 0) - 1] ?? '');
      if (collee && !/^[A-HJ-NP-TV-Z]{2}-\d{3}-[A-HJ-NP-TV-Z]{2}$/.test(extrait)) continue;
      const a = corriger(g1, 'lettre'), n = corriger(g2, 'chiffre'), b = corriger(g3, 'lettre');
      if (!a || !n || !b || n.texte === '000') continue;
      const corrections = a.corrections + n.corrections + b.corrections;
      // Au moins deux vrais chiffres au milieu et trois vraies lettres autour : sinon c'est un mot ou un nombre.
      const vraisChiffres = [...g2].filter((c) => /\d/.test(c)).length;
      const vraiesLettres = [...g1 + g3].filter((c) => /\p{L}/u.test(c)).length;
      if (vraisChiffres < 2 || vraiesLettres < 3 || corrections > 2) continue;
      const tirets = /[-–—]/.test(s1 ?? '') && /[-–—]/.test(s2 ?? '');
      const majuscules = (g1 + g3) === (g1 + g3).toUpperCase();
      // Sans tirets, il faut des majuscules (« le 123 du » n'est pas une plaque).
      if (!tirets && !majuscules) continue;
      if (!tirets && !s1 !== !s2 && !/[-–—]/.test((s1 ?? "") + (s2 ?? ""))) continue;
      const debut = m.index ?? 0;
      const etiquete = ETIQUETTE_PLAQUE.test(texte.slice(Math.max(0, debut - 60), debut)) || etiquetteAuDessus(texte, debut, ENTETE_PLAQUE);
      let confiance = tirets ? 0.86 : s1 ? 0.74 : 0.68;
      if (etiquete) confiance += 0.11;
      confiance -= corrections * 0.12;
      if (!etiquete && corrections) confiance -= 0.08;
      candidats.push({
        valeur: `${a.texte}-${n.texte}-${b.texte}`, format: 'siv', confiance: arrondi(confiance), page: p + 1,
        debut, fin: debut + extrait.length, extrait, corrections, etiquete,
      });
    }
    // Certificat d'immatriculation : la lettre du champ « A » collée à la plaque, seule sur sa ligne (« ART-925-XV »).
    for (const m of texte.matchAll(/^[ \t]*A([A-HJ-NP-TV-Z]{2}-\d{3}-[A-HJ-NP-TV-Z]{2})[ \t]*$/gmu)) {
      const debut = (m.index ?? 0) + m[0].indexOf(m[1]!);
      candidats.push({ valeur: m[1]!, format: 'siv', confiance: 0.8, page: p + 1, debut, fin: debut + m[1]!.length, extrait: m[1]!, corrections: 1, etiquete: false });
    }
    // Plaque écrite sans faute, avec ses tirets, mais collée au nombre qui la suit sur une feuille froissée
    // (« GK-771-VN316 m » pour « GK-771-VN · 31 256 km ») : proposée, à confirmer.
    for (const m of texte.matchAll(/(?<![\p{L}\p{N}-])([A-HJ-NP-TV-Z]{2}-\d{3}-[A-HJ-NP-TV-Z]{2})(?=\d)/gu)) {
      const debut = m.index ?? 0;
      candidats.push({ valeur: m[1]!, format: 'siv', confiance: 0.8, page: p + 1, debut, fin: debut + m[1]!.length, extrait: m[1]!, corrections: 1, etiquete: false });
    }
    // Anciennes plaques FNI : « 3456 RS 29 », « 123 ABC 75 », « 45 AB 2A », « 812 QZ 974 ».
    // « 1.4 HDI 70 » (cylindrée, motorisation, puissance) n'en est pas une : ni après un chiffre et sa virgule, ni un nom de moteur.
    const fni = /(?<![\p{L}\p{N}]|\d[.,])(\d{1,4})[ -]([A-Z]{1,3})[ -](\d{2}|2A|2B|97[1-6])(?![\p{L}\p{N}])/gu;
    for (const m of texte.matchAll(fni)) {
      const [extrait, chiffres, lettres, dep] = m as unknown as [string, string, string, string];
      if (chiffres.length + lettres.length < 3 || /[IOU]/.test(lettres.slice(0, 1)) && lettres.length === 1) continue;
      // « 1234 CV 75 » est une vraie plaque : CV, CH, KW (puissance) ne sont écartés que hors d'un libellé d'immatriculation.
      const libellePlaque = /(?:immat\w*|plaque)[^\n]{0,40}$/i.test(texte.slice(Math.max(0, (m.index ?? 0) - 60), m.index ?? 0));
      if (MOTORISATION.test(lettres) || (PUISSANCE.test(lettres) && !libellePlaque)) continue;
      const departement = Number(dep);
      if (!Number.isNaN(departement) && (departement < 1 || departement > 95 || departement === 20)) continue;
      const debut = m.index ?? 0;
      // Procès-verbal en cases : « Immatriculation » en tête de colonne, la plaque en début de ligne juste dessous.
      const sousEnTete = (debut === 0 || texte[debut - 1] === '\n') && etiquetteAuDessus(texte, debut, ENTETE_PLAQUE);
      const etiquete = ETIQUETTE_PLAQUE.test(texte.slice(Math.max(0, debut - 60), debut)) || sousEnTete;
      // Hors étiquette, ce format se confond avec des adresses ou des références : on s'abstient.
      if (!etiquete) continue;
      candidats.push({
        valeur: `${chiffres} ${lettres} ${dep}`, format: 'fni', confiance: 0.88, page: p + 1,
        debut, fin: debut + extrait.length, extrait, corrections: 0, etiquete,
      });
    }
  });
  return trier(candidats);
}

/** Noms de motorisation suivis de leur puissance (« HDI 70 », « TDI 90 », « DCI 85 ») : jamais les lettres d'une plaque FNI. */
const MOTORISATION = /^(?:HDI|TDI|DCI|CDI|CRDI|TCE|TSI|TFSI|VTI|THP|GTI|PURETECH|BLUEHDI|ECOBLUE|TDCI|JTD|JTDM|MJT|SCE|TCI)$/;
/** Unités de puissance (« 110 CV 16 », « 66 KW 90 ») : lettres possibles d'une vraie plaque FNI, écartées seulement hors libellé. */
const PUISSANCE = /^(?:CV|KW|CH)$/;

const CHIFFRE_RESSEMBLANT: Record<string, string> = { S: '5', B: '8', Z: '2', G: '6', D: '0', U: '0', T: '7', L: '1', A: '4' };

const POIDS_VIN = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const VALEUR_VIN: Record<string, number> = Object.fromEntries(
  [...'ABCDEFGHJKLMNPRSTUVWXYZ'].map((c) => [c, [1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 7, 9, 2, 3, 4, 5, 6, 7, 8, 9]['ABCDEFGHJKLMNPRSTUVWXYZ'.indexOf(c)]!]),
);

/** Chiffre de contrôle (ISO 3779, obligatoire en Amérique du Nord, fréquent ailleurs). */
export function cleVinCorrecte(vin: string): boolean {
  let s = 0;
  for (let i = 0; i < 17; i++) s += (/\d/.test(vin[i]!) ? Number(vin[i]) : VALEUR_VIN[vin[i]!] ?? 0) * POIDS_VIN[i]!;
  const cle = s % 11 === 10 ? 'X' : String(s % 11);
  return vin[8] === cle;
}

/**
 * Codes constructeur (WMI, trois premiers caractères du VIN) des marques courantes en France. Un code inconnu à un
 * caractère près d'un seul code connu, par une confusion de lecture plausible (« WWW » pour « WVW »), est corrigé, et le
 * VIN n'est alors que proposé : la correction vient d'une liste, pas du document.
 */
const WMI_CONNUS = new Set([
  'VF1', 'VF2', 'VF3', 'VF6', 'VF7', 'VF8', 'VR1', 'VR3', 'VR7', 'VNK', 'VNV', 'VSS', 'VSK', 'VS6', 'VS7', 'VWV', 'UU1', 'UU6',
  'WVW', 'WV1', 'WV2', 'WVG', 'WAU', 'WUA', 'WBA', 'WBS', 'WBY', 'WMW', 'WDB', 'WDD', 'WDC', 'WDF', 'W1K', 'W1N', 'W1V', 'WME',
  'W0L', 'W0V', 'WF0', 'WP0', 'WP1', 'TMB', 'TMA', 'TMK', 'TRU', 'TSM', 'ZFA', 'ZFF', 'ZAR', 'ZCF', 'ZAP', 'ZDM', 'SAL', 'SAJ',
  'SCC', 'SB1', 'SJN', 'SHH', 'SHS', 'YV1', 'YS3', 'JTD', 'JTE', 'JTN', 'JTM', 'JT1', 'JN1', 'JMZ', 'JHM', 'JMB', 'JSA', 'JS1',
  'JYA', 'JH2', 'KNA', 'KNE', 'KMH', 'KMF', 'NMT', 'NLH', 'LSJ', 'LRW', 'XLR', 'MAL', 'VLU', 'VXK', 'VXE', 'VJ1',
  // Moins courants, gardés pour qu'ils ne soient jamais « corrigés » vers un voisin (VS5, Renault en Espagne, n'est pas VSS).
  'VS5', 'VSY', 'VSX', 'VSA', 'VSE', 'WMA', 'WKK', 'WJM', 'VF4', 'VF9', 'VFA', 'VG5', 'VBK', 'ZHW', 'ZAM', 'ZLA', 'SAR', 'SFD',
  'TMP', 'TMT', 'TCC', 'YS2', 'YS4', 'YV2', 'YV4', 'LVS', 'LFV', 'LGX', 'LB3', 'MA1', 'MA3', 'MBH', 'KL1', 'KLA', 'KNC', 'KND',
  'KNM', 'JF1', 'JF2', 'JKA', 'JMY', 'JN3', 'JN8', 'NM0', 'NM4', 'VNE',
]);
const CONFUSIONS = ['WV', 'UV', '0DOQ', '1IL', '8B', '5S', '2Z', '6G', '7T'];
const confondus = (a: string, b: string) => CONFUSIONS.some((g) => g.includes(a) && g.includes(b));

function wmiCorrige(vin: string): string | null {
  const wmi = vin.slice(0, 3);
  if (WMI_CONNUS.has(wmi)) return null;
  const voisins = [...WMI_CONNUS].filter((w) => [...w].filter((c, i) => c !== wmi[i]).length === 1 && [...w].every((c, i) => c === wmi[i] || confondus(c, wmi[i]!)));
  return voisins.length === 1 ? voisins[0]! + vin.slice(3) : null;
}

/** VIN : 17 caractères (sans I, O, Q), éventuellement coupés par une espace ou mal lus (O→0, I→1, Q→0). */
export function repererVins(pages: string[]): Candidat[] {
  const candidats: Candidat[] = [];
  pages.forEach((texte, p) => {
    const motif = /(?<![\p{L}\p{N}])([A-Z0-9](?:[A-Z0-9]| (?=[A-Z0-9]{3})){16,19})(?![\p{L}\p{N}])/gu;
    // Collé à son libellé en minuscules (« N° de châssisWF0JXXGAHJKA52318 ») : les dix-sept caractères d'un seul tenant.
    const colles = texte.matchAll(/(?<=\p{Ll})([A-Z0-9]{17})(?![\p{L}\p{N}])/gu);
    for (const m of [...texte.toUpperCase().matchAll(motif), ...colles]) {
      const extrait = m[1]!;
      let compact = extrait.replace(/ /g, '');
      // La lettre du champ « E » du certificat lue avec le numéro (« E VF1… ») n'en fait pas partie.
      // En début de ligne, ce « E » est le libellé du numéro (point non lu) : le numéro est étiqueté et n'est pas coupé.
      const champE = compact.length === 18 && /^E [A-Z0-9]{17}$/.test(extrait);
      if (champE) compact = compact.slice(1);
      const libelleE = champE && /(?:^|\n)\s*$/.test(texte.slice(0, m.index ?? 0));
      // Un trait parasite lu en plus (« UU1IWSSE… ») : le I n'existe pas dans un VIN, on l'enlève.
      if (compact.length === 18 && (compact.match(/I/g) ?? []).length === 1) compact = compact.replace('I', '');
      if (compact.length !== 17) continue;
      let corrections = [...compact].filter((c) => 'OIQ'.includes(c)).length;
      let vin = compact.replace(/[OQ]/g, '0').replace(/I/g, '1');
      // Le numéro de série (fin du VIN) est fait de chiffres chez presque tous les constructeurs :
      // une lettre lue à la place d'un chiffre qui lui ressemble (S/5, B/8, Z/2, G/6…) y est corrigée.
      const fin = vin.slice(13).split('').map((c) => CHIFFRE_RESSEMBLANT[c] ?? c).join('');
      if (/^\d{4}$/.test(fin)) {
        corrections += [...vin.slice(13)].filter((c) => /[A-Z]/.test(c)).length;
        vin = vin.slice(0, 13) + fin;
      }
      const chiffres = (vin.match(/\d/g) ?? []).length;
      if (chiffres < 4 || chiffres === 17 || !/[A-Z]/.test(vin) || corrections > 2) continue;
      const debut = m.index ?? 0;
      const etiquete = libelleE || ETIQUETTE_VIN.test(texte.slice(Math.max(0, debut - 40), debut)) || etiquetteAuDessus(texte, debut, ENTETE_VIN);
      // Les 4 derniers caractères sont des chiffres chez la plupart des constructeurs.
      const finNumerique = /\d{4}$/.test(vin);
      if (!etiquete && !finNumerique) continue;
      const corrige = wmiCorrige(vin);
      if (corrige) vin = corrige;
      let confiance = etiquete ? 0.95 : 0.72;
      if (cleVinCorrecte(vin)) confiance += 0.03;
      if (!finNumerique) confiance -= 0.1;
      confiance -= corrections * 0.1 + ((libelleE ? extrait.slice(2) : extrait).includes(' ') ? 0.08 : 0);
      if (corrige) confiance = Math.min(confiance, 0.6);
      candidats.push({ valeur: vin, format: 'vin', confiance: arrondi(confiance), page: p + 1, debut, fin: debut + extrait.length, extrait: texte.slice(debut, debut + extrait.length), corrections, etiquete });
    }
  });
  return trier(candidats);
}

const arrondi = (x: number) => Math.round(Math.max(0.3, Math.min(0.98, x)) * 100) / 100;

/** Meilleur candidat d'abord ; une valeur lue plusieurs fois gagne en confiance. */
function trier(c: Candidat[]): Candidat[] {
  const parValeur = new Map<string, Candidat[]>();
  for (const x of c) parValeur.set(x.valeur, [...(parValeur.get(x.valeur) ?? []), x]);
  const meilleurs = [...parValeur.values()].map((l) => {
    const m = [...l].sort((a, b) => b.confiance - a.confiance)[0]!;
    return { ...m, confiance: arrondi(m.confiance + 0.04 * (l.length - 1)) };
  });
  return meilleurs.sort((a, b) => b.confiance - a.confiance);
}

/**
 * Faits d'identité du véhicule repérés dans un document de n'importe quel type :
 * la meilleure plaque et le meilleur VIN, chacun avec sa preuve.
 */
export function detecterVehicule(pages: string[], dateDoc: string | null = null): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const plaque = repererPlaques(pages)[0];
  // Une plaque devinée hors étiquette avec corrections est trop fragile pour être proposée.
  if (plaque && plaque.confiance >= 0.55) {
    faits.push({
      predicat: 'vehicule.plaque', valeur: { type: 'texte', texte: plaque.valeur }, dateEffet: dateDoc, nature: 'releve',
      confiance: plaque.confiance, preuve: { page: plaque.page, extrait: plaque.extrait, debut: plaque.debut, fin: plaque.fin },
    });
  }
  const vin = repererVins(pages)[0];
  if (vin && vin.confiance >= 0.6) {
    faits.push({
      predicat: 'vehicule.vin', valeur: { type: 'texte', texte: vin.valeur }, dateEffet: dateDoc, nature: 'releve',
      confiance: vin.confiance, preuve: { page: vin.page, extrait: vin.extrait, debut: vin.debut, fin: vin.fin },
    });
  }
  // Marque annoncée (« Marque : PEUGEOT ») et reconnue : utile pour nommer le véhicule dès le premier document.
  for (const [i, texte] of pages.entries()) {
    const m = texte.match(/(?:^|\n|\s)marque\s*[:.]\s*([A-Za-zÀ-ÿ-]+(?: [A-Za-zÀ-ÿ-]+)?)/i);
    const brut = m?.[1]?.toUpperCase().trim();
    const marque = brut && MARQUES.find((x) => brut === x || brut.startsWith(`${x} `));
    if (m && marque) {
      const debut = (m.index ?? 0) + m[0].indexOf(m[1]!);
      faits.push({
        predicat: 'vehicule.marque', valeur: { type: 'texte', texte: marque }, dateEffet: dateDoc, nature: 'releve',
        confiance: 0.85, preuve: { page: i + 1, extrait: m[1]!, debut, fin: debut + m[1]!.length },
      });
      break;
    }
  }
  return faits;
}

export const MARQUES = [
  'ALFA ROMEO', 'AUDI', 'BMW', 'BYD', 'CITROEN', 'CITROËN', 'CUPRA', 'DACIA', 'DS', 'FIAT', 'FORD', 'HONDA', 'HYUNDAI', 'JEEP', 'KIA', 'LAND ROVER',
  'LEXUS', 'MAZDA', 'MERCEDES', 'MERCEDES-BENZ', 'MG', 'MINI', 'MITSUBISHI', 'NISSAN', 'OPEL', 'PEUGEOT', 'PORSCHE', 'RENAULT', 'SEAT', 'SKODA',
  'SMART', 'SUZUKI', 'TESLA', 'TOYOTA', 'VOLKSWAGEN', 'VW', 'VOLVO', 'ALPINE', 'LANCIA', 'JAGUAR', 'SUBARU', 'POLESTAR', 'YAMAHA', 'PIAGGIO',
  'ABARTH', 'CHEVROLET', 'CHRYSLER', 'DODGE', 'INFINITI', 'ISUZU', 'IVECO', 'LADA', 'MASERATI', 'SSANGYONG', 'LYNK & CO', 'LEAPMOTOR', 'AIXAM',
  'LIGIER', 'MICROCAR', 'HARLEY-DAVIDSON', 'KAWASAKI', 'DUCATI', 'TRIUMPH', 'KTM', 'APRILIA', 'KYMCO', 'SYM', 'ROYAL ENFIELD', 'XPENG', 'GENESIS',
  'FERRARI', 'LAMBORGHINI', 'BENTLEY', 'ASTON MARTIN', 'ROLLS-ROYCE', 'CADILLAC', 'MAN', 'FUSO', 'DFSK', 'MAXUS', 'OMODA', 'JAECOO', 'ZEEKR', 'SERES',
].sort((a, b) => b.length - a.length);

/**
 * Nettoyage de la lecture optique sans changer la longueur du texte (les positions des preuves restent justes) :
 * dans ce qui a la forme d'une date, d'une heure ou d'un montant, les lettres confondues avec des chiffres
 * sont remplacées (« 2O26 » → « 2026 », « l8/06/2026 » → « 18/06/2026 », « 135,0O » → « 135,00 »).
 */
export function nettoyerLecture(texte: string): string {
  // Accents que le français n'emploie pas sur ces lettres (« contróle », « á ») : lus à la place du bon accent.
  const accents: Record<string, string> = { ó: 'ô', Ó: 'Ô', í: 'î', Í: 'Î', ú: 'ù', Ú: 'Ù', á: 'à', Á: 'À' };
  return texte.replace(/[óÓíÍúÚáÁ]/g, (c) => accents[c]!).replace(/(?<![\p{L}\p{N}])[\dOoIlDSB|]{1,4}(?:[/.,:-][\dOoIlDSB|]{1,4}){1,2}(?![\p{L}\p{N}])/gu, (jeton) => {
    const chiffres = (jeton.match(/\d/g) ?? []).length;
    const lettres = (jeton.match(/[OoIlDSB|]/g) ?? []).length;
    if (!lettres || chiffres < 2 || lettres > chiffres) return jeton;
    const corrige = jeton.replace(/[OoD]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
    const date = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(corrige);
    const montant = /^\d{1,4}[.,]\d{2}$/.test(corrige);
    const heure = /^\d{1,2}:\d{2}$/.test(corrige);
    return date || montant || heure ? corrige : jeton;
  });
}

/**
 * Plaque tapée par l'utilisateur : « fg417rm », « FG 417 RM » → « FG-417-RM » ; « 3456rs29 » → « 3456 RS 29 ».
 * Une plaque étrangère est gardée telle quelle (en majuscules). Vide → null.
 */
export function normaliserSaisiePlaque(brut: string): string | null {
  const t = brut.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!t) return null;
  const siv = t.match(/^([A-Z]{2})(\d{3})([A-Z]{2})$/);
  if (siv) return `${siv[1]}-${siv[2]}-${siv[3]}`;
  const fni = t.match(/^(\d{1,4})([A-Z]{1,3})(\d{2}|2A|2B|97[1-6])$/);
  if (fni) return `${fni[1]} ${fni[2]} ${fni[3]}`;
  if (t.length < 2 || t.length > 12) return null;
  return brut.toUpperCase().trim().replace(/\s+/g, ' ');
}
