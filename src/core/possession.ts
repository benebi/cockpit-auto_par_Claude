import { assertionsDe, type Etat } from './etat.js';
import { vueDepenses, vueKilometrage } from './vues.js';

/**
 * Coût total de possession : prix d'achat + dépenses connues depuis l'achat − valeur de revente estimée.
 * Les dépenses sans document ne sont pas comptées ; la revente est votre estimation, jamais une cote.
 */

export interface VuePossession {
  achat: { centimes: number; date: string | null; km: number | null; source: 'declaration' | 'depense' } | null;
  revente: { centimes: number; date: string | null } | null;
  depensesCentimes: number;
  parCategorie: { categorie: string; centimes: number }[];
  kmParcourus: number | null;
  mois: number | null;
  coutNetCentimes: number | null;
  /** Euros par kilomètre (3 décimales), seulement au-delà de 1 000 km parcourus. */
  coutParKm: number | null;
  coutMensuelCentimes: number | null;
  manque: string[];
  avertissement: string;
}

const dernier = <T extends { enregistreeLe: string }>(xs: T[]) => [...xs].sort((a, b) => a.enregistreeLe.localeCompare(b.enregistreeLe)).at(-1);

export function vuePossession(etat: Etat, vehiculeId: string, aujourdhui: string): VuePossession {
  const prix = dernier(assertionsDe(etat, vehiculeId, 'achat.prix').filter((a) => a.valeur.type === 'montant'));
  const depenseAchat = dernier(assertionsDe(etat, vehiculeId, 'cout.depense').filter((a) => a.valeur.type === 'montant' && a.valeur.categorie === 'achat'));
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  let achat: VuePossession['achat'] = null;
  const source = prix ?? depenseAchat;
  if (source && source.valeur.type === 'montant') {
    const dateA = assertionsDe(etat, vehiculeId, 'achat.date').find((d) => d.lotId === source.lotId);
    const date = dateA?.valeur.type === 'date' ? dateA.valeur.date : source.dateEffet;
    // Kilométrage à l'achat : celui déclaré avec l'achat, sinon le premier relevé dans les 60 jours qui suivent.
    const kmLot = assertionsDe(etat, vehiculeId, 'odometre.releve').find((r) => r.lotId === source.lotId);
    const proche = date ? km.releves.find((r) => r.date >= date && Date.parse(r.date) - Date.parse(date) <= 60 * 86_400_000) : undefined;
    achat = {
      centimes: source.valeur.centimes, date,
      km: kmLot?.valeur.type === 'nombre' ? kmLot.valeur.nombre : proche?.km ?? null,
      source: prix ? 'declaration' : 'depense',
    };
  }
  const rev = dernier(assertionsDe(etat, vehiculeId, 'revente.estimation').filter((a) => a.valeur.type === 'montant'));
  const revente = rev && rev.valeur.type === 'montant' ? { centimes: rev.valeur.centimes, date: rev.dateEffet } : null;

  const lignes = vueDepenses(etat, vehiculeId).lignes.filter((l) => l.categorie !== 'achat' && (!achat?.date || (l.date ?? '') >= achat.date));
  const agreg = new Map<string, number>();
  for (const l of lignes) agreg.set(l.categorie, (agreg.get(l.categorie) ?? 0) + l.centimes);
  const depensesCentimes = lignes.reduce((s, l) => s + l.centimes, 0);

  const kmParcourus = achat?.km != null && km.dernier ? Math.max(0, km.dernier.km - achat.km) : null;
  const mois = achat?.date ? Math.max(1, Math.round((Date.parse(aujourdhui) - Date.parse(achat.date)) / (30.44 * 86_400_000))) : null;
  const coutNetCentimes = achat ? achat.centimes + depensesCentimes - (revente?.centimes ?? 0) : null;
  const manque = [
    !achat && "le prix d’achat",
    achat && !achat.date && "la date d’achat",
    achat && achat.km === null && "le kilométrage à l’achat",
    !revente && 'une estimation de revente (sans elle, le véhicule est compté comme sans valeur)',
  ].filter((x): x is string => !!x);
  return {
    achat, revente, depensesCentimes,
    parCategorie: [...agreg].map(([categorie, centimes]) => ({ categorie, centimes })).sort((a, b) => b.centimes - a.centimes),
    kmParcourus, mois, coutNetCentimes,
    coutParKm: coutNetCentimes !== null && kmParcourus !== null && kmParcourus >= 1000 ? Math.round((coutNetCentimes / kmParcourus) * 10) / 1000 : null,
    coutMensuelCentimes: coutNetCentimes !== null && mois !== null ? Math.round(coutNetCentimes / mois) : null,
    manque,
    avertissement: "Calcul fondé sur vos documents et déclarations : les dépenses sans trace ne sont pas comptées, et la valeur de revente est votre estimation, pas une cote.",
  };
}
