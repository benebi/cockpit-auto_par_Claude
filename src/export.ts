import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { VERSION_CATALOGUE } from './core/catalogue.js';
import { assertionsDe, texteValeur, type Etat } from './core/etat.js';
import type { Assertion, Sensibilite } from './core/types.js';
import { vueKilometrage } from './core/vues.js';
import { masquerVin } from './extraction/outils.js';

export type ModeExport = 'complet' | 'vendeur';

/** Ce que chaque mode laisse sortir. Le dossier vendeur exclut l'identité, les finances détaillées et l'administratif. */
const AUTORISE: Record<ModeExport, Sensibilite[]> = {
  complet: ['identite', 'financier', 'identifiant_vehicule', 'administratif', 'technique'],
  vendeur: ['identifiant_vehicule', 'technique', 'financier'],
};

const PREDICATS_EXCLUS_VENDEUR = new Set(['titulaire.nom', 'paiement.confirme', 'facture.mention_acquittee']);

const sha256 = (contenu: string | Buffer) => createHash('sha256').update(contenu).digest('hex');
const csv = (lignes: (string | number)[][]) => lignes.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n') + '\n';

/**
 * Export portable : JSON des faits, CSV, originaux et manifest d'empreintes.
 * Le même format sert à la sauvegarde, au dossier garage et au dossier vendeur.
 */
export function exporter(etat: Etat, vehiculeId: string, coffre: string, cible: string, mode: ModeExport, aujourdhui: string): string[] {
  if (existsSync(cible) && readdirSync(cible).length) throw new Error(`Le dossier ${cible} existe et n'est pas vide.`);
  mkdirSync(path.join(cible, 'originaux'), { recursive: true });
  const fichiers: { chemin: string; sha256: string }[] = [];
  const ecrire = (nom: string, contenu: string) => {
    writeFileSync(path.join(cible, nom), contenu);
    fichiers.push({ chemin: nom, sha256: sha256(contenu) });
  };

  const garder = (a: Assertion) => AUTORISE[mode].includes(a.sensibilite) && !(mode === 'vendeur' && PREDICATS_EXCLUS_VENDEUR.has(a.predicat));
  const assertions = assertionsDe(etat, vehiculeId).filter(garder).map((a) => {
    if (mode === 'vendeur' && a.predicat === 'vehicule.vin' && a.valeur.type === 'texte') {
      // VIN partiel et aucun extrait brut : la preuve reste vérifiable par empreinte, sans exposer la donnée.
      return { ...a, valeur: { type: 'texte' as const, texte: masquerVin(a.valeur.texte) }, preuve: a.preuve && { ...a.preuve, extrait: '[masqué]' } };
    }
    return a;
  });

  // Originaux : tant que le caviardage des PDF n'existe pas, le dossier vendeur n'en contient aucun
  // (une facture porte souvent le nom et l'adresse du propriétaire). Seules leurs empreintes sont listées.
  const docsUtiles = new Set(assertions.map((a) => a.preuve?.documentId).filter(Boolean));
  const documents = mode === 'vendeur' ? [] : [...etat.documents.values()].filter((d) => docsUtiles.has(d.id));
  for (const d of documents) {
    const source = readdirSync(coffre).find((f) => f.startsWith(d.empreinte));
    if (!source) continue;
    const nom = `originaux/${source}`;
    copyFileSync(path.join(coffre, source), path.join(cible, nom));
    fichiers.push({ chemin: nom, sha256: d.empreinte });
  }

  const preuves = [...docsUtiles].map((id) => etat.documents.get(id as string)).filter((d) => d !== undefined).map((d) => ({ id: d.id, type: d.type, sha256: d.empreinte }));
  ecrire('faits.json', JSON.stringify({ vehiculeId, mode, exporteLe: aujourdhui, versionCatalogue: VERSION_CATALOGUE, preuves, assertions }, null, 2));
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  ecrire('kilometrages.csv', csv([['date', 'km', 'nature'], ...km.releves.map((r) => [r.date, r.km, r.assertion.nature])]));
  const couts = assertions.filter((a) => a.predicat.startsWith('cout.') || a.predicat === 'paiement.confirme');
  ecrire('couts.csv', csv([['date', 'type', 'montant'], ...couts.map((a) => [a.dateEffet ?? '', a.predicat, texteValeur(a)])]));
  writeFileSync(path.join(cible, 'manifest.json'), JSON.stringify({ format: 'cockpit-automobile/export@1', mode, fichiers }, null, 2));
  return [...fichiers.map((f) => f.chemin), 'manifest.json'];
}
