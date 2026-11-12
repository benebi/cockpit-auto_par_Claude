import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { nomSur, type Depot } from './depot.js';

/** Dépôt sur disque (ordinateur) : écriture atomique (fichier temporaire puis renommage). */
export class DepotDisque implements Depot {
  constructor(readonly dossier: string) {
    mkdirSync(dossier, { recursive: true });
    // Un fichier temporaire laissé par un arrêt brutal pourrait garder un contenu effacé depuis.
    for (const f of readdirSync(dossier).filter((x) => x.startsWith('.') && x.endsWith('.tmp'))) rmSync(path.join(dossier, f), { force: true });
  }
  private chemin(nom: string) {
    if (!nomSur(nom)) throw new Error(`Nom de fichier refusé : ${nom}`);
    return path.join(this.dossier, nom);
  }
  noms() {
    return existsSync(this.dossier) ? readdirSync(this.dossier).filter((f) => !f.startsWith('.') && nomSur(f)).sort() : [];
  }
  lire(nom: string) {
    if (!nomSur(nom)) return null;
    const c = path.join(this.dossier, nom);
    return existsSync(c) ? new Uint8Array(readFileSync(c)) : null;
  }
  ecrire(nom: string, octets: Uint8Array) {
    const c = this.chemin(nom);
    const tmp = path.join(this.dossier, `.${nom}.${process.pid}.tmp`);
    writeFileSync(tmp, octets);
    renameSync(tmp, c);
  }
  supprimer(nom: string) {
    if (nomSur(nom)) rmSync(path.join(this.dossier, nom), { force: true });
  }
}
