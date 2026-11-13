import type { TypeDocument } from '../core/types.js';
import { extraireCsvEnergie, extraireLangageNaturel } from './langage.js';
import { detecterVehicule } from './reperage.js';
import {
  chercher,
  chercherTout,
  lireDate,
  lireEntier,
  lireMontant,
  normaliserPlaque,
  preuveDe,
  vinValide,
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
  // la valeur s'arrête au code suivant.
  new RegExp(`(?:^|\\n|[ \\t])${code.replace('.', '\\.')}[.:,]?[ \\t]+([^\\n]+?)(?=[ \\t]+(?:[A-Z]\\.\\d|[A-Z][.:])[ \\t]|[ \\t]*(?:\\n|$))`);

/** Toutes les dates du document, dans l'ordre. */
function toutesDates(pages: string[]): { date: string; t: Trouvaille }[] {
  return chercherTout(pages, /(?<!\d)(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})(?!\d)/).flatMap((t) => {
    const date = lireDate(t.groupes[0]);
    return date ? [{ date, t }] : [];
  });
}

/** Plaque et VIN de n'importe quel document : repérage tolérant aux erreurs de lecture optique (voir reperage.ts). */
function identifiants(pages: string[], dateDoc: string | null): FaitExtrait[] {
  return detecterVehicule(pages, dateDoc);
}

function kilometrage(pages: string[], dateDoc: string | null): FaitExtrait[] {
  const t = chercher(pages, /(?:kilom[ée]trage(?:\s+relev[ée])?|km\s+compteur|compteur)\s*[:.]?\s*(\d{1,3}(?:[  .]\d{3})+|\d{1,7})\s*(?:km)?/i);
  const km = lireEntier(t?.groupes[0]);
  if (!t || km === null || km > 2_000_000) return [];
  return [fait('odometre.releve', { type: 'nombre', nombre: km, unite: 'km' }, t, 0.92, dateDoc)];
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

function extraireCarteGrise(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  let b = chercher(pages, champ('B'));
  let dateB = lireDate(b?.groupes[0]);
  if (!dateB) {
    // Code « B. » mal lu : la première immatriculation est la plus ancienne date de la carte grise.
    const plusAncienne = toutesDates(pages).sort((x, y) => x.date.localeCompare(y.date))[0];
    if (plusAncienne) { b = plusAncienne.t; dateB = plusAncienne.date; }
  }
  const i = chercher(pages, champ('I'));
  const dateDoc = lireDate(i?.groupes[0]) ?? dateB;
  const a = chercher(pages, champ('A'));
  // Plaque SIV (AB-123-CD) ou ancienne plaque FNI (3456 RS 29), toujours dans le champ A.
  const plaque = a?.groupes[0] ? normaliserPlaque(a.groupes[0]) ?? plaqueFni(a.groupes[0]) : null;
  if (a && plaque) faits.push(fait('vehicule.plaque', { type: 'texte', texte: plaque }, a, 0.98, dateDoc));
  const e = chercher(pages, champ('E'));
  const vin = e?.groupes[0]?.trim().toUpperCase();
  if (e && vin && vinValide(vin)) faits.push(fait('vehicule.vin', { type: 'texte', texte: vin }, e, 0.98, dateDoc));
  // Champs A et E mal lus sur une photo (« Es VF1… », « A, GH-482-KT ») : repérage tolérant en secours.
  for (const f of detecterVehicule(pages, dateDoc)) if (!faits.some((x) => x.predicat === f.predicat)) faits.push(f);
  if (b && dateB) faits.push(fait('vehicule.date_premiere_immatriculation', { type: 'date', date: dateB }, b, 0.95, dateB));
  const d1 = chercher(pages, champ('D.1'));
  if (d1?.groupes[0]) faits.push(fait('vehicule.marque', { type: 'texte', texte: d1.groupes[0].trim() }, d1, 0.9, dateDoc));
  const d3 = chercher(pages, champ('D.3'));
  if (d3?.groupes[0]) faits.push(fait('vehicule.modele', { type: 'texte', texte: d3.groupes[0].trim() }, d3, 0.9, dateDoc));
  const p3 = chercher(pages, champ('P.3'));
  if (p3?.groupes[0]) faits.push(fait('vehicule.energie', { type: 'texte', texte: p3.groupes[0].trim() }, p3, 0.9, dateDoc));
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
  if (c1?.groupes[0]) faits.push(fait('titulaire.nom', { type: 'texte', texte: c1.groupes[0].trim() }, c1, 0.9, dateDoc));
  return faits;
}

const MOTS_OPERATIONS =
  /vidange|filtre|plaquette|disque|pneu|courroie|distribution|batterie|amortisseur|essuie|liquide de frein|g[ée]om[ée]trie|parall[ée]lisme|embrayage|bougie|climatisation|r[ée]vision|rotule|silentbloc|[ée]chappement/i;

function lignesOperations(pages: string[], predicat: 'operation.realisee' | 'recommandation.atelier', dateDoc: string | null): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  for (const t of chercherTout(pages, /(?:^|\n)([^\n]+)/)) {
    const ligne = (t.groupes[0] ?? '').trim();
    if (!MOTS_OPERATIONS.test(ligne)) continue;
    if (/^(garage|atelier|centre auto|carrosserie)\b/i.test(ligne)) continue;
    if (/^(recommandation|[àa] pr[ée]voir|conseil)/i.test(ligne) && predicat === 'operation.realisee') continue;
    const libelle = ligne.replace(/\s+\d[\d\s .]*,\d{2}\s*(€|eur)?.*$/i, '').trim();
    if (libelle.length < 4) continue;
    faits.push(fait(predicat, { type: 'operation', libelle }, t, 0.75, dateDoc));
  }
  return faits;
}

function extraireFactureOuDevis(pages: string[], estDevis: boolean): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const d = chercher(pages, /\b(?:date\b[^\n\d]{0,28}?|du\s*)(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i) ?? toutesDates(pages)[0]?.t ?? null;
  const dateDoc = lireDate(d?.groupes[0]);
  if (d && dateDoc) faits.push(fait('document.date', { type: 'date', date: dateDoc }, d, 0.9, dateDoc));
  faits.push(...identifiants(pages, dateDoc));
  faits.push(...kilometrage(pages, dateDoc));
  const atelier = chercher(pages, /(?:^|\n)[ \t]*((?:garage|atelier|centre auto|carrosserie)\b[^\n]{0,60})/i);
  if (atelier?.groupes[0]) faits.push(fait('atelier.nom', { type: 'texte', texte: atelier.groupes[0].trim() }, atelier, 0.8, dateDoc));
  const MONTANT = '(\\d{1,3}(?:[\\s  .]\\d{3})*(?:,\\d{2})|\\d+(?:[.,]\\d{2}))';
  const total = chercher(pages, new RegExp(`(?:total\\s+(?:ttc|net(?:\\s+[àa]\\s+payer)?|[àa]\\s+payer|g[ée]n[ée]ral)|net\\s+[àa]\\s+payer|montant\\s+(?:ttc|total|[àa]\\s+payer)|[àa]\\s+payer)\\s*(?:ttc)?\\s*[:.]?\\s*${MONTANT}\\s*(?:€|eur)?`, 'i'));
  let centimes = lireMontant(total?.groupes[0]);
  // Contrôle de cohérence : total HT + TVA = TTC. Un total qui ne tombe pas juste reste « à vérifier ».
  const ht = lireMontant(chercher(pages, new RegExp(`total\\s+h\\.?t\\.?\\s*[:.]?\\s*${MONTANT}`, 'i'))?.groupes[0]);
  const tva = lireMontant(chercher(pages, new RegExp(`(?:total\\s+)?t\\.?v\\.?a\\.?[^\\n\\d]{0,12}(?:\\d{1,2}(?:[.,]\\d)?\\s*%)?[^\\n\\d]{0,6}${MONTANT}`, 'i'))?.groupes[0]);
  const coherent = ht !== null && tva !== null && centimes !== null ? Math.abs(ht + tva - centimes) <= 1 : null;
  if (total && centimes !== null) {
    faits.push(fait(estDevis ? 'cout.devis' : 'cout.facture', { type: 'montant', centimes, devise: 'EUR' }, total, coherent === false ? 0.6 : 0.93, dateDoc));
  } else if (ht !== null && tva !== null) {
    centimes = ht + tva;
    const preuve = chercher(pages, /total\s+h\.?t\.?[^\n]*/i)!;
    faits.push(fait(estDevis ? 'cout.devis' : 'cout.facture', { type: 'montant', centimes, devise: 'EUR' }, preuve, 0.7, dateDoc));
  }
  if (!estDevis) {
    const acq = chercher(pages, /\b(acquitt[ée]e|pay[ée]e le|r[ée]gl[ée]e le)\b[^\n]*/i);
    if (acq) faits.push(fait('facture.mention_acquittee', { type: 'texte', texte: acq.extrait }, acq, 0.9, dateDoc, 'declaration_tiers'));
    faits.push(...lignesOperations(pages, 'operation.realisee', dateDoc));
    for (const t of chercherTout(pages, /(?:^|\n)[ \t]*((?:recommandation|[àa] pr[ée]voir|conseil)\s*[:.-]?\s*[^\n]+)/i)) {
      faits.push(fait('recommandation.atelier', { type: 'operation', libelle: (t.groupes[0] ?? '').trim() }, t, 0.75, dateDoc, 'declaration_tiers'));
    }
  } else {
    faits.push(...lignesOperations(pages, 'recommandation.atelier', dateDoc).map((f) => ({ ...f, nature: 'declaration_tiers' as const })));
  }
  return faits;
}

type GraviteCt = 'mineure' | 'majeure' | 'critique';

function extrairePvCt(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const d = chercher(pages, /date\s+(?:du\s+)?(?:contr[ôo]le|visite)\s*[:.]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i);
  const dateCt = lireDate(d?.groupes[0]) ?? lireDate(chercher(pages, /\bdate\b[^\n\d]{0,24}?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i)?.groupes[0]);
  if (d && dateCt) faits.push(fait('ct.date', { type: 'date', date: dateCt }, d, 0.95, dateCt));
  faits.push(...identifiants(pages, dateCt));
  faits.push(...kilometrage(pages, dateCt));
  const cv = chercher(pages, /proc[eè]s[- ]verbal de contre[- ]visite|nature du contr[ôo]le\s*:\s*contre[- ]visite/i);
  if (cv) faits.push(fait('ct.nature', { type: 'texte', texte: 'contre_visite' }, cv, 0.95, dateCt));
  const centre = chercher(pages, /(?:^|\n)[ \t]*centre\s*(?:de\s+contr[ôo]le)?\s*[:.]\s*([^\n]+)/i);
  if (centre?.groupes[0]) faits.push(fait('ct.centre', { type: 'texte', texte: centre.groupes[0].trim() }, centre, 0.8, dateCt));

  const res = chercher(pages, /r[ée]sultat\s*[:.]?\s*([^\n]+)/i);
  let resultatLu: string | null = null;
  if (res?.groupes[0]) {
    const brut = res.groupes[0].toLowerCase();
    // Code du procès-verbal : A = favorable, S = défavorable (défaillance majeure, contre-visite), R = défavorable (défaillance critique).
    const code = res.groupes[0].match(/^\s*\(?([ASR])\)?(?=\s*$|\s*[-–—:(])/)?.[1];
    if (/d[ée]favorable.*critique/.test(brut) || code === 'R') resultatLu = 'defavorable_critique';
    else if (/d[ée]favorable|contre[- ]visite/.test(brut) || code === 'S') resultatLu = 'defavorable_majeure';
    else if (/favorable/.test(brut) || code === 'A') resultatLu = 'favorable';
  }

  // Défaillances : lignes « 1.2.3.a.1 Libellé » rangées sous un intertitre de gravité,
  // ou portant la gravité sur la ligne elle-même.
  pages.forEach((texte, p) => {
    let gravite = null as GraviteCt | null;
    let position = 0;
    for (const ligne of texte.split('\n')) {
      const debut = position;
      position += ligne.length + 1;
      const titre = ligne.match(/d[ée]faillances?\s+(mineure|majeure|critique)s?/i);
      if (titre?.[1]) {
        gravite = titre[1].toLowerCase() as GraviteCt;
        continue;
      }
      const m = ligne.match(/^\s*(\d+\.\d+(?:\.\d+)*(?:\.[a-z])?(?:\.\d+)?)\s+(.+?)\s*(?:\((mineure|majeure|critique)\))?\s*$/i);
      if (!m?.[1] || !m[2]) continue;
      const g = (m[3]?.toLowerCase() as GraviteCt | undefined) ?? gravite;
      if (!g) continue;
      faits.push({
        predicat: 'ct.defaut',
        valeur: { type: 'defaut_ct', code: m[1], libelle: m[2].trim(), gravite: g },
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
  if (res && resultatLu) faits.push(fait('ct.resultat', { type: 'texte', texte: resultatLu }, res, 0.95, dateCt));
  else if (graves[0]?.preuve) {
    faits.push({
      predicat: 'ct.resultat', valeur: { type: 'texte', texte: critique ? 'defavorable_critique' : 'defavorable_majeure' },
      dateEffet: dateCt, nature: 'releve', confiance: 0.6, preuve: graves[0].preuve,
    });
  }

  // La date limite de contre-visite n'est lue que sur une ligne qui parle de contre-visite :
  // le « prochain contrôle avant le … » d'un procès-verbal favorable est une date de validité, pas une contre-visite.
  const limite = chercher(pages, /(?<![^\n])(?=[^\n]*contre[- ]visite)(?=[^\n]*(?:limite|avant|plus\s+tard|jusqu))[^\n]*?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i);
  const dateLimite = lireDate(limite?.groupes[0]);
  if (limite && dateLimite) faits.push(fait('ct.date_limite_contre_visite', { type: 'date', date: dateLimite }, limite, 0.9, dateCt));
  const validite = chercher(pages, /(?<![^\n])(?![^\n]*contre[- ]visite)[^\n]*?(?:prochain\s+contr[ôo]le|date\s+limite\s+de\s+validit[ée]|valable\s+jusqu.au|validit[ée]\s+jusqu.au)[^\n\d]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i);
  const dateValidite = lireDate(validite?.groupes[0]);
  if (validite && dateValidite) faits.push(fait('ct.date_validite', { type: 'date', date: dateValidite }, validite, 0.9, dateCt));
  return faits;
}

/** Saisie en langage naturel : voir langage.ts. */
export function extraireTexteLibre(texte: string, aujourdhui: string): FaitExtrait[] {
  return extraireLangageNaturel(texte, aujourdhui);
}

/** Ticket de station ou reçu de recharge. */
function extraireTicketEnergie(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const d = chercher(pages, /(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/);
  const date = lireDate(d?.groupes[0]);
  const kwh = chercher(pages, /(\d+(?:[.,]\d+)?)\s*kwh\b/i);
  const litres = chercher(pages, /(?:volume|quantit[ée])?\s*[:.]?\s*(\d+(?:[.,]\d+)?)\s*(?:l|litres?)\b/i);
  const total = chercher(pages, /(?:total|montant|[àa] payer)\s*(?:ttc)?\s*[:.]?\s*(\d+(?:[.,]\d{2}))\s*(?:€|eur)?/i);
  const q = kwh ?? litres;
  if (!q?.groupes[0]) return faits;
  const quantite = Number(q.groupes[0].replace(',', '.'));
  const texte = pages.join('\n').toLowerCase();
  const vecteur = kwh ? 'electricite' : /gazole|diesel|b7/.test(texte) ? 'gazole' : /e85/.test(texte) ? 'e85' : /gpl/.test(texte) ? 'gpl' : /sp95|sp98|e10|sans plomb/.test(texte) ? 'essence' : 'carburant';
  faits.push({
    predicat: 'energie.plein', dateEffet: date, nature: 'releve', confiance: date ? 0.88 : 0.6, preuve: preuveDe(q),
    valeur: { type: 'plein', vecteur, quantite, unite: kwh ? 'kWh' : 'L', centimes: lireMontant(total?.groupes[0]), complet: !kwh, lieu: kwh ? 'public' : 'station' },
  });
  return faits;
}

/**
 * Attestation d'assurance (ou avis d'échéance) : assureur, numéro de contrat, période de validité.
 * La cotisation indiquée n'est pas une dépense : rien ne prouve qu'elle a été payée.
 */
function extraireAttestationAssurance(pages: string[]): FaitExtrait[] {
  const faits: FaitExtrait[] = [];
  const periode =
    chercher(pages, /(?:valable|validit[ée]|p[ée]riode)[^\n]{0,40}?du\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\s+au\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i) ??
    chercher(pages, /\bdu\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\s+au\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i);
  const debut = lireDate(periode?.groupes[0]);
  const fin = lireDate(periode?.groupes[1]);
  // Une période incohérente n'est pas retenue : mieux vaut s'abstenir que dater faux.
  if (periode && debut && fin && fin > debut) {
    faits.push(fait('assurance.debut', { type: 'date', date: debut }, periode, 0.92, debut));
    faits.push(fait('assurance.fin', { type: 'date', date: fin }, periode, 0.92, debut));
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
  const infraction = chercher(pages, new RegExp(`(?:date (?:et heure )?de l.infraction|infraction (?:constat[ée]e|commise)|constat[ée]e)[^\\n]{0,30}?(?:le\\s+|:\\s*)${DATE}`, 'i'));
  const dateInfraction = lireDate(infraction?.groupes[0]);
  const envoi = chercher(pages, new RegExp(`(?:date d.envoi(?: de l.avis)?|avis envoy[ée] le|envoy[ée] le|date d.[ée]dition)\\s*[:.]?\\s*(?:le\\s+)?${DATE}`, 'i'));
  const dateEnvoi = lireDate(envoi?.groupes[0]);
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
  const fo = montant('contravention.montant_forfaitaire', new RegExp(`(?:amende|montant)\\s+forfaitaire(?!\\s+(?:minor|major))[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
  const ma = montant('contravention.montant_majore', new RegExp(`(?:amende|montant)?\\s*(?:forfaitaire\\s+)?major[ée]e?[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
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
  const constat = lire(new RegExp(`(?:date (?:et heure )?(?:du constat|du stationnement)|constat[ée] le|stationnement (?:constat[ée] )?le)[^\\n\\d]{0,20}?${DATE}`, 'i'));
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
  const fps = somme(new RegExp(`(?:montant (?:du |de l.)?|forfait )(?:forfait )?(?:de )?(?:post[- ]?stationnement|fps|à payer|dû)(?!\\s*minor)[^\\n\\d]{0,40}?${MONTANT}`, 'i'));
  if (fps) faits.push(fait('stationnement.montant', { type: 'montant', centimes: fps.c, devise: 'EUR' }, fps.t, 0.88, dateDoc, 'declaration_tiers'));
  if (minore && (!fps || minore.c < fps.c)) faits.push(fait('stationnement.montant_minore', { type: 'montant', centimes: minore.c, devise: 'EUR' }, minore.t, 0.88, dateDoc, 'declaration_tiers'));
  faits.push(...identifiants(pages, dateDoc));
  return faits;
}

export function extraire(type: TypeDocument, pages: string[]): FaitExtrait[] {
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
    default:
      return [];
  }
}
