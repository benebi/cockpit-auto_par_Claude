import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';
import { LIMITES_ARCHIVE, lireSauvegarde, lireSauvegardeAsync, type Manifest } from '../src/sauvegarde.js';

/**
 * Restauration de sauvegardes piégées (revue sécurité C1, E1, M1) : un original exécutable, un nom qui ne correspond
 * pas au contenu, un journal malformé ou qui ne se rejoue pas, une zip bomb. Rien ne doit être écrit.
 */
const horloge = () => new Date('2026-11-12T10:00:00Z');
const appMemoire = () => new ApplicationCommune({
  journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
  lecteur: { pdf: async () => [], ocr: async () => { throw new Error("pas d'OCR"); } }, horloge, differer: () => {},
});
const sha = (o: Uint8Array) => createHash('sha256').update(o).digest('hex');

const source = appMemoire();
chargerDemo(source);
const authentique = source.sauvegarde();

/** Refait une archive à partir de la sauvegarde authentique : journal et fichiers modifiés, manifest recalculé (comme un attaquant). */
function fabriquer(modifier: (entrees: Record<string, unknown>[], fichiers: Record<string, Uint8Array>) => void): Uint8Array {
  const c = unzipSync(authentique);
  const entrees = new TextDecoder().decode(c['journal.jsonl']).split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
  const fichiers: Record<string, Uint8Array> = {};
  for (const [k, v] of Object.entries(c)) if (k.startsWith('coffre/')) fichiers[k] = v;
  modifier(entrees, fichiers);
  const journal = strToU8(entrees.map((e) => JSON.stringify(e)).join('\n'));
  const manifest: Manifest = JSON.parse(new TextDecoder().decode(c['manifest.json']));
  manifest.nbEntrees = entrees.length;
  manifest.fichiers = [{ chemin: 'journal.jsonl', sha256: sha(journal), octets: journal.length }, ...Object.entries(fichiers).map(([chemin, o]) => ({ chemin, sha256: sha(o), octets: o.length }))];
  return zipSync({ 'journal.jsonl': journal, ...fichiers, 'manifest.json': strToU8(JSON.stringify(manifest)) });
}

async function refusee(zip: Uint8Array, motif: RegExp) {
  const cible = appMemoire();
  await expect(cible.restaurer(zip)).rejects.toThrow(motif);
  expect(cible.estVide()).toBe(true);
  expect(cible.coffre.noms()).toEqual([]);
}

describe('restauration piégée (XSS stockée)', () => {
  const charge = strToU8('<!doctype html><script>document.title="XSS"</script>');
  const svg = strToU8('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');

  it('refuse un original .html, .svg ou .js, même référencé par le journal et bien empreint', async () => {
    for (const [ext, octets] of [['.html', charge], ['.svg', svg], ['.js', strToU8('alert(1)')], ['.htm', charge], ['.xhtml', charge]] as const) {
      const h = sha(octets);
      const zip = fabriquer((entrees, fichiers) => {
        const doc = entrees.find((e) => e.type === 'document') as { document: Record<string, unknown> };
        doc.document.empreinte = h;
        doc.document.extension = ext;
        fichiers[`coffre/${h}${ext}`] = octets;
      });
      await refusee(zip, /inattendu/);
    }
  });

  it('refuse le fichier xss.zip de la revue (original HTML)', async () => {
    let zip: Uint8Array;
    try { zip = new Uint8Array(readFileSync('/home/user/revues/secu/tmp/xss.zip')); } catch { return; }
    await refusee(zip, /inattendu/);
  });

  it("refuse un original dont le nom n'est pas l'empreinte de son contenu", async () => {
    const zip = fabriquer((_, fichiers) => {
      const [nom, octets] = Object.entries(fichiers).find(([k]) => k.endsWith('.txt'))!;
      delete fichiers[nom];
      fichiers[`coffre/${'a'.repeat(64)}.txt`] = octets;
    });
    await refusee(zip, /nom ne correspond pas/);
  });

  it('refuse une page rendue qui ne correspond à aucun document du journal', async () => {
    const zip = fabriquer((_, fichiers) => { fichiers[`coffre/${'b'.repeat(64)}.page1.png`] = strToU8('png?'); });
    await refusee(zip, /aucun document/);
  });

  it('accepte la sauvegarde authentique (toutes extensions admises, noms = empreintes)', async () => {
    const cible = appMemoire();
    const r = await cible.restaurer(authentique);
    expect(r.nbEntrees).toBe(source.journal.toutes().length);
    expect(cible.garage()).toEqual(source.garage());
  });
});

describe('restauration piégée (journal malformé : mode secours évité)', () => {
  const premier = <T,>(entrees: Record<string, unknown>[], type: string) => entrees.find((e) => e.type === type) as T;
  const cas: [string, (e: Record<string, unknown>[]) => void][] = [
    ['document sans contenu', (e) => { delete premier<Record<string, unknown>>(e, 'document').document; }],
    ['lot sans identifiant', (e) => { delete premier<{ lot: Record<string, unknown> }>(e, 'lot').lot.id; }],
    ['assertion dont la valeur vaut null', (e) => { premier<{ assertion: Record<string, unknown> }>(e, 'assertion').assertion.valeur = null; }],
    ['type inconnu', (e) => { e[3] = { ...e[3], type: 'pirate' }; }],
    ['numéros non continus', (e) => { e[5] = { ...e[5], seq: 99 }; }],
    ['pages qui ne sont pas du texte', (e) => { premier<{ document: Record<string, unknown> }>(e, 'document').document.pages = [{ a: 1 }]; }],
  ];
  for (const [nom, modifier] of cas) {
    it(`refuse un journal avec ${nom}, sans rien écrire`, async () => {
      await refusee(fabriquer((entrees) => modifier(entrees)), /Journal|journal/);
    });
  }

  it('après un refus, la bonne sauvegarde se restaure normalement', async () => {
    const cible = appMemoire();
    await expect(cible.restaurer(fabriquer((e) => { e[0] = { seq: 1, le: e[0]!.le, type: 'document' }; }))).rejects.toThrow();
    await cible.restaurer(authentique);
    expect(cible.vehicules().length).toBe(source.vehicules().length);
  });

  it("le journal malformé de la revue (entrée « document » sans document) ne fait plus d'erreur 500 ensuite", async () => {
    const cible = appMemoire();
    const zip = fabriquer((e) => { e.length = 1; e[0] = { seq: 1, le: '2026-11-12T10:00:00.000Z', type: 'document' }; });
    await expect(cible.restaurer(zip)).rejects.toThrow(/Journal refusé/);
    expect(() => cible.vehicules()).not.toThrow();
  });
});

describe('base abîmée sur l’appareil (mode secours)', () => {
  const avecJournal = (entrees: unknown[]) => new ApplicationCommune({
    journal: { toutes: () => entrees as never, ajouter: () => { throw new Error('lecture seule'); }, purger: () => { throw new Error('lecture seule'); }, restaurer: () => {} },
    coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => [], ocr: async () => { throw new Error("pas d'OCR"); } }, horloge, differer: () => {},
  });

  it('controlerLisible signale un journal malformé ou troué, et accepte un journal sain', () => {
    const sain = source.journal.toutes();
    expect(() => avecJournal([...sain]).controlerLisible()).not.toThrow();
    expect(() => avecJournal([{ seq: 1, le: '2026-11-12T10:00:00Z', type: 'document' }]).controlerLisible()).toThrow(/malformée/);
    expect(() => avecJournal([sain[0], sain[2]]).controlerLisible()).toThrow(/malformée/);
  });
});

describe('zip bomb', () => {
  it('refuse en quelques millisecondes une entrée annoncée de 1,5 Go (bombe.zip de la revue)', () => {
    let zip: Uint8Array;
    try { zip = new Uint8Array(readFileSync('/home/user/revues/secu/tmp/bombe.zip')); } catch { return; }
    const t = performance.now();
    const avant = process.memoryUsage().rss;
    expect(() => lireSauvegarde(zip)).toThrow(/trop volumineuse/);
    expect(performance.now() - t).toBeLessThan(200);
    expect(process.memoryUsage().rss - avant).toBeLessThan(100 * 2 ** 20);
  });

  it('refuse une bombe fabriquée (100 Mo de zéros) avant de la décompresser', () => {
    const zero = new Uint8Array(100 * 2 ** 20);
    const zip = zipSync({ [`coffre/${'c'.repeat(64)}.jpg`]: [zero, { level: 9 }], 'manifest.json': strToU8('{}') });
    expect(zip.length).toBeLessThan(1_000_000);
    const t = performance.now();
    expect(() => lireSauvegarde(zip)).toThrow(/trop volumineuse/);
    expect(performance.now() - t).toBeLessThan(200);
  });

  it("arrête la décompression d'une entrée qui ment sur sa taille (répertoire central falsifié)", () => {
    const zero = new Uint8Array(200 * 2 ** 20);
    const zip = zipSync({ [`coffre/${'d'.repeat(64)}.jpg`]: [zero, { level: 9 }] });
    // Taille décompressée annoncée ramenée à 1 Ko, dans le répertoire central et dans l'en-tête local.
    const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    for (let i = 0; i < zip.length - 4; i++) {
      const sig = v.getUint32(i, true);
      if (sig === 0x02014b50) v.setUint32(i + 24, 1024, true);
      if (sig === 0x04034b50) v.setUint32(i + 22, 1024, true);
    }
    const t = performance.now();
    const avant = process.memoryUsage().rss;
    expect(() => lireSauvegarde(zip)).toThrow(/trop volumineuse|incohérente|lisible/);
    expect(performance.now() - t).toBeLessThan(500);
    expect(process.memoryUsage().rss - avant).toBeLessThan(100 * 2 ** 20);
  });

  it("refuse une archive qui annonce plus d'entrées que la limite, sans les lire", () => {
    const n = LIMITES_ARCHIVE.entrees + 1;
    const contenu: Record<string, Uint8Array> = {};
    for (let i = 0; i < n; i++) contenu[`coffre/${i.toString(16).padStart(64, '0')}.txt`] = new Uint8Array();
    expect(() => lireSauvegarde(zipSync(contenu, { level: 0 }))).toThrow(/trop de fichiers/);
  });

  it('la limite totale reste proportionnée à l’archive : 16 fois sa taille, au moins 64 Mo', () => {
    expect(LIMITES_ARCHIVE.total(1_000)).toBe(64 * 2 ** 20);
    expect(LIMITES_ARCHIVE.total(100 * 2 ** 20)).toBe(1600 * 2 ** 20);
  });
});

describe('performances de la sauvegarde', () => {
  it('range les originaux déjà compressés sans les recompresser, et reprend leur nom comme empreinte', () => {
    const app = appMemoire();
    const jpeg = new Uint8Array(300_000).map((_, i) => (i * 7919) % 251);
    const h = sha(jpeg);
    app.coffre.ecrire(`${h}.jpg`, jpeg);
    chargerDemo(app);
    const zip = app.sauvegarde();
    // Niveau 0 : la méthode de compression de l'entrée vaut 0 (« stored »).
    const nom = new TextEncoder().encode(`coffre/${h}.jpg`);
    let methode = -1;
    for (let i = 0; i < zip.length - 30; i++) {
      if (zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 3 && zip[i + 3] === 4 && zip[i + 30] === nom[0] && new TextDecoder().decode(zip.subarray(i + 30, i + 30 + nom.length)) === `coffre/${h}.jpg`) {
        methode = zip[i + 8]! | (zip[i + 9]! << 8);
        break;
      }
    }
    expect(methode).toBe(0);
    const { manifest } = lireSauvegarde(zip);
    expect(manifest.fichiers.find((f) => f.chemin === `coffre/${h}.jpg`)?.sha256).toBe(h);
  });

  it('le contrôle asynchrone (SHA-256 natif) donne le même résultat que le contrôle JS', async () => {
    const a = lireSauvegarde(authentique);
    const b = await lireSauvegardeAsync(authentique);
    expect(b.entrees).toEqual(a.entrees);
    expect([...b.fichiers.keys()]).toEqual([...a.fichiers.keys()]);
  });
});
