import { createHash } from 'node:crypto';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';
import type { Manifest } from '../src/sauvegarde.js';

/**
 * Une sauvegarde abîmée (coupée pendant un transfert, quelques octets altérés) ne se restaure jamais à moitié :
 * soit elle est refusée avec un message, soit elle redonne exactement les mêmes rappels. Et une sauvegarde venue
 * d’une version plus récente de l’appli ne casse pas l’essentiel.
 */
const horloge = () => new Date('2026-11-15T10:00:00Z');
const appMemoire = () => new ApplicationCommune({
  journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
  lecteur: { pdf: async () => [], ocr: async () => { throw new Error("pas d'OCR"); } }, horloge, differer: () => {},
});
const source = appMemoire();
const id = (source.creerVehicule({ marque: 'Renault', modele: 'Clio', km: '95 000', miseEnCirculation: '10/02/2018' }) as { vehiculeId: string }).vehiculeId;
source.declarerEntretien(id, { type: 'vidange', date: '2026-05-10', km: '90 000' });
source.declarerEntretien(id, { type: 'ct-validite', date: '2027-02-09' });
source.declarerEntretien(id, { type: 'pneus-mesure', date: '2026-11-01', mm: '5', ou: 'tous' });
source.declarerEntretien(id, { type: 'plaquettes-inconnu' });
const bonne = source.sauvegarde();
const essentiel = (a: ApplicationCommune) => JSON.stringify(a.tableauDeBord(id).essentiel);

/** Suite pseudo-aléatoire rejouable. */
function alea(graine: number) { let s = graine; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

async function restaurerOuRefuser(zip: Uint8Array, cas: string) {
  const cible = appMemoire();
  let erreur: unknown = null;
  try { await cible.restaurer(zip); } catch (e) { erreur = e; }
  if (erreur) {
    // Refusée : un message pour l’utilisateur, et rien d’écrit.
    expect((erreur as Error).message.length, cas).toBeGreaterThan(10);
    expect((erreur as Error).message, cas).not.toMatch(/undefined|Cannot read|is not a function|TypeError/);
    expect(cible.estVide(), cas).toBe(true);
    expect(cible.coffre.noms(), cas).toEqual([]);
    // Et le téléphone reste utilisable : la bonne sauvegarde se restaure ensuite.
    await cible.restaurer(bonne);
  }
  expect(essentiel(cible), cas).toBe(essentiel(source));
}

describe('sauvegarde abîmée', () => {
  it('coupée à n’importe quel endroit : refusée proprement, jamais restaurée à moitié', async () => {
    const tirer = alea(20261115);
    const coupes = [0, 1, 4, 22, bonne.length - 1, bonne.length - 22, ...Array.from({ length: 25 }, () => Math.floor(tirer() * bonne.length))];
    for (const n of coupes) await restaurerOuRefuser(bonne.slice(0, n), `coupée à ${n} octets sur ${bonne.length}`);
  });

  it('quelques octets altérés : refusée, ou restaurée à l’identique', async () => {
    const tirer = alea(7);
    for (let i = 0; i < 60; i++) {
      const copie = bonne.slice();
      const ou = Math.floor(tirer() * copie.length);
      copie[ou] = copie[ou]! ^ (1 << Math.floor(tirer() * 8));
      await restaurerOuRefuser(copie, `octet ${ou} altéré`);
    }
  });

  it('ce n’est pas une sauvegarde (photo, texte, fichier vide) : refusé avec un message', async () => {
    for (const [nom, o] of [['vide', new Uint8Array()], ['texte', strToU8('bonjour')], ['jpeg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70])]] as const) {
      const cible = appMemoire();
      await expect(cible.restaurer(o), nom).rejects.toThrow(/.{10,}/);
      expect(cible.estVide(), nom).toBe(true);
    }
  });
});

describe('sauvegarde d’une version plus récente de l’appli', () => {
  const sha = (o: Uint8Array) => createHash('sha256').update(o).digest('hex');
  it('une information que cette version ne connaît pas : refusée en disant de mettre l’appli à jour, rien n’est écrit', async () => {
    const c = unzipSync(bonne);
    const entrees = new TextDecoder().decode(c['journal.jsonl']).split('\n').map((l) => JSON.parse(l) as Record<string, any>);
    const modele = entrees.find((e) => e.type === 'assertion' && e.assertion.valeur?.type === 'texte') ?? entrees.find((e) => e.type === 'assertion')!;
    entrees.push({ ...modele, seq: entrees.length + 1, assertion: { ...modele.assertion, id: 'as_futur', predicat: 'futur.information_inconnue', valeur: { type: 'texte', texte: 'valeur d’une version future' }, champFutur: 42 } });
    const journal = strToU8(entrees.map((e) => JSON.stringify(e)).join('\n'));
    const manifest: Manifest = JSON.parse(new TextDecoder().decode(c['manifest.json']));
    manifest.nbEntrees = entrees.length;
    manifest.fichiers = manifest.fichiers.map((f) => (f.chemin === 'journal.jsonl' ? { chemin: f.chemin, sha256: sha(journal), octets: journal.length } : f));
    const cible = appMemoire();
    await expect(cible.restaurer(zipSync({ ...c, 'journal.jsonl': journal, 'manifest.json': strToU8(JSON.stringify(manifest)) }))).rejects.toThrow('Cette sauvegarde vient d’une version plus récente de l’application');
    expect(cible.estVide()).toBe(true);
    // Le téléphone reste utilisable, et la sauvegarde de sa propre version se restaure.
    await cible.restaurer(bonne);
    expect(essentiel(cible)).toBe(essentiel(source));
  });
});
