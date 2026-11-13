import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { vuePenseBetes } from '../src/core/pensebetes.js';
import { calculerCockpit } from '../src/rules/moteur.js';
import { chronologie } from '../src/core/vues.js';

const AUJ = '2026-11-12';
function vehicule() {
  const horloge = () => new Date(`${AUJ}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  const v = r.vehiculeId!;
  return { c, v, vue: () => vuePenseBetes(c.etat(), v, AUJ), cockpit: () => calculerCockpit(c.etat(), v, AUJ) };
}

describe('pense-bêtes', () => {
  it('rejoint les échéances quand il est daté, et devient une action à son échéance', () => {
    const { c, v, vue, cockpit } = vehicule();
    c.noterPenseBete(v, 'Racheter du lave-glace', '2026-12-01', null);
    c.noterPenseBete(v, 'Regonfler les pneus', '2026-11-10', null);
    c.noterPenseBete(v, 'Penser au double de clé', null, null);
    expect(vue().map((p) => p.etat)).toEqual(['du', 'a_venir', 'sans_echeance']);
    const d = cockpit();
    expect(d.echeances.map((e) => e.libelle)).toEqual(expect.arrayContaining(['Note : Racheter du lave-glace', 'Note : Regonfler les pneus']));
    const toutes = [d.prioritaire, ...d.suivantes, ...d.autres].filter(Boolean).map((a) => a!.titre);
    expect(toutes).toContain('Note : Regonfler les pneus');
    expect(toutes).not.toContain('Note : Racheter du lave-glace');
  });

  it("est dû quand le dernier kilométrage connu atteint celui prévu", () => {
    const { c, v, vue } = vehicule();
    c.noter('59 800 km le 01/11/2026', v);
    c.noterPenseBete(v, 'Vidange', null, 60000);
    expect(vue()[0]).toMatchObject({ etat: 'a_venir', kmRestants: 200 });
    c.noter('60 050 km le 10/11/2026', v);
    expect(vue()[0]!.etat).toBe('du');
  });

  it('se marque fait seulement par l’utilisateur, et cela s’annule', () => {
    const { c, v, vue, cockpit } = vehicule();
    c.noterPenseBete(v, 'Regonfler les pneus', '2026-11-10', null);
    const id = vue()[0]!.id;
    const lot = c.marquerPenseBeteFait(v, id);
    expect(vue()[0]!.etat).toBe('fait');
    expect(cockpit().echeances.some((e) => e.libelle.startsWith('Note : '))).toBe(false);
    expect(chronologie(c.etat(), v).some((e) => e.titre === 'Note faite' && e.details.some((x) => x === 'Fait : Regonfler les pneus'))).toBe(true);
    c.annulerLot(lot);
    expect(vue()[0]!.etat).toBe('du');
    expect(() => c.marquerPenseBeteFait(v, 'inconnu')).toThrow(/inconnu/);
  });
});

describe('pense-bêtes et priorités', () => {
  it("ne passe jamais devant les autres actions du véhicule", () => {
    const { c, v, cockpit } = vehicule();
    c.noter('profondeur pneus AVG 1,4 mm AVD 1,5 mm', v);
    c.noterPenseBete(v, 'Regonfler les pneus', '2026-01-01', null);
    const d = cockpit();
    const ordre = [d.prioritaire, ...d.suivantes, ...d.autres].filter(Boolean).map((a) => a!.id);
    expect(ordre.length).toBeGreaterThan(1);
    expect(ordre.at(-1)).toMatch(/^pense-bete-/);
  });
});

describe('remarques saisies dans « Noter »', () => {
  it('rejoignent les notes du cockpit, et la marquer faite retire le rappel au garage', () => {
    const { c, v, vue, cockpit } = vehicule();
    const r = c.noter('bruit à l’avant en freinant', v);
    expect(r.explication).toMatch(/vos notes, sur le cockpit/);
    const [note] = vue();
    expect(note).toMatchObject({ origine: 'remarque', texte: 'bruit à l’avant en freinant', etat: 'sans_echeance' });
    const ids = () => [cockpit().prioritaire, ...cockpit().suivantes, ...cockpit().autres].filter(Boolean).map((a) => a!.id);
    expect(ids()).toContain('symptomes');
    const lot = c.marquerPenseBeteFait(v, note!.id);
    expect(vue()[0]!.etat).toBe('fait');
    expect(ids()).not.toContain('symptomes');
    c.annulerLot(lot);
    expect(ids()).toContain('symptomes');
  });

  it('un plein ou un kilométrage ne devient pas une note', () => {
    const { c, v, vue } = vehicule();
    c.noter('91 200 km', v);
    expect(vue()).toEqual([]);
  });
});

describe('retirer puis rétablir un ajout', () => {
  it('rend au lot son état d’avant, sans rien perdre', () => {
    const { c, v, vue } = vehicule();
    const lot = c.noterPenseBete(v, 'Penser au double de clé', null, null);
    c.annulerLot(lot);
    expect(vue()).toEqual([]);
    c.retablirLot(lot);
    expect(vue().map((p) => p.texte)).toEqual(['Penser au double de clé']);
    expect(c.etat().lots.get(lot)!.etat).toBe('applique');
    c.retablirLot(lot); // sans effet sur un lot déjà actif
    expect(c.etat().lots.get(lot)!.etat).toBe('applique');
  });
});
