import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe('agenda du garage', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-agenda-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it("élargit l'horizon sans perdre les échéances dépassées, et ignore les véhicules à l'étude", () => {
    const court = app.rappels();
    const long = app.rappels(730);
    expect(long.length).toBeGreaterThanOrEqual(court.length);
    expect(long.every((r) => r.joursRestants <= 730)).toBe(true);
    expect(long.map((r) => r.date)).toEqual([...long.map((r) => r.date)].sort());
    const etude = app.vehicules().filter((v) => v.usage === 'etude').map((v) => v.id);
    expect(long.some((r) => etude.includes(r.vehiculeId))).toBe(false);
  });

  it('un pense-bête daté apparaît dans l’agenda du garage', () => {
    const v = app.vehicules().find((x) => x.plaque === 'FN-318-QR')!;
    app.cockpit.noterPenseBete(v.id, 'Changer les essuie-glaces', '2027-09-01', null);
    expect(app.rappels(730).some((r) => r.libelle === 'Pense-bête : Changer les essuie-glaces' && r.date === '2027-09-01')).toBe(true);
    expect(app.rappels().some((r) => r.libelle.includes('essuie-glaces'))).toBe(false); // au-delà de 6 mois
  });
});
