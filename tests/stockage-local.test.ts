import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BASE, MESSAGE_EFFACEMENT_BLOQUE, StockageLocal, connexionPerdue } from '../web/src/local/stockage.js';
import { Instantanes } from '../src/instantanes.js';
import type { NouvelleEntree } from '../src/core/types.js';

/**
 * Stockage IndexedDB de la version téléphone (avec fake-indexeddb) : lecture paresseuse des instantanés,
 * écritures par lot, numérotation après un trou, connexion perdue, effacement bloqué par une autre fenêtre.
 */
const horloge = () => new Date('2026-11-12T10:00:00Z');
const entree = (i: number) => ({ type: 'document', id: `d${i}` }) as unknown as NouvelleEntree;
const ouvertes: StockageLocal[] = [];
const ouvrir = async () => { const s = await StockageLocal.ouvrir(); ouvertes.push(s); return s; };

/** Connexion brute à la base, comme le ferait un autre onglet ou un outil. */
const brute = () => new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open(BASE); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const ecrireBrut = async (magasin: string, valeur: unknown, cle?: string) => {
  const db = await brute();
  await new Promise<void>((ok, ko) => { const tx = db.transaction(magasin, 'readwrite'); tx.objectStore(magasin).put(valeur, cle); tx.oncomplete = () => ok(); tx.onabort = () => ko(tx.error); });
  db.close();
};
const seqs = async () => {
  const db = await brute();
  const r = await new Promise<IDBValidKey[]>((ok) => { const q = db.transaction('journal').objectStore('journal').getAllKeys(); q.onsuccess = () => ok(q.result); });
  db.close();
  return r.map(Number);
};

afterEach(async () => {
  for (const s of ouvertes.splice(0)) s.fermer('fin du test');
  await new Promise<void>((ok) => { const r = indexedDB.deleteDatabase(BASE); r.onsuccess = () => ok(); r.onerror = () => ok(); r.onblocked = () => ok(); });
});

describe('stockage local (téléphone)', () => {
  it('ne charge pas les instantanés à l’ouverture : noms et tailles connus, contenu lu à la demande puis oublié', async () => {
    const a = await ouvrir();
    const journal = a.journal(horloge);
    journal.ajouter(entree(1));
    const coffre = a.depot('coffre');
    coffre.ecrire('original.jpg', crypto.getRandomValues(new Uint8Array(50_000)));
    const inst = new Instantanes(a.depot('instantanes'), journal, coffre, horloge);
    const pris = inst.prendre(true)!;
    await a.attendre();
    expect(pris.octets).toBeGreaterThan(0);
    // Une fois écrit sur l'appareil, l'instantané quitte la mémoire.
    await new Promise((ok) => setTimeout(ok, 10));
    expect(a.depot('instantanes').lire(pris.nom)).toBeNull();
    a.fermer('réouverture');

    const b = await ouvrir();
    const depot = b.depot('instantanes');
    expect(depot.noms()).toContain(pris.nom);
    expect(depot.lire(pris.nom)).toBeNull(); // pas en mémoire
    expect(b.depot('coffre').lire('original.jpg')?.length).toBe(50_000); // les originaux, eux, le sont
    const liste = new Instantanes(depot, b.journal(horloge), b.depot('coffre'), horloge).lister();
    expect(liste[0]).toMatchObject({ nom: pris.nom, octets: pris.octets, nbEntrees: 1 });
    await depot.precharger(pris.nom);
    expect(depot.lire(pris.nom)?.length).toBe(pris.octets);
    depot.oublier(pris.nom);
    expect(depot.lire(pris.nom)).toBeNull();
  });

  it('écrit un lot en une seule transaction ; un lot refusé est signalé, jamais confirmé', async () => {
    const a = await ouvrir();
    const j = a.journal(horloge);
    a.debutLot();
    j.ajouter(entree(1));
    j.ajouter(entree(2));
    a.depot('donnees').ecrire('x.json', new TextEncoder().encode('{}'));
    await a.finLot();
    await expect(a.attendre()).resolves.toBeUndefined();
    expect(await seqs()).toEqual([1, 2]);

    // Un autre onglet a déjà pris le numéro 3 : tout le lot est annulé, et l'erreur est remontée.
    await ecrireBrut('journal', { seq: 3, le: 'x', type: 'autre' });
    a.debutLot();
    j.ajouter(entree(3));
    j.ajouter(entree(4));
    await a.finLot();
    await expect(a.attendre()).rejects.toThrow(/Enregistrement sur l'appareil impossible/);
    expect(await seqs()).toEqual([1, 2, 3]); // ni 3 bis, ni 4 : rien d'écrit à moitié
  });

  it('après un trou dans la numérotation, les écritures suivantes reprennent après le dernier numéro', async () => {
    (await ouvrir()).fermer('création de la base');
    for (const seq of [1, 2, 4]) await ecrireBrut('journal', { seq, le: '2026-01-01T00:00:00Z', type: 'document' });
    const a = await ouvrir();
    const e = a.journal(horloge).ajouter(entree(5));
    expect(e.seq).toBe(5);
    await expect(a.attendre()).resolves.toBeUndefined();
    expect(await seqs()).toEqual([1, 2, 4, 5]);
  });

  it('rouvre la base et rejoue l’écriture quand la connexion a été fermée par le système', async () => {
    const a = await ouvrir();
    (a as unknown as { db: IDBDatabase }).db.close(); // comme iOS après un long passage en arrière-plan
    a.journal(horloge).ajouter(entree(1));
    await expect(a.attendre()).resolves.toBeUndefined();
    expect(await seqs()).toEqual([1]);
    expect(connexionPerdue(new DOMException('x', 'InvalidStateError'))).toBe(true);
    expect(connexionPerdue(new DOMException('x', 'ConstraintError'))).toBe(false);
  });

  it('« Tout effacer » ne prétend pas avoir réussi quand une autre fenêtre bloque la base', async () => {
    const a = await ouvrir();
    a.journal(horloge).ajouter(entree(1));
    await a.attendre();
    const autre = await brute(); // connexion d'une autre fenêtre, qui ne se ferme pas d'elle-même
    autre.onversionchange = null;
    await expect(a.toutEffacer()).rejects.toThrow(MESSAGE_EFFACEMENT_BLOQUE);
    autre.close();
  });

  it('cesse d’écrire quand la base est supprimée depuis une autre fenêtre', async () => {
    const a = await ouvrir();
    a.journal(horloge).ajouter(entree(1));
    await a.attendre();
    await StockageLocal.effacerSansOuvrir(); // l'autre fenêtre efface : celle-ci ferme sa connexion
    a.journal(horloge).ajouter(entree(2));
    await expect(a.attendre()).rejects.toThrow(/autre fenêtre/);
  });
});
