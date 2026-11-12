import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { composantsDe } from '../src/core/composants.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

let dossier: string;
let app: Application;
let peugeot: string;
let zoe: string;

beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), 'cockpit-entretien-'));
  app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  chargerDemo(app);
  const vs = app.vehicules();
  peugeot = vs.find((v) => v.plaque === 'FN-318-QR')!.id;
  zoe = vs.find((v) => v.plaque === 'GK-552-ZE')!.id;
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('reconnaissance des organes', () => {
  it('rattache une ligne de facture aux bons organes', () => {
    expect(composantsDe('Remplacement disques et plaquettes avant').map((c) => c.id)).toEqual(['freins_avant']);
    expect(composantsDe('2 pneus avant 205/55 R16 91V').map((c) => c.id)).toEqual(['pneus_avant']);
    expect(composantsDe('Géométrie parallélisme').map((c) => c.id)).toEqual(['geometrie']);
  });
});

describe('suivi de l’entretien', () => {
  it('date chaque organe par sa dernière facture, avec le kilométrage du même document', () => {
    const e = app.entretien(peugeot);
    const freins = e.composants.find((c) => c.id === 'freins_avant')!;
    expect(freins.statut).toBe('a_jour');
    expect(freins.derniere?.km).toBe(77210);
    expect(freins.derniere?.documentId).toBeTruthy();
    const vidange = e.composants.find((c) => c.id === 'vidange')!;
    expect(vidange.nbInterventions).toBe(2);
  });

  it('garde une recommandation ouverte tant qu’aucune facture ne la suit, sans diagnostic', () => {
    const distribution = app.entretien(peugeot).composants.find((c) => c.id === 'distribution')!;
    expect(distribution.statut).toBe('a_verifier');
    expect(distribution.raison).toMatch(/Recommandation d'atelier non suivie/);
  });

  it('une défaillance mineure de CT ne rend pas un organe « à vérifier »', () => {
    const batterie = app.entretien(peugeot).composants.find((c) => c.id === 'batterie')!;
    expect(batterie.statut).toBe('inconnu');
    expect(batterie.defautsCt[0]?.gravite).toBe('mineure');
  });

  it('ne propose pas de vidange pour un véhicule électrique', () => {
    const e = app.entretien(zoe);
    expect(e.electrique).toBe(true);
    expect(e.composants.some((c) => c.id === 'vidange' || c.id === 'distribution')).toBe(false);
  });
});

describe('contrôle du dossier', () => {
  it('vérifie identité, kilométrage et contrôles techniques sans juger l’état du véhicule', () => {
    const c = app.controle(peugeot);
    const parId = Object.fromEntries(c.points.map((p) => [p.id, p.niveau]));
    expect(parId).toMatchObject({ identite: 'ok', contradictions: 'ok', kilometrage: 'ok', ct: 'ok' });
    expect(c.avertissement).toMatch(/pas sur l'état du véhicule/);
    expect(JSON.stringify(c)).not.toMatch(/\bsain\b/);
    expect(c.couverture?.premiereAnnee).toBe(2019);
  });

  it('un kilométrage qui recule est mis en attente et signalé comme contradiction', () => {
    const r = app.cockpit.noter('45000 km', peugeot);
    expect(r.etat).toBe('en_attente');
    const c = app.controle(peugeot);
    expect(c.points.find((p) => p.id === 'kilometrage')?.niveau).toBe('ok');
    expect(c.points.find((p) => p.id === 'contradictions')?.niveau).toBe('attention');
  });
});
