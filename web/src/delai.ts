/**
 * Un délai dit partout de la même façon que sur le cockpit (essais à froid du 15 et 16/11/2026) :
 * « dans 3 mois », « en retard de 2 mois », jamais « dans 106 j » ni « dépassé de 77 j ».
 * Une date estimée ou donnée à peu près ne se dit jamais au jour près.
 */
import { dureeFr, retardFr } from '../../src/core/essentiel.js';

export interface QuandEcheance { joursRestants: number; estimee?: boolean | undefined; auMois?: boolean | undefined; desQuePossible?: boolean | undefined }

export function delaiFr({ joursRestants: j, estimee, auMois, desQuePossible }: QuandEcheance): string {
  if (desQuePossible) return 'dès que possible';
  if (estimee || auMois) {
    const mois = Math.round(Math.abs(j) / 30.4);
    if (mois === 0) return Math.abs(j) <= 7 && !auMois ? (j < 0 ? 'en retard de quelques jours' : 'dans quelques jours') : 'ce mois-ci';
    const t = mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
    return j < 0 ? `en retard d’environ ${t}` : `dans environ ${t}`;
  }
  if (j === 0) return 'aujourd’hui';
  if (j === 1) return 'demain';
  return j < 0 ? retardFr(j) : dureeFr(j);
}

/** Nom d'une échéance pour l'écran : sans « (repère courant) » ni « (votre rappel) », qui servent au réglage. */
/** « 90 € », « 11 500,00 € » et « 120 000 km » ne se coupent jamais en fin de ligne. */
export const insecable = (t: string) => t.replace(/(\d) (\d{3}\b)/g, '$1\u202f$2').replace(/(\d) (€|km\b|mm\b|bar\b|L\b)/g, '$1\u00a0$2');
/** Nom d'une échéance à l'écran. */
export const nomEcheance = (libelle: string) => insecable(libelle.replace(/ \((?:repère courant|conseil habituel|votre rappel)\)$/, '').replace(/^Note : /, ''));

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** La date d'une échéance : au mois si elle a été donnée à peu près, « vers le » si elle est estimée. */
export function dateEcheance(e: { date: string; estimee?: boolean | undefined; auMois?: boolean | undefined; desQuePossible?: boolean | undefined }): string {
  if (e.desQuePossible) return 'dès que possible';
  const mois = `${MOIS[Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}`;
  if (e.auMois) return `vers ${mois}`;
  const jour = Number(e.date.slice(8, 10));
  const d = `${jour === 1 ? '1er' : jour} ${mois}`;
  return e.estimee ? `vers le ${d}` : `le ${d}`;
}

/** « il y a 242 jours » écrit par le moteur devient « il y a 8 mois » : au-delà de deux mois, on ne compte plus en jours. */
export const joursEnClair = (t: string) => t.replace(/il y a (\d+) jours/g, (x, n: string) => {
  const j = Number(n);
  return j < 60 ? x : j < 700 ? `il y a ${Math.round(j / 30.4)} mois` : `il y a ${Math.round(j / 365)} ans`;
});
