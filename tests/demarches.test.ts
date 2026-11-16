import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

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
    expect([cockpit.prioritaire, ...cockpit.suivantes].some((a) => a?.id === 'demarche-vente')).toBe(true);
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
    // Les alertes sonnent à 9 h : deux semaines avant pour l'échéance proche.
    expect(ics).toContain('TRIGGER:-P13DT15H');
    // Aucune ligne ne dépasse 75 octets (les longues sont repliées) ; dépliée, le titre dit quoi faire et avant quand.
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l, 'utf8') <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, '')).toMatch(/SUMMARY:[^\r\n]+ · (avant le|au plus tard le|jusqu’au|le) 27 novembre 2026\r\n/);
    expect(ics).not.toContain('VF3LBYHZ8KS512345');
  });

  it('pose plusieurs alarmes selon l’échéance : contrôle à 4 et 2 semaines, papiers à 30 jours, 7 jours et la veille', async () => {
    const { alarmesAgenda } = await import('../src/app/application.js');
    expect(alarmesAgenda('Prochain contrôle technique')).toEqual(['-P28D', '-P14D']);
    expect(alarmesAgenda('Contrôle pollution complémentaire (à partir du 01/08/2026)')).toEqual(['-P28D', '-P14D']);
    expect(alarmesAgenda('Contre-visite')).toEqual(['-P14D', '-P7D', '-P1D']);
    expect(alarmesAgenda("Fin de l'attestation d'assurance")).toEqual(['-P30D', '-P7D', '-P1D']);
    expect(alarmesAgenda('Amende minorée (90 €)')).toEqual(['-P30D', '-P7D', '-P1D']);
    expect(alarmesAgenda('Vidange (repère courant)')).toEqual(['-P14D']);
    expect(alarmesAgenda('Note : penser aux pneus : hiver')).toEqual(['-P14D']);
    const ics = app.agenda(v);
    const evenements = ics.split('BEGIN:VEVENT').slice(1);
    for (const e of evenements) expect(e.split('BEGIN:VALARM').length - 1).toBe(e.split('END:VALARM').length - 1);
  });
});

describe('sinistre et destruction', () => {
  it('compte le délai de déclaration de sinistre en jours ouvrés, week-end exclu', async () => {
    const { ajouterJoursOuvres } = await import('../src/core/demarches.js');
    expect(ajouterJoursOuvres('2026-11-12', 5)).toBe('2026-11-19'); // jeudi → jeudi suivant
    expect(ajouterJoursOuvres('2026-11-14', 1)).toBe('2026-11-16'); // samedi → lundi
    app.agirDemarche(v, 'sinistre', 'ouvrir');
    expect(etape('sinistre', 'declaration').echeance).toBe('2026-11-19');
    expect(etape('sinistre', 'constat').echeance).toBeNull();
  });

  it('la destruction ne se clôt qu’avec le certificat de destruction, jamais sur simple déclaration', () => {
    app.agirDemarche(v, 'destruction', 'ouvrir');
    app.agirDemarche(v, 'destruction', 'declarer', 'remise');
    expect(etape('destruction', 'remise').statut).toBe('declaree');
    expect(app.demarches(v).find((d) => d.id === 'destruction')!.close).toBe(false);
  });

  it('chaque démarche cite sa source officielle et dit si ses références ont été relues', () => {
    const defs = JSON.parse(require('node:fs').readFileSync(join(__dirname, '../packs/fr/demarches.json'), 'utf8')).demarches;
    for (const d of defs) {
      expect(d.source).toBeTruthy();
      expect(d.lien).toMatch(/^https:\/\/www\.(service-public\.gouv\.fr|legifrance\.gouv\.fr)\//);
      // Soit relue (avec sa date), soit explicitement marquée à relire.
      expect(d.aVerifier === true || /^\d{4}-\d{2}-\d{2}$/.test(d.verifieLe)).toBe(true);
      expect(new Set(d.etapes.map((e: { id: string }) => e.id)).size).toBe(d.etapes.length);
    }
  });
});
