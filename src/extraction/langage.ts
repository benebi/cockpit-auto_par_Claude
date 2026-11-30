import type { CategorieCout, PositionPneu } from '../core/types.js';
import { dateDite } from '../core/phraseEntretien.js';
import { lireDate, lireEntier, normaliser, type FaitExtrait } from './outils.js';

/**
 * Saisie en langage naturel : « plein 42,5 L 78,40 € à 88 500 km », « recharge 35 kWh 9,80 € maison »,
 * « assurance 540 € », « 87 452 km », « vibration au freinage ».
 * Tout ce qui n'est pas reconnu reste une observation de l'utilisateur, jamais un diagnostic.
 */

const CATEGORIES: [RegExp, CategorieCout][] = [
  [/assurance/, 'assurance'],
  [/carte grise|taxe|vignette|crit.?air/, 'taxes'],
  [/peage|parking|stationnement|autoroute/, 'peage_stationnement'],
  [/lavage|nettoyage/, 'lavage'],
  [/accessoire|tapis|chaine|coffre de toit|porte.?velo|dashcam/, 'accessoires'],
  // « gasoil 50 € » sans les litres : de l'énergie, pas une dépense « autre ».
  [/\b(?:carburant|essence|gazole|gasoil|diesel|sp95|sp98|e10|e85|gpl)\b/, 'energie'],
  [/entretien|vidange|garage|reparation|pneu|revision/, 'entretien'],
  // En dernier : « achat pneus » reste de l'entretien, « achat 9 500 € » est le prix du véhicule.
  [/\bachat\b|achete|prix d.achat/, 'achat'],
];

const VECTEURS: [RegExp, string][] = [
  [/\b(gazole|diesel|gasoil|b7|b10)\b/, 'gazole'],
  [/\b(sp95|sp98|e10|sans plomb|essence)\b/, 'essence'],
  [/\be85\b|bioethanol|superethanol/, 'e85'],
  [/\bgpl\b/, 'gpl'],
  [/\bgnv\b/, 'gnv'],
  [/hydrogene|\bh2\b/, 'hydrogene'],
];

const nombre = (s: string | undefined) => (s ? Number(s.replace(/\s/g, '').replace(',', '.')) : NaN);

function dateDe(t: string, aujourdhui: string): string {
  const explicite = lireDate(t.match(/\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/)?.[0]);
  if (explicite) return explicite;
  // « le 3 novembre », « hier », « il y a 2 jours » : un relevé ancien ne doit pas être daté d'aujourd'hui.
  return dateDite(t, aujourdhui) ?? aujourdhui;
}

// Ce qui reste d'une phrase une fois le relevé de compteur ôté : une vraie remarque (« bruit au freinage »), ou rien.
export function remarqueAvecLeReleve(texte: string): boolean {
  return normaliser(texte).replace(/(?<![\d.,])\d[\d .]*\s*(?:km|kms)?\b/g, ' ').split(/[^a-zà-ÿ]+/i)
    .some((m) => m.length > 2 && !/^(?:compteur|kilometrage|kilométrage|odometre|aujourd|aujourdhui|hui|hier|ce|matin|soir|actuel(?:lement)?|affiche|indique|suis|est|les|des|une|pile|environ|vers|presque|bornes|kilometres?|kilomètres?|releve|relevé|noter|note|voiture|fait|pour|avec|sur|dans|mon|ma|mes|le|la|il|elle|on|et|jai|avoir|aux|maintenant|nouveau|desormais|déjà|deja|tout|juste)$/i.test(m));
}

/**
 * Prix payé pour un plein : « 76,50 € », ou « à 1,79 €/L » multiplié par les litres. Une remise en caisse ou de carte de fidélité
 * (« remise 3 € », « -3 € fidélité ») se déduit : sinon le prix au litre serait faux.
 */
export function prixDuPlein(t: string, quantite: number): number | null {
  const EUROS = String.raw`(?:€|eur\b|euros?\b)`;
  let reste = t;
  const parLitre = new RegExp(String.raw`(\d+[.,]\d{1,3})\s*${EUROS}?\s*(?:\/\s*(?:l|litre|kwh)\b|(?:le|par|du) (?:litre|kwh)\b)`).exec(reste);
  if (parLitre) reste = reste.replace(parLitre[0], ' ');
  const remise = new RegExp(String.raw`(?:remise|reduction|reduc|ristourne|fidelite|avoir|bon d.achat|cagnotte)\D{0,20}?(\d+(?:[.,]\d{1,2})?)\s*${EUROS}|(?:^|\s)-\s?(\d+(?:[.,]\d{1,2})?)\s*${EUROS}`).exec(reste);
  if (remise) reste = reste.replace(remise[0], ' ');
  const total = new RegExp(String.raw`(\d+(?:[ ]\d{3})*(?:[.,]\d{1,2})?)\s*${EUROS}`).exec(reste) ?? reste.match(/(?<![\d.,])(\d{2,4}(?:[.,]\d{1,2})?) ?e\b(?! ?(?:main|fois|etage|rang|place|annee))/);
  const brut = total ? nombre(total[1]) : parLitre ? nombre(parLitre[1]) * quantite : NaN;
  if (!Number.isFinite(brut)) return null;
  const moins = remise ? nombre(remise[1] ?? remise[2]) : 0;
  return Math.max(0, Math.round((brut - (Number.isFinite(moins) && moins < brut ? moins : 0)) * 100));
}

export function extraireLangageNaturel(texte: string, aujourdhui: string, sansCompteur = false): FaitExtrait[] {
  // Dictée vocale : « 6 millimètres », « 38000 kilomètres » s'écrivent comme on les tape.
  const t = normaliser(texte).replace(/\bmillim[eè]tres?\b/gi, 'mm').replace(/\bkilom[eè]tres?\b/gi, 'km').replace(/\barr\b\.?/g, 'arriere');
  const date = dateDe(t, aujourdhui);
  const preuve = { page: 1, extrait: texte.trim(), debut: 0, fin: texte.length };
  const base = { dateEffet: date, nature: 'declaration_utilisateur' as const, preuve };
  const faits: FaitExtrait[] = [];

  // « 120e », « 80 e » (écrit au téléphone) : des euros, quand ce n'est ni un rang (« 2e ») ni un kilométrage.
  const montantBrut = t.match(/(\d+(?:[ ]\d{3})*(?:[.,]\d{1,2})?)\s*(?:€|eur\b|euros?\b)/) ?? t.match(/(?<![\d.,])(\d{2,4}(?:[.,]\d{1,2})?) ?e\b(?! ?(?:main|fois|etage|rang|place|annee))/);
  const centimes = montantBrut ? Math.round(nombre(montantBrut[1]) * 100) : null;
  const litres = t.match(/(\d+(?:[.,]\d+)?)\s*(?:l|litres?)\b/);
  const kwh = t.match(/(\d+(?:[.,]\d+)?)\s*kwh\b/);
  // Un nombre trop long n'est pas mordu par le milieu ; « 12 km » seul est le compteur d'une voiture neuve.
  const km = t.match(/(?<![\d.,])(\d{1,3}(?:[ .]\d{3})+|\d{3,7})\s*km\b(?!\s*\/\s*h)/) ?? t.match(/^(\d{1,2})\s*km$/)
    // « pneus AV 3.5mm AR 5.5mm à 190900 » : le compteur du jour de la mesure, écrit sans « km ».
    ?? (/pneu|plaquette/.test(t) ? t.match(/(?:^|\s)(?:a|à) (\d{2,3} \d{3}|\d{5,6})(?![\d.,]|\s*(?:mm|€|eur|h\b))/) : null);
  const kmVal = lireEntier(km?.[1]);

  // Pneus : mesures et montage saisonnier, avant tout le reste (« pneus avant 3 mm » n'est pas un kilométrage).
  const pneus = [...extrairePneus(t, base), ...extraireFreins(t, base)];
  faits.push(...pneus);

  if (pneus.length) {
    // Rien d'autre à lire qu'un éventuel kilométrage.
  } else if (/\bad ?blue\b/.test(t)) {
    // AdBlue (diesel récents) : un appoint, pas un plein de carburant. Il ne fausse pas la consommation ; son coût compte avec l'énergie.
    const q = litres ? nombre(litres[1]) : null;
    faits.push({ ...base, predicat: 'operation.realisee', confiance: 0.9, valeur: { type: 'operation', libelle: `Appoint d’AdBlue${q ? ` (${q.toLocaleString('fr-FR')} L)` : ''}` } });
    if (centimes !== null) faits.push({ ...base, predicat: 'cout.depense', confiance: 0.9, valeur: { type: 'montant', centimes, devise: 'EUR', categorie: 'energie' } });
  } else if (kwh || (litres && /plein|appoint|carburant|station|essence|gazole|gasoil|diesel|sp9|e10|e85|gpl/.test(t))) {
    const electrique = !!kwh;
    const quantite = nombre((kwh ?? litres)![1]);
    const vecteur = electrique ? 'electricite' : (VECTEURS.find(([m]) => m.test(t))?.[1] ?? 'carburant');
    const complet = electrique ? /100\s*%|pleine|complete/.test(t) : !/appoint|partiel/.test(t);
    const lieu = /maison|domicile|wallbox/.test(t) ? 'domicile' : /travail|bureau/.test(t) ? 'travail' : electrique ? 'public' : 'station';
    faits.push({
      ...base, predicat: 'energie.plein', confiance: 0.9,
      valeur: { type: 'plein', vecteur, quantite, unite: electrique ? 'kWh' : 'L', centimes: prixDuPlein(t, quantite), complet, lieu },
    });
  } else if (centimes !== null && !/\b(?:devis|refuse\w*|propose\w*|voulai\w*|veut|voudrai\w*|demande\w*)\b/.test(t)) {
    const categorie = CATEGORIES.find(([m]) => m.test(t))?.[1] ?? 'autre';
    faits.push({ ...base, predicat: 'cout.depense', confiance: 0.9, valeur: { type: 'montant', centimes, devise: 'EUR', categorie } });
  }

  // Dans une phrase d’entretien (« vidange faite l’an dernier à 80 000 km »), le kilométrage est celui de l’entretien, pas le relevé du jour.
  // « j'ai fait 500 km ce week-end », « aller retour Lyon 900 km » : une distance parcourue, pas ce qu'affiche le compteur.
  const distance = kmVal !== null && kmVal < 10_000 && /\b(?:fait|parcouru|roule|trajet|retour|aller)\b\D{0,24}\d[\d .]*\s*km\b/.test(t) && !/plein|compteur|kilometrage|odometre/.test(t);
  // « à revoir dans 5000 km », « encore 8 000 km » : un délai, pas ce qu'affiche le compteur.
  const delai = kmVal !== null && new RegExp(`\\b(?:dans|encore|d ici|tous les|toutes les)\\s+(?:les\\s+)?${km![1]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t);
  if (km && kmVal !== null && !sansCompteur && !distance && !delai) {
    faits.push({ ...base, predicat: 'odometre.releve', confiance: 0.9, valeur: { type: 'nombre', nombre: kmVal, unite: 'km' } });
  }

  // « compteur 62 100 km, bruit au freinage » : le relevé est pris, et la remarque qui l'accompagne reste une note, au lieu d'être perdue.
  const seulReleve = faits.length === 1 && faits[0]!.predicat === 'odometre.releve';
  const resteDit = seulReleve && remarqueAvecLeReleve(t);
  if (!faits.length || resteDit) {
    // Un symptôme reste une observation : aucune cause n'est déduite.
    faits.push({ ...base, predicat: 'observation.symptome', confiance: 1, valeur: { type: 'texte', texte: texte.trim() } });
  }
  return faits;
}

const POSITIONS: [RegExp, PositionPneu][] = [
  [/\b(avg|av g|avant gauche)\b/, 'avant_gauche'],
  [/\b(avd|av d|avant droit)\b/, 'avant_droit'],
  [/\b(arg|ar g|arriere gauche)\b/, 'arriere_gauche'],
  [/\b(ard|ar d|arriere droit)\b/, 'arriere_droit'],
  [/\b(avant|av|de devant)\b/, 'avant'],
  [/\b(arriere|ar|de derriere)\b/, 'arriere'],
];

/** « pneus avant 3 mm », « pression avant 2,4 arrière 2,2 bar », « montage pneus hiver ». */
function extrairePneus(texte: string, base: Omit<FaitExtrait, 'predicat' | 'valeur' | 'confiance'>): FaitExtrait[] {
  if (!/pneu|sculpture|profondeur|pression|gonfl/.test(texte)) return [];
  // Dates et kilométrages ne sont pas des mesures de pneu : on les efface avant de lire les nombres.
  // « le 2/11 », « achetés en 2023 » non plus : sans quoi « 2/11 » donnerait 2 mm.
  const t = texte.replace(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|(?:\d{1,3}(?:[ .]\d{3})+|\d{3,7})\s*km\b|\b\d{1,2}\/\d{1,2}\b|\b(?:19|20)\d{2}\b|\b(?:\d{1,2}|1er) (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b/g, (m) => ' '.repeat(m.length));
  const faits: FaitExtrait[] = [];
  // Le jeu démonté (rangé jusqu'à la saison suivante) n'est pas celui qui roule : ni sa saison ni sa mesure ne comptent.
  const sansDemonte = t.replace(/[^,.;]*\bdemont\w*[^,.;]*/g, ' ');
  const saisonDe = (x: string) => (/hiver|neige/.test(x) ? 'hiver' : /4 saisons|quatre saisons|toutes saisons/.test(x) ? 'toutes_saisons' : /\bete\b/.test(x) ? 'ete' : null);
  // « Remonté les pneus été aujourd'hui. Garage : été avant 4, arrière 5. Hiver 5,5 partout. » : la saison montée est celle de la phrase
  // qui dit le montage, pas la première nommée dans la note (l'hiver, ici, est le jeu rangé).
  const phraseMontage = sansDemonte.split(/[.;\n]/).find((x) => saisonDe(x) && /mont|pose|chang|passe|install|remis/.test(x)) ?? null;
  const saisonMontage = phraseMontage ? saisonDe(phraseMontage.replace(/\bavant l\W?\s?(hiver|ete)\b/g, '')) ?? saisonDe(phraseMontage) : null;
  // « pneus hiver démontés » seul : ce sont les pneus été qui roulent désormais.
  const demonteSeul = !saisonMontage && !saisonDe(sansDemonte) ? /\bpneus? (?:d |de |)(hiver|neige|ete)\b[^,.;]*\bdemont\w*|\bdemont\w* (?:les |des |mes )?pneus? (?:d |de |)(hiver|neige|ete)\b/.exec(t) : null;
  const saison = saisonMontage ?? saisonDe(sansDemonte) ?? (demonteSeul ? ((demonteSeul[1] ?? demonteSeul[2]) === 'ete' ? 'hiver' : 'ete') : null);
  // « pneus à changer avant l'hiver », « penser à monter les pneus neige » : un projet, pas un montage fait. La phrase reste une note.
  const projet = /\b(a|à) (chang|mont|mettre|pos|install|pass)\w*|\b(prevoir|prévoir|penser|faut|faudra|faudrait|bientot|bientôt|avant l|pour l|rdv|rendez|prevue?s?|prévue?s?|dois|doit|vais|va)\b|\?/.test(t);
  if (saison && !projet && /mont|pose|chang|passe|install/.test(t)) {
    const position = POSITIONS.find(([m]) => m.test((phraseMontage ?? t).replace(/\bavant l\W?\s?(hiver|ete|été)\b/g, '')))?.[1] ?? 'tous';
    faits.push({ ...base, predicat: 'pneu.montage', confiance: 0.9, valeur: { type: 'pneu', mesure: 'montage', position, valeur: null, unite: null, saison } });
  }
  // Chaque valeur est rattachée à la position citée entre elle et la valeur précédente.
  const pression = /pression|gonfl|\bbars?\b/.test(t);
  // « pneus av 2,9 ar 4,1 mesurés ce matin », « pneus arrière 3,2 avant 7,8 » : sans « mm », une mesure à virgule après l'essieu (hors pression) est une profondeur.
  const profondeur = /mm\b|sculpture|profondeur|usure/.test(t) || (!pression && (/\bmesur/.test(t) || /\b(?:avant|arriere|av|ar)\s*:?\s*(?:a\s+)?(?:\d[.,]\d|[3-9](?![.,]?\d))\b/.test(t)));
  if (pression || profondeur) {
    let derniere: PositionPneu = 'tous';
    let fin = 0;
    // « pneus arrière à 3 mm et les plaquettes avant à 4 » : une fois les plaquettes (ou les freins) nommées, les nombres suivants ne sont plus des pneus.
    let surPneus = true;
    // Montage d'une saison dit dans la note : les mesures de l'autre jeu (« hiver 5,5 partout », rangé) ne sont pas celles des pneus qui roulent.
    let saisonMesure: string | null = null;
    // « 7 mm AV, 4 mm AR », « 2,3 bar AV, 2,5 bar AR » : l'essieu est dit après chaque valeur. Il est lu après elle, pas avant
    // (sinon « AV » de la première valeur irait à la seconde, et l'avant et l'arrière seraient inversés).
    const POS_MOT = '(?:avant|arriere|av|ar)(?: (?:gauche|droit|g|d))?';
    const essieuApres = new RegExp(`\\d(?:[.,]\\d+)?\\s*(?:mm|bars?|b)\\s*(?:a l\\W?\\s?|a |l\\W?)?${POS_MOT}\\b`).test(t) && !new RegExp(`\\b${POS_MOT}\\s*:?\\s*(?:a\\s+)?\\d`).test(t);
    for (const m of t.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*(mm|bars?|b)?\b/g)) {
      const segment = t.slice(fin, m.index);
      fin = m.index! + m[0].length;
      const sm = /[.;\n]/.test(segment) ? saisonDe(segment.split(/[.;\n]/).at(-1)!) : saisonDe(segment);
      if (sm) saisonMesure = sm; else if (/[.;\n]/.test(segment)) saisonMesure = null;
      if (saisonMontage && saisonMesure && saisonMesure !== saisonMontage && saisonMontage !== 'toutes_saisons') continue;
      const autre = segment.search(/plaquette|disque|frein/);
      const pneu = Math.max(segment.lastIndexOf('pneu'), segment.lastIndexOf('sculpture'), segment.lastIndexOf('profondeur'));
      if (autre >= 0 || pneu >= 0) surPneus = pneu > Math.max(...[...segment.matchAll(/plaquette|disque|frein/g)].map((x) => x.index!), -1);
      if (!surPneus) continue;
      // « les pneus été démontés étaient à 3,5 mm » : la mesure du jeu rangé.
      if (/\bdemont\w*|\brange\w*|\bstocke\w*/.test(segment.slice(Math.max(0, pneu)))) continue;
      // « 4,5 mm sur les pneus été qu'on vient de démonter » : le jeu est dit après la valeur.
      const apres = t.slice(fin).split(/[.;\n]|\d/)[0] ?? '';
      if (/\bdemont\w*|\brange\w*|\bstocke\w*/.test(apres)) continue;
      const saisonApres = /^\s*(?:sur |pour )?(?:les |des |mes )?pneus? (?:d |de |)(hiver|neige|ete)\b/.exec(apres);
      if (saisonMontage && saisonApres && saisonDe(saisonApres[1]!) !== saisonMontage && saisonMontage !== 'toutes_saisons') continue;
      if (essieuApres) {
        const suite = t.slice(fin).split(/[,;/]|\d/)[0] ?? '';
        derniere = POSITIONS.find(([r]) => r.test(suite))?.[1] ?? 'tous';
      } else derniere = POSITIONS.find(([r]) => r.test(segment))?.[1] ?? derniere;
      const unite = m[2]?.startsWith('b') ? 'bar' : m[2] === 'mm' ? 'mm' : pression && !profondeur ? 'bar' : profondeur && !pression ? 'mm' : null;
      const v = Number(m[1]!.replace(',', '.'));
      if (!unite || !Number.isFinite(v)) continue;
      // Garde-fous de plausibilité : au-delà, la saisie est ignorée plutôt que mal interprétée.
      // Un pneu neuf a 8 à 9 mm de rainures, 10 au plus pour un pneu neige : au-delà, c'est une faute de frappe.
      if ((unite === 'mm' && (v < 0 || v > 10)) || (unite === 'bar' && (v < 0.8 || v > 5))) continue;
      faits.push({ ...base, predicat: 'pneu.mesure', confiance: 0.9, valeur: { type: 'pneu', mesure: unite === 'mm' ? 'profondeur' : 'pression', position: derniere, valeur: v, unite } });
    }
  }
  // « il reste 3 mm sur les pneus arrière » : une seule mesure, et l'endroit est dit après le nombre.
  const mesures = faits.filter((f) => f.predicat === 'pneu.mesure');
  if (mesures.length === 1 && mesures[0]!.valeur.type === 'pneu' && mesures[0]!.valeur.position === 'tous') {
    mesures[0]!.valeur.position = POSITIONS.find(([r]) => r.test(t))?.[1] ?? 'tous';
  }
  return faits;
}

/** « plaquettes avant 4 mm », « disques avant 24,5 mm mini 22 mm », « liquide de frein 2 % d'eau ». */
function extraireFreins(texte: string, base: Omit<FaitExtrait, 'predicat' | 'valeur' | 'confiance'>): FaitExtrait[] {
  if (!/plaquette|disque|liquide de frein/.test(texte)) return [];
  const t = texte.replace(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|(?:\d{1,3}(?:[ .]\d{3})+|\d{3,7})\s*km\b/g, (m) => ' '.repeat(m.length));
  const faits: FaitExtrait[] = [];
  const essieu = (s: string) => (/\b(arriere|ar|de derriere)\b/.test(s) ? 'arriere' : /\b(avant|av|de devant)\b/.test(s) ? 'avant' : null);
  const liquide = t.match(/liquide de frein[^\d]{0,30}(\d+(?:[.,]\d+)?)\s*%/);
  if (liquide) {
    const v = Number(liquide[1]!.replace(',', '.'));
    if (v >= 0 && v <= 10) faits.push({ ...base, predicat: 'frein.mesure', confiance: 0.9, valeur: { type: 'frein', element: 'liquide', essieu: 'tous', valeur: v, unite: '%' } });
  }
  // Chaque épaisseur est rattachée à l'élément et à l'essieu cités depuis la valeur précédente ;
  // « mini 22 mm » complète la mesure de disque qui précède.
  let element: 'plaquettes' | 'disques' | null = null;
  let ou: 'avant' | 'arriere' | 'tous' = 'tous';
  let fin = 0;
  const valeurs = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*mm\b/g)];
  // « reste 4 mm de plaquettes à l'arrière » : une seule mesure, l'élément et l'essieu sont dits après le nombre.
  // Seulement si rien d'autre n'est mesuré dans la phrase : « pneus à 6 mm… et les plaquettes j'en sais rien » ne donne pas 6 mm aux plaquettes.
  if (valeurs.length === 1 && !/liquide/.test(t) && !/pneu|sculpture/.test(t)) {
    const cites = new Set((t.match(/plaquettes?|disques?/g) ?? []).map((x) => (x.startsWith('plaquette') ? 'plaquettes' : 'disques')));
    if (cites.size === 1) { element = [...cites][0] as 'plaquettes' | 'disques'; ou = essieu(t) ?? 'tous'; }
  }
  // « 3 mm AV, 6 mm AR » : l'essieu dit après chaque valeur (comme pour les pneus).
  const essieuApres = /\d(?:[.,]\d+)?\s*mm\s*(?:a l\W?\s?|a |l\W?)?(?:avant|arriere|av|ar)\b/.test(t) && !/\b(?:avant|arriere|av|ar)\s*:?\s*(?:a\s+)?\d/.test(t);
  for (const m of valeurs) {
    const segment = t.slice(fin, m.index);
    fin = m.index! + m[0].length;
    const v = Number(m[1]!.replace(',', '.'));
    const precedent = faits.at(-1);
    if (essieuApres) {
      const suite = t.slice(fin).split(/[,;/]|\d/)[0] ?? '';
      const cite0 = segment.match(/plaquettes?|disques?/g)?.at(-1);
      if (cite0) element = cite0.startsWith('plaquette') ? 'plaquettes' : 'disques';
      if (/pneu|sculpture/.test(segment) && (!cite0 || segment.lastIndexOf('pneu') > segment.lastIndexOf(cite0))) { element = null; continue; }
      if (!element) continue;
      const plausible0 = element === 'plaquettes' ? v >= 0 && v <= 20 : v >= 5 && v <= 40;
      if (plausible0) faits.push({ ...base, predicat: 'frein.mesure', confiance: 0.9, valeur: { type: 'frein', element, essieu: essieu(suite) ?? 'tous', valeur: v, unite: 'mm' } });
      continue;
    }
    if (/\bmin(i|imum)?\b/.test(segment) && precedent?.valeur.type === 'frein' && precedent.valeur.element === 'disques') {
      precedent.valeur.minimum = v;
      continue;
    }
    const cite = segment.match(/plaquettes?|disques?/g)?.at(-1);
    // Les pneus nommés après les plaquettes : la valeur est la leur, pas celle des freins.
    if (/pneu|sculpture/.test(segment) && (!cite || segment.lastIndexOf('pneu') > segment.lastIndexOf(cite))) { element = null; continue; }
    if (cite) {
      element = cite.startsWith('plaquette') ? 'plaquettes' : 'disques';
      if (valeurs.length > 1) ou = 'tous';
    }
    ou = essieu(segment) ?? ou;
    if (!element || /liquide/.test(segment)) continue;
    const plausible = element === 'plaquettes' ? v >= 0 && v <= 20 : v >= 5 && v <= 40;
    if (!plausible) continue;
    faits.push({ ...base, predicat: 'frein.mesure', confiance: 0.9, valeur: { type: 'frein', element, essieu: ou, valeur: v, unite: 'mm' } });
  }
  return faits;
}

/**
 * Journal de pleins en CSV (export d'une application de suivi ou tableur).
 * Colonnes reconnues : date ; km ; litres|kwh ; montant ; complet ; carburant.
 */
/**
 * Mesures d'usure qu'un garage écrit sur sa facture (« pneus arrière à 3 mm », « plaquettes AV : 4 mm ») : profondeur
 * des pneus et épaisseur des plaquettes seulement, les deux qui décident d'un remplacement.
 */
export function mesuresConstatees(ligne: string, base: Omit<FaitExtrait, 'predicat' | 'valeur' | 'confiance'>): FaitExtrait[] {
  const t = normaliser(ligne);
  return [...extrairePneus(t, base), ...extraireFreins(t, base)]
    .filter((f) => (f.valeur.type === 'pneu' && f.valeur.mesure === 'profondeur') || (f.valeur.type === 'frein' && f.valeur.element === 'plaquettes'))
    .map((f) => ({ ...f, confiance: 0.85 }));
}

export function extraireCsvEnergie(texte: string): FaitExtrait[] {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim());
  const entete = lignes[0];
  if (!entete) return [];
  const sep = entete.includes(';') ? ';' : ',';
  const cols = entete.split(sep).map((c) => normaliser(c.trim().replace(/"/g, '')));
  const idx = (...noms: string[]) => cols.findIndex((c) => noms.some((n) => c.includes(n)));
  const iDate = idx('date'), iKm = idx('km', 'kilom', 'compteur'), iL = idx('litre', 'volume', 'quantite'), iKwh = idx('kwh');
  const iMontant = idx('montant', 'prix total', 'total', 'cout'), iComplet = idx('complet', 'plein'), iVect = idx('carburant', 'energie');
  const faits: FaitExtrait[] = [];
  let position = entete.length + 1;
  for (const ligne of lignes.slice(1)) {
    const debut = texte.indexOf(ligne, position - 1);
    position = debut + ligne.length + 1;
    const c = ligne.split(sep).map((x) => x.trim().replace(/"/g, ''));
    const date = lireDate(c[iDate]) ?? (/^\d{4}-\d{2}-\d{2}$/.test(c[iDate] ?? '') ? c[iDate]! : null);
    if (!date) continue;
    const preuve = { page: 1, extrait: ligne, debut, fin: debut + ligne.length };
    const quantite = nombre(c[iKwh >= 0 ? iKwh : iL]);
    if (Number.isFinite(quantite) && quantite > 0) {
      const montant = nombre(c[iMontant]);
      faits.push({
        predicat: 'energie.plein', dateEffet: date, nature: 'releve', confiance: 0.9, preuve,
        valeur: {
          type: 'plein', vecteur: iKwh >= 0 ? 'electricite' : (normaliser(c[iVect] ?? '') || 'carburant'), quantite,
          unite: iKwh >= 0 ? 'kWh' : 'L', centimes: Number.isFinite(montant) ? Math.round(montant * 100) : null,
          complet: iComplet < 0 ? true : /^(1|oui|o|vrai|true|x|yes)$/i.test(c[iComplet] ?? ''),
        },
      });
    }
    const k = lireEntier(c[iKm]);
    if (k !== null) faits.push({ predicat: 'odometre.releve', dateEffet: date, nature: 'releve', confiance: 0.9, preuve, valeur: { type: 'nombre', nombre: k, unite: 'km' } });
  }
  return faits;
}
