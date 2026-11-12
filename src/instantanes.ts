import { ecrireJson, lireJson, type Depot } from './plateforme/depot.js';
import { creerSauvegarde } from './sauvegarde.js';
import type { Journal } from './core/journal.js';

/**
 * Instantanés automatiques : une sauvegarde complète par jour d'activité, gardée sur ce même ordinateur,
 * dans le dossier de données (rien ne sort de la machine). Les 7 plus récents sont conservés.
 * Un effacement définitif supprime tous les instantanés, puis en reprend un aussitôt :
 * un document effacé ne survit dans aucune copie automatique.
 */

export const NB_INSTANTANES = 7;
/** Délai minimal entre deux rafraîchissements de l'instantané du jour. */
export const INTERVALLE_MINUTES = 10;
const NOM = /^(\d{4}-\d{2}-\d{2})\.zip$/;

export interface Instantane {
  nom: string;
  jour: string;
  creeLe: string;
  nbEntrees: number;
  octets: number;
}

export class Instantanes {
  private dernier = 0;

  constructor(private readonly depot: Depot, private readonly journal: Journal, private readonly coffre: Depot, private readonly horloge: () => Date = () => new Date()) {}

  lister(): Instantane[] {
    return this.depot.noms()
      .filter((f) => NOM.test(f))
      .sort()
      .reverse()
      .map((nom) => {
        const meta = this.meta(nom);
        // La taille est lue dans la fiche, ou demandée au dépôt : lister ne charge jamais les copies elles-mêmes.
        const octets = meta?.octets ?? this.depot.taille?.(nom) ?? this.depot.lire(nom)?.length ?? 0;
        return { nom, jour: NOM.exec(nom)![1]!, creeLe: meta?.creeLe ?? '', nbEntrees: meta?.nbEntrees ?? 0, octets };
      });
  }

  private meta(nom: string): { creeLe: string; nbEntrees: number; octets?: number } | null {
    return lireJson<{ creeLe: string; nbEntrees: number; octets?: number }>(this.depot, nom.replace(/\.zip$/, '.json'));
  }

  /**
   * Prend (ou rafraîchit) l'instantané du jour si le journal a changé depuis le précédent,
   * au plus une fois par intervalle sauf si `forcer`. Renvoie l'instantané écrit, ou null.
   */
  prendre(forcer = false): Instantane | null {
    const maintenant = this.horloge();
    if (!forcer && maintenant.getTime() - this.dernier < INTERVALLE_MINUTES * 60_000) return null;
    const nbEntrees = this.journal.toutes().length;
    if (nbEntrees === 0) return null;
    const recent = this.lister()[0];
    if (!forcer && recent && recent.nbEntrees === nbEntrees) return null;
    const jour = maintenant.toISOString().slice(0, 10);
    const nom = `${jour}.zip`;
    const zip = creerSauvegarde(this.journal, this.coffre, jour);
    this.depot.ecrire(nom, zip);
    ecrireJson(this.depot, `${jour}.json`, { creeLe: maintenant.toISOString(), nbEntrees, octets: zip.length });
    this.dernier = maintenant.getTime();
    for (const vieux of this.lister().slice(NB_INSTANTANES)) this.retirer(vieux.nom);
    return this.lister().find((i) => i.nom === nom) ?? null;
  }

  /** Prend un instantané sans jamais interrompre l'appelant (disque plein, droits…). */
  prendreSansErreur(): void {
    try {
      this.prendre();
    } catch (e) {
      console.error('Instantané non pris :', (e as Error).message);
    }
  }

  fichier(nom: string): Uint8Array | null {
    return NOM.test(nom) ? this.depot.lire(nom) : null;
  }

  private retirer(nom: string) {
    this.depot.supprimer(nom);
    this.depot.supprimer(nom.replace(/\.zip$/, '.json'));
  }

  /** Supprime tous les instantanés (après un effacement définitif) et renvoie combien restent : 0 attendu. */
  toutEffacer(): { effaces: number; restants: number } {
    const avant = this.lister();
    for (const i of avant) this.retirer(i.nom);
    return { effaces: avant.length, restants: this.lister().length };
  }
}
