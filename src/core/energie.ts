import { vueEnergie } from './vues.js';
import type { Etat } from './etat.js';

export interface ReglesEnergie {
  /** Écart relatif au-delà duquel une mesure est « inhabituelle » (0,2 = +20 % au-dessus de la médiane). */
  seuilSurconsommation: number;
  /** Nombre minimal de mesures plein-à-plein pour établir une consommation habituelle. */
  mesuresMin: number;
  explication: string;
}

export interface AnalyseUnite {
  unite: string;
  /** Consommation habituelle : médiane des mesures plein-à-plein, null si trop peu de mesures. */
  habituelle: number | null;
  nbMesures: number;
  inhabituels: { assertionId: string; date: string; conso: number; ecartPourcent: number }[];
  /** Les deux dernières mesures dépassent toutes deux le seuil. */
  alerte: { ecartPourcent: number; mesures: { date: string; conso: number }[] } | null;
  prix: { moyen: number; min: { valeur: number; date: string }; max: { valeur: number; date: string }; dernier: { valeur: number; date: string }; nbPleins: number } | null;
}

export interface AnalyseEnergie {
  unites: AnalyseUnite[];
  /** Dépenses d'énergie des 12 derniers mois, mois par mois (AAAA-MM), mois sans plein compris. */
  parMois: { mois: string; centimes: number; quantite: Record<string, number> }[];
  explication: string;
}

const mediane = (xs: number[]) => {
  const t = [...xs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m]! : (t[m - 1]! + t[m]!) / 2;
};

/**
 * Lecture des pleins : consommation habituelle (médiane), mesures inhabituelles, prix payé.
 * Constat chiffré seulement : une consommation plus forte n'est jamais présentée comme une panne.
 */
export function analyserEnergie(etat: Etat, vehiculeId: string, aujourdhui: string, regles: ReglesEnergie): AnalyseEnergie {
  const { pleins } = vueEnergie(etat, vehiculeId);
  const unites: AnalyseUnite[] = [];
  for (const unite of [...new Set(pleins.map((p) => p.unite))]) {
    const serie = pleins.filter((p) => p.unite === unite);
    const mesures = serie.filter((p) => p.conso !== null);
    const habituelle = mesures.length >= regles.mesuresMin ? mediane(mesures.map((p) => p.conso!)) : null;
    const ecart = (c: number) => Math.round(((c - habituelle!) / habituelle!) * 100);
    const inhabituels = habituelle === null ? [] : mesures
      .filter((p) => p.conso! > habituelle * (1 + regles.seuilSurconsommation))
      .map((p) => ({ assertionId: p.assertionId, date: p.date, conso: p.conso!, ecartPourcent: ecart(p.conso!) }));
    const deux = mesures.slice(-2);
    const alerte = habituelle !== null && mesures.length >= regles.mesuresMin + 1 && deux.length === 2 && deux.every((p) => p.conso! > habituelle * (1 + regles.seuilSurconsommation))
      ? { ecartPourcent: Math.min(...deux.map((p) => ecart(p.conso!))), mesures: deux.map((p) => ({ date: p.date, conso: p.conso! })) }
      : null;

    const payes = serie.filter((p) => p.centimes !== null && p.quantite > 0).map((p) => ({ valeur: p.centimes! / 100 / p.quantite, date: p.date, q: p.quantite, c: p.centimes! }));
    const arrondi = (v: number) => Math.round(v * 1000) / 1000;
    const prix = payes.length
      ? {
          moyen: arrondi(payes.reduce((s, p) => s + p.c, 0) / 100 / payes.reduce((s, p) => s + p.q, 0)),
          min: payes.reduce((a, b) => (b.valeur < a.valeur ? b : a)),
          max: payes.reduce((a, b) => (b.valeur > a.valeur ? b : a)),
          dernier: payes.at(-1)!,
          nbPleins: payes.length,
        }
      : null;
    unites.push({
      unite, habituelle: habituelle === null ? null : Math.round(habituelle * 10) / 10, nbMesures: mesures.length, inhabituels, alerte,
      prix: prix && { ...prix, min: { valeur: arrondi(prix.min.valeur), date: prix.min.date }, max: { valeur: arrondi(prix.max.valeur), date: prix.max.date }, dernier: { valeur: arrondi(prix.dernier.valeur), date: prix.dernier.date } },
    });
  }

  const parMois: AnalyseEnergie['parMois'] = [];
  const [a, m] = aujourdhui.slice(0, 7).split('-').map(Number) as [number, number];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    const cle = d.toISOString().slice(0, 7);
    const duMois = pleins.filter((p) => p.date.startsWith(cle));
    const quantite: Record<string, number> = {};
    for (const p of duMois) quantite[p.unite] = Math.round(((quantite[p.unite] ?? 0) + p.quantite) * 10) / 10;
    parMois.push({ mois: cle, centimes: duMois.reduce((s, p) => s + (p.centimes ?? 0), 0), quantite });
  }
  return { unites, parMois, explication: regles.explication };
}
