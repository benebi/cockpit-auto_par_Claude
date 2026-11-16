/**
 * Application installée (stores) : ce qu'il faut programmer comme notifications du téléphone, à partir des alertes
 * calculées par le cœur (src/core/alertes.ts). Fonction pure, sans téléphone ni horloge : testée à part.
 *
 * Le téléphone garde les notifications programmées même application fermée ou appareil redémarré ; à chaque
 * changement des échéances, on lui redonne la liste entière : ce qui n'a plus lieu d'être est annulé, le reste est
 * (re)programmé sous le même numéro, donc jamais en double.
 */
import { sansPlaque } from '../notifications-regles.js';

export interface AlerteAPlanifier { id: string; vehiculeId: string; date: string; titre: string; texte: string }
export interface NotificationPlanifiee { id: number; title: string; body: string; at: Date; extra: { cle: string; vehiculeId: string } }

/** Heure locale de la notification : le matin, quand on peut encore appeler un garage. */
export const HEURE_ALERTE = 9;
/** L'iPhone ne garde que 64 notifications en attente par application : on programme les plus proches. */
export const PLAFOND = 60;

/** Numéro stable d'une alerte (le téléphone exige un entier 32 bits positif) : même alerte, même numéro. */
export function numero(cle: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < cle.length; i++) { h ^= cle.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 0x7ffffffe) + 1;
}

export function planifier(alertes: AlerteAPlanifier[], enAttente: number[], maintenant: Date): { aAnnuler: number[]; aProgrammer: NotificationPlanifiee[] } {
  const aProgrammer = alertes
    .map((a) => ({
      id: numero(a.id),
      // Titre : le délai (« Vidange dans 4 semaines ») ; texte : la voiture et la date, sans la plaque (écran verrouillé).
      title: a.texte,
      body: sansPlaque(a.titre),
      at: new Date(Number(a.date.slice(0, 4)), Number(a.date.slice(5, 7)) - 1, Number(a.date.slice(8, 10)), HEURE_ALERTE, 0, 0),
      extra: { cle: a.id, vehiculeId: a.vehiculeId },
    }))
    // Une notification ne se programme pas dans le passé (alerte du jour, après 9 h : l'application est ouverte, elle l'affiche).
    .filter((n) => n.at.getTime() > maintenant.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)
    .filter((n, i, t) => i === 0 || t[i - 1]!.id !== n.id)
    .slice(0, PLAFOND);
  const voulues = new Set(aProgrammer.map((n) => n.id));
  // Le numéro 0x7fffffff est celui de la notification d'essai (pont.ts) : jamais attribué, jamais annulé ici.
  return { aAnnuler: enAttente.filter((id) => !voulues.has(id) && id !== 0x7fffffff), aProgrammer };
}
