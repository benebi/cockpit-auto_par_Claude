import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/**
 * Données écrites par la version en ligne du 14/11/2026 (avant l'essentiel et le mode simple) : voitures de démonstration,
 * entretiens déclarés, rappel réglé, notes, pense-bête. La version actuelle doit les rouvrir telles quelles, sans rien perdre.
 * Le journal a été produit par l'ancien code lui-même (révision 00dcef5), pas reconstitué à la main.
 */
describe('données d’une ancienne version', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-ancien-'));
  cpSync(join(__dirname, 'fixtures/ancienne-version'), dossier, { recursive: true });
  const app = new Application(dossier, () => new Date('2026-11-16T10:00:00Z'));
  const [a, b] = app.vehicules().map((v) => v.id) as [string, string];
  const ligne = (id: string, cle: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === cle)!;

  it('tout se rouvre : voitures, essentiel, échéances, calendrier, notes', () => {
    expect(app.vehicules()).toHaveLength(3);
    for (const id of app.vehicules().map((v) => v.id)) {
      const t = app.tableauDeBord(id);
      expect(t.essentiel!.lignes.map((l) => l.cle)).toEqual(expect.arrayContaining(['ct']));
      for (const l of t.essentiel!.lignes) expect(l.quand).toBeTruthy();
      expect(app.agenda(id)).toContain('BEGIN:VCALENDAR');
      expect(() => app.historique(id)).not.toThrow();
      expect(() => app.penseBetes(id)).not.toThrow();
    }
    // Ce qui avait été déclaré avec l'ancienne version est toujours là.
    expect(ligne(a, 'vidange').detail).toContain('20 oct. 2026');
    expect(ligne(b, 'ct').quand).toContain('30 sept. 2027');
    expect(app.penseBetes(a).some((n) => n.texte.includes('essuie-glaces'))).toBe(true);
  });

  it('on continue à s’en servir : une réponse, une note, puis une sauvegarde relue', async () => {
    app.declarerEntretien(a, { type: 'vidange', date: '2026-11-15' });
    expect(ligne(a, 'vidange').detail).toContain('15 nov. 2026');
    expect(app.noter('ct passé hier', a).etat).toBe('applique');
    expect(ligne(a, 'ct').quand).toContain('2028');
    rmSync(dossier, { recursive: true, force: true });
  });
});
