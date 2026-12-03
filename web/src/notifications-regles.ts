import { dureeFr, retardFr } from '../../src/core/essentiel.js';
/**
 * Règles des notifications locales, sans dépendance au navigateur (testées à part).
 * Une échéance est signalée au plus deux fois : quand elle entre dans les 7 derniers jours, puis si elle est dépassée.
 * Le texte ne contient que le libellé de l'échéance et la marque et le modèle du véhicule : ni plaque, ni VIN, ni contenu de document.
 */
export interface EcheanceANotifier { vehiculeId: string; vehicule: string; libelle: string; date: string; joursRestants: number; auMois?: boolean; desQuePossible?: boolean }
export type EtatNotifications = Record<string, 'proche' | 'depassee'>;

export const SEUIL_JOURS = 7;
/** Au-delà, une échéance dépassée depuis longtemps n'est plus signalée (elle reste dans l'agenda). */
export const RETARD_MAX_JOURS = 30;

// « Dès que possible » n'a pas de date propre (il est daté du jour) : sa clé n'en porte pas, sinon il reviendrait chaque jour.
export const cleEcheance = (e: EcheanceANotifier) => (e.desQuePossible ? `${e.vehiculeId}|${e.libelle}|des-que-possible` : `${e.vehiculeId}|${e.libelle}|${e.date}`);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Retire la plaque (format SIV ou FNI) d'un nom de véhicule du type « PEUGEOT 308 FN-318-QR ». */
export const sansPlaque = (nom: string) => nom.replace(/\s*\b[A-Z]{2}-\d{3}-[A-Z]{2}\b|\s*\b\d{1,4}\s?[A-Z]{1,3}\s?\d{2,3}\b/g, '').trim() || 'Votre véhicule';

const nom = (libelle: string) => libelle.replace(/ \((?:repère courant|votre rappel)\)$/, '');

export function aNotifier(echeances: EcheanceANotifier[], etat: EtatNotifications): { notifications: { cle: string; titre: string; corps: string }[]; etat: EtatNotifications } {
  const suivant: EtatNotifications = {};
  const notifications: { cle: string; titre: string; corps: string }[] = [];
  const actives = new Set(echeances.map(cleEcheance));
  // On ne garde que l'état des échéances encore connues : une échéance passée ou annulée sort de la mémoire.
  for (const [cle, v] of Object.entries(etat)) if (actives.has(cle)) suivant[cle] = v;
  for (const e of echeances) {
    const cle = cleEcheance(e);
    const quand = e.date.split('-').reverse().join('/');
    // Une échéance dite au mois n'a pas de jour : « en novembre 2026 », jamais « le 01/11/2026 ».
    const quandDit = e.auMois ? `en ${MOIS[Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}` : `le ${quand}`;
    if (e.desQuePossible) {
      if (!suivant[cle]) { notifications.push({ cle, titre: `À faire dès que possible : ${e.libelle}`, corps: `${sansPlaque(e.vehicule)} · au prochain passage au garage` }); suivant[cle] = 'proche'; }
      continue;
    }
    if (e.joursRestants < 0 && e.joursRestants >= -RETARD_MAX_JOURS && suivant[cle] !== 'depassee') {
      notifications.push({ cle, titre: `Échéance dépassée : ${nom(e.libelle)}`, corps: `${sansPlaque(e.vehicule)} · prévue ${quandDit}${e.auMois ? '' : `, ${retardFr(e.joursRestants)}`}` });
      suivant[cle] = 'depassee';
    } else if (e.joursRestants >= 0 && e.joursRestants <= SEUIL_JOURS && !suivant[cle]) {
      notifications.push({ cle, titre: `Échéance proche : ${nom(e.libelle)}`, corps: `${sansPlaque(e.vehicule)} · ${quandDit}${e.auMois ? '' : e.joursRestants === 0 ? ", c'est aujourd'hui" : `, ${e.joursRestants === 1 ? 'demain' : dureeFr(e.joursRestants)}`}` });
      suivant[cle] = 'proche';
    }
  }
  return { notifications, etat: suivant };
}
