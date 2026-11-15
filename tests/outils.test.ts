import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { JournalSqlite } from '../src/plateforme/journalSqlite.js';
import { classer } from '../src/extraction/classifier.js';
import { lireDate, lireEntier, lireMontant, masquerVin, normaliserPlaque, vinValide } from '../src/extraction/outils.js';

describe('lecture des valeurs', () => {
  it('normalise les plaques SIV et refuse les lettres non attribuées', () => {
    expect(normaliserPlaque('gh 482 kt')).toBe('GH-482-KT');
    expect(normaliserPlaque('GH482KT')).toBe('GH-482-KT');
    expect(normaliserPlaque('OI-482-KT')).toBeNull();
    expect(normaliserPlaque('AB-000-CD')).toBeNull();
  });

  it('refuse les dates qui n\'existent pas', () => {
    expect(lireDate('15/03/2017')).toBe('2017-03-15');
    expect(lireDate('31/02/2024')).toBeNull();
  });

  it('lit les dates écrites avec des espaces ou un mois abrégé', () => {
    expect(lireDate('10 / 09 / 2026')).toBe('2026-09-10');
    expect(lireDate('10 sept. 2026')).toBe('2026-09-10');
    expect(lireDate('3 févr. 2026')).toBe('2026-02-03');
    expect(lireDate('1er janv 2026')).toBe('2026-01-01');
    // « jui » peut être juin ou juillet : pas de date plutôt qu'une date au hasard.
    expect(lireDate('3 jui 2026')).toBeNull();
  });

  it('lit les montants et les kilométrages au format français', () => {
    expect(lireMontant('1 234,56')).toBe(123456);
    expect(lireMontant('310,60')).toBe(31060);
    expect(lireEntier('78 310')).toBe(78310);
  });

  it('valide et masque les VIN', () => {
    expect(vinValide('VF1RH000123456789')).toBe(true);
    expect(vinValide('VF1RH0001234567O9')).toBe(false);
    expect(masquerVin('VF1RH000123456789')).toBe('VF1••••••••••6789');
  });
});

describe('classement', () => {
  it("s'abstient sous le seuil", () => {
    expect(classer(['Liste de courses : pain, lait']).type).toBe('inconnu');
    expect(classer(['DEVIS n° 12\nValable jusqu\'au 01/05/2026\nTotal TTC : 120,00 €']).type).toBe('devis');
  });
});

describe('journal SQLite', () => {
  it('persiste et interdit toute réécriture', () => {
    const chemin = path.join(mkdtempSync(path.join(tmpdir(), 'cockpit-')), 'journal.db');
    const j = new JournalSqlite(chemin);
    j.ajouter({ type: 'vehicule_confirme', vehiculeId: 'veh_1' });
    j.fermer();
    const relu = new JournalSqlite(chemin);
    expect(relu.toutes()).toHaveLength(1);
    relu.fermer();
    const db = new DatabaseSync(chemin);
    expect(() => db.exec('DELETE FROM journal')).toThrow(/append-only/);
    expect(() => db.exec("UPDATE journal SET type = 'x'")).toThrow(/append-only/);
    db.close();
  });
});
