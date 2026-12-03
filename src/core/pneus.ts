import { assertionsDe, texteValeur, type Etat } from './etat.js';
import type { Assertion, PositionPneu } from './types.js';

/**
 * Pneus : uniquement des mesures (profondeur, pression) et des montages déclarés ou facturés.
 * Aucune usure n'est extrapolée ; une mesure ancienne reste affichée avec sa date.
 */

export interface ReglesPneus {
  minimumLegalMm: number;
  sourceMinimum: string;
  conseilMm: number;
  sourceConseil: string;
  loiMontagne: { debut: string; fin: string; source: string; equipement?: string };
  /** Deux-roues : aucun minimum chiffré, seul le témoin d'usure sert de repère. */
  deuxRoues?: string;
}

/**
 * Une ligne de facture ne vaut remplacement de pneus que si elle le dit (remplacement, pneus neufs, montage, pose, fourniture).
 * Un contrôle, une vérification de pression, une permutation ou une réparation de crevaison ne changent pas la profondeur mesurée.
 */
/** Ligne de facture qui vend des pneus : une quantité devant le mot (« 4 pneus Michelin 205/55 R16 », « 2 x pneu été »). */
const QUANTITE_PNEUS = /(^|[^\d])[1-4]\s*(x\s*)?pneus?\b/i;

const POSE_PNEUS = /remplac|neuf|montage|mont[ée]s?\b|pose|fourniture|changement/i;
/** « Équilibrage 2 pneus » n'est pas un achat : il faut que la ligne dise aussi la pose, ou une dimension de pneu. */
const EQUILIBRAGE_SEUL = (l: string) => /[ée]quilibrage/i.test(l) && !POSE_PNEUS.test(l) && !/\d{3}\s?\/\s?\d{2}/.test(l);

export const estRemplacementPneus = (libelle: string) =>
  /pneu/i.test(libelle) && (POSE_PNEUS.test(libelle) || QUANTITE_PNEUS.test(libelle)) && !EQUILIBRAGE_SEUL(libelle) && !/contr[ôo]le|v[ée]rif|pression|permutation|r[ée]paration|crevaison|gonflage|[ée]quilibrage seul|valve|hivernage|stockage/i.test(libelle) &&
  // Les pneus du client remontés à la saison (« changement de monte saisonnière, vos pneus hiver », gardiennage) ne sont pas
  // neufs, sauf si la ligne le dit (« neufs », une dimension 205/55).
  (/\bneu(?:f|ve)s?\b|\d{3}\/\d{2}/i.test(libelle) || !/gardiennage|monte\s+saisonni|vos\s+pneus/i.test(libelle));

/** L'opération suit-elle la mesure ? Le même jour, un remplacement noté à part après la mesure l'emporte (« 1,4 mm », puis « changés »). */
export const apres = (o: Assertion, m: Assertion) =>
  (o.dateEffet ?? '') > (m.dateEffet ?? '') || ((o.dateEffet ?? '') === (m.dateEffet ?? '') && o.lotId !== m.lotId && o.enregistreeLe >= m.enregistreeLe && o.nature === 'declaration_utilisateur');

export type Roue = 'avant_gauche' | 'avant_droit' | 'arriere_gauche' | 'arriere_droit';
export const ROUES: Roue[] = ['avant_gauche', 'avant_droit', 'arriere_gauche', 'arriere_droit'];

export interface EtatRoue {
  roue: Roue;
  profondeur: { mm: number; date: string | null; assertionId: string; documentId: string | null } | null;
  pression: { bar: number; date: string | null } | null;
  statut: 'sous_minimum' | 'a_surveiller' | 'ok' | 'inconnu';
}

export interface VuePneus {
  roues: EtatRoue[];
  saison: { saison: 'ete' | 'hiver' | 'toutes_saisons'; date: string | null; source: string } | null;
  loiMontagne: { periode: boolean; texte: string; source: string };
  remplacements: { date: string | null; libelle: string }[];
  regles: ReglesPneus;
}

const couvre = (p: PositionPneu, r: Roue) => p === r || p === 'tous' || (p === 'avant' && r.startsWith('avant')) || (p === 'arriere' && r.startsWith('arriere'));
/** Plus la position est précise, plus elle l'emporte à date égale. */
const precision = (p: PositionPneu) => (p === 'tous' ? 0 : p === 'avant' || p === 'arriere' ? 1 : 2);

function derniere(mesures: Assertion[], r: Roue): Assertion | undefined {
  return mesures
    .filter((a) => a.valeur.type === 'pneu' && couvre(a.valeur.position, r))
    .sort((a, b) => (a.dateEffet ?? '').localeCompare(b.dateEffet ?? '') || (a.valeur.type === 'pneu' && b.valeur.type === 'pneu' ? precision(a.valeur.position) - precision(b.valeur.position) : 0))
    .at(-1);
}

export function vuePneus(etat: Etat, vehiculeId: string, aujourdhui: string, regles: ReglesPneus): VuePneus {
  const mesures = assertionsDe(etat, vehiculeId, 'pneu.mesure');
  const profondeurs = mesures.filter((a) => a.valeur.type === 'pneu' && a.valeur.mesure === 'profondeur');
  const pressions = mesures.filter((a) => a.valeur.type === 'pneu' && a.valeur.mesure === 'pression');
  const operations = assertionsDe(etat, vehiculeId, 'operation.realisee').filter((a) => estRemplacementPneus(texteValeur(a)));

  const roues: EtatRoue[] = ROUES.map((roue) => {
    const p = derniere(profondeurs, roue);
    const pr = derniere(pressions, roue);
    // Un remplacement facturé après la mesure rend celle-ci caduque.
    const remplacee = p && operations.some((o) => apres(o, p) && (/avant/i.test(texteValeur(o)) ? roue.startsWith('avant') : /arri[èe]re/i.test(texteValeur(o)) ? roue.startsWith('arriere') : true));
    const mm = p && !remplacee && p.valeur.type === 'pneu' ? p.valeur.valeur : null;
    return {
      roue,
      profondeur: p && mm !== null ? { mm, date: p.dateEffet, assertionId: p.id, documentId: p.preuve?.documentId ?? null } : null,
      pression: pr && pr.valeur.type === 'pneu' && pr.valeur.valeur !== null ? { bar: pr.valeur.valeur, date: pr.dateEffet } : null,
      statut: mm === null ? 'inconnu' : mm < regles.minimumLegalMm ? 'sous_minimum' : mm <= regles.conseilMm ? 'a_surveiller' : 'ok',
    };
  });

  // Saison montée : dernier montage déclaré, ou dernière facture qui en mentionne une.
  const montages = [
    ...assertionsDe(etat, vehiculeId, 'pneu.montage').flatMap((a) => (a.valeur.type === 'pneu' && a.valeur.saison ? [{ saison: a.valeur.saison, date: a.dateEffet, source: 'déclaré par vous' }] : [])),
    ...operations.flatMap((o) => {
      const t = texteValeur(o).toLowerCase();
      const saison = /hiver|neige/.test(t) ? 'hiver' : /4 ?saisons|toutes saisons/.test(t) ? 'toutes_saisons' : /\bété\b|\bete\b/.test(t) ? 'ete' : null;
      return saison ? [{ saison: saison as 'ete' | 'hiver' | 'toutes_saisons', date: o.dateEffet, source: 'facture' }] : [];
    }),
  ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));

  const md = aujourdhui.slice(5);
  const { debut, fin, source } = regles.loiMontagne;
  const periode = md >= debut || md <= fin;
  const saison = montages.at(-1) ?? null;
  return {
    roues,
    saison,
    loiMontagne: {
      periode,
      texte: periode
        ? `Du ${debut.split('-').reverse().join('/')} au ${fin.split('-').reverse().join('/')}, dans les communes de montagne dont la liste est fixée par la préfecture de chaque département, un équipement hiver est obligatoire. ${regles.loiMontagne.equipement ?? 'Pneus hiver portant le symbole alpin (3PMSF), ou chaînes ou chaussettes sur au moins 2 roues motrices.'}${saison?.saison === 'ete' ? ' Vos derniers pneus montés connus sont des pneus été.' : saison?.saison === 'toutes_saisons' ? ' Vos pneus « toutes saisons » ne conviennent que s’ils portent le symbole alpin.' : ''}`
        : 'Hors période hivernale.',
      source,
    },
    remplacements: operations.map((o) => ({ date: o.dateEffet, libelle: texteValeur(o) })).reverse(),
    regles,
  };
}
