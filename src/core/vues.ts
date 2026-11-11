import { assertionsDe, estActive, texteValeur, type Etat } from './etat.js';
import type { Assertion } from './types.js';

const joursEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface VueKilometrage {
  releves: { date: string; km: number; assertion: Assertion }[];
  dernier: { date: string; km: number; ageJours: number; nature: Assertion['nature'] } | null;
  /** Kilomètres par jour observés entre le premier et le dernier relevé (null si moins de 2 relevés). */
  rythmeJournalier: number | null;
  /** Estimation du jour : jamais enregistrée comme relevé. */
  estimationAujourdhui: number | null;
  incoherences: string[];
}

export function vueKilometrage(etat: Etat, vehiculeId: string, aujourdhui: string): VueKilometrage {
  const releves = assertionsDe(etat, vehiculeId, 'odometre.releve')
    .filter((a) => a.valeur.type === 'nombre' && a.dateEffet)
    .map((a) => ({ date: a.dateEffet as string, km: (a.valeur as { nombre: number }).nombre, assertion: a }))
    .sort((x, y) => x.date.localeCompare(y.date) || x.km - y.km);
  const incoherences: string[] = [];
  for (let i = 1; i < releves.length; i++) {
    const p = releves[i - 1]!;
    const c = releves[i]!;
    if (c.km < p.km) incoherences.push(`${c.km} km le ${c.date} après ${p.km} km le ${p.date}`);
  }
  const d = releves.at(-1);
  const premier = releves[0];
  let rythme: number | null = null;
  if (d && premier && d.date !== premier.date && d.km >= premier.km) rythme = (d.km - premier.km) / joursEntre(premier.date, d.date);
  return {
    releves,
    dernier: d ? { date: d.date, km: d.km, ageJours: joursEntre(d.date, aujourdhui), nature: d.assertion.nature } : null,
    rythmeJournalier: rythme,
    estimationAujourdhui: d && rythme !== null ? Math.round(d.km + rythme * joursEntre(d.date, aujourdhui)) : null,
    incoherences,
  };
}

export interface VueCouts {
  factureCentimes: number;
  nbFactures: number;
  paiementsConfirmesCentimes: number;
  /** Factures portant « acquittée » : déclaration du vendeur, paiement toujours inconnu. */
  mentionsAcquittees: number;
  devisCentimes: number;
  parAn: { annee: string; factureCentimes: number }[];
}

export function vueCouts(etat: Etat, vehiculeId: string): VueCouts {
  const somme = (p: string) =>
    assertionsDe(etat, vehiculeId, p).reduce((s, a) => s + (a.valeur.type === 'montant' ? a.valeur.centimes : 0), 0);
  const factures = assertionsDe(etat, vehiculeId, 'cout.facture');
  const parAn = new Map<string, number>();
  for (const f of factures) {
    const an = (f.dateEffet ?? 'date inconnue').slice(0, 4);
    parAn.set(an, (parAn.get(an) ?? 0) + (f.valeur.type === 'montant' ? f.valeur.centimes : 0));
  }
  return {
    factureCentimes: somme('cout.facture'),
    nbFactures: factures.length,
    paiementsConfirmesCentimes: somme('paiement.confirme'),
    mentionsAcquittees: assertionsDe(etat, vehiculeId, 'facture.mention_acquittee').length,
    devisCentimes: somme('cout.devis'),
    parAn: [...parAn].sort().map(([annee, factureCentimes]) => ({ annee, factureCentimes })),
  };
}

export interface VueCt {
  date: string;
  resultat: string | null;
  defauts: { code: string; libelle: string; gravite: string; clos: boolean; assertion: Assertion }[];
  dateLimiteContreVisite: string | null;
}

/** Dernier contrôle technique connu, avec ses défaillances et leur éventuelle clôture prouvée. */
export function vueDernierCt(etat: Etat, vehiculeId: string): VueCt | null {
  const dates = assertionsDe(etat, vehiculeId, 'ct.date').sort((a, b) => (b.dateEffet ?? '').localeCompare(a.dateEffet ?? ''));
  const dernier = dates[0];
  if (!dernier || dernier.valeur.type !== 'date') return null;
  const memeLot = (p: string) => assertionsDe(etat, vehiculeId, p).filter((a) => a.lotId === dernier.lotId);
  const clos = new Set(
    assertionsDe(etat, vehiculeId, 'ct.defaut_clos').map((a) => (a.valeur.type === 'texte' ? a.valeur.texte : '')),
  );
  const res = memeLot('ct.resultat')[0];
  const lim = memeLot('ct.date_limite_contre_visite')[0];
  return {
    date: dernier.valeur.date,
    resultat: res?.valeur.type === 'texte' ? res.valeur.texte : null,
    defauts: memeLot('ct.defaut').flatMap((a) =>
      a.valeur.type === 'defaut_ct'
        ? [{ code: a.valeur.code, libelle: a.valeur.libelle, gravite: a.valeur.gravite, clos: clos.has(`${a.lotId}:${a.valeur.code}`), assertion: a }]
        : [],
    ),
    dateLimiteContreVisite: lim?.valeur.type === 'date' ? lim.valeur.date : null,
  };
}

export interface EvenementChronologie {
  lotId: string;
  date: string | null;
  titre: string;
  details: string[];
  etat: string;
}

const TITRES: Record<string, string> = {
  carte_grise: 'Carte grise',
  facture: 'Facture',
  devis: 'Devis',
  pv_ct: 'Contrôle technique',
  texte_libre: 'Note',
  inconnu: 'Document à classer',
};

/** Chronologie : un événement par document ou saisie, du plus récent au plus ancien. */
export function chronologie(etat: Etat, vehiculeId: string): EvenementChronologie[] {
  const evts: EvenementChronologie[] = [];
  for (const lotId of etat.ordreLots) {
    const lot = etat.lots.get(lotId)!;
    if (lot.vehiculeId !== vehiculeId || lot.etat === 'annule') continue;
    const doc = etat.documents.get(lot.documentId);
    const as = [...etat.assertions.values()].filter((a) => a.lotId === lotId && a.statut !== 'retiree' && a.statut !== 'corrigee');
    const date =
      as.find((a) => a.predicat === 'ct.date' || a.predicat === 'document.date')?.dateEffet ??
      as.map((a) => a.dateEffet).filter((d): d is string => !!d).sort()[0] ??
      null;
    const details = as
      .filter((a) => !a.predicat.startsWith('vehicule.') && a.predicat !== 'document.date' && a.predicat !== 'titulaire.nom' && a.predicat !== 'ct.date')
      .map((a) => `${texteValeur(a)}${estActive(etat, a) ? '' : ' (à vérifier)'}`);
    evts.push({ lotId, date, titre: TITRES[doc?.type ?? 'inconnu'] ?? 'Document', details, etat: lot.etat });
  }
  return evts.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
