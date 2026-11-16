/**
 * Quand prévenir : pour chaque échéance datée, une alerte quatre semaines avant (le temps de prendre rendez-vous),
 * puis deux semaines avant. Fonction pure, sans horloge ni interface : le fichier de calendrier s'en sert aujourd'hui,
 * et une application installée depuis un store y branchera les notifications locales du téléphone.
 */
export interface EcheanceDatee { libelle: string; date: string; /** Date estimée d'après le rythme de roulage (échéance en kilomètres) : dite « vers le ». */ estimee?: boolean; /** Échéance tirée d'une réponse « à peu près » : dite au mois, sans jour. */ auMois?: boolean }

export interface Alerte {
  /** Stable pour une même voiture, une même échéance et une même avance : sert à ne pas programmer deux fois la même. */
  id: string;
  vehiculeId: string;
  /** Jour où prévenir (AAAA-MM-JJ). */
  date: string;
  /** Jour de l'échéance elle-même. */
  echeance: string;
  joursAvant: number;
  /** Phrase complète, lisible seule dans une notification : quoi, quelle voiture, avant quand. */
  titre: string;
  /** Le délai restant, en clair. */
  texte: string;
}

/** Avances des alertes, en jours : quatre semaines, puis deux. */
export const AVANCES_ALERTES = [28, 14] as const;

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const jourLong = (iso: string) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const reculer = (iso: string, jours: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - jours * 86_400_000).toISOString().slice(0, 10);

/**
 * Titre d'une échéance, tel qu'il s'affiche dans un calendrier ou une notification. La préposition suit le sens :
 * une obligation se fait « avant le », une validité court « jusqu'au », une fin de contrat ou une note tombe « le ».
 */
export function titreEcheance(e: EcheanceDatee, voiture: string): string {
  const quand = e.auMois ? ` · en ${MOIS[Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}`
    : /\(à partir du /i.test(e.libelle) ? ''
    : /^validité/i.test(e.libelle) ? ` · jusqu’au ${jourLong(e.date)}`
    : /^(fin |note)/i.test(e.libelle) ? ` · le ${jourLong(e.date)}`
    : /^faire contrôler/i.test(e.libelle) || e.estimee ? ` · vers le ${jourLong(e.date)}`
    : /contrôle technique|contre-visite/i.test(e.libelle) ? ` · au plus tard le ${jourLong(e.date)}`
    : ` · avant le ${jourLong(e.date)}`;
  // « (repère courant) » sert à l'écran de réglage, pas dans une notification.
  return `${e.libelle.replace(/ \((?:repère courant|votre rappel)\)$/, '')} · ${voiture}${quand}`;
}

const joursEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const delai = (jours: number) => (jours % 7 === 0 && jours >= 14 ? `dans ${jours / 7} semaines` : jours === 0 ? 'aujourd’hui' : jours === 1 ? 'demain' : `dans ${jours} jours`);

/**
 * Alertes à programmer pour une voiture, dans l'ordre des dates.
 * Avec `aPartirDe` (aujourd'hui), on ne rend que ce qui peut encore servir : les avances dont le jour est passé sont
 * laissées de côté ; si toutes le sont et que l'échéance est encore devant, une seule alerte reste, la veille
 * (ou le jour même si l'échéance est demain ou aujourd'hui). Une échéance déjà dépassée n'a plus d'alerte : l'appli le dit à l'écran.
 * Sans `aPartirDe`, toutes les avances sont rendues.
 */
export function alertesEcheances(vehiculeId: string, voiture: string, echeances: EcheanceDatee[], aPartirDe?: string, avances: readonly number[] = AVANCES_ALERTES): Alerte[] {
  return echeances
    .flatMap((e) => {
      const une = (joursAvant: number): Alerte => ({
        id: `${vehiculeId}|${e.libelle}|${e.date}|${joursAvant}`,
        vehiculeId, date: reculer(e.date, joursAvant), echeance: e.date, joursAvant,
        titre: titreEcheance(e, voiture),
        texte: `${e.libelle.replace(/ \((repère courant|votre rappel)\)/, '')} : ${delai(joursAvant)}`,
      });
      if (!aPartirDe) return avances.map(une);
      const reste = joursEntre(aPartirDe, e.date);
      if (reste < 0) return [];
      const utiles = avances.filter((a) => a <= reste);
      return utiles.length ? utiles.map(une) : [une(Math.min(1, reste))];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
