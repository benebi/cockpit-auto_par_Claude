import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

let dossier: string;
let app: Application;
let v: string;
const etape = (dem: string, id: string) => app.demarches(v).find((d) => d.id === dem)!.etapes.find((e) => e.id === id)!;

beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), 'cockpit-demarches-'));
  app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  chargerDemo(app);
  v = app.vehicules().find((x) => x.plaque === 'FN-318-QR')!.id;
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('démarches guidées', () => {
  it('une déclaration sans document reste « non prouvée » et ne clôt rien', () => {
    app.agirDemarche(v, 'vente', 'ouvrir');
    app.agirDemarche(v, 'vente', 'declarer', 'cession');
    const e = etape('vente', 'cession');
    expect(e.statut).toBe('declaree');
    expect(e.explication).toMatch(/non prouvée/);
    expect(app.demarches(v).find((d) => d.id === 'vente')!.close).toBe(false);
  });

  it('le délai de déclaration de cession court à partir de la cession', () => {
    const e = etape('vente', 'declaration');
    expect(e.echeance).toBe('2026-11-27');
    const cockpit = app.tableauDeBord(v);
    expect(cockpit.echeances.some((x) => x.date === '2026-11-27')).toBe(true);
    expect(cockpit.prioritaire?.id).toBe('demarche-vente');
  });

  it('une étape devient prouvée avec un document du coffre, et l’annulation la remet à faire', () => {
    const doc = app.dossier(v).find((d) => d.type === 'facture')!;
    const lot = app.agirDemarche(v, 'vente', 'prouver', 'assurance', doc.id);
    expect(etape('vente', 'assurance').statut).toBe('prouvee');
    expect(etape('vente', 'assurance').preuveDocument?.id).toBe(doc.id);
    app.cockpit.annulerLot(lot);
    expect(etape('vente', 'assurance').statut).toBe('a_faire');
  });

  it('refuse une preuve inconnue', () => {
    expect(() => app.agirDemarche(v, 'vente', 'prouver', 'csa', 'doc_inexistant')).toThrow();
  });

  it('vérifie le contrôle technique dans le dossier sans déclaration', () => {
    // Dernier contrôle en 2025 : trop ancien pour une vente en novembre 2026.
    expect(etape('vente', 'ct').statut).toBe('a_faire');
    expect(etape('achat', 'controle_dossier').statut).toBe('verifiee');
  });
});

describe('agenda', () => {
  it('exporte les échéances au format iCalendar avec un rappel', () => {
    const ics = app.agenda(v);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261127');
    expect(ics).toContain('TRIGGER:-P14D');
    expect(ics).not.toContain('VF3LBYHZ8KS512345');
  });
});
