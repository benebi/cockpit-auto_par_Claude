import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { vueBilan } from '../src/core/bilan.js';

const AUJ = '2026-11-12';
function vehicule() {
  const horloge = () => new Date(`${AUJ}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  return { c, v: r.vehiculeId!, bilan: (annee: number) => vueBilan(c.etat(), r.vehiculeId!, annee, AUJ) };
}

describe("bilan de l'année", () => {
  it("compare les dépenses à l'année précédente, poste par poste", () => {
    const { c, v, bilan } = vehicule();
    c.noter('assurance 500 € le 10/01/2025', v);
    c.noter('assurance 520 € le 10/01/2026', v);
    c.noter('péage 30 € le 03/03/2026', v);
    const b = bilan(2026);
    expect(b.depenses.totalCentimes).toBe(55000);
    expect(b.depenses.precedenteCentimes).toBe(50000);
    expect(b.depenses.parCategorie.find((x) => x.categorie === 'assurance')).toMatchObject({ centimes: 52000, precedenteCentimes: 50000 });
    expect(b.enCours).toBe(true);
    expect(b.anneesDisponibles).toEqual(expect.arrayContaining([2026, 2025]));
  });

  it("mesure les kilomètres entre relevés réels et dit sur quelle période, sans extrapoler", () => {
    const { c, v, bilan } = vehicule();
    c.noter('60 000 km le 20/12/2025', v);
    c.noter('64 000 km le 15/06/2026', v);
    const b = bilan(2026);
    // un seul relevé dans l'année : on part du dernier relevé de l'année précédente, et la période l'indique
    expect(b.kilometres).toEqual({ km: 4000, du: '2025-12-20', au: '2026-06-15' });
    c.noter('61 000 km le 15/02/2026', v);
    expect(bilan(2026).kilometres).toEqual({ km: 3000, du: '2026-02-15', au: '2026-06-15' });
    expect(bilan(2024).kilometres).toBeNull();
  });

  it("ne donne pas de coût au km sur une période trop courte", () => {
    const { c, v, bilan } = vehicule();
    c.noter('60 000 km le 01/03/2026', v);
    c.noter('assurance 500 € le 10/03/2026', v);
    c.noter('61 000 km le 01/04/2026', v);
    expect(bilan(2026).coutParKm).toBeNull();
  });
});

describe('bilan imprimable', () => {
  it("page autonome, sans script ni ressource externe, qui rappelle ses limites", async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { Application } = await import('../src/serveur/application.js');
    const { chargerDemo } = await import('../src/serveur/demo.js');
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-bilan-html-'));
    try {
      const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
      chargerDemo(app);
      const v = app.vehicules().find((x) => x.plaque === 'FN-318-QR')!;
      const html = app.bilanImprimable(v.id, 2025);
      expect(html).toContain("Bilan de l'année");
      expect(html).toContain('2025');
      expect(html).toContain('Dépenses par poste');
      expect(html).toContain('Contre-visite');
      expect(html).not.toMatch(/<script|src=|href=|https?:\/\//i);
      expect(html).not.toMatch(/VF3/);
      expect(html).toMatch(/ni une expertise du véhicule ni un justificatif fiscal/);
      expect(html).not.toContain('année en cours');
      expect(app.bilanImprimable(v.id)).toContain('année en cours');
      app.fermer();
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
