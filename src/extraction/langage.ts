import type { CategorieCout, PositionPneu } from '../core/types.js';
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
  [/entretien|vidange|garage|reparation|pneu|revision/, 'entretien'],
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
  const d = new Date(`${aujourdhui}T12:00:00Z`);
  if (/avant[- ]hier/.test(t)) d.setUTCDate(d.getUTCDate() - 2);
  else if (/\bhier\b/.test(t)) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function extraireLangageNaturel(texte: string, aujourdhui: string): FaitExtrait[] {
  const t = normaliser(texte);
  const date = dateDe(t, aujourdhui);
  const preuve = { page: 1, extrait: texte.trim(), debut: 0, fin: texte.length };
  const base = { dateEffet: date, nature: 'declaration_utilisateur' as const, preuve };
  const faits: FaitExtrait[] = [];

  const montantBrut = t.match(/(\d+(?:[ ]\d{3})*(?:[.,]\d{1,2})?)\s*(?:€|eur\b|euros?\b)/);
  const centimes = montantBrut ? Math.round(nombre(montantBrut[1]) * 100) : null;
  const litres = t.match(/(\d+(?:[.,]\d+)?)\s*(?:l|litres?)\b/);
  const kwh = t.match(/(\d+(?:[.,]\d+)?)\s*kwh\b/);
  const km = t.match(/(\d{1,3}(?:[ .]\d{3})+|\d{3,7})\s*km\b(?!\s*\/\s*h)/);
  const kmVal = lireEntier(km?.[1]);

  // Pneus : mesures et montage saisonnier, avant tout le reste (« pneus avant 3 mm » n'est pas un kilométrage).
  const pneus = extrairePneus(t, base);
  faits.push(...pneus);

  if (pneus.length) {
    // Rien d'autre à lire qu'un éventuel kilométrage.
  } else if (kwh || (litres && /plein|appoint|carburant|station|essence|gazole|diesel|sp9|e10|e85|gpl/.test(t))) {
    const electrique = !!kwh;
    const quantite = nombre((kwh ?? litres)![1]);
    const vecteur = electrique ? 'electricite' : (VECTEURS.find(([m]) => m.test(t))?.[1] ?? 'carburant');
    const complet = electrique ? /100\s*%|pleine|complete/.test(t) : !/appoint|partiel/.test(t);
    const lieu = /maison|domicile|wallbox/.test(t) ? 'domicile' : /travail|bureau/.test(t) ? 'travail' : electrique ? 'public' : 'station';
    faits.push({
      ...base, predicat: 'energie.plein', confiance: 0.9,
      valeur: { type: 'plein', vecteur, quantite, unite: electrique ? 'kWh' : 'L', centimes, complet, lieu },
    });
  } else if (centimes !== null) {
    const categorie = CATEGORIES.find(([m]) => m.test(t))?.[1] ?? 'autre';
    faits.push({ ...base, predicat: 'cout.depense', confiance: 0.9, valeur: { type: 'montant', centimes, devise: 'EUR', categorie } });
  }

  if (km && kmVal !== null) {
    faits.push({ ...base, predicat: 'odometre.releve', confiance: 0.9, valeur: { type: 'nombre', nombre: kmVal, unite: 'km' } });
  }

  if (!faits.length) {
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
  [/\b(avant|av)\b/, 'avant'],
  [/\b(arriere|ar)\b/, 'arriere'],
];

/** « pneus avant 3 mm », « pression avant 2,4 arrière 2,2 bar », « montage pneus hiver ». */
function extrairePneus(texte: string, base: Omit<FaitExtrait, 'predicat' | 'valeur' | 'confiance'>): FaitExtrait[] {
  if (!/pneu|sculpture|profondeur|pression|gonfl/.test(texte)) return [];
  // Dates et kilométrages ne sont pas des mesures de pneu : on les efface avant de lire les nombres.
  const t = texte.replace(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|(?:\d{1,3}(?:[ .]\d{3})+|\d{3,7})\s*km\b/g, (m) => ' '.repeat(m.length));
  const faits: FaitExtrait[] = [];
  const saison = /hiver|neige/.test(t) ? 'hiver' : /4 saisons|quatre saisons|toutes saisons/.test(t) ? 'toutes_saisons' : /\bete\b/.test(t) ? 'ete' : null;
  if (saison && /mont|pose|chang|passe|install/.test(t)) {
    const position = POSITIONS.find(([m]) => m.test(t))?.[1] ?? 'tous';
    faits.push({ ...base, predicat: 'pneu.montage', confiance: 0.9, valeur: { type: 'pneu', mesure: 'montage', position, valeur: null, unite: null, saison } });
  }
  // Chaque valeur est rattachée à la position citée entre elle et la valeur précédente.
  const pression = /pression|gonfl|\bbars?\b/.test(t);
  const profondeur = /mm\b|sculpture|profondeur|usure/.test(t);
  if (pression || profondeur) {
    let derniere: PositionPneu = 'tous';
    let fin = 0;
    for (const m of t.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*(mm|bars?|b)?\b/g)) {
      const segment = t.slice(fin, m.index);
      fin = m.index! + m[0].length;
      derniere = POSITIONS.find(([r]) => r.test(segment))?.[1] ?? derniere;
      const unite = m[2]?.startsWith('b') ? 'bar' : m[2] === 'mm' ? 'mm' : pression && !profondeur ? 'bar' : profondeur && !pression ? 'mm' : null;
      const v = Number(m[1]!.replace(',', '.'));
      if (!unite || !Number.isFinite(v)) continue;
      // Garde-fous de plausibilité : au-delà, la saisie est ignorée plutôt que mal interprétée.
      if ((unite === 'mm' && (v < 0 || v > 12)) || (unite === 'bar' && (v < 0.8 || v > 5))) continue;
      faits.push({ ...base, predicat: 'pneu.mesure', confiance: 0.9, valeur: { type: 'pneu', mesure: unite === 'mm' ? 'profondeur' : 'pression', position: derniere, valeur: v, unite } });
    }
  }
  return faits;
}

/**
 * Journal de pleins en CSV (export d'une application de suivi ou tableur).
 * Colonnes reconnues : date ; km ; litres|kwh ; montant ; complet ; carburant.
 */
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
