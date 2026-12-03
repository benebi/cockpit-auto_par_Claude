import type { TypeDocument } from '../core/types.js';
import { langueDe, traduire } from './langues.js';
import { normaliser } from './outils.js';

interface Indice {
  motif: RegExp;
  poids: number;
  /**
   * Intitulé du document : il ne compte pleinement qu'en début de ligne, dans le haut de la page.
   * Ailleurs, c'est une simple mention (« le titulaire du certificat d'immatriculation » sur un avis de
   * stationnement) et il ne pèse presque rien.
   */
  titre?: true;
}

const INDICES: Record<Exclude<TypeDocument, 'inconnu' | 'texte_libre' | 'releve_csv' | 'etiquette_entretien' | 'carnet_entretien'>, Indice[]> = {
  carte_grise: [
    // « CERTIFICAT DTMMATRICULATION », « CERTFICAT D'MMATRICUATION », « CERTICAT MMARCLATION » : l'intitulé abîmé par une photo très floue.
    { motif: /certificat d.immatriculation|certif\w* d.imma\w*|\w*ficat d.immatricul\w*|\bcert\w{0,6}cat d.?[a-z]?m{1,2}atric\w*|\bcert\w{0,4}cat\s+(?:d.?\s?)?i?m{1,2}a[a-z]{2,6}ation\b/, poids: 0.6, titre: true },
    { motif: /(^|\s)d\.1\b/, poids: 0.15 },
    { motif: /(^|\s)e[.:,]?\s+[a-z0-9]{17}\b/, poids: 0.15 },
    { motif: /(^|\s)c\.1\b/, poids: 0.1 },
    // Codes de champs caractéristiques, même mal lus autour (photo floue) : au moins trois d'entre eux.
    { motif: /(?:(?:^|\s)(?:d\.[123]|c\.[13]|j\.[1-3]|p\.[1-6]|v\.[79]|f\.[12]|s\.1)\b[\s\S]*){3}/, poids: 0.35 },
  ],
  pv_ct: [
    // « CONTRÔLE TECINIQUE », « TECHINIQUE », « TECHNIQU » : l'intitulé abîmé par une photo très floue.
    { motif: /(?:proces[- ]?ver[a-z]{0,2}al de )?(?:controle technique|contr\w{0,3}le techn\w*|controle tec\w{0,2}ni\w*|controle tec\w{1,3}que\b)/, poids: 0.4, titre: true },
    { motif: /date du controle|kilometrage releve|visite technique|centre de controle|agrement/, poids: 0.2 },
    { motif: /proces[- ]?ver[a-z]{0,2}al\b/, poids: 0.3, titre: true },
    { motif: /defaillances?/, poids: 0.2 },
    { motif: /contre[- ]visite/, poids: 0.1 },
    { motif: /proces[- ]verbal de contre[- ]visite/, poids: 0.3 },
  ],
  facture: [
    // « FACTUREN » : le « N° » collé au mot sur une photo floue ; « Factare », « Factre » (une lettre floue ou perdue),
    // « ACTURE N° » (le « F » coupé au bord de la photo).
    { motif: /(?:ticket[- ])?(?:fact[a-z]?ren?|acturen?\s?n|facure)\b/, poids: 0.5, titre: true },
    // Ticket de caisse d'atelier : « FACT 62-2508-00377 », « Fact. 7710-26-00091 » (l'intitulé abrégé suivi de son numéro).
    { motif: /\bfact(?:\.|\b)\s*(?:n[°o]?\.?\s*)?(?!\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b)\d[\d/-]{4,}/, poids: 0.5, titre: true },
    { motif: /\bfacture n/, poids: 0.2 },
    { motif: /tota\w\s+(ttc|net a payer|a payer)|net a payer|total ht/, poids: 0.3 },
    { motif: /\btva(?:\b|(?=\s?\d))/, poids: 0.1 },
    { motif: /main[- ]d.(oe|œ)uvre/, poids: 0.1 },
    // Ticket de caisse au comptoir d'un centre auto : l'achat n'est une dépense auto que s'il cite une pièce de la voiture
    // (un ticket de supermarché reste à classer).
    { motif: /ticket\s+de\s+caisse[\s\S]*(?:essuie[- ]?glace|\bbalais\b|lave[- ]?glace|\bpneus?\b|ampoule\s+h\d|batterie\s+\d{2,3}\s*ah|plaquettes?|filtre\s+[àa]|huile\s+moteur|\b\d{1,2}w-?\d{2}\b)/, poids: 0.2 },
  ],
  ticket_energie: [
    { motif: /\b(sp95|sp98|e10|e85|gazole|gpl|b7)\b/, poids: 0.35 },
    { motif: /\d+(?:[.,]\d+)?\s*(?:l|litres)\b/, poids: 0.2 },
    { motif: /prix\s*(?:\/|au|par)\s*(?:l|litre|kwh)|eur\/(?:l|kwh)\b|€\/(?:l|kwh)\b/, poids: 0.25 },
    { motif: /\bkwh\b/, poids: 0.3 },
    { motif: /recharge|borne|session|energie delivree/, poids: 0.25 },
    { motif: /station|carburant|pompe/, poids: 0.15 },
    { motif: /\bvolume\b|prix\s*\/\s*l|\bsp\s?9[58]\b/, poids: 0.2 },
  ],
  attestation_assurance: [
    { motif: /attestation (?:provisoire |temporaire )?d.ass(?:urance|\w{0,4}(?=\s{2}|\n|$))|certificat international d.assurance|carte internationale d.assurance|international motor insurance card|carte verte|memo vehicule assure/, poids: 0.55, titre: true },
    { motif: /assureur|societe d.assurance/, poids: 0.15 },
    { motif: /(n°|numero|no)\s*(de\s+)?(contrat|police|societaire)/, poids: 0.15 },
    { motif: /periode de validite|valable du|du\s+\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\s+au\s+\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/, poids: 0.2 },
  ],
  avis_contravention: [
    { motif: /avis de contravention|avis d.amende forfaitaire/, poids: 0.55, titre: true },
    { motif: /amende forfaitaire/, poids: 0.3 },
    { motif: /\bantai\b|agence nationale de traitement automatise des infractions/, poids: 0.2 },
    { motif: /minoree/, poids: 0.15 },
    { motif: /(n°|numero|no)\s*(de\s+l.)?avis/, poids: 0.1 },
    { motif: /retrait de \d{1,2} points?|points? (retire|en jeu)/, poids: 0.1 },
  ],
  avis_fps: [
    { motif: /(?:avis de paiement (?:du |d.un )?)?forfaits? (?:de )?post[- ]?stationnement|avis de paiement.{0,20}\bfps\b/, poids: 0.65, titre: true },
    { motif: /forfaits? (?:de )?post[- ]?stationnement|\bfps\b/, poids: 0.3 },
    { motif: /avis de paiement/, poids: 0.15 },
    { motif: /stationnement|horodateur|redevance/, poids: 0.15 },
  ],
  devis: [
    { motif: /devis\b/, poids: 0.6, titre: true },
    // « Facture pro forma », « estimation des travaux » : une proposition de prix, rien n'a encore été fait.
    { motif: /(?:factures? )?pro[- ]?forma|estimation des travaux/, poids: 0.7, titre: true },
    { motif: /validite|valable jusqu/, poids: 0.2 },
    { motif: /total\s+(ttc|net)/, poids: 0.2 },
  ],
};

/** Une « facture pro forma » n'est pas une facture : les travaux qu'elle liste ne sont pas faits. Un avoir les annule. */
/** Devis d'assurance : un devis, mais pas des travaux à faire sur la voiture. */
const PAS_UN_DEVIS_DE_GARAGE = /devis d.assurance|devis assurance|formule tous risques|cotisation annuelle/;
/** Déclaration de cession : elle recopie plaque, VIN et date de première immatriculation, et cite la carte grise barrée. */
const PAS_UNE_CARTE_GRISE = /declaration de cession|certificat de cession|cerfa\s*(?:n\S{0,2}\s*)?15776/;
/** Constat amiable : il cite l'assurance et ses dates sans prouver que la voiture est assurée aujourd'hui. */
const PAS_UNE_ATTESTATION = /constat amiable/;
const PAS_UNE_FACTURE = /factures? pro[- ]?forma|n.est pas une facture|facture d.avoir|\bavoir\s?n\s?[°o*º.]\s?(?=(?:[a-z]{1,3}[\s-]?)?\d)|total[^\n]{0,15}\ba\s+rembourser|note de credit|(?:^|\n)\s*(?:releve de (?:compte|factures)|contrat de location|lettre de relance|rappel de (?:facture|paiement)|(?:premiere |deuxieme |derniere )?relance\b|mise en demeure)/;
/** « Pro forma » seul ne compte que dans l'en-tête : les conditions générales d'une vraie facture peuvent le citer. */
const PRO_FORMA = /pro[- ]?forma/;

/** Seuil sous lequel le document reste « à classer » et ne produit aucun fait. */
export const SEUIL_CLASSEMENT = 0.5;

/** Lignes d'en-tête : là où se trouve l'intitulé d'un document. */
const LIGNES_EN_TETE = 12;
/** Une mention d'intitulé hors en-tête ne compte que pour cette part de son poids. */
const PART_MENTION = 0.35;
/** Écart minimal avec le deuxième type possible : en cas d'hésitation, mieux vaut « non reconnu » qu'un faux type. */
const ECART_MIN = 0.2;

function scoreType(indices: Indice[], texte: string, entete: string[]): number {
  let score = 0;
  for (const i of indices) {
    if (!i.motif.test(texte)) continue;
    if (!i.titre) { score += i.poids; continue; }
    // En début de ligne, ou en tête de la colonne voisine (« CONTRÔLE AUTO DU LITTORAL    PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE » :
    // l'adresse du centre à gauche, l'intitulé à droite, lus sur la même ligne).
    const debut = new RegExp(`(?:^|\\s{2,})[^\\p{L}\\p{N}]{0,4}(?:${i.motif.source})`, 'u');
    score += entete.some((l) => debut.test(l)) ? i.poids : i.poids * PART_MENTION;
  }
  return Math.min(1, score);
}

/**
 * Plaque au format actuel (« AB-123-CD »), un tiret au moins (« CY 764-HD » lu flou) : sans tiret, « du 160 km » en serait une.
 * Lettres et chiffres confondus par la lecture (« FM-512-1C », « GA-G71-TP », « FM-S12-JC ») sont admis : il ne s'agit que de compter les véhicules.
 */
const L2 = '(?:[a-z][a-z0-9]|[a-z0-9][a-z])';
const PLAQUE_SIV = new RegExp(String.raw`\b(${L2})(?:-([\dogs]{3})[- ]|[ ]([\dogs]{3})-)(${L2})\b`, 'g');
/**
 * Deux lectures d'une même plaque diffèrent de deux caractères au plus (« GL-085-WT » relu « UL-083-WT » sur une photo
 * froissée) ; deux véhicules, presque toujours de bien plus.
 */
const distinctes = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length >= 3;
/** « Total TTC 98,00 » : le total d'une facture. */
const TOTAL_TTC = /(?:^|\n|\s{2})total\s+t\.?t\.?c\.?\s*[:.]?\s*(\d{1,3}(?:[ .]?\d{3})*[.,]\d{2})/g;
/** Véhicule prêté pendant les travaux : sa plaque est citée sur la facture. */
const VEHICULE_PRETE = /\b(?:pret|courtoisie|remplacement|location)\b[^\n]*$/;
/** Plusieurs véhicules sur une même attestation : seul cas où des plaques différentes vont ensemble. */
const PLUSIEURS_VEHICULES_PERMIS = /\bflotte\b|v[ée]hicules? assur[ée]s|liste des v[ée]hicules/;

/** « Facture n° GA-26-1187 », « Fact. 7710-26-00091 », « TICKET FACTURE 0031-118204 » : le numéro, au moins quatre chiffres. */
const NUMERO_FACTURE = /\bfact(?:ure)?(?![a-z])\.?[\s_]*(?:n\s?[°o]?\.?\s*:?\s*)?(?!\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b)((?=[a-z\d/-]*\d{4})[a-z]{0,3}-?\d[\d/-]{3,}\d)/g;
/** « Suite à notre facture n° … », « avoir sur facture n° … », « annule et remplace la facture n° … » : une autre facture citée. */
const AUTRE_FACTURE_CITEE = /(?:\bnotre|\bvotre|\bsur|suite\s+a|rappel\w*|remplac\w*|\bref\w*\.?|\bavoir|precedente?|ancienne|\bde\s+la|\bla)\s*$/;
/** Les travaux d'un atelier, qu'un ticket de station ne porte pas. */
const TRAVAUX_D_ATELIER = /main[- ]d.(?:oe|œ)uvre|vidange|filtre\s+a\s+(?:huile|air)|filtre\s+d.habitacle|plaquettes?|disques?\s+de\s+frein|courroie|revision|montage\s+(?:des\s+)?pneu|pneus?\s+(?:neufs?|ete|hiver|4\s?saisons)|equilibrage|amortisseur|parallelisme|geometrie/;
/** Nombre de caractères à changer, ajouter ou ôter pour passer d'un numéro à l'autre (une lecture floue en change un). */
function ecart(a: string, b: string): number {
  let ligne = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++) suivante[j] = Math.min(ligne[j]! + 1, suivante[j - 1]! + 1, ligne[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    ligne = suivante;
  }
  return ligne[b.length]!;
}
/**
 * Deux papiers d'espèces différentes sur la même photo (un ticket posé sur une facture, une attestation sous un procès-verbal) :
 * chacun se lit assez pour être reconnu. Une facture cite souvent « devis », un procès-verbal les champs d'une carte grise (D.1, E) :
 * ces paires-là ne comptent pas, ou seulement au-delà de ce qu'un procès-verbal en porte.
 */
const SECOND_PAPIER = 0.6;
function deuxPapiers(a: { type: TypeDocument; confiance: number }, b: { type: TypeDocument; confiance: number }, texte: string): boolean {
  if (b.confiance < SECOND_PAPIER) return false;
  const paire = [a.type, b.type].sort().join('+');
  if (paire === 'devis+facture') return false;
  // Un ticket de station porte souvent « Ticket facture » et « Total TTC » : la facture d'un atelier se voit à ses travaux.
  if (paire === 'facture+ticket_energie' && !TRAVAUX_D_ATELIER.test(texte)) return false;
  if (paire === 'carte_grise+pv_ct' && Math.min(a.confiance, b.confiance) <= SECOND_PAPIER) return false;
  return true;
}

export function classer(pagesLues: string[]): { type: TypeDocument; confiance: number } {
  // Facture d'un atelier allemand, italien, néerlandais ou anglais : classée sur ses mots remis en français.
  const langue = langueDe(pagesLues.join('\n'));
  const pages = langue ? pagesLues.map((p) => traduire(p, langue).texte) : pagesLues;
  const texte = normaliser(pages.join('\n'));
  // Deux plaques différentes sur la photo : deux papiers côte à côte (une facture et une attestation, deux factures). Ses dates,
  // montants et kilométrages se mélangeraient : rien n'est classé, l'utilisateur choisit.
  // La plaque d'un véhicule de prêt (« véhicule de courtoisie AB-123-CD ») n'est pas celle d'un second papier.
  const plaques = [...new Set([...texte.matchAll(PLAQUE_SIV)]
    .filter((m) => !VEHICULE_PRETE.test(texte.slice(Math.max(0, m.index - 40), m.index)))
    .map((m) => `${m[1]}${m[2] ?? m[3]}${m[4]}`))];
  if (plaques.some((a, i) => plaques.slice(i + 1).some((b) => distinctes(a, b))) && !PLUSIEURS_VEHICULES_PERMIS.test(texte)) return { type: 'inconnu', confiance: 0 };
  // Même chose quand la seconde plaque est illisible : deux « Total TTC » de montants différents, deux factures. Le même total
  // lu deux fois, une fois avec un point et une fois avec une virgule (« 563.60 », « 563,60 »), n'en fait qu'un.
  const totaux = new Set([...texte.matchAll(TOTAL_TTC)].map((m) => m[1]!.replace(/\D/g, '')));
  if (totaux.size >= 2) return { type: 'inconnu', confiance: 0 };
  // Ou deux numéros de facture : deux tickets d'atelier posés côte à côte.
  const numeros = [...new Set([...texte.matchAll(NUMERO_FACTURE)]
    .filter((m) => !AUTRE_FACTURE_CITEE.test(texte.slice(texte.lastIndexOf('\n', m.index) + 1, m.index)))
    .map((m) => m[1]!.replace(/\D/g, '')))];
  if (numeros.some((a, i) => numeros.slice(i + 1).some((b) => ecart(a, b) >= 2))) return { type: 'inconnu', confiance: 0 };
  const premiere = texte.split('\n')[0] ?? '';
  if (/^"?date"?[;,]/.test(premiere) && /(litre|kwh|km|montant)/.test(premiere)) return { type: 'releve_csv', confiance: 0.95 };
  // L'intitulé est en haut de la première page : les pages suivantes (conditions générales) n'ont pas d'en-tête.
  const entete = normaliser(pages[0] ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, LIGNES_EN_TETE);
  const exclu = (type: string) =>
    (type === 'facture' && (PAS_UNE_FACTURE.test(texte) || entete.some((l) => PRO_FORMA.test(l)))) ||
    (type === 'carte_grise' && PAS_UNE_CARTE_GRISE.test(texte)) ||
    (type === 'devis' && PAS_UN_DEVIS_DE_GARAGE.test(texte)) ||
    (type === 'attestation_assurance' && PAS_UNE_ATTESTATION.test(texte));
  const scores = Object.entries(INDICES)
    .map(([type, indices]) => ({ type: type as TypeDocument, confiance: exclu(type) ? 0 : scoreType(indices, texte, entete) }))
    .sort((a, b) => b.confiance - a.confiance);
  const [meilleur, second] = [scores[0]!, scores[1]!];
  if (deuxPapiers(meilleur, second, texte)) return { type: 'inconnu', confiance: 0 };
  const net = meilleur.confiance >= 0.9 || meilleur.confiance - second.confiance >= ECART_MIN;
  // Les contraventions ne sont plus suivies (Ben, 17/11/2026) : un avis d'amende est un document non reconnu, comme un papier hors sujet.
  // Ses indices restent : sans eux, un avis passerait pour une facture à cause de son montant.
  if (meilleur.type === 'avis_contravention' && meilleur.confiance >= SEUIL_CLASSEMENT) return { type: 'inconnu', confiance: 0 };
  if (meilleur.confiance >= SEUIL_CLASSEMENT && net) return meilleur;
  if (estCarnetEntretien(texte)) return { type: 'carnet_entretien', confiance: 0.7 };
  if (estEtiquetteEntretien(texte)) return { type: 'etiquette_entretien', confiance: 0.7 };
  return { type: 'inconnu', confiance: meilleur.confiance };
}

/**
 * Étiquette collée par l'atelier (pare-brise, montant de portière, sous le capot) : un titre « Prochaine vidange »,
 * « Prochain entretien », « Next service » ou « Distribution remplacée », quelques lignes, un kilométrage ou une date, et
 * rien d'une facture (pas de total, de TVA ni de numéro de facture). Seulement quand aucun autre type n'a été reconnu.
 */
const TITRE_ETIQUETTE = /prochaine?s?[\s;:.,|-]{1,6}(?:vidange|r[ée]vision|entretien|intervention|service)|next\s+(?:service|oil\s+change)|(?:kit\s+(?:de\s+)?)?distribution\s+(?:remplac|chang)|courroie\s+(?:de\s+)?distribution\s+(?:remplac|chang)/;
// Une lettre ou un courriel de relance (« Cher client, votre prochaine révision… ») n'est pas une étiquette : il reste à classer.
const PAS_UNE_ETIQUETTE = /\btotal\b|\bt\.?v\.?a\b|\bttc\b|\bht\b|factur|\bdevis\b|net\s+[àa]\s+payer|proces[- ]?verbal|certificat|\bch[eè]re?s?\s+(?:client|madame|monsieur)|\bmadame\b|\bmonsieur\b|\bbonjour\b|rendez[- ]vous|cordialement|salutations|\bvotre\b(?!\s+prochaine?s?\s+(?:vidange|r[ée]vision|entretien|intervention|service)\s*(?:\n|:|$))|\bvous\b|\best\s+(?:[àa]|pr[ée]vue?)\b|\b(?:sera|arrive|approche)\b/;
export function estEtiquetteEntretien(texte: string): boolean {
  const lignes = texte.split('\n').filter((l) => l.trim());
  return lignes.length <= 14 && TITRE_ETIQUETTE.test(texte) && !PAS_UNE_ETIQUETTE.test(texte) && /\d{2,3}[ .]?\d{3}\s*km|\bkm\s*[:.]?\s*\d{2,3}[ .]?\d{3}|\b\d{1,2}\s*[/.|il-]\s*(?:19|20)\d{2}\b|\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d{2}/.test(texte);
}

/**
 * Page de carnet d'entretien : un titre de carnet (« CARNET D'ENTRETIEN », « ENTRETIEN PÉRIODIQUE », « SERVICE RECORD »…) et au
 * moins une date au jour. Ni facture, ni devis, ni lettre (« Madame, Monsieur », « vous ») : ceux-là restent à classer.
 */
const TITRE_CARNET = /carnet\s+d.?\s?entretien|carnet\s+de\s+(?:service|garantie\s+et\s+d.?entretien)|entretien\s+p[ée]riodique|suivi\s+d.?\s?entretien|historique\s+d.?\s?entretien|plan\s+d.?\s?entretien|service\s+(?:record|history|book)|maintenance\s+record/;
const PAS_UN_CARNET = /\btotal\b|\bt\.?v\.?a\b|\bttc\b|\bht\b|factur|\bdevis\b|net\s+[àa]\s+payer|proces[- ]?verbal|\bch[eè]re?s?\s+(?:client|madame|monsieur)|\bmadame\b|\bmonsieur\b|\bbonjour\b|cordialement|salutations|(?<!rendez-)\bvous\b/;
export function estCarnetEntretien(texte: string): boolean {
  return TITRE_CARNET.test(texte) && !PAS_UN_CARNET.test(texte) && /\d{1,2}\s?[/.-]\s?\d{1,2}\s?[/.-]\s?(?:19|20)\d{2}/.test(texte);
}

