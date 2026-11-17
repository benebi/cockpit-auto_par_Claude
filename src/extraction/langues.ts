/**
 * Papiers de frontaliers : une facture d'atelier allemande, italienne, néerlandaise ou anglaise est remise en mots français
 * (« Rechnung » → « Facture », « Ölwechsel » → « Vidange », « Kilometerstand » → « Kilométrage ») pour être lue par les
 * mêmes règles qu'une facture française. Les positions du texte d'origine sont gardées : la preuve surligne le mot lu.
 *
 * Seuls les mots d'un atelier sont traduits ; un papier qui n'en a pas assez reste tel quel (et « non reconnu »).
 */

export type Langue = 'de' | 'it' | 'nl' | 'en';

type Table = [RegExp, string][];

// Les plus longues d'abord : « Rechnungsbetrag » avant « Rechnung ».
const DE: Table = [
  [/kostenvoranschlag|\bangebot\b/gi, 'Devis'],
  [/rechnungsbetrag|gesamtbetrag|endbetrag|bruttobetrag|gesamtsumme|zu\s+zahlen/gi, 'Total TTC'],
  [/nettobetrag|summe\s+netto|netto\s*summe|zwischensumme/gi, 'Total HT'],
  [/rechnungs-?\s?nr\.?/gi, 'Facture n°'],
  [/\brechnung\b/gi, 'Facture'],
  [/\bm\.?\s?w\.?\s?st\.?/gi, 'TVA'],
  [/kilometerstand|km-stand|\bkm\s?stand\b|laufleistung/gi, 'Kilométrage'],
  [/(?:amtl\.\s*)?kennzeichen|kontrollschild/gi, 'Immatriculation'],
  [/\bdatum\b/gi, 'Date'],
  [/[öo]e?lwechsel|motor[öo]l\s+wechseln/gi, 'Vidange'],
  [/[öo]e?lfilter/gi, 'Filtre à huile'],
  [/\binkl\.?(?=\s)|\beinschl\.?(?=\s)/gi, 'avec'],
  [/motor[öo]e?l/gi, 'huile moteur'],
  [/luftfilter/gi, 'Filtre à air'],
  [/innenraumfilter|pollenfilter/gi, "Filtre d'habitacle"],
  [/bremsbel[äa]ge?|bremskl[öo]tze/gi, 'Plaquettes de frein'],
  [/bremsscheiben?/gi, 'Disques de frein'],
  [/bremsfl[üu]ssigkeit/gi, 'Liquide de frein'],
  [/zahnriemen(?:satz)?/gi, 'Courroie de distribution'],
  [/\b(?:sommer|winter|ganzjahres)?reifen\b/gi, 'Pneus'],
  [/\bvorne\b|\bva\b/gi, 'avant'],
  [/\bhinten\b|\bha\b/gi, 'arrière'],
  [/arbeitslohn|arbeitszeit|\bmontage\b/gi, "Main d'œuvre"],
  [/inspektion|wartung/gi, 'Révision'],
  // Constaté, pas fait : « Bremsflüssigkeit geprüft, in Ordnung » n'est pas une purge.
  [/\bgepr[üu]ft\b|\bkontrolliert\b/gi, 'contrôlé'],
  [/\bin\s+ordnung\b/gi, 'correct'],
];
const IT: Table = [
  [/preventivo/gi, 'Devis'],
  [/totale\s+(?:documento|fattura|da\s+pagare)|\btotale\b/gi, 'Total TTC'],
  [/imponibile/gi, 'Total HT'],
  [/\bfattura\b/gi, 'Facture'],
  [/\bi\.?v\.?a\.?(?=\s|$)/gi, 'TVA'],
  [/chilometraggio|\bkm\s+percorsi\b/gi, 'Kilométrage'],
  [/\btarga\b/gi, 'Immatriculation'],
  [/\bdata\b/gi, 'Date'],
  [/cambio\s+olio(?:\s+motore)?/gi, 'Vidange'],
  [/filtro\s+(?:dell.)?olio/gi, 'Filtre à huile'],
  [/filtro\s+(?:dell.)?aria/gi, 'Filtre à air'],
  [/filtro\s+abitacolo|filtro\s+antipolline/gi, "Filtre d'habitacle"],
  [/pastiglie(?:\s+(?:dei\s+)?freni?)?/gi, 'Plaquettes de frein'],
  [/dischi(?:\s+(?:dei\s+)?freni?)?/gi, 'Disques de frein'],
  [/pneumatici|\bgomme\b/gi, 'Pneus'],
  [/\banteriori\b/gi, 'avant'],
  [/\bposteriori\b/gi, 'arrière'],
  [/manodopera/gi, "Main d'œuvre"],
  [/\btagliando\b/gi, 'Révision'],
  [/\bcontrollat[oaie]\b|\bverificat[oaie]\b/gi, 'contrôlé'],
];
const NL: Table = [
  [/offerte|bestek/gi, 'Devis'],
  [/totaal\s+te\s+betalen|te\s+betalen|totaal\s+incl\.?\s*btw/gi, 'Total TTC'],
  [/totaal\s+excl\.?\s*btw|subtotaal/gi, 'Total HT'],
  [/factuurnr\.?|factuurnummer/gi, 'Facture n°'],
  [/\bfactuur\b/gi, 'Facture'],
  [/\bbtw\b/gi, 'TVA'],
  [/kilometerstand/gi, 'Kilométrage'],
  [/nummerplaat|kenteken/gi, 'Immatriculation'],
  [/\bdatum\b/gi, 'Date'],
  [/olie\s+verversen|olieverversing|olie\s+vervangen/gi, 'Vidange'],
  [/oliefilter/gi, 'Filtre à huile'],
  [/luchtfilter/gi, 'Filtre à air'],
  [/interieurfilter|pollenfilter/gi, "Filtre d'habitacle"],
  [/remblokken|remblokjes/gi, 'Plaquettes de frein'],
  [/remschijven/gi, 'Disques de frein'],
  [/\bbanden\b/gi, 'Pneus'],
  [/\bvoor\b/gi, 'avant'],
  [/\bachter\b/gi, 'arrière'],
  [/werkuren|arbeidsloon/gi, "Main d'œuvre"],
  [/onderhoudsbeurt/gi, 'Révision'],
  [/\bgecontroleerd\b|\bnagekeken\b/gi, 'contrôlé'],
];
const EN: Table = [
  [/\bquotation\b|\bestimate\b|\bquote\b/gi, 'Devis'],
  [/total\s+(?:due|payable|amount)|amount\s+due|\bgrand\s+total\b/gi, 'Total TTC'],
  [/\bsub-?total\b|\bnet\s+total\b/gi, 'Total HT'],
  [/invoice\s+(?:no\.?|number|#)/gi, 'Facture n°'],
  [/\binvoice\b/gi, 'Facture'],
  [/\bvat\b/gi, 'TVA'],
  [/\bmileage\b|\bodometer\b/gi, 'Kilométrage'],
  [/\bregistration\b|\breg\.?\s+no\.?/gi, 'Immatriculation'],
  [/oil\s+(?:and\s+filter\s+)?change/gi, 'Vidange'],
  [/oil\s+filter/gi, 'Filtre à huile'],
  [/air\s+filter/gi, 'Filtre à air'],
  [/cabin\s+filter|pollen\s+filter/gi, "Filtre d'habitacle"],
  [/brake\s+pads?/gi, 'Plaquettes de frein'],
  [/brake\s+discs?/gi, 'Disques de frein'],
  [/\btyres?\b|\btires?\b/gi, 'Pneus'],
  [/\bfront\b/gi, 'avant'],
  [/\brear\b/gi, 'arrière'],
  [/\blabou?r\b/gi, "Main d'œuvre"],
  [/\bservice\b/gi, 'Révision'],
  [/\bchecked\b|\binspected\b/gi, 'contrôlé'],
];
const TABLES: Record<Langue, Table> = { de: DE, it: IT, nl: NL, en: EN };

/** Mots qui disent la langue d'un papier d'atelier ; il en faut deux, d'au moins deux sortes, pour traduire. */
const SIGNES: Record<Langue, RegExp[]> = {
  de: [/\brechnung|kostenvoranschlag|\bangebot\b/i, /\bm\.?\s?w\.?\s?st\b/i, /kilometerstand|km-stand/i, /kennzeichen|kontrollschild/i, /[öo]e?lwechsel|[öo]e?lfilter|bremsbel[äa]g|reifen|arbeitslohn/i],
  it: [/\bfattura\b|preventivo/i, /\bi\.?v\.?a\b/i, /chilometraggio/i, /\btarga\b/i, /cambio\s+olio|filtro\s+olio|pastiglie|pneumatici|manodopera|tagliando/i],
  nl: [/\bfactuur|offerte/i, /\bbtw\b/i, /kilometerstand/i, /nummerplaat|kenteken/i, /olie\s*ver|oliefilter|remblok|banden|werkuren/i],
  en: [/\binvoice\b|\bquotation\b|\bestimate\b/i, /\bvat\b/i, /\bmileage\b|\bodometer\b/i, /\bregistration\b/i, /oil\s+(?:change|filter)|brake\s+pads?|\btyres?\b|\blabou?r\b/i],
};
/** Un papier français (ou luxembourgeois, belge francophone) n'est jamais traduit. */
const FRANCAIS = /\bfacture\b|\btva\b|\bdevis\b|kilom[ée]trage|immatriculation|vidange|main[- ]d.(?:oe|œ)uvre/i;

export function langueDe(texte: string): Langue | null {
  if (FRANCAIS.test(texte)) return null;
  let meilleure: Langue | null = null, score = 1;
  for (const [langue, signes] of Object.entries(SIGNES) as [Langue, RegExp[]][]) {
    const n = signes.filter((s) => s.test(texte)).length;
    if (n > score) { meilleure = langue; score = n; }
  }
  return meilleure;
}

export interface PageTraduite {
  texte: string;
  /** Position, dans le texte d'origine, d'une position du texte traduit. */
  versOrigine: (i: number) => number;
}

export function traduire(texte: string, langue: Langue): PageTraduite {
  // Les remplacements sont posés sur le texte d'origine, sans se chevaucher ; le premier motif de la table l'emporte.
  const prises: { debut: number; fin: number; par: string }[] = [];
  for (const [motif, par] of TABLES[langue]) {
    for (const m of texte.matchAll(motif)) {
      const debut = m.index!, fin = debut + m[0].length;
      if (prises.some((p) => p.debut < fin && debut < p.fin)) continue;
      const majuscules = m[0] === m[0].toUpperCase() && /[A-ZÀ-Ý]{3}/.test(m[0]);
      prises.push({ debut, fin, par: majuscules ? par.toUpperCase() : par });
    }
  }
  prises.sort((a, b) => a.debut - b.debut);
  let sortie = '';
  // Pour chaque morceau du texte traduit : où il commence dans la sortie, et dans l'origine.
  const reperes: { sortie: number; origine: number; longueur: number; remplace: boolean }[] = [];
  let curseur = 0;
  for (const p of prises) {
    if (p.debut > curseur) { reperes.push({ sortie: sortie.length, origine: curseur, longueur: p.debut - curseur, remplace: false }); sortie += texte.slice(curseur, p.debut); }
    reperes.push({ sortie: sortie.length, origine: p.debut, longueur: p.fin - p.debut, remplace: true });
    sortie += p.par;
    curseur = p.fin;
  }
  if (curseur < texte.length) { reperes.push({ sortie: sortie.length, origine: curseur, longueur: texte.length - curseur, remplace: false }); sortie += texte.slice(curseur); }
  const versOrigine = (i: number) => {
    let r = reperes[0];
    for (const x of reperes) { if (x.sortie <= i) r = x; else break; }
    if (!r) return i;
    // Dans un mot remplacé, toute position renvoie au début du mot d'origine (ou à sa fin, au-delà).
    if (r.remplace) return i === r.sortie ? r.origine : r.origine + r.longueur;
    return r.origine + Math.min(i - r.sortie, r.longueur);
  };
  return { texte: sortie, versOrigine };
}

/** Une somme en francs suisses ou en livres n'est pas en euros. */
export const AUTRE_DEVISE = /\bCHF\b|\bSFr\.?|£|\bGBP\b|\bpounds?\b/i;
/** Des miles ne sont pas des kilomètres. */
export const EN_MILES = /\bmiles?\b|\bmls\b/i;
