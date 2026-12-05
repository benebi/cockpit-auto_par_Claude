import type { FaitExtrait, Trouvaille } from './outils.js';

/**
 * Coordonnées de l'atelier ou du centre de contrôle, lues dans l'en-tête du document, sous son nom :
 * adresse, téléphone, site. Seules celles qui sont imprimées sont rapportées : rien n'est cherché ailleurs, aucun réseau.
 * L'adresse du client, souvent dans une seconde colonne ou plus bas (« Doit », « M. »), n'est jamais prise pour celle de l'atelier.
 */
export interface Coordonnees {
  adresse?: { texte: string; t: Trouvaille };
  telephone?: { texte: string; t: Trouvaille };
  site?: { texte: string; t: Trouvaille };
}

const colonnes = (s: string) => s.trim().split(/\s{2,}|\t/);
/** Le bloc du client, le véhicule ou le corps du document : l'en-tête est fini. */
const FIN_EN_TETE = /^(?:m\.|mme\b|mlle\b|m\.\s*et\s*mme|doit\b|client|[àa]\s+l.attention|sci\b|immatricul|v[ée]hicule|d[ée]signation|nature du contr|type de contr|date du contr|objet\b|facture\b|devis\b|n°\s*(?:facture|devis)|r[ée]f[ée]rence|proc[eè]s[- ]verbal)/i;
const VOIE = /^(?:\d{1,4}(?:\s?(?:bis|ter|[a-c]\b))?,?\s+)?(?:rue|av(?:enue|\.)|bd|boulevard|place|pl\.|route|rte|chemin|ch\.|all[ée]e|impasse|quai|cours|square|parc|zone|za|zi|zac|z\.a\.|z\.i\.|lieu[- ]dit|faubourg|fbg|centre commercial|c\.c\.|rond[- ]point|esplanade|voie|sentier|hameau|r[ée]sidence|lotissement|mail|promenade|passage)\b/i;
const CODE_VILLE = /^(?:F-?\s?)?(\d{5})\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’ -]{1,40}?)(?:\s+(?:cedex)(?:\s+\d{1,2})?)?$/i;
const TELEPHONE = /(?<![\d])(?:\+33\s?\(?0?\)?\s?|0)([1-9])(?:[ .-]?\d{2}){4}(?![\d])/;
const SITE = /\b(?:https?:\/\/)?((?:www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:fr|com|net|eu|auto|garage)(?=\/|\s|$))(?:\/[^\s]*)?/i;

/** « CESSON-SÉVIGNÉ » → « Cesson-Sévigné » ; un texte déjà en minuscules est gardé tel quel. */
function casse(s: string): string {
  if (/[a-zà-ÿ]/.test(s)) return s;
  return s.toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿ])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(De|Du|Des|La|Le|Les|Et|Sur|Sous|En|Aux?|D'|L')\b(?!$)/g, (m, _x, i: number) => (i === 0 ? m : m.toLowerCase()));
}

const numero = (brut: string) => {
  const chiffres = brut.replace(/\D/g, '').replace(/^33/, '0').replace(/^00/, '0');
  const n = chiffres.length === 9 ? `0${chiffres}` : chiffres;
  return n.length === 10 ? n.replace(/(\d{2})(?=\d)/g, '$1 ') : null;
};

/**
 * Lit les coordonnées sous le nom trouvé en `nom` (sa ligne et les quatre suivantes, jusqu'au bloc du client).
 * `debutEnTete` : le nom pris en tête de page n'a rien au-dessus, mais l'adresse peut figurer sur sa propre ligne.
 */
export function coordonneesSous(pages: string[], nom: { page: number; debut: number }): Coordonnees {
  const texte = pages[nom.page - 1] ?? '';
  const debutLigne = texte.lastIndexOf('\n', Math.max(0, nom.debut - 1)) + 1;
  const res: Coordonnees = {};
  const morceaux: { texte: string; debut: number }[] = [];
  let position = debutLigne;
  let villeVue = false;
  for (let n = 0; n < 5 && position <= texte.length; n++) {
    const fin = texte.indexOf('\n', position) < 0 ? texte.length : texte.indexOf('\n', position);
    const ligne = texte.slice(position, fin);
    const premiere = colonnes(ligne)[0] ?? '';
    if (n > 0 && FIN_EN_TETE.test(premiere.trim())) break;
    const t = (extrait: string, ou: number): Trouvaille => ({ page: nom.page, extrait: extrait.trim(), debut: ou, fin: ou + extrait.length, groupes: [extrait] });
    // Téléphone : l'atelier l'imprime sur la ligne, avec ou sans « Tél. » ; un fax ou le portable du client ne comptent pas.
    if (!res.telephone) {
      const m = TELEPHONE.exec(ligne);
      const avant = m ? ligne.slice(Math.max(0, m.index - 16), m.index) : '';
      if (m && !/fax|t[ée]l[ée]copie|client|portable du/i.test(avant)) {
        const num = numero(m[0]);
        if (num) res.telephone = { texte: num, t: t(m[0], position + m.index) };
      }
    }
    if (!res.site) {
      const m = SITE.exec(ligne);
      // Une adresse électronique n'est pas un site : son domaine non plus, rien n'est déduit.
      if (m && ligne[m.index - 1] !== '@' && !/@/.test(m[0])) res.site = { texte: m[1]!.toLowerCase(), t: t(m[0], position + m.index) };
    }
    // Adresse : dans la première colonne seulement (la seconde porte souvent l'adresse du client).
    if (!villeVue) {
      const ou = ligne.indexOf(premiere);
      for (const seg of premiere.split(/\s+[-–·|]\s+|,\s+(?=\d{5}\b)/)) {
        const s = seg.trim();
        const debutSeg = position + ou + premiere.indexOf(s);
        if (CODE_VILLE.test(s)) { morceaux.push({ texte: s, debut: debutSeg }); villeVue = true; break; }
        if (VOIE.test(s) && s.length <= 60 && !/\d{6,}/.test(s)) morceaux.push({ texte: s, debut: debutSeg });
      }
    }
    position = fin + 1;
  }
  if (villeVue) {
    // Une voie sans ville se perd ; une ville seule suffit à situer l'atelier.
    const voies = morceaux.slice(0, -1).slice(-2);
    const ville = morceaux.at(-1)!;
    const m = CODE_VILLE.exec(ville.texte)!;
    const texteAdresse = [...voies.map((v) => casse(v.texte)), `${m[1]} ${casse(m[2]!.trim())}`].join(', ');
    const premier = voies[0] ?? ville;
    res.adresse = { texte: texteAdresse, t: { page: nom.page, extrait: texte.slice(premier.debut, ville.debut + ville.texte.length).trim(), debut: premier.debut, fin: ville.debut + ville.texte.length, groupes: [] } };
  }
  return res;
}

/** Nom d'un centre de contrôle imprimé en tête, sans libellé : « CONTRÔLE AUTO DU LITTORAL  PROCÈS-VERBAL … ». */
export function nomEnTete(pages: string[]): Trouvaille | null {
  const texte = pages[0] ?? '';
  let position = 0;
  for (let n = 0; n < 2; n++) {
    const fin = texte.indexOf('\n', position) < 0 ? texte.length : texte.indexOf('\n', position);
    const ligne = texte.slice(position, fin);
    // « Dekra Brest · N° d'agrément du centre S857Z508 » : le nom précède l'agrément, quelle que soit sa casse.
    const avecAgrement = /agr[ée]ment/i.test(ligne);
    for (const col of colonnes(ligne)) {
      const nom = col.split(/\s+[-–·]\s+/)[0]!.trim();
      if (/[:;]|\b(?:factures?|devis|ticket|avoir|bon de commande|atelier v[ée]hicules|page)\b|\b(?:nature|visite|p[ée]riodique|volontaire|compl[ée]mentaire|r[ée]sultat|date|v[ée]hicule|l[ée]ger|lourd)\b|proc[eè]s[- ]verbal|contr[ôo]le technique$|^contr[ôo]le technique|immatricul|certificat|agr[ée]|n°|\d{2}\/\d{2}/i.test(nom)) continue;
      const lettres = nom.replace(/[^A-Za-zÀ-ÿ]/g, '');
      if (lettres.length < 4 || nom.length > 50) continue;
      if (!avecAgrement && lettres.replace(/[^A-ZÀ-Þ]/g, '').length / lettres.length < 0.6) continue;
      const debut = position + ligne.indexOf(nom);
      return { page: 1, extrait: nom, debut, fin: debut + nom.length, groupes: [nom] };
    }
    position = fin + 1;
  }
  return null;
}

/** Les faits « coordonnées » d'un nom lu (atelier ou centre), au même titre et à la même date que lui. */
export function faitsCoordonnees(pages: string[], nom: FaitExtrait, prefixe: 'atelier' | 'ct.centre', preuve: (t: Trouvaille) => FaitExtrait['preuve']): FaitExtrait[] {
  if (!nom.preuve) return [];
  const c = coordonneesSous(pages, nom.preuve);
  const faits: FaitExtrait[] = [];
  const ajouter = (suffixe: string, v: { texte: string; t: Trouvaille } | undefined) => {
    if (v) faits.push({ predicat: `${prefixe}.${suffixe}`, valeur: { type: 'texte', texte: v.texte }, dateEffet: nom.dateEffet, nature: 'releve', confiance: Math.min(nom.confiance, 0.8), preuve: preuve(v.t) });
  };
  ajouter('adresse', c.adresse);
  ajouter('telephone', c.telephone);
  ajouter('site', c.site);
  return faits;
}
