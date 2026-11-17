import { describe, expect, it } from 'vitest';
import { lirePhrasesEntretien } from '../src/core/phraseEntretien.js';

/** Une intervention ancienne dite à peu près : la date proposée est celle que la phrase suggère, jamais « aujourd’hui », et toujours à confirmer. */
describe('note sur une intervention passée, date approximative', () => {
  const J = '2026-11-15';
  const lu = (p: string) => { const r = lirePhrasesEntretien(p, J); return r ? `${r.entretiens.map((e) => `${e.type}@${e.date}${e.km ? `/${e.km}` : ''}`).join('+')}${r.doute ? ' ?' : ''}` : null; };
  it.each([
    ['vidange faite en 2023', 'vidange@2023-07-01 ?'],
    ['vidange faite fin 2025', 'vidange@2025-12-15 ?'],
    ['vidange faite début 2025', 'vidange@2025-01-15 ?'],
    ['dernière vidange faite 12/2025', 'vidange@2025-12-15 ?'],
    ['vidange faite 03/2024 à 120 000 km', 'vidange@2024-03-15/120000 ?'],
    ['vidange faite cet été', 'vidange@2026-07-15 ?'],
    ['pneus changés au printemps', 'pneus@2026-04-15 ?'],
    ['pneus changés cet automne', 'pneus@2026-10-15 ?'],
    // L’année en cours, dite seule : jamais après aujourd’hui.
    ['vidange faite fin 2026', 'vidange@2026-11-15 ?'],
    ['vidange faite en 2026', 'vidange@2026-07-01 ?'],
  ])('« %s »', (phrase, attendu) => expect(lu(phrase)).toBe(attendu));

  it.each([
    'vidange faite il y a longtemps',
    'vidange faite il y a un moment',
    'plaquettes changées il y a des années',
    'vidange faite en 2031',
    'pneus changés depuis longtemps',
  ])('« %s » : du passé sans date, ou une année impossible ; rien n’est proposé', (phrase) => expect(lu(phrase)).toBeNull());

  it('« la vidange a été faite hier » : le participe « été » n’est pas une saison', () => {
    expect(lu('la vidange a été faite hier')).toBe('vidange@2026-11-14');
    expect(lu('la vidange a été faite')).toBe('vidange@null ?');
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Application } from '../src/serveur/application.js';

describe('note sur une intervention passée : ce que l’application en fait', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-passee-'));
  const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
  const id = (app.creerVehicule({ marque: 'Renault', modele: 'Clio', km: '160 000' }) as { vehiculeId: string }).vehiculeId;
  const ligne = (cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;

  it('date approximative : la note est gardée, la date est proposée « vers le », rien n’est appliqué sans un oui', () => {
    const r = app.noter('vidange faite en 2023', id);
    expect(r.explication).toBe('Ajouté à vos notes. Mettre à jour vos rappels : vidange faite vers 2023 ?');
    expect(r.proposition?.entretiens).toEqual([{ type: 'vidange', date: '2023-07-01', km: '', ou: 'tous', approx: true }]);
    expect(ligne('vidange').statut).toBe('inconnu');
  });

  it('kilométrage ancien sans date : jamais « aujourd’hui à 150 000 km » quand le compteur est à 160 000', () => {
    const r = app.noter('vidange faite vers 150000 km', id);
    expect(r.proposition).toBeUndefined();
    expect(r.explication).toContain('ajoutez la date');
    expect(ligne('vidange').statut).toBe('inconnu');
    // Le même kilométrage avec une date, même vague, se propose.
    expect(app.noter('vidange faite en mars à 150 000 km', id).explication.replace(/[\u00a0\u202f]/g, ' ')).toContain('vidange faite vers mars 2026 à 150 000 km ?');
  });

  it('« il y a longtemps » : une simple note, aucune date proposée', () => {
    const r = app.noter('vidange faite il y a longtemps', id);
    expect(r.proposition).toBeUndefined();
    expect(ligne('vidange').statut).toBe('inconnu');
    rmSync(dossier, { recursive: true, force: true });
  });
});
