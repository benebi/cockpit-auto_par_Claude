import { vueCarnet } from './carnet.js';
import { assertionsDe, texteValeur, type Etat } from './etat.js';

/**
 * Les ateliers et centres de contrôle tels que les documents les nomment : visites, montants facturés, travaux.
 * Aucun avis ni classement : un atelier n'est jamais jugé « bon » ou « cher », on rapporte ce que disent les factures.
 */
export interface Atelier {
  cle: string;
  nom: string;
  /** Plusieurs graphies rencontrées (« GARAGE DUPONT » et « Garage Dupont SARL »), pour la transparence du regroupement. */
  variantes: string[];
  genre: 'atelier' | 'controle';
  vehicules: { id: string; titre: string; plaque: string | null; etude: boolean }[];
  nbVisites: number;
  nbDevis: number;
  premiere: string | null;
  derniere: string | null;
  /** Somme des montants facturés (un montant facturé n'indique pas un paiement). */
  totalCentimes: number;
  visites: {
    lotId: string;
    documentId: string;
    vehiculeId: string;
    date: string | null;
    km: number | null;
    nature: 'intervention' | 'devis' | 'controle';
    resume: string[];
    montantCentimes: number | null;
  }[];
}

/** Nom normalisé pour regrouper les graphies d'un même atelier : casse, accents, ponctuation et forme juridique ignorés. */
export function cleAtelier(nom: string): string {
  return nom
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(sarl|sas|sasu|eurl|sa|snc|ets|etablissements)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function vueAteliers(etat: Etat, vehicules: { id: string; titre: string; plaque: string | null; etude: boolean }[], aujourdhui: string): Atelier[] {
  const parCle = new Map<string, Atelier & { graphies: Map<string, number> }>();
  const ajouter = (nom: string, genre: Atelier['genre'], v: (typeof vehicules)[number], visite: Atelier['visites'][number]) => {
    const cle = `${genre}:${cleAtelier(nom)}`;
    if (!cleAtelier(nom)) return;
    let a = parCle.get(cle);
    if (!a) {
      a = { cle, nom, variantes: [], genre, vehicules: [], nbVisites: 0, nbDevis: 0, premiere: null, derniere: null, totalCentimes: 0, visites: [], graphies: new Map() };
      parCle.set(cle, a);
    }
    a.graphies.set(nom, (a.graphies.get(nom) ?? 0) + 1);
    if (!a.vehicules.some((x) => x.id === v.id)) a.vehicules.push(v);
    a.visites.push(visite);
  };

  for (const v of vehicules) {
    const carnet = vueCarnet(etat, v.id, aujourdhui, () => '');
    const docDe = (lotId: string) => etat.lots.get(lotId)!.documentId;
    for (const i of carnet.interventions) {
      if (!i.atelier) continue;
      ajouter(i.atelier, 'atelier', v, { lotId: i.lotId, documentId: docDe(i.lotId), vehiculeId: v.id, date: i.date, km: i.km, nature: 'intervention', resume: i.operations, montantCentimes: i.montantCentimes });
    }
    for (const c of carnet.controles) {
      if (!c.centre) continue;
      ajouter(c.centre, 'controle', v, {
        lotId: c.lotId, documentId: docDe(c.lotId), vehiculeId: v.id, date: c.date, km: c.km, nature: 'controle',
        resume: [`${c.nature}${c.resultat ? ` : ${c.resultat}` : ''}`], montantCentimes: null,
      });
    }
    // Devis : rattachés à l'atelier qui les a émis, sans être comptés comme des visites facturées.
    const actives = assertionsDe(etat, v.id);
    for (const devis of actives.filter((a) => a.predicat === 'cout.devis')) {
      const nom = actives.find((a) => a.lotId === devis.lotId && a.predicat === 'atelier.nom');
      if (!nom) continue;
      const recos = actives.filter((a) => a.lotId === devis.lotId && a.predicat === 'recommandation.atelier').map(texteValeur);
      ajouter(texteValeur(nom), 'atelier', v, {
        lotId: devis.lotId, documentId: docDe(devis.lotId), vehiculeId: v.id, date: devis.dateEffet, km: null, nature: 'devis',
        resume: recos.length ? recos : ['Devis'], montantCentimes: devis.valeur.type === 'montant' ? devis.valeur.centimes : null,
      });
    }
  }

  return [...parCle.values()]
    .map(({ graphies, ...a }) => {
      const visites = a.visites.sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''));
      const reelles = visites.filter((x) => x.nature !== 'devis');
      const dates = reelles.map((x) => x.date).filter((d): d is string => !!d).sort();
      const classees = [...graphies.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
      return {
        ...a,
        nom: classees[0]![0],
        variantes: classees.length > 1 ? classees.map(([n]) => n) : [],
        visites,
        nbVisites: reelles.length,
        nbDevis: visites.length - reelles.length,
        premiere: dates[0] ?? null,
        derniere: dates.at(-1) ?? null,
        totalCentimes: visites.filter((x) => x.nature === 'intervention').reduce((s, x) => s + (x.montantCentimes ?? 0), 0),
      };
    })
    .sort((x, y) => (x.genre === y.genre ? 0 : x.genre === 'atelier' ? -1 : 1) || (y.derniere ?? '').localeCompare(x.derniere ?? '') || x.nom.localeCompare(y.nom));
}
