import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { chiffrerSauvegarde, dechiffrerSauvegarde, estChiffree, MotDePasseIncorrect, problemeMotDePasse, ChiffrementInvalide } from '../src/chiffrement.js';

const horloge = () => new Date('2026-11-12T10:00:00Z');
// Itérations réduites pour la vitesse des tests ; le format les enregistre, l'application utilise 600 000.
const IT = 100_000;

describe('sauvegarde protégée par mot de passe', () => {
  const dossiers: string[] = [];
  const nouveau = () => {
    const d = mkdtempSync(join(tmpdir(), 'cockpit-chiffre-'));
    dossiers.push(d);
    return new Application(d, horloge);
  };
  let source: Application;
  let zip: Uint8Array;
  let chiffre: Uint8Array;
  beforeAll(async () => {
    source = nouveau();
    chargerDemo(source);
    zip = source.sauvegarde();
    chiffre = await chiffrerSauvegarde(zip, 'Clé-du-garage 2026', IT);
  });
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

  it('chiffre réellement : aucun contenu lisible, pas un ZIP, signature reconnue', () => {
    expect(estChiffree(chiffre)).toBe(true);
    expect(estChiffree(zip)).toBe(false);
    const texte = Buffer.from(chiffre).toString('latin1');
    expect(texte).not.toContain('VF3LBYHZ8KS512345');
    expect(texte).not.toContain('journal.jsonl');
    expect(texte).not.toContain('PK\u0003\u0004');
  });

  it('le bon mot de passe rend la sauvegarde à l’identique, qui se restaure', async () => {
    const clair = await dechiffrerSauvegarde(chiffre, 'Clé-du-garage 2026');
    expect(Buffer.from(clair).equals(Buffer.from(zip))).toBe(true);
    const cible = nouveau();
    await cible.restaurer(clair);
    expect(cible.garage()).toEqual(source.garage());
  });

  it('accepte le même mot de passe saisi en Unicode décomposé (autre clavier)', async () => {
    const c = await chiffrerSauvegarde(zip, 'café-moteur', IT);
    await expect(dechiffrerSauvegarde(c, 'café-moteur')).resolves.toHaveLength(zip.length);
  });

  it('un mauvais mot de passe est refusé sans rien révéler', async () => {
    await expect(dechiffrerSauvegarde(chiffre, 'clé-du-garage 2026')).rejects.toBeInstanceOf(MotDePasseIncorrect);
    await expect(dechiffrerSauvegarde(chiffre, '')).rejects.toBeInstanceOf(MotDePasseIncorrect);
  });

  it('le moindre octet altéré (contenu ou en-tête) est détecté', async () => {
    for (const pos of [20, 30, 45, 60, chiffre.length - 1]) {
      const abime = chiffre.slice();
      abime[pos]! ^= 1;
      await expect(dechiffrerSauvegarde(abime, 'Clé-du-garage 2026')).rejects.toThrow();
    }
    await expect(dechiffrerSauvegarde(chiffre.slice(0, 40), 'Clé-du-garage 2026')).rejects.toThrow(/tronqué/);
  });

  it('deux chiffrements du même fichier diffèrent (sel et vecteur aléatoires)', async () => {
    const autre = await chiffrerSauvegarde(zip, 'Clé-du-garage 2026', IT);
    expect(Buffer.from(autre).equals(Buffer.from(chiffre))).toBe(false);
  });

  it('refuse un mot de passe trop court et vérifie la confirmation', async () => {
    expect(problemeMotDePasse('court')).toMatch(/8 caractères/);
    expect(problemeMotDePasse('assez-long', 'assez-lonG')).toMatch(/identiques/);
    expect(problemeMotDePasse('assez-long', 'assez-long')).toBeNull();
    await expect(chiffrerSauvegarde(zip, '1234567')).rejects.toBeInstanceOf(ChiffrementInvalide);
  });

  it('une sauvegarde protégée envoyée telle quelle à la restauration donne un message clair', async () => {
    await expect(nouveau().restaurer(chiffre)).rejects.toThrow(/protégée par un mot de passe/);
  });

  it('utilise 600 000 itérations par défaut', async () => {
    const c = await chiffrerSauvegarde(new Uint8Array([1, 2, 3]), 'par-defaut-ok');
    expect(new DataView(c.buffer).getUint32(17, false)).toBe(600_000);
    await expect(dechiffrerSauvegarde(c, 'par-defaut-ok')).resolves.toEqual(new Uint8Array([1, 2, 3]));
  });
});
