/**
 * Quand prévenir : pour chaque échéance datée, une alerte quatre semaines avant (le temps de prendre rendez-vous),
 * puis deux semaines avant. Fonction pure, sans horloge ni interface : le fichier de calendrier s'en sert aujourd'hui,
 * et une application installée depuis un store y branchera les notifications locales du téléphone.
 */
export interface EcheanceDatee { libelle: string; date: string }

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

/** Titre d'une échéance, tel qu'il s'affiche dans un calendrier ou une notification. */
export function titreEcheance(e: EcheanceDatee, voiture: string): string {
  return `${e.libelle} · ${voiture} · avant le ${jourLong(e.date)}`;
}

/**
 * Alertes à programmer pour une voiture. Avec `aPartirDe`, celles dont le jour est déjà passé sont laissées de côté
 * (une notification ne se programme pas dans le passé) ; sans lui, toutes sont rendues, dans l'ordre des dates.
 */
export function alertesEcheances(vehiculeId: string, voiture: string, echeances: EcheanceDatee[], aPartirDe?: string, avances: readonly number[] = AVANCES_ALERTES): Alerte[] {
  return echeances
    .flatMap((e) => avances.map((joursAvant) => ({
      id: `${vehiculeId}|${e.libelle}|${e.date}|${joursAvant}`,
      vehiculeId, date: reculer(e.date, joursAvant), echeance: e.date, joursAvant,
      titre: titreEcheance(e, voiture),
      texte: `${e.libelle} dans ${joursAvant / 7} semaines`,
    })))
    .filter((a) => !aPartirDe || a.date >= aPartirDe)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
