import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Etat } from '../core/etat.js';
import { construireExport, type ModeExport } from '../export.js';
import type { Depot } from './depot.js';

/** Export d'un véhicule dans un dossier de l'ordinateur (ligne de commande). */
export function exporter(etat: Etat, vehiculeId: string, coffre: Depot, cible: string, mode: ModeExport, aujourdhui: string): string[] {
  if (existsSync(cible) && readdirSync(cible).length) throw new Error(`Le dossier ${cible} existe et n'est pas vide.`);
  mkdirSync(cible, { recursive: true });
  const fichiers = construireExport(etat, vehiculeId, coffre, mode, aujourdhui);
  for (const [nom, octets] of fichiers) {
    mkdirSync(path.dirname(path.join(cible, nom)), { recursive: true });
    writeFileSync(path.join(cible, nom), octets);
  }
  return [...fichiers.keys()];
}
