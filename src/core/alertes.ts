/**
 * Quand prévenir : pour chaque échéance datée, une alerte quatre semaines avant (le temps de prendre rendez-vous),
 * puis deux semaines avant ; contre-visite, papiers et paiements suivent leur propre rythme (voir `avancesPour`). Fonction pure, sans horloge ni interface : le fichier de calendrier s'en sert aujourd'hui,
 * et une application installée depuis un store y branchera les notifications locales du téléphone.
 */
export interface EcheanceDatee { libelle: string; date: string; /** Date estimée d'après le rythme de roulage (échéance en kilomètres) : dite « vers le ». */ estimee?: boolean; /** Échéance tirée d'une réponse « à peu près » : dite au mois, sans jour. */ auMois?: boolean; /** Kilométrage visé, dit avec la date : « à 173 500 km ». */ km?: number }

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
  /** Rappel qui tombe ce jour-là par nature (« Je ne sais pas » : faire vérifier dans deux semaines) : il sonne même sans « le jour même ». */
  rappelDuJour?: true;
}

/** Avances des alertes, en jours : un mois, puis une semaine (planche validée par Ben le 17/11/2026). */
export const AVANCES_ALERTES = [30, 7] as const;
/** Contre-visite : le délai est court (deux mois au plus), on prévient deux semaines, une semaine et la veille. */
export const AVANCES_CONTRE_VISITE = [14, 7, 1] as const;
/** Papiers et paiements (assurance, amende, stationnement, démarches) : 30 jours, 7 jours et la veille. */
export const AVANCES_PAPIERS = [30, 7, 1] as const;

/**
 * Relances une fois l'échéance dépassée : une première au bout de `apresJours`, puis tous les `puisTousLesJours`,
 * `nombre` au plus programmées d'avance (le téléphone les reprogramme à chaque ouverture). `false` les coupe.
 * Réglage à soumettre à Ben : garder ces trois chiffres ici, en un seul endroit.
 */
export const RELANCES_RETARD = { apresJours: 7, puisTousLesJours: 30, nombre: 3 } as const;
export type ReglageRelances = { apresJours: number; puisTousLesJours: number; nombre: number } | false;

/** Avances adaptées à l'échéance : contrôle technique et entretien un mois puis une semaine avant, sauf contre-visite et papiers. */
export function avancesPour(libelle: string): readonly number[] {
  if (/^contre-visite/i.test(libelle)) return AVANCES_CONTRE_VISITE;
  if (/contr[ôo]le|vidange|^note|^faire |\((?:conseil habituel|votre rappel)\)$/i.test(libelle)) return AVANCES_ALERTES;
  if (/assurance|amende|stationnement|:/i.test(libelle)) return AVANCES_PAPIERS;
  return AVANCES_ALERTES;
}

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
    : /complet à refaire\)$/.test(e.libelle) ? ` · délai de contre-visite dépassé le ${jourLong(e.date)}`
    : /^validité/i.test(e.libelle) ? ` · jusqu’au ${jourLong(e.date)}`
    : /^(fin |note)/i.test(e.libelle) ? ` · le ${jourLong(e.date)}`
    : /^faire contrôler/i.test(e.libelle) || e.estimee ? ` · vers le ${jourLong(e.date)}`
    : /contrôle technique|contre-visite/i.test(e.libelle) ? ` · au plus tard le ${jourLong(e.date)}`
    : ` · avant le ${jourLong(e.date)}`;
  // « (repère courant) » sert à l'écran de réglage, pas dans une notification.
  // « à 70 000 km ou avant le 10 juillet » : le premier des deux ; une date estimée d'après le rythme découle des kilomètres (« à 173 500 km, vers le … »).
  // Une échéance au mois avec des kilomètres (dernière date estimée) : « à 97 400 km ou vers mars 2027 », jamais « en mars » comme une certitude.
  const km = e.km ? ` · à ${e.km.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} km${quand ? (e.estimee && !e.auMois ? ',' : ' ou') : ''}` : '';
  if (e.km && e.auMois) return `${e.libelle.replace(/ \((?:conseil habituel|votre rappel)\)$/, '')} · ${voiture}${km} vers ${MOIS[Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}`;
  return `${e.libelle.replace(/ \((?:conseil habituel|votre rappel)\)$/, '').replace(/^Validité du contrôle technique \(contrôle complet à refaire\)$/, 'Contrôle technique complet à refaire')} · ${voiture}${km}${km ? quand.replace(/^ · /, ' ') : quand}`;
}

const joursEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const delai = (jours: number) => (jours < 0 ? `en retard de ${-jours % 7 === 0 && -jours >= 14 ? `${-jours / 7} semaines` : `${-jours} jour${jours < -1 ? 's' : ''}`}` : jours === 30 ? 'dans un mois' : jours === 7 ? 'dans une semaine' : jours % 7 === 0 && jours >= 14 ? `dans ${jours / 7} semaines` : jours === 0 ? 'aujourd’hui' : jours === 1 ? 'demain' : `dans ${jours} jours`);

/**
 * Alertes à programmer pour une voiture, dans l'ordre des dates.
 * Avec `aPartirDe` (aujourd'hui), on ne rend que ce qui peut encore servir : les avances dont le jour est passé sont
 * laissées de côté ; si toutes le sont et que l'échéance est encore devant, une seule alerte reste, la veille
 * et le jour même (une échéance ajoutée pour demain après l'heure de l'alerte de la veille sonne quand même le jour venu).
 * Une échéance dépassée est relancée selon `relances` (voir `RELANCES_RETARD`), sans fin d'avance : seules les prochaines sont rendues.
 * Sans `aPartirDe`, toutes les avances sont rendues. Les avances suivent l'échéance (voir `avancesPour`), sauf si `avancesImposees` est donné.
 */
export function alertesEcheances(vehiculeId: string, voiture: string, echeances: EcheanceDatee[], aPartirDe?: string, avancesImposees?: readonly number[], relances: ReglageRelances = RELANCES_RETARD): Alerte[] {
  return echeances
    .flatMap((e) => {
      const avances = avancesImposees ?? avancesPour(e.libelle);
      const une = (joursAvant: number): Alerte => ({
        id: `${vehiculeId}|${e.libelle}|${e.date}|${joursAvant}`,
        vehiculeId, date: reculer(e.date, joursAvant), echeance: e.date, joursAvant,
        titre: titreEcheance(e, voiture),
        texte: `${e.libelle.replace(/ \((conseil habituel|votre rappel)\)/, '')} : ${delai(joursAvant)}`,
      });
      if (!aPartirDe) return avances.map(une);
      const reste = joursEntre(aPartirDe, e.date);
      // Dite au mois (« vidange en novembre », vignette « 11/2026 ») : pendant ce mois, c'est « ce mois-ci », pas un retard ;
      // le retard ne court qu'après la fin du mois, comme à l'écran et au calendrier.
      const finMois = e.auMois ? new Date(Date.UTC(Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)), 0)).toISOString().slice(0, 10) : null;
      if (finMois && reste < 0 && aPartirDe <= finMois) {
        return [{ ...une(0), id: `${vehiculeId}|${e.libelle}|${e.date}|ce-mois`, date: aPartirDe, texte: `${e.libelle.replace(/ \((conseil habituel|votre rappel)\)/, '')} : à faire ce mois-ci` }];
      }
      if (finMois && reste < 0) {
        if (!relances) return [];
        const retard = joursEntre(finMois, aPartirDe);
        const premiere = retard <= relances.apresJours ? relances.apresJours : relances.apresJours + Math.ceil((retard - relances.apresJours) / relances.puisTousLesJours) * relances.puisTousLesJours;
        return Array.from({ length: relances.nombre }, (_, i) => {
          const j = premiere + i * relances.puisTousLesJours;
          return { ...une(-j), id: `${vehiculeId}|${e.libelle}|${e.date}|${-j}`, date: reculer(finMois, -j), texte: `${e.libelle.replace(/ \((conseil habituel|votre rappel)\)/, '')} : en retard (prévu en ${MOIS[Number(e.date.slice(5, 7)) - 1]})` };
        });
      }
      if (reste < 0) {
        if (!relances) return [];
        // Jours de retard des relances encore à venir : 7, 37, 67… à partir d'aujourd'hui, les `nombre` prochaines.
        const retard = -reste;
        const premiere = retard <= relances.apresJours ? relances.apresJours : relances.apresJours + Math.ceil((retard - relances.apresJours) / relances.puisTousLesJours) * relances.puisTousLesJours;
        return Array.from({ length: relances.nombre }, (_, i) => une(-(premiere + i * relances.puisTousLesJours)));
      }
      const utiles = avances.filter((a) => a <= reste);
      return utiles.length ? utiles.map(une) : reste >= 1 ? [une(1), une(0)] : [une(0)];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
