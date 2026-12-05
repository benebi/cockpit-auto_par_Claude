import { assertionsDe, texteValeur, type Etat } from './etat.js';
import { kmDuLot, type VueEntretien } from './composants.js';
import { estRemplacementPneus, type VuePneus } from './pneus.js';
import { agePneus, moisDot } from './pneusAge.js';
import type { VueFreins } from './freins.js';
import type { VueKilometrage } from './vues.js';
import { DECLARATION_APPROX } from './vues.js';

/**
 * L’essentiel de l’entretien : quand faire la vidange, le contrôle technique, les plaquettes et les pneus.
 * Une ligne par sujet, une phrase par ligne. La vidange et le contrôle technique ont une échéance calculée ;
 * l’usure des plaquettes et des pneus ne se devine pas : on applique les seuils à vos mesures, sinon on
 * rappelle seulement de les faire contrôler.
 */

export interface ReglesEssentiel {
  source: string;
  bientotJours: number;
  bientotKm: number;
  plaquettes: { controleKm: number; controleMois: number; minimumMm: number; /** Au-dessus du repère de remplacement, marge où l’on conseille un contrôle au prochain passage plutôt qu’une échéance lointaine. */ margeMm?: number; /** En dessous, la mesure est bonne mais l’usure avance : contrôle rapproché (mois, km) plutôt que deux ans. */ surveillance?: { mm: number; mois: number; km: number } };
  pneus: { controleKm: number; controleMois: number; /** Sous ce seuil (mais au-dessus du repère de remplacement), un contrôle rapproché : 3,5 mm ne tiennent pas 20 000 km. */ surveillance?: { mm: number; mois: number; km: number } };
}

/** Épaisseur de garniture d'une plaquette neuve, côté prudent (10 à 12 mm selon les voitures) : sert à estimer l'usure par kilomètre. */
const PLAQUETTES_NEUVES_MM = 11;

export type CleEssentiel = 'vidange' | 'ct' | 'plaquettes' | 'pneus';
/** ok : rien à prévoir ; bientot : à prévoir ; depasse : à faire maintenant ; inconnu : il manque une information. */
export type StatutEssentiel = 'ok' | 'bientot' | 'depasse' | 'inconnu';

export interface LigneEssentiel {
  cle: CleEssentiel;
  libelle: string;
  statut: StatutEssentiel;
  /** La réponse, en quelques mots : « Vers 101 120 km ou en mai 2027 ». */
  quand: string;
  /** Ce qui reste, si cela se compte : « dans 5 100 km », « dans 4 mois ». */
  restant: string | null;
  /** D’où vient la réponse : dernière intervention, mesure, repère appliqué. */
  detail: string;
  /** Repère appliqué à la vidange (modifiable par l’utilisateur). */
  repere?: { mois: number | null; km: number | null; personnel: boolean };
  /** Jours avant l’échéance, les kilomètres étant convertis d’après le rythme observé : sert à dire ce qui vient en premier. */
  joursEstimes?: number | null;
  /** Date du prochain contrôle conseillé (plaquettes, pneus), quand la ligne l’affiche : elle part aussi dans le calendrier. */
  dateControle?: string;
  /** Usure mesurée « à changer » : date du rappel (la mesure, plus un mois si l'on est encore au-dessus du minimum). Elle part au calendrier. */
  dateChangement?: string;
  /** Ce qui est à changer, dit au rappel : l'essieu et la mesure (« arrière, 2,5 mm mesurés »). Sans lui, on ferait changer les quatre pneus. */
  aChangerDit?: string;
  /** L’utilisateur a répondu « Je ne sais pas » : la ligne ne réclame plus, mais la prochaine réponse reste une première réponse. */
  sansReponse?: true;
  /** La réponse était « il y a environ … » : aucun jour n’est affiché, l’échéance se dit au mois et « vers ». */
  approx?: true;
  /** Les kilomètres arrivent avant la date : le mois où ils seront atteints à votre rythme (« vers janvier 2027 »). */
  aCeRythme?: string;
  /** Réponse « D’origine » : comme une réponse à peu près, elle se retire d’un « Finalement, je ne sais pas ». */
  origine?: true;
  /** Contrôle technique : date du dernier contrôle périodique connu (hors contre-visite). Une date saisie peu après est peut-être sa contre-visite. */
  dernierControle?: string;
  /** Le dernier contrôle n'a été donné qu'au mois (« en mars 2025 ») : redit au mois, jamais comme un jour. */
  dernierAuMois?: boolean;
  /** Ce que l’écran affiche à la place de `quand` (date de vérification, date du changement) ; `quand` garde la forme que lisent les règles. */
  affiche?: string;
  /** Une précision sous la ligne : la mesure qui fonde « à changer », ou « date par défaut ». */
  precision?: string;
  /** « Je ne sais pas » : le jour où faire vérifier (date par défaut). Le même jour part en rappel. */
  dateVerification?: string;
  /** Jours avant ce qui presse sur cette ligne (négatif : en retard). Sert au tri de l’accueil. */
  urgenceJours?: number | null;
  /**
   * Où cela a été fait la dernière fois, d'après le dernier document lu (procès-verbal, facture) : pour reprendre rendez-vous.
   * Seulement ce qui est imprimé ; `chez` dit d'où vient le nom (« Dernier contrôle », « Dernière vidange », « Votre garage »).
   */
  lieu?: { chez: string; nom: string; adresse?: string; ville?: string; telephone?: string; site?: string };
}

export interface VueEssentiel {
  lignes: LigneEssentiel[];
  /** Kilométrage du jour (dernier relevé, ou estimation d’après le rythme observé) : valeur proposée à la saisie. */
  kmPropose: number | null;
  /** Vrai si ce kilométrage est un relevé de moins de 8 jours : lui seul est pré-rempli, une estimation n’est que suggérée. */
  kmSur: boolean;
  /** Un relevé de moins de deux mois : les échéances au km tiennent, inutile de réclamer le compteur. */
  kmRecent?: boolean;
  /** Le prochain rendez-vous quand rien n’est à prévoir : la ligne à jour dont l’échéance arrive en premier. */
  prochain: { cle: CleEssentiel; libelle: string; restant: string } | null;
  source: string;
  /**
   * Voiture électrique : pas de vidange, mais quatre points restent. Une phrase chacun, et le carnet du constructeur fait foi.
   * Une date n'apparaît que si elle est connue (dernier changement noté, repère du liquide de frein).
   */
  electrique?: { id: string; libelle: string; texte: string }[];
  /** Ce que l’on sait de la voiture et que l’utilisateur peut rectifier depuis la fiche du contrôle technique. */
  voiture?: { miseEnCirculation: string | null; utilitaire: boolean; utilitaireModifiable: boolean; /** Moto ou scooter (dit à la création ou corrigé ensuite). */ deuxRoues?: boolean; /** Le genre n'a pas été lu sur la carte grise : il se corrige à la main. */ genreModifiable?: boolean; /** Code de la carte grise (ES, GO, EH, EL…), s’il est connu. */ energie?: string | null; /** Numéro d’identification (case E de la carte grise), s’il a été lu. */ vin?: string };
}

export interface EcheanceCt { libelle: string; date: string; joursRestants: number; auMois?: boolean }

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 1er mars 2026 », pas « 1 mars 2026 ». */
const jourFr = (iso: string) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${COURTS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const moisFr = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const kmFr = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} km`;
/** Une échéance en kilomètres est un ordre de grandeur : arrondie à la centaine. */
// Une estimation ne se dit pas au kilomètre près : « dans environ 400 km », pas 414.
const kmRond = (n: number, estime = false) => kmFr(n >= 1000 || (estime && n >= 200) ? Math.round(n / 100) * 100 : n);
const mmFr = (n: number) => `${n.toLocaleString('fr-FR')} mm`;
const joursEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

function ajouterMois(iso: string, mois: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const jour = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + mois);
  const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(jour, dernier));
  return d.toISOString().slice(0, 10);
}

export function dureeFr(jours: number): string {
  const j = Math.abs(jours);
  if (j === 0) return "aujourd’hui";
  const t = j < 60 ? `${j} jour${j > 1 ? 's' : ''}` : j < 730 ? `${Math.round(j / 30.4)} mois` : `${Math.round(j / 365)} ans`;
  return jours < 0 ? `depuis ${t}` : `dans ${t}`;
}

/** Délai compté depuis une date approximative : jamais de jours, seulement des mois « environ ». */
function delaiApprox(moisEcart: number): string {
  if (moisEcart === 0) return 'ce mois-ci';
  // Prévue le mois dernier, donnée au mois près : le retard va de quelques jours à un mois, il ne se chiffre pas.
  if (moisEcart === -1) return 'en retard : prévue le mois dernier';
  const mois = Math.abs(moisEcart);
  const t = mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
  return moisEcart < 0 ? `en retard d’environ ${t}` : `dans environ ${t}`;
}

/** Retard dit sans accord (« la vidange », « le contrôle ») : « en retard de 3 mois ». */
export function retardFr(jours: number): string {
  // Un retard ne s'arrondit jamais vers le haut : 77 jours font « 2 mois », pas 3.
  const j = Math.abs(jours);
  // Mais 211 jours ne font pas « 6 mois » tout court : au-delà d'une semaine de plus, c'est « plus de 6 mois » (sous un an).
  const mois = j / 30.4;
  const ans = j / 365;
  return `en retard de ${j < 60 ? `${j} jour${j > 1 ? 's' : ''}` : j < 730 ? `${j < 365 && mois - Math.floor(mois) >= 0.25 ? 'plus de ' : ''}${Math.floor(mois)} mois` : `${Math.floor(ans)} ans`}`;
}

interface Repere { km: number | null; date: string | null; approx?: boolean; origine?: boolean }

export { DECLARATION_APPROX };
export function estApprox(etat: Etat, lotId: string): boolean {
  return DECLARATION_APPROX.test(etat.lots.get(lotId)?.explication ?? '');
}
/** Réponse « D’origine » : jamais changés depuis la mise en circulation. */
export function estOrigine(etat: Etat, lotId: string): boolean {
  return /^Déclaré par vous : .* d’origine, jamais chang/.test(etat.lots.get(lotId)?.explication ?? '');
}
/** Réponse donnée faute de mieux (à peu près, ou « d’origine ») : une réponse précise, ou « je ne sais pas », la remplace. */
export const estProvisoire = (etat: Etat, lotId: string) => estApprox(etat, lotId) || estOrigine(etat, lotId);

/** Échéance « au premier des deux » : état, phrase et reste à parcourir. */
function echeance(cible: Repere, kmActuel: number | null, rythme: number | null, aujourdhui: string, R: ReglesEssentiel, estime = false, approx = false, kmReleve: number | null = null) {
  // Réponse à peu près : tout se compte en mois de calendrier. Le mois de l'échéance n'est pas un retard, c'est « ce mois-ci ».
  const moisEcart = cible.date ? (Number(cible.date.slice(0, 4)) - Number(aujourdhui.slice(0, 4))) * 12 + Number(cible.date.slice(5, 7)) - Number(aujourdhui.slice(5, 7)) : 0;
  const jours = cible.date ? (approx ? (moisEcart === 0 ? 0 : joursEntre(aujourdhui, moisEcart > 0 ? `${cible.date.slice(0, 8)}01` : cible.date)) : joursEntre(aujourdhui, cible.date)) : null;
  const km = cible.km !== null && kmActuel !== null ? cible.km - kmActuel : null;
  // Repère dépassé seulement d'après le compteur estimé, le dernier vrai relevé étant encore en deçà : ce n'est pas un retard sûr.
  // On dit « maintenant, d'après votre rythme » et on demande le compteur, au lieu d'annoncer un retard inventé.
  const kmSuppose = estime && km !== null && km < 0 && kmReleve !== null && cible.km !== null && kmReleve < cible.km && !(jours !== null && jours < 0)
    && kmActuel !== null && -km < 0.25 * (kmActuel - kmReleve) && (!rythme || (kmActuel - kmReleve) / rythme <= 60);
  const statut: StatutEssentiel = kmSuppose ? 'bientot' : (jours !== null && jours < 0) || (km !== null && km < 0) ? 'depasse'
    // Gros rouleur (5 000 km par mois) : 3 200 km, c'est trois semaines. Les kilomètres restants à moins d'un mois de route comptent aussi.
    : (jours !== null && jours <= R.bientotJours) || (km !== null && (km <= R.bientotKm || (!!rythme && rythme > 0 && km / rythme <= 30))) ? 'bientot' : 'ok';
  // Une échéance en kilomètres s'arrondit vers le bas : 112 050 km se dit « vers 112 000 km », jamais plus tard que le calcul.
  const ou = [cible.km !== null ? `vers ${kmFr(cible.km >= 1000 ? Math.floor(cible.km / 100) * 100 : cible.km)}` : '', cible.date ? `${cible.km !== null ? '' : 'en '}${moisFr(cible.date)}` : ''].filter(Boolean).join(' ou ');
  // Ce qui arrive en premier : les kilomètres sont convertis en jours d’après le rythme observé, quand il est connu.
  const kmEnJours = km !== null && rythme ? km / rythme : null;
  // Compteur estimé (dernier relevé ancien) : une date dépassée se dit d’abord, elle est sûre ; les kilomètres ne sont qu'« environ ».
  // Date et kilomètres tous deux dépassés : on dit le plus gros retard (10 mois, pas « 300 km »).
  // Sauf quand les kilomètres estimés disent un retard bien plus gros (gros rouleur sans relevé depuis six mois : « 2 jours » cacherait 25 000 km).
  const estimeGros = estime && kmEnJours !== null && jours !== null && kmEnJours < 2 * jours && kmEnJours < -30;
  const kmDabord = km !== null && (jours === null || (km < 0 && !(jours < 0 && ((estime && !estimeGros) || kmEnJours === null || kmEnJours > jours))) || (kmEnJours !== null && kmEnJours < jours && jours >= 0));
  const env = estime ? 'environ ' : '';
  // « Vers 215 400 km… dans 300 km » : le reste se compte jusqu'au repère dit (arrondi vers le bas), pas jusqu'au calcul exact.
  const kmVersDit = km !== null && cible.km !== null && kmActuel !== null && cible.km >= 1000 ? Math.floor(cible.km / 100) * 100 - kmActuel : (km ?? 0);
  // Échéance atteinte au kilomètre près : « maintenant », jamais « dans 0 km ».
  const restant = kmSuppose ? 'maintenant, d’après votre rythme' : kmDabord ? (km! < 0 ? `en retard ${estime ? 'd’environ' : 'de'} ${kmRond(-km!, estime)}` : km! === 0 ? 'maintenant' : `dans ${env}${kmRond(kmVersDit > 0 ? kmVersDit : km!, !!env)}`) : jours !== null ? (approx ? delaiApprox(moisEcart) : jours < 0 ? retardFr(jours) : dureeFr(jours)) : null;
  const joursEstimes = kmEnJours !== null && (jours === null || kmEnJours < jours) ? Math.round(kmEnJours) : jours;
  // Les kilomètres viennent d'abord : on dit aussi vers quel mois, pour que l'écran et le calendrier parlent de la même date.
  const aCeRythme = kmDabord && km! > 0 && kmEnJours !== null && kmEnJours >= 14 ? `vers ${moisFr(new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + Math.round(kmEnJours) * 86_400_000).toISOString().slice(0, 10))}` : null;
  // À ce rythme, les kilomètres arrivent des mois avant la date : la date n'est plus la bonne réponse, elle n'est pas redite (« vers 165 000 km », pas « ou novembre 2027 »).
  const ouDit = kmDabord && km! > 0 && cible.km !== null && jours !== null && kmEnJours !== null && (jours - kmEnJours > 14
    // Réponse au mois : les kilomètres atteints un mois plus tôt (avril, la date disant mai) font l'échéance d'avril, comme au calendrier.
    || (approx && !!cible.date && new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + Math.round(kmEnJours) * 86_400_000).toISOString().slice(0, 7) < cible.date.slice(0, 7))) ? `vers ${kmFr(cible.km >= 1000 ? Math.floor(cible.km / 100) * 100 : cible.km)}` : ou;
  return { statut, ou: ouDit, restant, joursEstimes, aCeRythme };
}

/** « arrière, » devant la mesure ; rien pour « tous ». */
const nomEssieu = (p: string) => (p && p !== 'tous' ? `${p.replace('arriere', 'arrière').replace('_', ' ')}, ` : '');
const position = (p: string) => ({ avant: "à l’avant", arriere: "à l’arrière", tous: '', avant_gauche: "à l’avant gauche", avant_droit: "à l’avant droit", arriere_gauche: "à l’arrière gauche", arriere_droit: "à l’arrière droit" } as Record<string, string>)[p] ?? '';
/**
 * Échéance annoncée par l'atelier (étiquette d'entretien confirmée) pour un organe : la plus récente, si aucune intervention
 * du même organe ne lui est postérieure. La date au mois ou à l'année est le premier jour (le rappel tombe tôt plutôt que tard).
 */
function annonceAtelier(etat: Etat, vehiculeId: string, composant: 'vidange' | 'distribution', derniereFaite: string | null): { km: number | null; date: string | null; precision: string; dit: string; par: string } | null {
  const a = assertionsDe(etat, vehiculeId, 'entretien.prochain_annonce')
    .filter((x) => (x.valeur as { composant?: string }).composant === composant)
    .sort((x, y) => (y.dateEffet ?? '').localeCompare(x.dateEffet ?? ''))[0];
  if (!a) return null;
  const v = a.valeur as unknown as { km?: number | null; date?: string | null; precision?: string; libelle?: string };
  if (derniereFaite && a.dateEffet && derniereFaite > a.dateEffet) return null;
  const km = typeof v.km === 'number' ? v.km : null;
  const date = v.date ?? null;
  if (km === null && !date) return null;
  const precision = v.precision ?? 'jour';
  const quand = date ? (precision === 'annee' ? `en ${date.slice(0, 4)}` : precision === 'mois' ? `en ${moisFr(date)}` : `le ${jourFr(date)}`) : '';
  return { km, date, precision, dit: [km !== null ? `à ${kmFr(km)}` : '', quand].filter(Boolean).join(' ou '), par: /ordinateur/i.test(v.libelle ?? '') ? 'Indiqué par l’ordinateur de bord' : /par vous/i.test(v.libelle ?? '') ? 'Indiqué par vous' : 'Annoncé par l’atelier' };
}

const controleSeul = (t: string) => /contr[ôo]le|v[ée]rif|mesure|niveau/i.test(t) && !/remplac|chang|neu[fv]|montage|pose|fourniture/i.test(t);

/** Dernier remplacement prouvé ou déclaré : date et kilométrage du même document. */
function dernierRemplacement(etat: Etat, vehiculeId: string, concerne: (libelle: string) => boolean): Repere | null {
  const ops = assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => concerne(texteValeur(a)) && a.dateEffet).sort((a, b) => (a.dateEffet ?? '').localeCompare(b.dateEffet ?? ''));
  const d = ops.at(-1);
  return d ? { date: d.dateEffet, km: kmDuLot(etat, vehiculeId, d.lotId), approx: estApprox(etat, d.lotId), origine: estOrigine(etat, d.lotId) } : null;
}

/**
 * Réponse donnée sans kilométrage (« il y a 3 mois ») chez quelqu'un qui roule beaucoup : le compteur d'alors est estimé
 * d'après son rythme, seulement si les kilomètres du repère arrivent avant la date. Sinon rien n'est supposé.
 */
function kmDeDepartEstime(depart: Repere, repereKm: number | null, repereMois: number | null, kmActuel: number | null, rythme: number | null, aujourdhui: string, releves: { date: string; km: number }[] = []): number | null {
  if (depart.km !== null || !depart.date || !repereKm || !rythme || kmActuel === null) return null;
  if (repereMois && repereKm / rythme >= repereMois * 30.4 * 0.9) return null;
  // Calé sur le relevé le plus proche de ce jour-là : l'estimation ne bouge pas à chaque mise à jour du compteur.
  const proche = [...releves].sort((a, b) => Math.abs(joursEntre(depart.date!, a.date)) - Math.abs(joursEntre(depart.date!, b.date)))[0];
  const ancre = proche ?? { date: aujourdhui, km: kmActuel };
  const avant = Math.max(0, ...releves.filter((r) => r.date <= depart.date!).map((r) => r.km));
  return Math.max(avant, 0, Math.round((ancre.km - rythme * joursEntre(depart.date, ancre.date)) / 500) * 500);
}

/**
 * Dernier remplacement, essieu par essieu : changer les pneus avant ne dit rien de l’arrière.
 * Le rappel part du plus ancien des deux ; si un essieu n’a jamais été renseigné, le détail le dit.
 */
/**
 * Première mesure « à changer » (au repère ou moins) depuis le dernier remplacement : c'est d'elle que court le délai d'un mois.
 * Une mesure plus récente, encore plus basse, ne le remet pas à zéro (plus usé ne doit jamais devenir moins urgent).
 */
function premiereMesureAChanger(etat: Etat, vehiculeId: string, predicat: 'pneu.mesure' | 'frein.mesure', seuil: number, depuisDit: string | null | ((position: string) => string | null)): string | null {
  // Par essieu quand on le sait : l'arrière changé en janvier n'efface pas l'avant mesuré bas en novembre, et inversement.
  const depuis = (a: { valeur: unknown }) => (typeof depuisDit === 'function' ? depuisDit(String((a.valeur as { position?: string }).position ?? 'tous')) : depuisDit);
  return assertionsDe(etat, vehiculeId, predicat)
    .filter((a) => a.dateEffet && (!depuis(a) || a.dateEffet > depuis(a)!) && typeof (a.valeur as { valeur?: unknown }).valeur === 'number' && (a.valeur as { valeur: number }).valeur <= seuil
      && (predicat === 'pneu.mesure' ? (a.valeur as { mesure?: string }).mesure === 'profondeur' : (a.valeur as { element?: string }).element === 'plaquettes'))
    .map((a) => a.dateEffet!).sort()[0] ?? null;
}

function remplacementParEssieu(etat: Etat, vehiculeId: string, concerne: (libelle: string) => boolean, feminin: boolean): { depart: Repere; origine: string } | null {
  const av = dernierRemplacement(etat, vehiculeId, (t) => concerne(t) && (/avant/i.test(t) || !/arri[èe]re/i.test(t)));
  const ar = dernierRemplacement(etat, vehiculeId, (t) => concerne(t) && (/arri[èe]re/i.test(t) || !/avant/i.test(t)));
  const dire = (r: Repere) => [r.date ? (r.approx ? `vers ${moisFr(r.date)}` : `le ${jourFr(r.date)}`) : '', r.km !== null ? `à ${kmFr(r.km)}` : ''].filter(Boolean).join(' ');
  const e = feminin ? 'es' : 's';
  if (av && ar) {
    if (av.date === ar.date) return { depart: av, origine: av.origine && av.date ? `D’origine, depuis le ${jourFr(av.date)}` : `Changé${e} ${dire(av)}` };
    // Un changement noté sans essieu ne dit pas lequel : il n'est pas attribué à l'autre essieu, il est redit tel quel.
    const arDit = dernierRemplacement(etat, vehiculeId, (t) => concerne(t) && /arri[èe]re/i.test(t));
    const avDit = dernierRemplacement(etat, vehiculeId, (t) => concerne(t) && /avant/i.test(t));
    const precis = (r: Repere, dit: Repere | null) => !!dit && dit.date === r.date && dit.km === r.km;
    const cote = (nom: string, r: Repere, dit: Repere | null) => (r.origine ? `${nom.replace(/^Avant changé.*$/, 'Avant')} d’origine` : precis(r, dit) ? `${nom} ${dire(r)}` : `${nom} inconnu (un changement ${dire(r)}, essieu non précisé)`);
    return { depart: (av.date ?? '') <= (ar.date ?? '') ? av : ar, origine: `${cote('Avant changé' + e, av, avDit)}, ${cote('arrière', ar, arDit)}` };
  }
  const seul = av ?? ar;
  // L'autre essieu « Vu, bon » (sans changement) : il n'est plus inconnu, on dit quand il a été vu.
  const autreVu = seul ? dernierRemplacement(etat, vehiculeId, (t) => controleSeul(t) && !/mesur|pression|gonfl/i.test(t) && (feminin ? /plaquette/i : /pneu/i).test(t) && (av ? /arri[èe]re/i : /avant/i).test(t)) : null;
  const autreDit = autreVu?.date ? `${av ? 'arrière' : 'avant'} ${feminin ? 'vues bonnes' : 'vus bons'} le ${jourFr(autreVu.date)}` : `${av ? 'arrière' : 'avant'} inconnu`;
  return seul ? { depart: seul, origine: `${av ? 'Avant' : 'Arrière'} changé${e} ${dire(seul)} ; ${autreDit}` } : null;
}

/**
 * Un seul essieu renseigné (« pneus avant changés »), l'autre resté « Je ne sais pas » : la ligne ne passe pas au vert.
 * L'essieu inconnu reste à faire contrôler, et la ligne le dit.
 */
function autreEssieuInconnu(l: LigneEssentiel, origine: string, neSaitPas: Set<string>, sujet: 'pneus' | 'plaquettes'): LigneEssentiel {
  const m = /; (avant|arrière) inconnu$/.exec(origine);
  if (!m) return l;
  const autre = m[1] === 'avant' ? 'avant' : 'arriere';
  if (!neSaitPas.has(sujet) && !neSaitPas.has(`${sujet}-${autre}`)) return l;
  if (l.statut === 'depasse') return l;
  const nom = m[1] === 'avant' ? 'L’avant' : 'L’arrière';
  // Comme un « Je ne sais pas » : le rappel « à faire vérifier » dans deux semaines (ce que la confirmation annonce), pas la date de l'essieu connu
  // ni un « aujourd'hui » au calendrier dont l'alarme est déjà passée.
  const { dateControle: _d, joursEstimes: _j, aCeRythme: _r, approx: _a, ...reste } = l;
  return { ...reste, sansReponse: true, statut: 'bientot', quand: 'À faire contrôler', restant: `${m[1] === 'avant' ? 'l’avant' : 'l’arrière'} : usure inconnue`, detail: `${l.detail} ${nom} : usure inconnue, ${sujet === 'pneus' ? 'faites-les mesurer' : 'faites-les contrôler'}.` };
}

/** Rappel de contrôle depuis un point de départ (remplacement ou mesure) : jamais « dépassé », seulement « à faire contrôler ». */
function ligneControle(base: Pick<LigneEssentiel, 'cle' | 'libelle'>, depart: Repere, origine: string, r: { controleKm: number; controleMois: number }, kmActuel: number | null, rythme: number | null, aujourdhui: string, R: ReglesEssentiel, estime = false, releves: { date: string; km: number }[] = []): LigneEssentiel {
  // Mesure notée sans compteur, mais le compteur du même jour est connu : c'est lui, pas une estimation.
  const memeJour = depart.km === null && depart.date && !depart.approx ? releves.filter((x) => x.date === depart.date).map((x) => x.km) : [];
  if (memeJour.length) depart = { ...depart, km: Math.max(...memeJour) };
  const departEstime = kmDeDepartEstime(depart, r.controleKm, r.controleMois, kmActuel, rythme, aujourdhui, releves);
  const kmReleve = releves.length ? Math.max(...releves.map((x) => x.km)) : null;
  const kmDepart = depart.km ?? departEstime;
  const cible = { km: kmDepart !== null ? kmDepart + r.controleKm : null, date: depart.date ? ajouterMois(depart.date, r.controleMois) : null };
  const e = echeance(cible, kmActuel, rythme, aujourdhui, R, estime || departEstime !== null, !!depart.approx, kmReleve);
  // À l'approche du repère, la ligne garde ses chiffres (« vers 20 000 km ou janvier 2027 ») : ils ne s'effacent qu'une fois le repère passé.
  const atteint = e.statut === 'depasse';
  return {
    ...base, statut: e.statut === 'ok' ? 'ok' : 'bientot',
    quand: atteint ? 'À faire contrôler' : `Contrôle ${e.ou}`,
    // Repère passé : un conseil, pas une obligation (la ligne reste orange), mais depuis combien de temps se dit, sinon rien ne distingue un mois de deux ans.
    // D'origine au repère dépassé (pneus de moins de six ans, plaquettes) : aucun danger affirmé, à faire regarder à la prochaine révision
    // (plus de km ne doit jamais sembler moins urgent : « dépassé de 17 mois » à 31 000 km, puis « prochaine révision » à 43 000, se contredisaient).
    // Pneus d'origine : leur âge compte (caoutchouc durci), le contrôle reste à faire, pas renvoyé à une révision.
    restant: atteint && depart.origine && base.cle === 'pneus' && !!depart.date && ajouterMois(depart.date, 72) < aujourdhui ? 'jamais changés : à faire vérifier' : atteint && depart.origine ? 'à faire regarder à la prochaine révision'
      // Plaquettes d'un petit rouleur : la date du repère est passée, pas ses kilomètres. Elles s'usent en roulant : à regarder à la prochaine révision, sans alarme.
      : atteint && base.cle === 'plaquettes' && r.controleKm === R.plaquettes.controleKm && r.controleMois === R.plaquettes.controleMois && (kmDepart !== null && kmActuel !== null ? kmActuel - kmDepart : rythme && rythme > 0 && depart.date ? rythme * joursEntre(depart.date, aujourdhui) : Infinity) < r.controleKm ? 'à faire regarder à la prochaine révision'
      // Compteur du départ estimé (aucun relevé d'alors) : « repère dépassé d’environ 18 000 km » grossirait d'une estimation. Sans alarme.
      : atteint && departEstime !== null && base.cle === 'plaquettes' ? 'à faire regarder à la prochaine révision' : atteint ? (e.restant && /^en retard/.test(e.restant) ? e.restant.replace(/^en retard d(?:e|’environ) /, (x) => (/environ/.test(x) || departEstime !== null || depart.approx) && /km/.test(e.restant!) ? 'repère dépassé d’environ ' : 'repère dépassé de ') : null) : e.restant,
    joursEstimes: atteint ? null : e.joursEstimes,
    ...(!atteint && e.aCeRythme ? { aCeRythme: e.aCeRythme } : {}),
    // La date reste connue tant qu’elle est à venir, même quand la ligne dit déjà « à faire contrôler » : le rappel programmé ne disparaît pas au moment de sonner.
    // Réponse à peu près : le rappel tombe au premier du mois dit, et seulement s'il est encore devant.
    // Le mois en cours compte aussi (« ce mois-ci ») : sinon le rappel manquerait au calendrier tout ce mois-là.
    ...(depart.approx ? (cible.date && cible.date.slice(0, 7) >= aujourdhui.slice(0, 7) && !atteint ? { dateControle: `${cible.date.slice(0, 8)}01` } : {})
      : cible.date && cible.date >= aujourdhui && !(atteint && cible.date > ajouterMois(aujourdhui, 1)) ? { dateControle: cible.date } : {}),
    detail: `${origine}. Repère : un contrôle tous les ${kmFr(r.controleKm)} ou ${r.controleMois} mois.${departEstime !== null ? ' Compteur d’alors estimé.' : ''}`,
    ...(depart.approx ? { approx: true as const } : {}),
    ...(depart.origine ? { origine: true as const } : {}),
  };
}

export function vueEssentiel(
  etat: Etat, vehiculeId: string, aujourdhui: string, R: ReglesEssentiel,
  d: { entretien: VueEntretien; pneus: VuePneus | null; freins: VueFreins | null; km: VueKilometrage; ct: { echeance: EcheanceCt | null; dispense: boolean; manquant: boolean; dernier: string | null; declare?: boolean; /** La date limite vient d’un document lu, pas d’une réponse de l’utilisateur. */ lu?: boolean; /** Date à laquelle le premier contrôle devait être passé, quand elle est dépassée et qu’aucun contrôle n’est connu. */ premierDu?: string | null }; deuxRoues: boolean; /** Sert à estimer le rythme annuel quand un seul relevé de compteur est connu. */ premiereImmatriculation?: string | null },
): VueEssentiel {
  // Un seul relevé : le rythme moyen depuis la mise en circulation (voiture d’au moins un an) dit déjà si les kilomètres arriveront avant la date.
  const ageJours = d.premiereImmatriculation && d.km.dernier ? joursEntre(d.premiereImmatriculation, d.km.dernier.date) : 0;
  const rythmeMoyen = ageJours >= 365 && d.km.dernier!.km > 0 ? d.km.dernier!.km / ageJours : null;
  const rythme = d.km.rythmeJournalier && d.km.rythmeJournalier > 0 ? d.km.rythmeJournalier : rythmeMoyen;
  // Un relevé vieux de plus d’un mois n’est plus le compteur du jour : il avance au rythme connu (observé, dit, sinon moyen), et on le dit.
  const avance = d.km.estimationAujourdhui == null && d.km.dernier && d.km.dernier.ageJours > 30 && rythme ? Math.round(d.km.dernier.km + rythme * d.km.dernier.ageJours) : null;
  const kmActuel = d.km.estimationAujourdhui ?? avance ?? d.km.dernier?.km ?? null;
  // Au-delà d’un mois sans relevé, le compteur du jour est une estimation d’après le rythme : on le dit dans les phrases.
  // Le compteur du jour avancé d'après le rythme (même avec un relevé récent, chez qui roule beaucoup) est une estimation : on le dit.
  const estime = kmActuel !== null && !!d.km.dernier && d.km.dernier.ageJours > 0 && Math.abs(kmActuel - d.km.dernier.km) >= 100;
  const lignes: LigneEssentiel[] = [];
  // « Je ne sais pas » est une réponse : on la retient, et on le dit au lieu d’inventer une échéance.
  const neSaitPas = new Set(assertionsDe(etat, vehiculeId, 'entretien.historique_inconnu').map((a) => texteValeur(a)));

  // Vidange : dernière intervention connue + repère (le vôtre, sinon le repère courant).
  const v = d.entretien.composants.find((c) => c.id === 'vidange');
  if (v) {
    const base = { cle: 'vidange' as const, libelle: 'Vidange' };
    const repere = { mois: v.repere?.mois ?? null, km: v.repere?.km ?? null, personnel: !!v.repere?.personnel };
    const rappel = [repere.km ? kmFr(repere.km) : '', repere.mois ? (repere.mois % 12 === 0 ? `${repere.mois / 12} an${repere.mois > 12 ? 's' : ''}` : `${repere.mois} mois`) : ''].filter(Boolean).join(' ou ');
    const annonceSeule = !v.derniere || (!v.derniere.date && v.derniere.km === null) ? annonceAtelier(etat, vehiculeId, 'vidange', null) : null;
    if (annonceSeule) {
      // Dernière vidange inconnue, mais la prochaine est écrite (étiquette, ordinateur de bord) : c'est elle qui compte.
      const e = echeance({ km: annonceSeule.km, date: annonceSeule.date }, kmActuel, rythme, aujourdhui, R, false, annonceSeule.precision !== 'jour', d.km.dernier?.km ?? null);
      lignes.push({
        ...base, statut: e.ou ? e.statut : 'inconnu',
        quand: !e.ou ? 'À renseigner' : e.statut === 'depasse' ? 'À faire maintenant' : annonceSeule.dit.charAt(0).toUpperCase() + annonceSeule.dit.slice(1),
        restant: e.restant, joursEstimes: e.ou ? e.joursEstimes : null,
        detail: `${annonceSeule.par} : ${annonceSeule.dit}.`, repere,
      });
    } else if (!v.derniere || (!v.derniere.date && v.derniere.km === null)) {
      if (neSaitPas.has('vidange')) lignes.push({ ...base, sansReponse: true, statut: 'bientot', quand: 'Au prochain passage au garage', restant: null, detail: 'Dernière vidange inconnue. Par prudence, faites-la faire au prochain passage au garage.', repere });
      else lignes.push({ ...base, statut: 'inconnu', quand: 'À renseigner', restant: null, detail: 'La vidange, c’est le changement de l’huile du moteur. Indiquez la dernière, même à peu près.', repere });
    } else {
      const departEstime = kmDeDepartEstime({ km: v.derniere.km, date: v.derniere.date }, repere.km, repere.mois, kmActuel, rythme, aujourdhui, d.km.releves);
      const kmDepart = v.derniere.km ?? departEstime;
      // Étiquette de l'atelier confirmée (« Prochaine vidange : 113 450 km ou 03/2027 ») : elle l'emporte sur le repère général,
      // tant qu'aucune vidange ne lui est postérieure.
      const annonce = annonceAtelier(etat, vehiculeId, 'vidange', v.derniere.date);
      const cible = annonce ? { km: annonce.km, date: annonce.date } : { km: repere.km && kmDepart !== null ? kmDepart + repere.km : null, date: repere.mois && v.derniere.date ? ajouterMois(v.derniere.date, repere.mois) : null };
      const approx = estApprox(etat, v.derniere.lotId);
      const e = echeance(cible, kmActuel, rythme, aujourdhui, R, !annonce && (estime || departEstime !== null), annonce ? annonce.precision !== 'jour' : approx, d.km.dernier?.km ?? null);
      const neuve = estOrigine(etat, v.derniere.lotId);
      const derniere = neuve && v.derniere.date ? `Jamais faite : voiture neuve du ${jourFr(v.derniere.date)}` : `Dernière : ${[v.derniere.date ? (approx ? `vers ${moisFr(v.derniere.date)}` : `le ${jourFr(v.derniere.date)}`) : '', v.derniere.km !== null ? `à ${kmFr(v.derniere.km)}` : ''].filter(Boolean).join(' ')}`;
      lignes.push({
        ...base, statut: e.ou ? e.statut : 'inconnu',
        // Échéance écrite par l'atelier : redite telle quelle (« À 103 120 km ou en mars 2027 »), sans l'arrondir ni la dire « vers ».
        quand: !e.ou ? 'À renseigner' : e.statut === 'depasse' ? 'À faire maintenant' : annonce ? annonce.dit.charAt(0).toUpperCase() + annonce.dit.slice(1) : e.ou.charAt(0).toUpperCase() + e.ou.slice(1),
        restant: e.restant,
        joursEstimes: e.ou ? e.joursEstimes : null,
        detail: `${derniere}. ${annonce ? `${annonce.par} : ${annonce.dit}.` : `${repere.personnel ? 'Votre rappel' : 'Conseil habituel'} : tous les ${rappel}.`}` + (departEstime !== null && !annonce ? ' Compteur de ce jour-là estimé : indiquez-le.' : '') + (estime && cible.km !== null && /km/.test(e.restant ?? '') ? ' Compteur estimé d’après votre rythme : mettez-le à jour pour une réponse sûre.' : ''),
        repere,
        ...(e.ou && e.statut !== 'depasse' && e.aCeRythme ? { aCeRythme: e.aCeRythme } : {}),
        ...(approx ? { approx: true as const } : {}),
        ...(neuve ? { origine: true as const } : {}),
      });
    }
  }

  // Contrôle technique : la règle officielle, calculée par le moteur.
  {
    const base = { cle: 'ct' as const, libelle: 'Contrôle technique' };
    const e = d.ct.echeance;
    if (d.ct.dispense) {
      lignes.push({ ...base, statut: 'ok', quand: 'Dispensé', restant: null, detail: 'Véhicule de collection dispensé de contrôle technique.' });
    } else if (e && /^Vérifier si la contre-visite/.test(e.libelle)) {
      // « Je ne sais pas » à « La contre-visite a-t-elle été passée ? », délai passé : on ne dit ni « en règle » ni « plus valable ».
      lignes.push({
        ...base, sansReponse: true, statut: 'bientot', quand: 'Contre-visite à vérifier', restant: null,
        // Contrôle dit au mois (« décembre 2026 ») : redit « vers décembre 2026 », jamais « le mardi 1er décembre ».
        ...(d.ct.dernier ? { dernierControle: d.ct.dernier, ...(assertionsDe(etat, vehiculeId, 'ct.date').some((a) => a.valeur.type === 'date' && a.valeur.date === d.ct.dernier && estApprox(etat, a.lotId)) ? { dernierAuMois: true } : {}) } : {}),
        detail: neSaitPas.has('ct-contre-visite') ? 'Une contre-visite était demandée. Si elle a été passée, indiquez sa date : le contrôle reste valable deux ans. Sinon, un contrôle complet est à refaire.'
          : 'Une contre-visite était demandée, et le jour du contrôle manque : regardez-le sur le procès-verbal. S’il reste du temps, passez la contre-visite ; sinon, un contrôle complet est à refaire.',
      });
    } else if (e) {
      const contreVisite = /^contre-visite/i.test(e.libelle);
      // Contre-visite non passée dans le délai : le contrôle n'est plus valable, c'est un contrôle complet qui est à refaire.
      const complet = /complet à refaire\)$/.test(e.libelle);
      const statut: StatutEssentiel = e.joursRestants < 0 ? 'depasse' : e.joursRestants <= 60 || contreVisite ? 'bientot' : 'ok';
      const ctAuMois = !!d.ct.dernier && assertionsDe(etat, vehiculeId, 'ct.date').some((a) => a.valeur.type === 'date' && a.valeur.date === d.ct.dernier && estApprox(etat, a.lotId));
      // Dernier contrôle donné au mois (« février 2025 ») : compté du 1er par prudence, la fin de validité tombe un jour de février 2027.
      // Pendant ce mois-là, c'est « à repasser ce mois-ci », pas un retard affirmé.
      const lendemain = new Date(Date.parse(`${e.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      const finMoisPossible = new Date(Date.UTC(Number(lendemain.slice(0, 4)), Number(lendemain.slice(5, 7)), 0)).toISOString().slice(0, 10);
      if (ctAuMois && !contreVisite && !complet && e.joursRestants < 0 && aujourdhui <= finMoisPossible) {
        lignes.push({
          ...base, statut: 'bientot', quand: `En ${moisFr(lendemain)} au plus tard`, restant: 'ce mois-ci', joursEstimes: 0,
          ...(d.ct.dernier ? { dernierControle: d.ct.dernier, dernierAuMois: true } : {}),
          detail: `Dernier contrôle vers ${moisFr(d.ct.dernier!)}, sans le jour : il reste valable jusqu’à un jour de ${moisFr(lendemain)}. Passez-le ce mois-ci (le jour est sur le procès-verbal).`,
        });
      } else lignes.push({
        ...base, statut,
        quand: e.joursRestants < 0 ? (complet ? 'Contrôle complet à refaire' : 'À refaire maintenant') : `${contreVisite ? 'Contre-visite jusqu’au' : 'Jusqu’au'} ${jourFr(e.date)}`.replace(/^Jusqu’au 1er .+$/, (t) => (d.ct.declare && !d.ct.lu ? `En ${moisFr(e.date)} au plus tard` : t)),
        // Dite au mois et ce mois-là : « ce mois-ci », pas un nombre de jours jusqu'à une fin de mois que personne n'a dite.
        // Au mois (« mars 2027 ») : valable jusqu'à la fin du mois, le compte à rebours va jusqu'au dernier jour, pas jusqu'au 1er.
        restant: e.joursRestants < 0 ? retardFr(e.joursRestants) : e.auMois && e.date <= aujourdhui ? 'ce mois-ci'
          : dureeFr(e.auMois ? Math.round((Date.UTC(Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)), 0) - Date.parse(`${aujourdhui}T00:00:00Z`)) / 86_400_000) : e.joursRestants),
        joursEstimes: e.joursRestants,
        ...(d.ct.dernier ? { dernierControle: d.ct.dernier, ...(ctAuMois ? { dernierAuMois: true } : {}) } : {}),
        // Dépassé : la question est « suis-je en règle ? ». La réponse est dite, sans dramatiser.
        detail: (complet ? `Délai de contre-visite dépassé le ${jourFr(e.date)} : un contrôle complet est à refaire. ` : e.joursRestants < 0 ? `${e.auMois && !contreVisite ? `Valable jusqu’en ${moisFr(e.date)}` : `${contreVisite ? 'Contre-visite à passer au plus tard le' : 'Valable jusqu’au'} ${jourFr(e.date)}`} : plus en règle pour rouler. ` : '') + (d.ct.dernier ? `Dernier contrôle ${ctAuMois ? `vers ${moisFr(d.ct.dernier)}` : `le ${jourFr(d.ct.dernier)}`}.` : d.ct.lu ? 'Date limite lue sur votre carte grise.' : d.ct.declare ? 'Date limite indiquée par vous.' : 'Premier contrôle, calculé depuis la première immatriculation.'),
      });
    } else if (d.ct.premierDu && neSaitPas.has('ct-jamais')) {
      // « Pas encore passé » : la date limite du premier contrôle est derrière nous, c'est un retard.
      const retard = Math.round((Date.parse(aujourdhui) - Date.parse(d.ct.premierDu)) / 86_400_000);
      lignes.push({
        ...base, statut: 'depasse', quand: 'À passer maintenant', restant: retardFr(retard),
        detail: `Le premier contrôle devait être passé au plus tard le ${jourFr(d.ct.premierDu)}. Prenez rendez-vous dans un centre de contrôle.`,
      });
    } else if (d.ct.premierDu && neSaitPas.has('ct')) {
      // « Je ne sais pas » alors que la date limite du premier contrôle est connue : on la garde affichée.
      lignes.push({
        ...base, sansReponse: true, statut: 'bientot', quand: `Dû au plus tard le ${jourFr(d.ct.premierDu)}`, restant: 'à vérifier',
        detail: 'S’il a été passé, le procès-verbal donne la date limite du prochain. Sinon, passez-le sans attendre.',
      });
    } else if (d.ct.premierDu) {
      // La date du premier contrôle est passée et on ne sait pas s’il a eu lieu : on le demande, sans effacer la date ni crier au retard.
      lignes.push({
        // Orange, pas gris : une obligation peut-être en retard passe avant un simple contrôle conseillé.
        ...base, statut: 'bientot', quand: `Dû au plus tard le ${jourFr(d.ct.premierDu)}`, restant: 'déjà passé ?',
        detail: `Le premier contrôle devait être passé au plus tard le ${jourFr(d.ct.premierDu)}. S’il est fait, indiquez jusqu’à quand il est valable ; sinon, passez-le sans attendre.`,
      });
    } else if (neSaitPas.has('ct')) {
      // « Je ne sais pas » : aucune date inventée, on dit seulement où la lire.
      lignes.push({
        ...base, sansReponse: true, statut: 'bientot', quand: 'Date à vérifier', restant: null,
        // Achetée d'occasion : le contrôle fait pour la vente a moins de six mois, sa date est sur le procès-verbal remis à l'achat.
        detail: 'La date limite est sur la vignette du pare-brise, ou sur le procès-verbal (remis à la vente, si achetée d’occasion).',
      });
    } else {
      lignes.push({
        ...base, statut: 'inconnu', quand: 'À renseigner', restant: null,
        detail: 'La date limite est sur la vignette du pare-brise.',
      });
    }
  }

  // Plaquettes : seuils appliqués à une mesure ; sinon rappel de contrôle depuis le dernier remplacement.
  {
    const base = { cle: 'plaquettes' as const, libelle: 'Plaquettes de frein' };
    const mesures = (d.freins?.mesures ?? []).filter((m) => m.element === 'plaquettes');
    const pire = [...mesures].sort((a, b) => a.valeur - b.valeur)[0];
    const conseil = d.freins?.regles.plaquettesConseilMm ?? 3;
    const change = remplacementParEssieu(etat, vehiculeId, (t) => /plaquette/i.test(t) && !controleSeul(t), true);
    const controlees = dernierRemplacement(etat, vehiculeId, (t) => /plaquette/i.test(t) && controleSeul(t) && !/mesur/i.test(t));
    // « Vues, bonnes » des deux côtés après une mesure bonne : le contrôle du jour repousse le rappel, la vieille mesure ne le fixe plus.
    // Une mesure proche du repère garde la main (plus précise qu'un coup d'œil), comme une mesure « à changer ».
    const vuesTous = dernierRemplacement(etat, vehiculeId, (t) => /plaquette/i.test(t) && controleSeul(t) && !/mesur|avant|arri[èe]re/i.test(t));
    const sP = R.plaquettes.surveillance;
    const vuesApresMesure = !!pire && !!vuesTous?.date && !!pire.date && vuesTous.date > pire.date && pire.valeur >= conseil + (R.plaquettes.margeMm ?? 0) && !(sP && pire.valeur < sP.mm);
    // Les guides d’entretien français disent tous : à 3 mm, on change. La mesure égale au repère compte donc comme atteinte.
    if (pire && pire.valeur <= conseil) {
      // Mesurée « à changer » il y a plus d'un mois : le délai conseillé est passé, c'est maintenant (l'écran et le calendrier disent la même chose).
      // 2 mm, c'est déjà le minimum : le métal n'est plus loin, à changer maintenant.
      const sousMinimum = pire.valeur <= R.plaquettes.minimumMm;
      const debut = (pire.date && premiereMesureAChanger(etat, vehiculeId, 'frein.mesure', conseil, change?.depart.date ?? null)) || pire.date;
      // Bruit au freinage noté depuis (« ça grince quand je freine ») avec des plaquettes déjà au repère : le témoin d'usure frotte peut-être, c'est maintenant.
      const bruitFrein = assertionsDe(etat, vehiculeId, 'observation.symptome').some((a) => (a.dateEffet ?? '') >= ajouterMois(aujourdhui, -2) && /\b(grinc|couin|siffl|frott|crisse|bruit|racl)/i.test(texteValeur(a)) && /frein|plaquette/i.test(texteValeur(a)));
      const urgent = sousMinimum || bruitFrein || (!!debut && ajouterMois(debut, 1) < aujourdhui);
      lignes.push({
        ...base, statut: urgent ? 'depasse' : 'bientot', quand: urgent ? 'À changer maintenant' : 'À changer', restant: null,
        ...(pire.date ? { dateChangement: sousMinimum ? pire.date : ajouterMois(debut!, 1) } : {}),
        aChangerDit: `${nomEssieu(pire.essieu)}${mmFr(pire.valeur)} mesurés`,
        detail: `${mmFr(pire.valeur)} ${position(pire.essieu)}${pire.date ? `, mesuré le ${jourFr(pire.date)}` : ''}. Repère : à changer à ${mmFr(conseil)} ou moins.`.replace(/ ,/, ','),
      });
    } else if (pire && pire.valeur < conseil + (R.plaquettes.margeMm ?? 0)) {
      // Juste au-dessus du repère : pas d’alarme, mais pas non plus deux ans de tranquillité annoncés.
      // Mesuré ce mois-ci : demander de « faire mesurer » juste après une mesure n'a pas de sens ; on dit quand remesurer (deux mois après).
      const recente = !!pire.date && joursEntre(pire.date, aujourdhui) <= 31;
      const remesurer = recente ? ajouterMois(pire.date!, 2) : null;
      // L'autre essieu mesuré se redit (« 6 mm à l’avant »).
      const autre = mesures.filter((m) => m.essieu !== pire.essieu && m.essieu !== 'tous' && pire.essieu !== 'tous').sort((a, b) => a.valeur - b.valeur)[0];
      lignes.push({
        ...base, statut: 'bientot', quand: remesurer ? `À remesurer en ${moisFr(remesurer)}` : 'À faire contrôler', restant: null,
        ...(remesurer ? { dateControle: remesurer } : {}),
        detail: `${mmFr(pire.valeur)} ${position(pire.essieu)}${pire.date ? `, mesuré le ${jourFr(pire.date)}` : ''}${autre ? ` (${mmFr(autre.valeur)} ${position(autre.essieu)})` : ''} : proche du repère de ${mmFr(conseil)}. ${remesurer ? 'Faites-les remesurer dans deux mois, ou plus tôt si vous roulez beaucoup.' : 'Faites mesurer au prochain passage au garage.'}`.replace(/ ,/, ','),
      });
    } else if (pire && !vuesApresMesure) {
      // Un seul essieu mesuré : l'autre n'est pas déclaré bon pour autant.
      const essieuxMesures = new Set(mesures.map((m) => m.essieu.split('_')[0]));
      const autre = !(R.plaquettes.surveillance && pire.valeur < R.plaquettes.surveillance.mm) && essieuxMesures.size === 1 && !essieuxMesures.has('tous') ? (essieuxMesures.has('avant') ? ' (arrière non mesuré)' : ' (avant non mesuré)') : '';
      // Deux mesures prises à des dates différentes : chacune garde la sienne, au lieu d'une seule date pour les deux.
      const plusieursDates = new Set(mesures.map((m) => m.date ?? '')).size > 1;
      const texte = `${mesures.map((m) => `${mmFr(m.valeur)} ${position(m.essieu)}`.trim() + (plusieursDates && m.date ? ` (${jourFr(m.date)})` : '')).join(', ')}${autre}`;
      const mesureLe = (date: string | null | undefined) => (date && !plusieursDates ? `, mesuré le ${jourFr(date)}` : '');
      // 4 mm : encore bon, mais à 1 mm du repère. Pas deux ans de tranquillité annoncés : un contrôle rapproché.
      const s = R.plaquettes.surveillance;
      const proche = !!s && pire.valeur < s.mm;
      const kmMesure = kmDuLot(etat, vehiculeId, etat.assertions.get(pire.assertionId)?.lotId ?? '') ?? (pire.date && kmActuel !== null && joursEntre(pire.date, aujourdhui) <= 7 ? kmActuel : null);
      // Pose connue (date et compteur) : l'usure déjà faite dit combien il reste avant le repère. 4 mm après 21 000 km, c'est
      // environ 3 000 km avant 3 mm, pas 10 000 : le contrôle est avancé d'autant, jamais reculé.
      const ess = pire.essieu.split('_')[0];
      const pose = dernierRemplacement(etat, vehiculeId, (t) => /plaquette/i.test(t) && !controleSeul(t) && (ess === 'avant' ? /avant/i.test(t) || !/arri[èe]re/i.test(t) : ess === 'arriere' ? /arri[èe]re/i.test(t) || !/avant/i.test(t) : true));
      const parcouru = pose && pose.km !== null && kmMesure !== null && !pose.origine ? kmMesure - pose.km : null;
      // Une usure plus rapide qu'1 mm tous les 2 500 km n'est pas vraisemblable (pose mal datée, autre essieu) : rien n'est déduit.
      const vraisemblable = parcouru !== null && (PLAQUETTES_NEUVES_MM - pire.valeur) / parcouru <= 1 / 2500;
      const restantUsure = parcouru !== null && parcouru >= 2000 && vraisemblable && pire.valeur < PLAQUETTES_NEUVES_MM ? ((pire.valeur - conseil) * parcouru) / (PLAQUETTES_NEUVES_MM - pire.valeur) : null;
      const regle = proche ? { ...R.plaquettes, controleKm: s!.km, controleMois: s!.mois } : R.plaquettes;
      const avance = restantUsure !== null && restantUsure < regle.controleKm ? Math.max(500, Math.floor(restantUsure / 500) * 500) : null;
      const usureDite = avance !== null ? ` (usure depuis la pose : ${mmFr(conseil)} vers ${kmFr(Math.floor((kmMesure! + restantUsure!) / 100) * 100)})` : '';
      // Mesure à suivre, puis « vues, bonnes » au garage plus tard : le contrôle rapproché repart de ce coup d'œil (la mesure reste dite).
      const revues = proche && !!vuesTous?.date && !!pire.date && vuesTous.date > pire.date ? vuesTous : null;
      const parMesure = ligneControle(base, revues ? { date: revues.date, km: revues.km } : { date: pire.date, km: kmMesure }, `${texte}${mesureLe(pire.date)} : ${proche || avance !== null ? 'à suivre' : 'bon'}, à changer à ${mmFr(conseil)}${usureDite}${revues ? ` ; vues bonnes le ${jourFr(revues.date!)}` : ''}`, avance !== null ? { ...regle, controleKm: avance } : regle, kmActuel, rythme, aujourdhui, R, estime, d.km.releves);
      // Un seul essieu mesuré, l'autre changé à une date connue (« avant changées en septembre 2025 », « arrière 6 mm ») :
      // le contrôle de l'essieu non mesuré court toujours. Le plus proche des deux est celui que la ligne annonce.
      const autreEssieu = essieuxMesures.size === 1 && !essieuxMesures.has('tous') ? (essieuxMesures.has('avant') ? 'arriere' : 'avant') : null;
      const poseAutre = autreEssieu ? dernierRemplacement(etat, vehiculeId, (t) => /plaquette/i.test(t) && !controleSeul(t) && (autreEssieu === 'avant' ? /avant/i.test(t) : /arri[èe]re/i.test(t))) : null;
      const parPoseAutre = poseAutre && poseAutre.date && !poseAutre.origine
        ? ligneControle(base, poseAutre, `${autreEssieu === 'avant' ? 'Avant changées' : 'Arrière changées'} ${poseAutre.approx ? `vers ${moisFr(poseAutre.date)}` : `le ${jourFr(poseAutre.date)}`}${poseAutre.km !== null ? ` à ${kmFr(poseAutre.km)}` : ''} ; ${texte.replace(/ \((?:avant|arrière) non mesuré\)$/, '')}${mesureLe(pire.date)}`, R.plaquettes, kmActuel, rythme, aujourdhui, R, estime, d.km.releves)
        : null;
      // L'autre essieu changé depuis : la ligne le dit (« arrière changées le … »), plutôt que « arrière non mesuré ».
      const poseDite = poseAutre?.date && !poseAutre.origine ? `${autreEssieu === 'avant' ? 'avant changées' : 'arrière changées'} ${poseAutre.approx ? `vers ${moisFr(poseAutre.date)}` : `le ${jourFr(poseAutre.date)}`}` : null;
      // Le plus urgent d'abord : un essieu « à faire contrôler » (repère dépassé, sans nombre de jours) passe avant un essieu mesuré bon.
      const rangP = (l: LigneEssentiel) => ({ depasse: 0, bientot: 1, ok: 2, inconnu: 3 })[l.statut];
      lignes.push(parPoseAutre && (rangP(parPoseAutre) < rangP(parMesure) || (rangP(parPoseAutre) === rangP(parMesure) && (parPoseAutre.joursEstimes ?? Infinity) < (parMesure.joursEstimes ?? Infinity))) ? parPoseAutre
        : poseDite ? { ...parMesure, detail: parMesure.detail.replace(/ \((?:avant|arrière) non mesuré\)([^:]*?) ?:/, (_x, suite: string) => `${suite} ; ${poseDite} :`) } : parMesure);
    } else if (controlees && (!change || (controlees.date ?? '') > (change.depart.date ?? ''))) {
      // « plaquettes ok » à la révision : un contrôle sans mesure. Le prochain part de ce jour-là ; le dernier changement reste dit.
      // « plaquettes AV OK » : seul l'avant a été jugé bon, l'arrière n'est pas déclaré bon pour autant.
      const cote = (r: RegExp) => dernierRemplacement(etat, vehiculeId, (t) => /plaquette/i.test(t) && controleSeul(t) && !/mesur/i.test(t) && r.test(t))?.date === controlees.date;
      const seulAvant = cote(/avant/i) && !cote(/arri[èe]re|tous/i) && !cote(/^(?!.*(?:avant|arri[èe]re)).*$/i);
      const seulArriere = cote(/arri[èe]re/i) && !cote(/avant/i) && !cote(/^(?!.*(?:avant|arri[èe]re)).*$/i);
      if (seulAvant || seulArriere) lignes.push(ligneControle(base, controlees, `${seulAvant ? 'Avant' : 'Arrière'} contrôlées le ${jourFr(controlees.date!)}${controlees.km !== null ? ` à ${kmFr(controlees.km)}` : ''}, jugées bonnes (${seulAvant ? 'arrière' : 'avant'} non contrôlées)${change ? `. ${change.origine}` : ''}`, R.plaquettes, kmActuel, rythme, aujourdhui, R, estime, d.km.releves));
      else lignes.push(ligneControle(base, controlees, `Contrôlées le ${jourFr(controlees.date!)}${controlees.km !== null ? ` à ${kmFr(controlees.km)}` : ''}, jugées bonnes${change ? `. ${change.origine}` : ''}`, R.plaquettes, kmActuel, rythme, aujourdhui, R, estime, d.km.releves));
    } else if (change) {
      lignes.push(autreEssieuInconnu(ligneControle(base, change.depart, change.origine, R.plaquettes, kmActuel, rythme, aujourdhui, R, estime, d.km.releves), change.origine, neSaitPas, 'plaquettes'));
    } else {
      if (neSaitPas.has('plaquettes')) lignes.push({ ...base, sansReponse: true, statut: 'bientot', quand: 'À faire contrôler', restant: null, detail: 'Usure inconnue. Demandez l’épaisseur au garage, puis indiquez-la ici.' });
      else lignes.push({ ...base, statut: 'inconnu', quand: 'À renseigner', restant: null, detail: 'Les plaquettes serrent les roues pour freiner, et s’usent. Indiquez leur dernier changement, même à peu près.' });
    }
  }

  // Pneus : minimum légal et repère appliqués à vos mesures ; sinon rappel de contrôle depuis le dernier remplacement.
  {
    const base = { cle: 'pneus' as const, libelle: 'Pneus' };
    // Pneus hiver remplacés par les pneus été (ou l'inverse) : les mesures d'avant le montage sont celles du jeu rangé.
    const montage = assertionsDe(etat, vehiculeId, 'pneu.montage').map((a) => a.dateEffet ?? '').sort().at(-1) ?? '';
    const roues = (d.pneus?.roues ?? []).filter((r) => r.profondeur && (!montage || !r.profondeur.date || r.profondeur.date >= montage));
    const pire = [...roues].sort((a, b) => a.profondeur!.mm - b.profondeur!.mm)[0];
    const change = remplacementParEssieu(etat, vehiculeId, estRemplacementPneus, false);
    const pneusControles = dernierRemplacement(etat, vehiculeId, (t) => /pneu/i.test(t) && controleSeul(t) && !/mesur|pression|gonfl/i.test(t));
    // « Vus, bons » après une mesure bonne : le rappel repart du contrôle ; une mesure à surveiller (proche du repère) garde la main.
    const sPn = R.pneus.surveillance;
    const vusApresMesure = !!pire?.profondeur?.date && !!pneusControles?.date && pneusControles.date > pire.profondeur.date && !!d.pneus?.regles && pire.profondeur.mm > d.pneus.regles.conseilMm && !(sPn && pire.profondeur.mm < sPn.mm);
    const R2 = d.pneus?.regles;
    if (pire && R2 && pire.profondeur!.mm <= R2.conseilMm) {
      // Sous le minimum légal, ou mesurés « à changer » il y a plus d'un mois : c'est maintenant, comme au calendrier.
      const sousLegal = !d.deuxRoues && pire.profondeur!.mm < R2.minimumLegalMm;
      const avChange = dernierRemplacement(etat, vehiculeId, (t) => estRemplacementPneus(t) && (/avant/i.test(t) || !/arri[èe]re/i.test(t)))?.date ?? null;
      const arChange = dernierRemplacement(etat, vehiculeId, (t) => estRemplacementPneus(t) && (/arri[èe]re/i.test(t) || !/avant/i.test(t)))?.date ?? null;
      const depuisEssieu = (position: string) => (position.startsWith('avant') ? avChange : position.startsWith('arriere') ? arChange : [avChange, arChange].filter(Boolean).sort()[0] ?? null);
      // Seules comptent les mesures de l'essieu qui est aujourd'hui « à changer » : une vieille mesure basse de l'autre essieu, déjà remplacé, ne date rien.
      const essieuxBas = new Set(roues.filter((r) => r.profondeur!.mm <= R2.conseilMm).map((r) => r.roue.split('_')[0]!));
      const premiere = premiereMesureAChanger(etat, vehiculeId, 'pneu.mesure', R2.conseilMm, (pos) => (pos === 'tous' || [...essieuxBas].some((e) => pos.startsWith(e)) ? depuisEssieu(pos) : '9999-12-31'));
      // « Vus, bons » au garage après la mesure (au-dessus du minimum légal) : le délai pour les changer repart de ce contrôle.
      const vusDepuis = !(pire.profondeur!.mm < R2.minimumLegalMm) && pneusControles?.date && pire.profondeur!.date && pneusControles.date > pire.profondeur!.date ? pneusControles.date : null;
      const debut = vusDepuis ?? ((pire.profondeur!.date && premiere) || pire.profondeur!.date);
      // Le délai suit le roulage : un mois pour qui roule beaucoup, jusqu'à trois pour un petit rouleur (environ 1 000 km dans tous les cas).
      // Seul un rythme observé (deux relevés) allonge le délai : la moyenne depuis la mise en circulation ne dit rien du roulage d'aujourd'hui,
      // et la date annoncée (déjà mise au calendrier) ne doit pas bouger quand on renseigne l'âge de la voiture.
      const rythmeObserve = d.km.rythmeJournalier && d.km.rythmeJournalier > 0 ? d.km.rythmeJournalier : null;
      const delaiMois = rythmeObserve ? Math.min(3, Math.max(1, Math.round(1000 / (rythmeObserve * 30)))) : 1;
      // Petit rouleur : à 3 mm, quelques centaines de kilomètres depuis la mesure n'usent pas un pneu jusqu'au minimum. Pas de retard affirmé
      // tant que moins de 1 500 km sont estimés depuis la mesure (au-dessus de 2 mm) ; le rappel reste « à changer bientôt », sans date dépassée.
      const rythmeConnu = d.km.rythmeJournalier && d.km.rythmeJournalier > 0 ? d.km.rythmeJournalier : null;
      const peuRoule = !!debut && rythmeConnu !== null && rythmeConnu * joursEntre(debut, aujourdhui) < 1500 && pire.profondeur!.mm > 2;
      const delaiPasse = !!debut && ajouterMois(debut, delaiMois) < aujourdhui;
      const sous = sousLegal || (delaiPasse && !peuRoule);
      const tous = roues.length === 4 && roues.every((r) => r.profondeur!.mm === pire.profondeur!.mm);
      // Les deux roues d'un essieu à la même mesure : « à l'arrière », pas « à l'arrière gauche » (personne n'a dit gauche).
      const essieu = pire.roue.split('_')[0]!;
      const paire = roues.filter((r) => r.roue.startsWith(essieu));
      const ou = paire.length === 2 && paire.every((r) => r.profondeur!.mm === pire.profondeur!.mm) ? essieu : pire.roue;
      // L'autre essieu mesuré est redit (« 5,5 mm à l’arrière ») : sa mesure ne disparaît pas derrière la pire.
      const autreEssieu = roues.filter((r) => r.roue.split('_')[0] !== essieu).sort((x, y) => x.profondeur!.mm - y.profondeur!.mm)[0];
      const autreEssieuDit = !tous && autreEssieu ? ` (${mmFr(autreEssieu.profondeur!.mm)} ${position(autreEssieu.roue.split('_')[0]!)})` : '';
      lignes.push({
        ...base, statut: sous ? 'depasse' : 'bientot', quand: sous ? 'À changer maintenant' : 'À changer bientôt', restant: null,
        ...(pire.profondeur!.date && !(delaiPasse && peuRoule) ? { dateChangement: sousLegal ? pire.profondeur!.date : ajouterMois(debut!, delaiMois) } : {}),
        aChangerDit: `${tous ? '' : nomEssieu(ou)}${mmFr(pire.profondeur!.mm)} mesurés`,
        detail: `${mmFr(pire.profondeur!.mm)}${tous ? '' : ` ${position(ou)}`}${pire.profondeur!.date ? `, mesuré le ${jourFr(pire.profondeur!.date)}` : ''}${autreEssieuDit}. ${d.deuxRoues ? "Fiez-vous au témoin d’usure." : sousLegal ? `Minimum légal : ${mmFr(R2.minimumLegalMm)}.` : `Minimum légal : ${mmFr(R2.minimumLegalMm)} ; sous la pluie, l’adhérence baisse dès ${mmFr(R2.conseilMm)}.`}`,
      });
    } else if (pire && !vusApresMesure) {
      const a = etat.assertions.get(pire.profondeur!.assertionId);
      const s = R.pneus.surveillance;
      const proche = !!s && pire.profondeur!.mm < s.mm;
      // L'essieu mesuré se redit (« 3,5 mm à l’avant ») ; seules quatre roues égales s'en passent.
      const position_ = roues.length === 4 && roues.every((r) => r.profondeur!.mm === pire.profondeur!.mm) ? '' : ` ${position(pire.roue.split('_')[0]!)}`.trimEnd();
      // L'autre essieu mesuré se redit aussi (« 4 mm à l’avant, 5,5 mm à l’arrière ») : sa mesure n'est pas perdue.
      const essieuPire = pire.roue.split('_')[0]!;
      const autres = roues.filter((r) => r.roue.split('_')[0] !== essieuPire).sort((x, y) => x.profondeur!.mm - y.profondeur!.mm);
      // Mesurée un autre jour, elle garde sa date : « mesuré le 16 déc. » ne vaut que pour la mesure du jour.
      const autreLe = autres[0]?.profondeur!.date && autres[0].profondeur!.date !== pire.profondeur!.date ? ` le ${jourFr(autres[0].profondeur!.date)}` : '';
      const autreDit = position_ && autres[0] ? `, ${mmFr(autres[0].profondeur!.mm)} ${position(autres[0].roue.split('_')[0]!)}${autreLe}` : '';
      // Deux mesures du même essieu avec leur compteur : l'usure mesurée dit quand on atteint le repère (3,9 puis 3,2 mm en 2 600 km : 3 mm dans 700 km).
      // Le contrôle est avancé d'autant, jamais reculé par une remesure plus basse.
      const kmCe = a ? kmDuLot(etat, vehiculeId, a.lotId) : null;
      const precedente = kmCe === null || !pire.profondeur!.date ? null : assertionsDe(etat, vehiculeId, 'pneu.mesure')
        .map((x) => ({ x, v: x.valeur as { valeur?: number; position?: string; mesure?: string } }))
        .filter(({ x, v }) => v.mesure === 'profondeur' && typeof v.valeur === 'number' && v.valeur > pire.profondeur!.mm && !!x.dateEffet && x.dateEffet < pire.profondeur!.date! && (!montage || x.dateEffet >= montage)
          && (String(v.position ?? 'tous') === 'tous' || String(v.position).startsWith(essieuPire)) && (!change?.depart?.date || x.dateEffet >= change.depart.date))
        .map(({ x, v }) => ({ mm: v.valeur!, km: kmDuLot(etat, vehiculeId, x.lotId) }))
        .filter((p) => p.km !== null && kmCe - p.km >= 1000).sort((p, q) => q.km! - p.km!)[0] ?? null;
      const regleP = proche ? { ...R.pneus, controleKm: s!.km, controleMois: s!.mois } : R.pneus;
      const restantP = precedente && R2 ? ((pire.profondeur!.mm - R2.conseilMm) * (kmCe! - precedente.km!)) / (precedente.mm - pire.profondeur!.mm) : null;
      const avanceP = restantP !== null && restantP < regleP.controleKm ? Math.max(500, Math.floor(restantP / 500) * 500) : null;
      const usureP = avanceP !== null ? ` (à cette usure, ${mmFr(R2!.conseilMm)} vers ${kmFr(Math.floor((kmCe! + restantP!) / 100) * 100)})` : '';
      const parMesure = ligneControle(base, { date: pire.profondeur!.date, km: kmCe }, `${mmFr(pire.profondeur!.mm)}${position_ || ' au plus bas'}${autreLe ? '' : autreDit}${pire.profondeur!.date ? `, mesuré le ${jourFr(pire.profondeur!.date)}` : ''}${autreLe ? autreDit : ''}${proche || avanceP !== null ? ' : à suivre de près' : ''}${usureP}`, avanceP !== null ? { ...regleP, controleKm: avanceP } : regleP, kmActuel, rythme, aujourdhui, R, estime, d.km.releves);
      // Un seul essieu mesuré, l'autre changé depuis (« avant changés en janvier », puis « arrière : 5 mm ») : l'autre essieu garde son propre rappel.
      // Le plus proche des deux est retenu, et l'autre est redit : une saisie n'efface pas l'autre.
      const autreEssieu = essieuPire === 'avant' ? 'arriere' : essieuPire === 'arriere' ? 'avant' : null;
      const poseAutre = !autres.length && autreEssieu ? dernierRemplacement(etat, vehiculeId, (t) => estRemplacementPneus(t) && (autreEssieu === 'avant' ? /avant/i.test(t) : /arri[èe]re/i.test(t))) : null;
      if (poseAutre?.date && autreEssieu) {
        // « Les 4 » changés ensemble : redit tel quel, jamais « Arrière changés » (personne n'a dit l'arrière seul).
        const memeEssieu = dernierRemplacement(etat, vehiculeId, (t) => estRemplacementPneus(t) && (essieuPire === 'avant' ? /avant/i.test(t) || !/arri[èe]re/i.test(t) : /arri[èe]re/i.test(t) || !/avant/i.test(t)));
        const quatre = !!memeEssieu && memeEssieu.date === poseAutre.date;
        const dire = `${quatre ? 'Les 4' : autreEssieu === 'avant' ? 'Avant' : 'Arrière'} changés ${poseAutre.approx ? `vers ${moisFr(poseAutre.date)}` : `le ${jourFr(poseAutre.date)}`}${poseAutre.km !== null ? ` à ${kmFr(poseAutre.km)}` : ''}`;
        const parPose = ligneControle(base, poseAutre, dire, R.pneus, kmActuel, rythme, aujourdhui, R, estime, d.km.releves);
        const rang = (l: LigneEssentiel) => ({ depasse: 0, bientot: 1, ok: 2, inconnu: 3 })[l.statut];
        const premier = rang(parPose) < rang(parMesure) || (rang(parPose) === rang(parMesure) && (parPose.dateControle ?? '9999') < (parMesure.dateControle ?? '9999')) ? parPose : parMesure;
        const autre = premier === parPose ? parMesure : parPose;
        // L'essieu tout juste mesuré est bon, l'autre pas mesuré depuis son changement : la ligne dit ce qui reste, pas seulement « repère dépassé ».
        const resteAMesurer = premier === parPose && premier.quand === 'À faire contrôler' && !!pire.profondeur!.date && joursEntre(pire.profondeur!.date, aujourdhui) <= 31;
        lignes.push({ ...premier, ...(resteAMesurer ? { restant: `${autreEssieu === 'avant' ? 'l’avant' : 'l’arrière'} reste à mesurer` } : {}), detail: `${premier.detail} ${autre === parPose ? `${dire}.` : `${mmFr(pire.profondeur!.mm)} ${position(essieuPire)}${pire.profondeur!.date ? `, mesuré le ${jourFr(pire.profondeur!.date)}` : ''}${proche ? ' : à suivre de près' : ''}.`}` });
      } else lignes.push(parMesure);
    } else if (pneusControles && (!change || (pneusControles.date ?? '') > (change.depart.date ?? ''))) {
      // « Vus, bons » (contrôle sans mesure, à la révision) : le prochain contrôle part de ce jour-là ; le dernier changement reste dit.
      lignes.push(ligneControle(base, pneusControles, `Contrôlés le ${jourFr(pneusControles.date!)}${pneusControles.km !== null ? ` à ${kmFr(pneusControles.km)}` : ''}, jugés bons${change ? `. ${change.origine}` : ''}`, R.pneus, kmActuel, rythme, aujourdhui, R, estime, d.km.releves));
    } else if (change) {
      lignes.push(autreEssieuInconnu(ligneControle(base, change.depart, change.origine, R.pneus, kmActuel, rythme, aujourdhui, R, estime, d.km.releves), change.origine, neSaitPas, 'pneus'));
    } else {
      if (neSaitPas.has('pneus')) lignes.push({ ...base, sansReponse: true, statut: 'bientot', quand: 'À faire contrôler', restant: null, detail: 'Usure inconnue. Faites mesurer vos pneus, puis indiquez la mesure ici.' });
      else lignes.push({ ...base, statut: 'inconnu', quand: 'À renseigner', restant: null, detail: 'Indiquez leur dernier changement, même à peu près, ou une mesure si vous en avez une.' });
    }
    // L'âge compte aussi, surtout chez qui roule peu : après 6 ans le caoutchouc durcit, après 10 ans on change, même sans usure.
    const pose = change?.depart.date ?? null;
    const l = lignes.find((x) => x.cle === 'pneus');
    // Le code DOT (semaine et année de fabrication, noté par l'utilisateur) date le pneu mieux que sa pose : il prime.
    const age = agePneus(etat, vehiculeId, aujourdhui, d.km.releves, rythme);
    const anDit = (n: number) => (n < 1 ? 'moins d’un an' : `${n} an${n > 1 ? 's' : ''}`);
    if (l && age.dot) l.detail = `${l.detail} Fabriqués en ${moisDot(age.dot.date)} (DOT ${age.dot.code}) : ${anDit(age.dot.ans)}.`;
    const naissance = age.dot?.date ?? pose;
    if (naissance && l && (l.statut !== 'inconnu' || age.dot)) {
      const ans = joursEntre(naissance, aujourdhui) / 365.25;
      if (ans >= 10 && l.statut === 'ok') Object.assign(l, { statut: 'bientot', quand: 'À changer (plus de 10 ans)' });
      if (ans >= 6 && !/caoutchouc/.test(l.detail)) l.detail = `${l.detail} Pneus de plus de ${Math.floor(ans)} ans : le caoutchouc durcit, faites-les vérifier.`;
    }
    // Deux jeux (été, hiver) : les kilomètres de chacun, et l'âge du jeu rangé s'il a été noté.
    if (l && age.saison && (age.km !== null || age.autre)) {
      const nom = (s: 'ete' | 'hiver') => (s === 'ete' ? 'été' : 'hiver');
      const kmJeu = (n: number | null, depuis: string | null) => (n !== null && depuis && n >= 100 ? `environ ${kmRond(n, true)} roulés depuis le ${jourFr(depuis)}` : '');
      const monte = kmJeu(age.km, age.depuis);
      l.detail = `${l.detail} Jeu ${nom(age.saison)} monté${monte ? ` : ${monte}` : ''}.`;
      if (age.autre) {
        const range = [kmJeu(age.autre.km, age.autre.depuis), age.autre.dot ? `fabriqué en ${moisDot(age.autre.dot.date)} (${anDit(age.autre.dot.ans)})` : ''].filter(Boolean).join(', ');
        l.detail = `${l.detail} Jeu ${nom(age.autre.saison)} rangé${range ? ` : ${range}` : ''}.`;
        if (age.autre.dot && age.autre.dot.ans >= 6) l.detail = `${l.detail} Faites-le vérifier avant de le remonter.`;
      }
    }
  }

  // « le garagiste dit plaquettes ar à changer bientôt » : un avis de changement noté depuis le dernier remplacement ne laisse pas la ligne « à jour ».
  // Rien n'est daté au jour près : un mois après l'avis, comme pour une mesure « à changer ».
  for (const [cle, sujet] of [['plaquettes', /\bplaquettes?\b|\bfreins?\b/], ['pneus', /\bpneus?\b/]] as const) {
    const l = lignes.find((x) => x.cle === cle);
    if (!l || l.statut === 'depasse' || /^À changer/.test(l.quand)) continue;
    // Un changement noté après l'avis l'efface, même daté de la veille (« changés hier », saisi le lendemain de la note).
    const changes = assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => (cle === 'pneus' ? /pneu/i : /plaquette/i).test(texteValeur(a)) && !controleSeul(texteValeur(a)) && a.dateEffet);
    const dernierChange = changes.map((a) => a.dateEffet!).sort().at(-1) ?? '';
    const changeNoteLe = changes.map((a) => a.enregistreeLe).sort().at(-1) ?? '';
    const avis = [...assertionsDe(etat, vehiculeId, 'observation.symptome'), ...assertionsDe(etat, vehiculeId, 'pense_bete.note')]
      .filter((a) => a.dateEffet && a.dateEffet > dernierChange && a.enregistreeLe > changeNoteLe && a.dateEffet >= ajouterMois(aujourdhui, -3))
      // L'avis et son sujet dans le même morceau de phrase : « pneus avant neufs, et les disques sont limite » ne dit rien des pneus.
      .flatMap((a) => { const tout = texteValeur(a).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return /\d ?mm\b/.test(tout) ? [] : tout.split(/[,;:.!]|\bet\b|\bmais\b/).map((t) => ({ date: a.dateEffet!, t })); })
      // Une mesure dite dans la note (« 3mm jcrois ») passe par sa propre question : l'avis seul ne décide pas à sa place.
      .filter(({ t }) => sujet.test(t) && !/\d ?mm\b/.test(t) && !/\b(?:disques?|tambours?|etriers?)\b/.test(t) && /\b(?:a|sont a|faut|faudra|faudrait|doivent etre|seront a) ?(?:changer|remplacer|prevoir)\b|\b(?:usee?s?|limite|naze|mortes?)\b|(?<!\d ?%? ?d )\busure(?! normale| inconnue| reguliere| faible)\b/.test(t) && !/\b(?:pas|rien|aucun\w*) (?:besoin )?(?:de |a )?(?:les |le )?(?:changer|remplacer)\b|\bpas (?:encore )?usee?s?\b|\b(?:changee?s?|remplacee?s?|neu(?:f|ve)s?)\b/.test(t))
      .sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    if (!avis) continue;
    const essieu = /\b(?:av|avant|devant)\b/.test(avis.t) ? 'avant' : /\b(?:ar|arr|arriere|derriere)\b/.test(avis.t) ? 'arrière' : '';
    const fem = cle === 'plaquettes';
    // « usure pneus avant » (défaillance mineure d'un CT) : une usure signalée, pas « à changer ». À faire mesurer, sans alarme.
    if (!/\b(?:a|sont a|faut|faudra|faudrait|doivent etre|seront a) ?(?:changer|remplacer|prevoir)\b|\b(?:usee?s?|limite|naze|mortes?)\b/.test(avis.t)) {
      Object.assign(l, {
        statut: 'bientot', quand: 'À faire contrôler', restant: `usure signalée${essieu ? ` à l’${essieu === 'avant' ? 'avant' : 'arrière'}` : ''}`, sansReponse: undefined, dateControle: undefined, joursEstimes: undefined, dateChangement: undefined,
        detail: `Usure signalée${essieu ? ` à l’${essieu === 'avant' ? 'avant' : 'arrière'}` : ''} dans votre note du ${jourFr(avis.date)}. Faites-les mesurer, puis indiquez la mesure ici.`,
      });
      continue;
    }
    Object.assign(l, {
      // Un mois après la note, le rappel est passé : « à changer maintenant », comme au calendrier et dans les échéances (pas trois états différents).
      ...(ajouterMois(avis.date, 1) < aujourdhui ? { statut: 'depasse', quand: 'À changer maintenant' } : { statut: 'bientot', quand: 'À changer bientôt' }), restant: null, sansReponse: undefined, dateControle: undefined, joursEstimes: undefined,
      dateChangement: ajouterMois(avis.date, 1), aChangerDit: `${essieu ? `${essieu}, ` : ''}signalé${fem ? 'es' : 's'} le ${jourFr(avis.date)}`,
      detail: `Signalé${fem ? 'es' : 's'} à changer${essieu ? ` à l’${essieu === 'avant' ? 'avant' : 'arrière'}` : ''} dans votre note du ${jourFr(avis.date)}. Prévoyez le changement ; une fois fait, indiquez-le ici.`,
    });
  }

  // Révision du carnet constructeur (votre rappel, tous les 20 000 km ou 2 ans au moins) : le garage y regarde freins et pneus.
  // Un contrôle conseillé passé, sans mesure, attend donc la révision au lieu d'un « dès que possible » qui sonne pour rien.
  const vid = lignes.find((l) => l.cle === 'vidange');
  const carnet = !!vid?.repere?.personnel && vid.statut !== 'inconnu' && ((vid.repere.km ?? 0) >= 20_000 || (vid.repere.mois ?? 0) >= 24);
  // « Je ne sais pas » pour plaquettes ou pneus, vidange connue : le rappel de les faire vérifier tombe à la vidange (comme au calendrier). L'écran le dit.
  const vidangeConnue = !!vid && vid.statut !== 'inconnu' && !vid.sansReponse;
  if (vidangeConnue) for (const l of lignes) {
    if ((l.cle === 'plaquettes' || l.cle === 'pneus') && l.sansReponse && l.quand === 'À faire contrôler' && l.restant === null) l.restant = 'à votre prochaine vidange';
  }
  if (carnet) for (const l of lignes) {
    if ((l.cle === 'plaquettes' || l.cle === 'pneus') && l.quand === 'À faire contrôler' && /^repère dépassé/.test(l.restant ?? '') && !/\bmm\b/.test(l.detail)) l.restant = 'à faire regarder à la prochaine révision';
  }
  // Essai du 4/12 : chaque ligne débouche sur une date, et l'accueil est trié du plus urgent au moins urgent.
  for (const l of lignes) { const lieu = lieuDe(etat, vehiculeId, l.cle); if (lieu) l.lieu = lieu; }
  daterEtTrier(etat, vehiculeId, lignes, aujourdhui);
  // Ce qui vient en premier parmi les lignes à jour : seulement si l’échéance se compte (date, ou kilomètres avec un rythme connu).
  const suivante = lignes.filter((l) => l.statut === 'ok' && l.restant && typeof l.joursEstimes === 'number').sort((a, b) => a.joursEstimes! - b.joursEstimes!)[0];
  const prochain = suivante && !lignes.some((l) => l.statut === 'bientot' || l.statut === 'depasse') ? { cle: suivante.cle, libelle: suivante.libelle, restant: suivante.restant! } : null;
  // Électrique : les quatre points qui restent, à la place de la vidange.
  let electrique: VueEssentiel['electrique'];
  if (d.entretien.electrique) {
    const c = (id: string) => d.entretien.composants.find((x) => x.id === id);
    // Une phrase courte chacun ; une date seulement si elle est connue (facture lue, intervention déclarée).
    const fait = (id: string) => { const x = c(id)?.derniere; return x?.date ? `changé le ${jourFr(x.date)}${x.km !== null ? ` à ${kmFr(x.km)}` : ''}` : ''; };
    const prochaine = (id: string) => { const p = c(id)?.prochaine?.date; return p ? `, prochain vers ${moisFr(p)}` : ''; };
    const dit = (id: string, sinon: string) => (fait(id) ? `${fait(id)}${prochaine(id)}.` : sinon);
    electrique = [
      { id: 'batterie', libelle: 'Batterie 12 V', texte: dit('batterie', 'à faire tester à chaque révision.') },
      { id: 'liquide_frein', libelle: 'Liquide de frein', texte: dit('liquide_frein', 'en général tous les 2 ans.') },
      { id: 'filtre_habitacle', libelle: 'Filtre d’habitacle', texte: dit('filtre_habitacle', 'souvent changé à la révision.') },
      { id: 'refroidissement_batterie', libelle: 'Refroidissement de la batterie', texte: 'selon le modèle, voyez le carnet.' },
    ];
    const pn = lignes.find((l) => l.cle === 'pneus');
    if (pn && !/plus lourde/.test(pn.detail)) pn.detail = `${pn.detail} Sur une électrique, plus lourde, ils s’usent souvent plus vite.`;
  }
  return { lignes, prochain, ...(electrique ? { electrique } : {}), kmPropose: d.km.dernier && d.km.dernier.ageJours <= 7 ? d.km.dernier.km : kmActuel, kmSur: !!d.km.dernier && d.km.dernier.ageJours <= 7, ...(d.km.dernier && d.km.dernier.ageJours <= 60 ? { kmRecent: true } : {}), source: R.source };
}

const RANG_STATUT: Record<StatutEssentiel, number> = { depasse: 0, bientot: 1, ok: 2, inconnu: 3 };
const jourCourt = (iso: string) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${COURTS[Number(iso.slice(5, 7)) - 1]}`;
const ajouterJours = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Délai de la date de vérification par défaut après un « Je ne sais pas » (le même que le rappel envoyé). */
export const JOURS_VERIFICATION_PAR_DEFAUT = 14;

/**
 * Essai du 4 décembre 2026 :
 * - « Je ne sais pas » fixe une date de vérification par défaut (deux semaines après la réponse, ou la vidange prévue si elle est connue),
 *   affichée comme telle : chaque ligne débouche sur une date, donc sur un rappel ;
 * - une usure « à changer » porte sa date et sa mesure sur la même ligne (plus de seconde ligne dans les autres échéances) ;
 * - les lignes sont triées du plus urgent au moins urgent : en retard, puis à prévoir, puis à jour, puis sans réponse ; à statut égal, la date la plus proche.
 */
function daterEtTrier(etat: Etat, vehiculeId: string, lignes: LigneEssentiel[], aujourdhui: string) {
  const repondu = assertionsDe(etat, vehiculeId, 'entretien.historique_inconnu').map((a) => a.dateEffet ?? aujourdhui).sort().at(-1) ?? aujourdhui;
  const parDefaut = ajouterJours(repondu, JOURS_VERIFICATION_PAR_DEFAUT);
  const vid = lignes.find((l) => l.cle === 'vidange');
  const dateVidange = vid && !vid.sansReponse && vid.statut !== 'inconnu' && typeof vid.joursEstimes === 'number' && vid.joursEstimes > 0 ? ajouterJours(aujourdhui, vid.joursEstimes) : null;
  for (const l of lignes) {
    if (l.sansReponse && (l.cle !== 'ct' || l.quand === 'Date à vérifier')) {
      // Plaquettes et pneus d'historique inconnu, vidange prévue plus tard : on les fait regarder à la vidange, pas deux semaines après.
      const aLaVidange = (l.cle === 'plaquettes' || l.cle === 'pneus') && !!dateVidange && dateVidange > parDefaut;
      const date = aLaVidange ? dateVidange! : parDefaut;
      const j = joursEntre(aujourdhui, date);
      l.dateVerification = date;
      const quoi = l.cle === 'vidange' ? 'Faire vérifier' : l.cle === 'ct' ? 'Vérifier la date' : (l.restant && /usure inconnue/.test(l.restant) ? `Faire vérifier ${l.restant.replace(/ : usure inconnue$/, '')}` : 'Faire vérifier');
      l.affiche = j > 0 ? `${quoi} ${aLaVidange ? 'à la vidange, ' : ''}vers le ${jourCourt(date)}` : `${quoi} dès que possible`;
      l.restant = j > 0 ? dureeFr(j) : 'maintenant';
      l.precision = aLaVidange ? 'Date de la vidange prévue, faute de mieux.' : l.cle === 'ct' ? 'Date par défaut. La vraie est sur la vignette du pare-brise.' : 'Date par défaut, la dernière étant inconnue.';
    }
    if (l.dateChangement && (l.cle === 'plaquettes' || l.cle === 'pneus')) {
      const j = joursEntre(aujourdhui, l.dateChangement);
      if (l.statut !== 'depasse' && j > 0) {
        l.affiche = `À changer vers le ${jourCourt(l.dateChangement)}`;
        if (!l.restant) l.restant = dureeFr(j);
      }
      if (l.aChangerDit) l.precision = l.aChangerDit.charAt(0).toUpperCase() + l.aChangerDit.slice(1).replace(/^Arriere/, 'Arrière') + '.';
    }
    const candidats = [
      l.dateChangement ? joursEntre(aujourdhui, l.dateChangement) : null,
      l.dateVerification ? joursEntre(aujourdhui, l.dateVerification) : null,
      typeof l.joursEstimes === 'number' ? l.joursEstimes : null,
      l.dateControle ? joursEntre(aujourdhui, l.dateControle) : null,
    ].filter((x): x is number => x !== null);
    l.urgenceJours = candidats.length ? Math.min(...candidats) : null;
  }
  const ordre = new Map(lignes.map((l, i) => [l, i]));
  // Sans date à statut égal : après les lignes datées (ce qui est daté se compte, ce qui ne l'est pas attend sa réponse).
  const cle = (l: LigneEssentiel) => (l.urgenceJours ?? (l.statut === 'depasse' ? -1e6 : 1e6));
  // Tout ce qui est en retard est à faire maintenant : la sécurité d'abord (pneus, freins), puis l'obligation (contrôle technique), puis la vidange.
  const SECURITE: CleEssentiel[] = ['pneus', 'plaquettes', 'ct', 'vidange'];
  const retard = (a: LigneEssentiel, b: LigneEssentiel) => (a.statut === 'depasse' && b.statut === 'depasse' ? SECURITE.indexOf(a.cle) - SECURITE.indexOf(b.cle) : 0);
  lignes.sort((a, b) => RANG_STATUT[a.statut] - RANG_STATUT[b.statut] || retard(a, b) || cle(a) - cle(b) || ordre.get(a)! - ordre.get(b)!);
}

const SUJET_ATELIER: Partial<Record<CleEssentiel, { motif: RegExp | ((t: string) => boolean); chez: string }>> = {
  vidange: { motif: /vidange|huile moteur|filtre [àa] huile/i, chez: 'Dernière vidange' },
  plaquettes: { motif: /plaquette/i, chez: 'Dernières plaquettes' },
  pneus: { motif: estRemplacementPneus, chez: 'Derniers pneus' },
};

/** Le centre du dernier contrôle, ou l'atelier de la dernière facture du sujet (à défaut, le dernier atelier connu), avec ses coordonnées imprimées. */
function lieuDe(etat: Etat, vehiculeId: string, cle: CleEssentiel): LigneEssentiel['lieu'] | undefined {
  const recentes = <T extends { dateEffet: string | null }>(xs: T[]) => [...xs].sort((a, b) => (b.dateEffet ?? '').localeCompare(a.dateEffet ?? ''));
  const coordonnees = (lotId: string, prefixe: 'ct.centre' | 'atelier') => {
    const du = (p: string) => { const a = assertionsDe(etat, vehiculeId, `${prefixe}.${p}`).find((x) => x.lotId === lotId); return a ? texteValeur(a) : undefined; };
    const adresse = du('adresse');
    const ville = adresse?.match(/\b\d{5}\s+(.+)$/)?.[1];
    return { ...(adresse ? { adresse } : {}), ...(ville ? { ville } : {}), ...(du('telephone') ? { telephone: du('telephone') } : {}), ...(du('site') ? { site: du('site') } : {}) };
  };
  if (cle === 'ct') {
    const c = recentes(assertionsDe(etat, vehiculeId, 'ct.centre'))[0];
    return c ? { chez: 'Dernier contrôle', nom: texteValeur(c), ...coordonnees(c.lotId, 'ct.centre') } : undefined;
  }
  const sujet = SUJET_ATELIER[cle];
  if (!sujet) return undefined;
  const concerne = typeof sujet.motif === 'function' ? sujet.motif : (t: string) => (sujet.motif as RegExp).test(t);
  const noms = assertionsDe(etat, vehiculeId, 'atelier.nom');
  const ops = recentes(assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => concerne(texteValeur(a))));
  for (const op of ops) {
    const n = noms.find((x) => x.lotId === op.lotId);
    if (n) return { chez: sujet.chez, nom: texteValeur(n), ...coordonnees(n.lotId, 'atelier') };
  }
  // À défaut, le dernier garage connu ; un spécialiste du pneu n'est pas proposé pour une vidange ou des plaquettes.
  const pneusSeuls = (lotId: string) => { const o = assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => a.lotId === lotId); return o.length > 0 && o.every((a) => estRemplacementPneus(texteValeur(a)) || /montage|[ée]quilibrage|valve|g[ée]om[ée]trie|parall[ée]lisme/i.test(texteValeur(a))); };
  const dernier = recentes(noms).find((n) => cle === 'pneus' || !pneusSeuls(n.lotId));
  return dernier ? { chez: 'Votre garage', nom: texteValeur(dernier), ...coordonnees(dernier.lotId, 'atelier') } : undefined;
}
