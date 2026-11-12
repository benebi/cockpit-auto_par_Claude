import { vueDepenses } from './vues.js';
import type { Etat } from './etat.js';

/**
 * Rapprochement d'un relevé bancaire (CSV) avec les factures dont le paiement n'est pas prouvé.
 * Le relevé est lu en mémoire puis oublié : rien n'en est conservé tant que l'utilisateur ne confirme pas une ligne,
 * et une ligne confirmée ne garde qu'un libellé masqué (numéros de carte, de compte, IBAN, e-mails retirés).
 * L'application propose, l'utilisateur décide : aucun paiement n'est confirmé automatiquement.
 */

export interface LigneReleve {
  date: string;
  libelle: string;
  /** Négatif pour un débit. */
  centimes: number;
}

export class ReleveIllisible extends Error {}

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function decouper(ligne: string, sep: string): string[] {
  const cellules: string[] = [];
  let cur = '';
  let guillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]!;
    if (c === '"') {
      if (guillemets && ligne[i + 1] === '"') { cur += '"'; i++; } else guillemets = !guillemets;
    } else if (c === sep && !guillemets) {
      cellules.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  cellules.push(cur.trim());
  return cellules;
}

function lireDate(t: string): string | null {
  const s = t.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  if (!m) return null;
  const annee = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
  const iso = `${annee}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** Montant au format français ou anglais : « -1 234,56 », « 1234.56 », « 1.234,56 € ». */
export function lireMontantReleve(t: string): number | null {
  let s = t.replace(/[\s  €]|EUR/gi, '');
  if (!s) return null;
  const negatif = /^-|^\(.*\)$|-$/.test(s);
  s = s.replace(/[()+-]/g, '');
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const c = Math.round(Number(s) * 100);
  return negatif ? -c : c;
}

/** Libellé bancaire masqué : suites de chiffres, IBAN et e-mails retirés ; 60 caractères au plus. */
export function masquerLibelle(t: string): string {
  return t
    .replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/g, '[IBAN masqué]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail masqué]')
    .replace(/\d[\d\s*Xx]{3,}\d/g, '••••')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

const COLONNES = {
  date: ['date operation', 'date', 'date de l operation', 'date comptable', 'date valeur', 'booking date'],
  libelle: ['libelle', 'libelle operation', 'libelle simplifie', 'description', 'intitule', 'label', 'detail', 'operation'],
  montant: ['montant', 'montant eur', 'montant (eur)', 'amount', 'valeur'],
  debit: ['debit', 'debit eur', 'debit (eur)', 'montant debit'],
  credit: ['credit', 'credit eur', 'credit (eur)', 'montant credit'],
};

export function lireReleve(texte: string): LigneReleve[] {
  const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  // L'en-tête peut être précédé de lignes d'information (titulaire, période) : on cherche la première ligne qui nomme une date et un montant.
  for (let h = 0; h < Math.min(lignes.length, 15); h++) {
    const sep = [';', '\t', ','].sort((a, b) => lignes[h]!.split(b).length - lignes[h]!.split(a).length)[0]!;
    const entetes = decouper(lignes[h]!, sep).map((x) => sansAccents(x).replace(/[^a-z() ]+/g, ' ').replace(/\s+/g, ' ').trim());
    const trouver = (noms: string[]) => entetes.findIndex((e) => noms.includes(e));
    const iDate = trouver(COLONNES.date);
    const iLib = trouver(COLONNES.libelle);
    const iMontant = trouver(COLONNES.montant);
    const iDebit = trouver(COLONNES.debit);
    const iCredit = trouver(COLONNES.credit);
    if (iDate < 0 || (iMontant < 0 && iDebit < 0)) continue;
    const resultat: LigneReleve[] = [];
    for (const l of lignes.slice(h + 1)) {
      const c = decouper(l, sep);
      const date = lireDate(c[iDate] ?? '');
      if (!date) continue;
      let centimes: number | null = null;
      if (iMontant >= 0) centimes = lireMontantReleve(c[iMontant] ?? '');
      else {
        const d = lireMontantReleve(c[iDebit] ?? '');
        const cr = iCredit >= 0 ? lireMontantReleve(c[iCredit] ?? '') : null;
        centimes = d ? -Math.abs(d) : cr ? Math.abs(cr) : null;
      }
      if (centimes === null || centimes === 0) continue;
      resultat.push({ date, libelle: iLib >= 0 ? c[iLib] ?? '' : '', centimes });
    }
    if (resultat.length) return resultat;
  }
  throw new ReleveIllisible("Relevé illisible : il faut une colonne de date et une colonne de montant (ou débit/crédit), au format CSV exporté par votre banque.");
}

export interface Suggestion {
  vehiculeId: string;
  vehicule: string;
  assertionId: string;
  date: string | null;
  libelle: string;
  centimes: number;
  candidats: { date: string; libelle: string; ecartJours: number }[];
}

const jours = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * Propose, pour chaque facture sans paiement prouvé, les débits du relevé du même montant,
 * débités entre 15 jours avant et 90 jours après la date de la facture.
 */
export function rapprocher(etat: Etat, vehicules: { id: string; titre: string }[], releve: LigneReleve[]) {
  const debits = releve.filter((l) => l.centimes < 0);
  const suggestions: Suggestion[] = [];
  for (const v of vehicules) {
    for (const f of vueDepenses(etat, v.id).lignes.filter((l) => l.statut === 'facture' && l.paiement !== 'confirme')) {
      const candidats = debits
        .filter((d) => -d.centimes === f.centimes && (!f.date || (jours(f.date, d.date) >= -15 && jours(f.date, d.date) <= 90)))
        .map((d) => ({ date: d.date, libelle: masquerLibelle(d.libelle), ecartJours: f.date ? jours(f.date, d.date) : 0 }))
        .sort((a, b) => Math.abs(a.ecartJours) - Math.abs(b.ecartJours));
      if (candidats.length) suggestions.push({ vehiculeId: v.id, vehicule: v.titre, assertionId: f.assertionId, date: f.date, libelle: f.libelle, centimes: f.centimes, candidats });
    }
  }
  const dates = releve.map((l) => l.date).sort();
  return {
    suggestions: suggestions.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')),
    releve: { nbLignes: releve.length, nbDebits: debits.length, du: dates[0] ?? null, au: dates.at(-1) ?? null },
  };
}
