import { vueCarnet } from './carnet.js';
import { assertionsDe, type Etat } from './etat.js';
import { vueDepenses, vueEnergie, vueKilometrage } from './vues.js';

/**
 * Bilan d'une année civile : kilomètres, dépenses (comparées à l'année précédente), énergie,
 * interventions et contrôles. Les kilomètres sont mesurés entre deux relevés réels, jamais extrapolés
 * à l'année entière : la période réellement couverte est toujours indiquée.
 */
export interface VueBilan {
  annee: number;
  anneesDisponibles: number[];
  /** L'année n'est pas terminée : les totaux sont partiels. */
  enCours: boolean;
  kilometres: { km: number; du: string; au: string } | null;
  depenses: {
    totalCentimes: number;
    precedenteCentimes: number;
    parCategorie: { categorie: string; centimes: number; precedenteCentimes: number }[];
    nbLignes: number;
  };
  /** Dépenses de l'année rapportées aux kilomètres mesurés, si la période des relevés couvre au moins 6 mois. */
  coutParKm: number | null;
  energie: { unite: string; quantite: number; centimes: number; nbPleins: number }[];
  interventions: { date: string | null; km: number | null; atelier: string | null; operations: string[]; montantCentimes: number | null }[];
  controles: { date: string | null; nature: string; resultat: string | null; nbDefauts: number }[];
  avertissement: string;
}

const anneeDe = (d: string | null | undefined) => (d ? Number(d.slice(0, 4)) : null);

export function vueBilan(etat: Etat, vehiculeId: string, annee: number, aujourdhui: string): VueBilan {
  const debut = `${annee}-01-01`;
  const fin = `${annee}-12-31`;
  const dansAnnee = (d: string | null) => !!d && d >= debut && d <= fin;

  const annees = new Set<number>([anneeDe(aujourdhui)!]);
  for (const a of assertionsDe(etat, vehiculeId)) {
    const y = anneeDe(a.dateEffet);
    if (y && y > 1950 && y <= anneeDe(aujourdhui)!) annees.add(y);
  }

  // Kilomètres : entre le premier et le dernier relevé de l'année ; à défaut d'au moins deux relevés dans l'année,
  // depuis le dernier relevé de l'année précédente (la période affichée le dit).
  const releves = vueKilometrage(etat, vehiculeId, aujourdhui).releves;
  const dansLAnnee = releves.filter((r) => dansAnnee(r.date));
  const arrivee = dansLAnnee.at(-1);
  const depart = dansLAnnee.length >= 2 && dansLAnnee[0]!.date < arrivee!.date ? dansLAnnee[0] : [...releves].reverse().find((r) => r.date < debut);
  const kilometres = depart && arrivee && arrivee.date > depart.date && arrivee.km >= depart.km
    ? { km: arrivee.km - depart.km, du: depart.date, au: arrivee.date }
    : null;

  const dep = vueDepenses(etat, vehiculeId);
  const lignes = dep.lignes.filter((l) => l.statut !== 'devis');
  const somme = (y: number) => {
    const m = new Map<string, number>();
    for (const l of lignes.filter((x) => anneeDe(x.date) === y)) m.set(l.categorie, (m.get(l.categorie) ?? 0) + l.centimes);
    return m;
  };
  const courante = somme(annee);
  const precedente = somme(annee - 1);
  const categories = [...new Set([...courante.keys(), ...precedente.keys()])];
  const total = [...courante.values()].reduce((s, c) => s + c, 0);

  // Coût au km : seulement sur la partie de l'année couverte par les relevés, et si elle est assez longue pour avoir un sens.
  let coutParKm: number | null = null;
  if (kilometres && kilometres.km > 0) {
    const du = kilometres.du < debut ? debut : kilometres.du;
    const jours = (Date.parse(kilometres.au) - Date.parse(du)) / 86_400_000;
    if (jours >= 182) {
      const periode = lignes.filter((l) => l.date && l.date > kilometres.du && l.date <= kilometres.au).reduce((s, l) => s + l.centimes, 0);
      coutParKm = Math.round((periode / 100 / kilometres.km) * 1000) / 1000;
    }
  }

  const energie = new Map<string, { unite: string; quantite: number; centimes: number; nbPleins: number }>();
  for (const p of vueEnergie(etat, vehiculeId).pleins.filter((x) => dansAnnee(x.date))) {
    const e = energie.get(p.unite) ?? { unite: p.unite, quantite: 0, centimes: 0, nbPleins: 0 };
    e.quantite += p.quantite;
    e.centimes += p.centimes ?? 0;
    e.nbPleins++;
    energie.set(p.unite, e);
  }

  const carnet = vueCarnet(etat, vehiculeId, aujourdhui, () => '');
  return {
    annee,
    anneesDisponibles: [...annees].sort((a, b) => b - a),
    enCours: aujourdhui <= fin,
    kilometres,
    depenses: {
      totalCentimes: total,
      precedenteCentimes: [...precedente.values()].reduce((s, c) => s + c, 0),
      parCategorie: categories
        .map((categorie) => ({ categorie, centimes: courante.get(categorie) ?? 0, precedenteCentimes: precedente.get(categorie) ?? 0 }))
        .sort((a, b) => b.centimes - a.centimes || b.precedenteCentimes - a.precedenteCentimes),
      nbLignes: lignes.filter((l) => anneeDe(l.date) === annee).length,
    },
    coutParKm,
    energie: [...energie.values()].map((e) => ({ ...e, quantite: Math.round(e.quantite * 10) / 10 })),
    interventions: carnet.interventions.filter((i) => dansAnnee(i.date)).map(({ date, km, atelier, operations, montantCentimes }) => ({ date, km, atelier, operations, montantCentimes })),
    controles: carnet.controles.filter((c) => dansAnnee(c.date)).map((c) => ({ date: c.date, nature: c.nature, resultat: c.resultat, nbDefauts: c.defauts.length })),
    avertissement: "Bilan établi à partir des documents et saisies enregistrés : une dépense non saisie n’y figure pas. Les kilomètres sont mesurés entre deux relevés, sans extrapolation.",
  };
}
