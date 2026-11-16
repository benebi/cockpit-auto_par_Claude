import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

describe("rappels d'entretien personnalisés", () => {
  let dossier: string;
  let app: Application;
  let id: string;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-intervalles-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
    id = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!.id;
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));
  const vidange = () => app.entretien(id).composants.find((c) => c.id === 'vidange')!;

  it("calcule la prochaine échéance depuis la dernière facture et l'ajoute aux échéances", () => {
    app.definirIntervalle(id, 'vidange', '6', '10000');
    const v = vidange();
    expect(v.repere).toMatchObject({ mois: 6, km: 10000, personnel: true });
    expect(v.prochaine).toEqual({ date: '2026-11-20', km: 96120 }); // facture du 20/05/2026 à 86 120 km
    expect(v.statut).toBe('a_jour');
    const e = app.tableauDeBord(id).echeances.find((x) => x.libelle.startsWith('Vidange'));
    // La démo roule environ 65 km par jour depuis l'été : les 96 120 km sont atteints avant la date (vers le 24/10).
    expect(e).toMatchObject({ date: '2026-10-24', joursRestants: -19 });
    // En retard, la vidange reste au calendrier : demain matin, « à faire dès que possible ».
    expect(app.agenda(id).replace(/\r\n /g, '')).toContain('en retard\\, à faire dès que possible');
    expect(app.agenda(id)).toContain('Vidange et filtre à huile');
  });

  it("signale un rappel dépassé comme le vôtre, sans parler du carnet constructeur", () => {
    app.definirIntervalle(id, 'vidange', '5', '');
    expect(vidange().statut).toBe('a_verifier');
    expect(vidange().raison).toMatch(/au-delà de votre rappel \(5 mois\)/);
    const d = app.tableauDeBord(id);
    const a = [d.prioritaire, ...d.suivantes, ...d.autres].find((x) => x?.id === 'entretien-vidange');
    expect(a?.titre).toMatch(/échéance de votre rappel est atteinte/);
  });

  it('revient au repère général quand mois et km sont vides', () => {
    app.definirIntervalle(id, 'vidange', '', '');
    expect(vidange().repere?.personnel ?? false).toBe(false);
    expect(app.tableauDeBord(id).echeances.some((x) => x.libelle.includes('votre rappel'))).toBe(false);
  });

  it('refuse un organe inconnu ou une valeur invalide', () => {
    expect(() => app.definirIntervalle(id, 'turbo', '6', '')).toThrow(/Organe inconnu/);
    expect(() => app.definirIntervalle(id, 'vidange', '-3', '')).toThrow(/nombre entier/);
    expect(() => app.definirIntervalle(id, 'vidange', '1,5', '')).toThrow(/nombre entier/);
  });
});
