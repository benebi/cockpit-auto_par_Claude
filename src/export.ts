import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { caviarderDocument } from './caviardage.js';
import { controlerDossier } from './core/coherence.js';
import { vueEntretien } from './core/composants.js';
import { zipSync } from 'fflate';
import path from 'node:path';
import { VERSION_CATALOGUE, definition } from './core/catalogue.js';
import { assertionsDe, texteValeur, type Etat } from './core/etat.js';
import type { Assertion, Sensibilite } from './core/types.js';
import { chronologie, vueKilometrage } from './core/vues.js';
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

const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Rapport lisible et imprimable (Fichier > Imprimer > PDF) inclus dans chaque export. */
function rapportHtml(etat: Etat, vehiculeId: string, assertions: Assertion[], mode: ModeExport, aujourdhui: string): string {
  const val = (p: string) => assertions.find((a) => a.predicat === p);
  const titre = [val('vehicule.marque'), val('vehicule.modele'), val('vehicule.plaque')].filter(Boolean).map((a) => texteValeur(a!)).join(' ');
  const evts = chronologie(etat, vehiculeId).map((e) => {
    const lignes = assertions.filter((a) => a.lotId === e.lotId && !a.predicat.startsWith('vehicule.') && a.predicat !== 'document.date' && a.predicat !== 'ct.date');
    if (!lignes.length && e.titre !== 'Carte grise') return '';
    return `<tr><td>${e.date ? e.date.split('-').reverse().join('/') : '—'}</td><td>${echapper(e.titre)}</td><td>${lignes.map((a) => echapper(texteValeur(a))).join('<br>')}</td></tr>`;
  }).join('');
  const entretien = vueEntretien(etat, vehiculeId, aujourdhui).composants.filter((c) => c.derniere)
    .map((c) => `<tr><td>${echapper(c.libelle)}</td><td>${c.derniere!.date ? c.derniere!.date.split('-').reverse().join('/') : 'date inconnue'}${c.derniere!.km !== null ? ` · ${c.derniere!.km.toLocaleString('fr-FR')} km` : ''}</td><td>${c.nbInterventions}</td></tr>`).join('') || '<tr><td colspan="3">Aucune intervention prouvée</td></tr>';
  const verif = controlerDossier(etat, vehiculeId, aujourdhui);
  const symbole = { ok: '✓', attention: '!', info: 'i' } as const;
  const controle = verif.points.map((p) => `<tr><th>${symbole[p.niveau]} ${echapper(p.titre)}</th><td>${echapper(p.detail)}</td></tr>`).join('');
  const km = vueKilometrage(etat, vehiculeId, aujourdhui).releves.map((r) => `<tr><td>${r.date.split('-').reverse().join('/')}</td><td>${r.km.toLocaleString('fr-FR')} km</td><td>${r.assertion.nature === 'releve' ? 'relevé sur document' : 'déclaré'}</td></tr>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${echapper(mode === 'vendeur' ? 'Dossier vendeur' : 'Dossier complet')} — ${echapper(titre)}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:860px;margin:32px auto;padding:0 16px;color:#1d2433}h1{font-size:22px}h2{font-size:16px;margin-top:28px;border-bottom:1px solid #d9dee8;padding-bottom:4px}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #eef1f6;vertical-align:top}small{color:#5b6475}</style></head><body>
<h1>${echapper(titre || 'Véhicule')}</h1>
<small>${mode === 'vendeur' ? "Dossier vendeur : sans données personnelles du propriétaire ; VIN partiel ; originaux caviardés (nom, adresse, VIN, coordonnées masqués), carte grise exclue." : 'Dossier complet.'} Généré le ${aujourdhui.split('-').reverse().join('/')} par Cockpit automobile. Chaque ligne renvoie à un document dont l'empreinte SHA-256 figure dans manifest.json ou faits.json.</small>
<h2>Identité</h2><table>${['vehicule.marque', 'vehicule.modele', 'vehicule.plaque', 'vehicule.vin', 'vehicule.date_premiere_immatriculation', 'vehicule.energie', 'vehicule.norme_euro'].map((p) => val(p)).filter(Boolean).map((a) => `<tr><th>${echapper(definition(a!.predicat).libelle)}</th><td>${echapper(texteValeur(a!))}</td></tr>`).join('')}</table>
<h2>Historique</h2><table><tr><th>Date</th><th>Document</th><th>Contenu</th></tr>${evts}</table>
<h2>Kilométrages</h2><table>${km || '<tr><td>Aucun relevé</td></tr>'}</table>
<h2>Entretien prouvé par facture</h2><table><tr><th>Organe</th><th>Dernière intervention</th><th>Interventions</th></tr>${entretien}</table>
<h2>Contrôle de cohérence du dossier</h2><table>${controle}</table>
<small>${echapper(verif.avertissement)}</small>
<p><small>Ce dossier rapporte des documents ; il ne constitue pas une expertise de l'état du véhicule.</small></p>
</body></html>`;
}

/**
 * Export portable : JSON des faits, CSV, rapport HTML, originaux et manifest d'empreintes.
 * Le même format sert à la sauvegarde, au dossier garage et au dossier vendeur.
 */
export function construireExport(etat: Etat, vehiculeId: string, coffre: string, mode: ModeExport, aujourdhui: string): Map<string, Uint8Array> {
  const sortie = new Map<string, Uint8Array>();
  const fichiers: { chemin: string; sha256: string }[] = [];
  const ecrire = (nom: string, contenu: string | Uint8Array) => {
    const octets = typeof contenu === 'string' ? new TextEncoder().encode(contenu) : contenu;
    sortie.set(nom, octets);
    fichiers.push({ chemin: nom, sha256: sha256(Buffer.from(octets)) });
  };

  const garder = (a: Assertion) => AUTORISE[mode].includes(a.sensibilite) && !(mode === 'vendeur' && PREDICATS_EXCLUS_VENDEUR.has(a.predicat));
  const assertions = assertionsDe(etat, vehiculeId).filter(garder).map((a) => {
    if (mode === 'vendeur' && a.predicat === 'vehicule.vin' && a.valeur.type === 'texte') {
      // VIN partiel et aucun extrait brut : la preuve reste vérifiable par empreinte, sans exposer la donnée.
      return { ...a, valeur: { type: 'texte' as const, texte: masquerVin(a.valeur.texte) }, preuve: a.preuve && { ...a.preuve, extrait: '[masqué]' } };
    }
    return a;
  });

  // Originaux : le dossier complet les contient tels quels. Le dossier vendeur n'en contient que des versions
  // caviardées (nom, adresse, VIN, IBAN, téléphone, e-mail recouverts), jamais la carte grise ni les notes personnelles.
  const docsUtiles = new Set(assertions.map((a) => a.preuve?.documentId).filter(Boolean));
  const documents = [...etat.documents.values()].filter((d) => docsUtiles.has(d.id) && !d.efface && d.empreinte);
  const contenuCoffre = existsSync(coffre) ? readdirSync(coffre) : [];
  if (mode === 'complet') {
    for (const d of documents) {
      for (const source of contenuCoffre.filter((f) => f.startsWith(d.empreinte))) ecrire(`originaux/${source}`, readFileSync(path.join(coffre, source)));
    }
  } else {
    let n = 0;
    for (const d of documents.filter((x) => x.type !== 'carte_grise' && x.type !== 'attestation_assurance' && x.type !== 'texte_libre')) {
      n++;
      const base = `originaux-caviardes/${String(n).padStart(2, '0')}-${d.type}`;
      const pages = caviarderDocument(etat, coffre, d);
      for (const p of pages) {
        if (p.image) ecrire(`${base}-p${p.page}.png`, p.image);
      }
      ecrire(`${base}.txt`, pages.map((p) => (pages.length > 1 ? `--- page ${p.page} ---\n` : '') + p.texte).join('\n\n'));
    }
  }

  const preuves = [...docsUtiles].map((id) => etat.documents.get(id as string)).filter((d) => d !== undefined).map((d) => ({ id: d.id, type: d.type, sha256: d.empreinte }));
  ecrire('faits.json', JSON.stringify({ vehiculeId, mode, exporteLe: aujourdhui, versionCatalogue: VERSION_CATALOGUE, preuves, assertions }, null, 2));
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  ecrire('kilometrages.csv', csv([['date', 'km', 'nature'], ...km.releves.map((r) => [r.date, r.km, r.assertion.nature])]));
  const couts = assertions.filter((a) => a.predicat.startsWith('cout.') || a.predicat === 'paiement.confirme' || a.predicat === 'energie.plein');
  ecrire('couts.csv', csv([['date', 'type', 'detail'], ...couts.map((a) => [a.dateEffet ?? '', a.predicat, texteValeur(a)])]));
  ecrire('dossier.html', rapportHtml(etat, vehiculeId, assertions, mode, aujourdhui));
  sortie.set('manifest.json', new TextEncoder().encode(JSON.stringify({ format: 'cockpit-automobile/export@1', mode, fichiers }, null, 2)));
  return sortie;
}

export function exporter(etat: Etat, vehiculeId: string, coffre: string, cible: string, mode: ModeExport, aujourdhui: string): string[] {
  if (existsSync(cible) && readdirSync(cible).length) throw new Error(`Le dossier ${cible} existe et n'est pas vide.`);
  mkdirSync(cible, { recursive: true });
  const fichiers = construireExport(etat, vehiculeId, coffre, mode, aujourdhui);
  for (const [nom, octets] of fichiers) {
    mkdirSync(path.dirname(path.join(cible, nom)), { recursive: true });
    writeFileSync(path.join(cible, nom), octets);
  }
  return [...fichiers.keys()];
}

export function exporterZip(etat: Etat, vehiculeId: string, coffre: string, mode: ModeExport, aujourdhui: string): Uint8Array {
  return zipSync(Object.fromEntries(construireExport(etat, vehiculeId, coffre, mode, aujourdhui)));
}
