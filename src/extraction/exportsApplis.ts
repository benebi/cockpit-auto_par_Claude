/**
 * Reprise de l'historique d'une autre appli : exports CSV de Drivvo, Fuelio et Simply Auto.
 * Rien n'est deviné : une ligne sans date lisible est laissée de côté, et comptée. Les colonnes sont reconnues par leur nom
 * (anglais, français, portugais), parce que chaque appli change ses en-têtes selon la langue du téléphone et la version.
 */

import type { CategorieCout } from '../core/types.js';

export type Appli = 'Drivvo' | 'Fuelio' | 'Simply Auto';

export interface PleinRepris { date: string; km: number | null; litres: number; centimes: number | null; complet: boolean; carburant: string }
export interface FraisRepris { date: string; km: number | null; libelle: string; centimes: number | null; categorie: CategorieCout }

export interface ExportAppli {
  appli: Appli;
  vehicule: { marque?: string; modele?: string; plaque?: string; vin?: string } | null;
  pleins: PleinRepris[];
  /** Passages au garage (vidange, révision, pneus…) : deviennent des entretiens. */
  entretiens: FraisRepris[];
  /** Le reste (assurance, péage, lavage…) : des dépenses. */
  depenses: FraisRepris[];
  /** Relevés de compteur sans plein ni frais (trajets, notes). */
  releves: { date: string; km: number }[];
  /** Lignes laissées de côté (date illisible, quantité nulle). */
  ignorees: number;
  /** Plusieurs voitures dans le fichier : seule celle qui a le plus de lignes est reprise. */
  autresVoitures: number;
}

const plat = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[“”"]/g, '').trim();

/** Lignes d'un CSV : guillemets, séparateur « , » ou « ; » (ou tabulation), retours à la ligne dans un champ guillemeté. */
export function lireCsv(texte: string): string[][] {
  const t = texte.replace(/^﻿/, '');
  const premieres = t.split(/\r?\n/).slice(0, 30).join('\n');
  const compte = (c: string) => premieres.split(c).length;
  const sep = [',', ';', '\t'].sort((a, b) => compte(b) - compte(a))[0]!;
  const lignes: string[][] = [];
  let ligne: string[] = [], champ = '', guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (guillemets) {
      if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') guillemets = false; else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = '';
    } else champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes.map((l) => l.map((x) => x.trim())).filter((l) => l.some((x) => x));
}

/** « 1 234,56 », « 1,234.56 », « 41.23 », « 74,50 € » → nombre ; vide ou illisible → NaN. */
export function nombreCsv(v: string | undefined): number {
  if (!v) return NaN;
  let s = v.replace(/[€$£\s  ]|eur|r\$/gi, '');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

type OrdreDate = 'jm' | 'mj';
/** Les dates d'une colonne disent leur ordre : un premier nombre au-delà de 12 est un jour (jour/mois), un second, un jour (mois/jour). */
function ordreDates(valeurs: string[]): OrdreDate {
  let jm = false, mj = false;
  for (const v of valeurs) {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(v);
    if (!m) continue;
    if (Number(m[1]) > 12) jm = true;
    if (Number(m[2]) > 12) mj = true;
  }
  return mj && !jm ? 'mj' : 'jm';
}

/** Date ISO (AAAA-MM-JJ) d'une cellule ; l'heure éventuelle est ignorée. */
export function dateCsv(v: string | undefined, ordre: OrdreDate = 'jm'): string | null {
  if (!v) return null;
  const s = v.trim();
  let a: number, m: number, j: number;
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  const autre = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(s);
  if (iso) { a = Number(iso[1]); m = Number(iso[2]); j = Number(iso[3]); }
  else if (autre) {
    a = Number(autre[3]); if (a < 100) a += 2000;
    [j, m] = ordre === 'jm' ? [Number(autre[1]), Number(autre[2])] : [Number(autre[2]), Number(autre[1])];
  } else return null;
  if (m < 1 || m > 12 || j < 1 || j > 31 || a < 1950 || a > 2100) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
}

/** Colonnes reconnues par leur nom. */
const COLONNES: Record<string, RegExp> = {
  date: /^(date|data|fecha|datum|day of fill|fill date|date du plein)\b/,
  jour: /^(day|jour|dia)$/,
  mois: /^(month|mois|mes)$/,
  an: /^(year|annee|ano)$/,
  km: /^(odo\b|odometer|odometre|odometro|odômetro|kilometrage|quilometragem|compteur|km$|mileage|milage)/,
  litres: /^(fuel \(|volume|litres?|liters?|litros?|qty|quantity|quantite|quantidade|amount of fuel)/,
  total: /^(price \(optional\)|total|total cost|totalcost|cost$|cout|prix total|montant|valor total|valor$|amount$)/,
  prixLitre: /^(volumeprice|price\/l|price per|prix au litre|prix\/l|preco|preço|price$|prix$)/,
  complet: /^(full|full tank|plein|tanque cheio|tank full|filled up)/,
  partiel: /^(partial|partial tank|partiel)/,
  carburant: /^(fuel$|fueltype|fuel type|carburant|combustivel|combustível|tipo de combustivel)/,
  libelle: /^(costtitle|title|titre|type of service|service type|services?$|type of expense|expense type|expense$|tipo|description|desc|libelle|record desc|nom|name)/,
  categorie: /^(costtypeid|category|categorie|categoria)$/,
  notes: /^(notes?|notas?|observation|comment)/,
  typeLigne: /^(record type)$/,
  vehiculeId: /^(vehicle id)$/,
  marque: /^(make|marque|marca|brand)$/,
  modele: /^(model|modele|modelo)$/,
  plaque: /^(plate|lic#|license plate|immatriculation|placa|licence)/,
  vin: /^(vin|chassis)/,
};

function indexer(entete: string[]): Record<string, number> {
  const i: Record<string, number> = {};
  entete.forEach((c, n) => {
    const p = plat(c);
    for (const [cle, re] of Object.entries(COLONNES)) if (i[cle] === undefined && re.test(p)) { i[cle] = n; break; }
  });
  return i;
}

const ENTRETIEN = /vidange|huile|oil|revision|service|entretien|manuten|maintenance|pneu|tire|tyre|frein|brake|plaquette|filtre|filter|courroie|belt|distribution|batterie|battery|bougie|spark|amortisseur|controle technique|inspection|parallelisme|geometrie|alignment|liquide|clim|essuie|wiper|garage|mecani|repar/;
function categorie(t: string): CategorieCout {
  const p = plat(t);
  if (/assuran|insurance|seguro/.test(p)) return 'assurance';
  if (/peage|toll|parking|stationnement|estacionamento|pedagio|pedágio/.test(p)) return 'peage_stationnement';
  if (/lavage|wash|lavagem/.test(p)) return 'lavage';
  if (/taxe|tax|impot|imposto|ipva|carte grise|licen[cs]/.test(p)) return 'taxes';
  if (/amende|fine|multa|ticket/.test(p)) return 'amende';
  if (/accessoir|accessor/.test(p)) return 'accessoires';
  if (ENTRETIEN.test(p)) return 'entretien';
  return 'autre';
}

const CARBURANTS: [RegExp, string][] = [[/diesel|gazole|gasoil|gasóleo|gasoleo|\bgo\b/, 'gazole'], [/e85|ethanol|etanol|alcool/, 'e85'], [/gpl|lpg|autogas/, 'gpl'], [/gnv|cng/, 'gnv'], [/adblue/, 'adblue'], [/sp ?9[58]|e10|essence|gasoline|petrol|gasolina|unleaded|super/, 'essence']];
const carburantDe = (t: string) => CARBURANTS.find(([re]) => re.test(plat(t)))?.[1] ?? 'carburant';

/** Lit un export ; null si le fichier n'est pas un export reconnu de l'une des trois applis. */
export function lireExportAppli(texte: string): ExportAppli | null {
  const lignes = lireCsv(texte);
  if (lignes.length < 2) return null;
  // Sections : une ligne « ## Log », « ##Refuelling », « #Abastecimento »… ouvre une section ; sans marqueur, tout le fichier en est une.
  const sections: { nom: string; lignes: string[][] }[] = [];
  for (const l of lignes) {
    const premiere = l[0] ?? '';
    if (/^#/.test(premiere) && l.slice(1).every((x) => !x)) sections.push({ nom: plat(premiere.replace(/^#+\s*/, '')), lignes: [] });
    else (sections.at(-1) ?? (sections.push({ nom: '', lignes: [] }), sections[0]!)).lignes.push(l);
  }
  const noms = sections.map((s) => s.nom).join('|');
  const tout = plat(lignes.slice(0, 60).map((l) => l.join(' ')).join(' '));
  const appli: Appli | null =
    /(^|\|)log(\||$)/.test(noms) && /odo \(/.test(tout) ? 'Fuelio'
    : /record type/.test(tout) && /partial tank/.test(tout) ? 'Simply Auto'
    : /refuel|abastecimento|ravitaillement|expense|despesa|depense/.test(noms) || /drivvo/.test(tout) ? 'Drivvo'
    : null;
  if (!appli) return null;

  const res: ExportAppli = { appli, vehicule: null, pleins: [], entretiens: [], depenses: [], releves: [], ignorees: 0, autresVoitures: 0 };
  // Catégories de frais de Fuelio (« 1 » = Service…) : le nom remplace le numéro.
  const categories = new Map<string, string>();
  for (const s of sections.filter((x) => /categor/.test(x.nom))) {
    const i = indexer(s.lignes[0] ?? []);
    const id = (s.lignes[0] ?? []).findIndex((c) => /typeid|^id$/i.test(c.trim()));
    for (const l of s.lignes.slice(1)) if (id >= 0 && i.libelle !== undefined) categories.set(l[id] ?? '', l[i.libelle] ?? '');
  }
  // Simply Auto : plusieurs voitures possibles, distinguées par « Vehicle ID » ; on garde celle qui a le plus de lignes.
  let garder: string | null = null;
  for (const s of sections) {
    const i = indexer(s.lignes[0] ?? []);
    if (i.vehiculeId === undefined || i.litres === undefined) continue;
    const parId = new Map<string, number>();
    for (const l of s.lignes.slice(1)) parId.set(l[i.vehiculeId] ?? '', (parId.get(l[i.vehiculeId] ?? '') ?? 0) + 1);
    const tri = [...parId.entries()].sort((a, b) => b[1] - a[1]);
    garder = tri[0]?.[0] ?? null;
    res.autresVoitures = Math.max(0, tri.length - 1);
  }

  // L'ordre jour/mois se décide sur tout le fichier : une section courte (deux frais en janvier) ne le dit pas seule.
  const ordre = ordreDates(sections.flatMap((s) => { const d = indexer(s.lignes[0] ?? []).date; return d === undefined ? [] : s.lignes.slice(1).map((l) => l[d] ?? ''); }));
  for (const s of sections) {
    const [entete, ...corps] = s.lignes;
    if (!entete || /categor/.test(s.nom)) continue;
    const i = indexer(entete);
    const cell = (l: string[], cle: string) => (i[cle] === undefined ? '' : l[i[cle]!] ?? '');
    // Voiture : marque et modèle (Fuelio « ## Vehicle », Simply Auto Vehicles, Drivvo « ##Vehicle »).
    if (i.marque !== undefined && i.modele !== undefined && i.litres === undefined && i.date === undefined) {
      const l = (garder && i.vehiculeId !== undefined ? corps.find((x) => cell(x, 'vehiculeId') === garder) : null) ?? corps[0];
      if (l) {
        const v = { marque: cell(l, 'marque'), modele: cell(l, 'modele'), plaque: cell(l, 'plaque'), vin: cell(l, 'vin') };
        res.vehicule = Object.fromEntries(Object.entries(v).filter(([, x]) => x)) as ExportAppli['vehicule'];
      }
      continue;
    }
    const aDate = i.date !== undefined || (i.jour !== undefined && i.mois !== undefined && i.an !== undefined);
    if (!aDate) continue;
    const sectionFrais = /expense|despesa|depense|cost|service|servico|entretien|manuten/.test(s.nom);
    const sectionEntretien = /service|servico|entretien|manuten|maintenance/.test(s.nom);
    for (const l of corps) {
      if (garder !== null && i.vehiculeId !== undefined && cell(l, 'vehiculeId') !== garder) continue;
      const date = i.date !== undefined ? dateCsv(cell(l, 'date'), ordre) : dateCsv(`${cell(l, 'an')}-${cell(l, 'mois')}-${cell(l, 'jour')}`);
      if (!date) { res.ignorees++; continue; }
      const kmLu = nombreCsv(cell(l, 'km'));
      const km = Number.isFinite(kmLu) && kmLu > 0 ? Math.round(kmLu) : null;
      const totalLu = nombreCsv(cell(l, 'total'));
      const centimes = Number.isFinite(totalLu) && totalLu > 0 ? Math.round(totalLu * 100) : null;
      // Simply Auto : 0 plein, 1 entretien, 2 dépense.
      const type = cell(l, 'typeLigne');
      const libelleBrut = [categories.get(cell(l, 'categorie')) && !cell(l, 'libelle') ? categories.get(cell(l, 'categorie')) : '', cell(l, 'libelle'), !cell(l, 'libelle') ? cell(l, 'notes') : '']
        .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      const estPlein = type ? type === '0' : i.litres !== undefined && !sectionFrais;
      if (estPlein) {
        const litres = nombreCsv(cell(l, 'litres'));
        if (!(litres > 0)) { if (km) res.releves.push({ date, km }); else res.ignorees++; continue; }
        const prixLitre = nombreCsv(cell(l, 'prixLitre'));
        const montant = centimes ?? (prixLitre > 0 ? Math.round(prixLitre * litres * 100) : null);
        const complet = i.partiel !== undefined ? !/^(1|true|oui|yes|sim|x)$/i.test(cell(l, 'partiel')) : i.complet !== undefined ? /^(1|true|oui|yes|sim|x|y|s)$/i.test(cell(l, 'complet')) : true;
        res.pleins.push({ date, km, litres: Math.round(litres * 100) / 100, centimes: montant, complet, carburant: carburantDe(cell(l, 'carburant')) });
        continue;
      }
      if (!libelleBrut && centimes === null) { if (km) res.releves.push({ date, km }); else res.ignorees++; continue; }
      const libelle = (libelleBrut || (sectionEntretien || type === '1' ? 'Entretien' : 'Dépense')).slice(0, 120);
      const nomCategorie = categories.get(cell(l, 'categorie')) ?? '';
      const cat = type === '1' || sectionEntretien || ENTRETIEN.test(plat(nomCategorie)) ? 'entretien' : categorie(`${libelle} ${nomCategorie}`);
      (cat === 'entretien' ? res.entretiens : res.depenses).push({ date, km, libelle, centimes, categorie: cat });
    }
  }
  if (!res.pleins.length && !res.entretiens.length && !res.depenses.length && !res.releves.length) return null;
  for (const t of [res.pleins, res.entretiens, res.depenses, res.releves] as { date: string }[][]) t.sort((a, b) => a.date.localeCompare(b.date));
  return res;
}
