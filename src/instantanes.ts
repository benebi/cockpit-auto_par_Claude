import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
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
  readonly dossier: string;
  private dernier = 0;

  constructor(racine: string, private readonly journal: Journal, private readonly coffre: string, private readonly horloge: () => Date = () => new Date()) {
    this.dossier = path.join(racine, 'instantanes');
  }

  lister(): Instantane[] {
    if (!existsSync(this.dossier)) return [];
    return readdirSync(this.dossier)
      .filter((f) => NOM.test(f))
      .sort()
      .reverse()
      .map((nom) => {
        const meta = this.meta(nom);
        return { nom, jour: NOM.exec(nom)![1]!, creeLe: meta?.creeLe ?? '', nbEntrees: meta?.nbEntrees ?? 0, octets: statSync(path.join(this.dossier, nom)).size };
      });
  }

  private meta(nom: string): { creeLe: string; nbEntrees: number } | null {
    try {
      return JSON.parse(readFileSync(path.join(this.dossier, nom.replace(/\.zip$/, '.json')), 'utf8'));
    } catch {
      return null;
    }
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
    mkdirSync(this.dossier, { recursive: true });
    const zip = creerSauvegarde(this.journal, this.coffre, jour);
    const tmp = path.join(this.dossier, `.${nom}.tmp`);
    writeFileSync(tmp, zip);
    renameSync(tmp, path.join(this.dossier, nom));
    writeFileSync(path.join(this.dossier, `${jour}.json`), JSON.stringify({ creeLe: maintenant.toISOString(), nbEntrees }));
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

  fichier(nom: string): Buffer | null {
    if (!NOM.test(nom)) return null;
    const chemin = path.join(this.dossier, nom);
    return existsSync(chemin) ? readFileSync(chemin) : null;
  }

  private retirer(nom: string) {
    rmSync(path.join(this.dossier, nom), { force: true });
    rmSync(path.join(this.dossier, nom.replace(/\.zip$/, '.json')), { force: true });
  }

  /** Supprime tous les instantanés (après un effacement définitif) et renvoie combien restent : 0 attendu. */
  toutEffacer(): { effaces: number; restants: number } {
    const avant = this.lister();
    for (const i of avant) this.retirer(i.nom);
    if (existsSync(this.dossier)) for (const f of readdirSync(this.dossier).filter((x) => x.endsWith('.tmp'))) rmSync(path.join(this.dossier, f), { force: true });
    return { effaces: avant.length, restants: this.lister().length };
  }
}
