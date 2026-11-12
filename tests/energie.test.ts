import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { analyserEnergie } from '../src/core/energie.js';

const AUJ = '2026-11-12';
const REGLES = { seuilSurconsommation: 0.2, mesuresMin: 4, explication: 'constat' };
function vehicule() {
  const horloge = () => new Date(`${AUJ}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 GO"] });
  c.confirmerVehicule(r.vehiculeId!);
  const v = r.vehiculeId!;
  let km = 60000;
  let jour = 1;
  /** Un plein de `litres` après 600 km ; le premier ne fait qu'ouvrir la série. */
  const plein = (litres: number, euros = 70) => {
    const mois = String(1 + Math.floor((jour - 1) / 28)).padStart(2, '0');
    const j = String(((jour - 1) % 28) + 1).padStart(2, '0');
    c.noter(`plein ${litres} L ${euros} € à ${km.toLocaleString('fr-FR').replace(/\s/g, ' ')} km le ${j}/${mois}/2026`, v);
    km += 600;
    jour += 20;
  };
  return { c, v, plein, analyse: () => analyserEnergie(c.etat(), v, AUJ, REGLES) };
}

describe("analyse de l'énergie", () => {
  it('établit une consommation habituelle (médiane) et signale une mesure inhabituelle, sans alerte pour un plein isolé', () => {
    const { plein, analyse } = vehicule();
    [40, 36, 36, 36, 46, 36].forEach((l) => plein(l));
    const u = analyse().unites[0]!;
    expect(u.nbMesures).toBe(5);
    expect(u.habituelle).toBe(6);
    expect(u.inhabituels).toHaveLength(1);
    expect(u.inhabituels[0]!.ecartPourcent).toBe(28);
    expect(u.alerte).toBeNull();
  });

  it("alerte quand les deux dernières mesures dépassent nettement l'habitude", () => {
    const { plein, analyse } = vehicule();
    [40, 36, 36, 36, 36, 46, 48].forEach((l) => plein(l));
    const u = analyse().unites[0]!;
    expect(u.alerte).not.toBeNull();
    expect(u.alerte!.mesures).toHaveLength(2);
    expect(u.alerte!.ecartPourcent).toBeGreaterThanOrEqual(20);
  });

  it("s'abstient avec trop peu de mesures", () => {
    const { plein, analyse } = vehicule();
    [40, 36, 50, 52].forEach((l) => plein(l));
    const u = analyse().unites[0]!;
    expect(u.habituelle).toBeNull();
    expect(u.inhabituels).toEqual([]);
    expect(u.alerte).toBeNull();
  });

  it('résume le prix payé et les dépenses des 12 derniers mois', () => {
    const { plein, analyse } = vehicule();
    plein(40, 70);
    plein(40, 80);
    const a = analyse();
    const p = a.unites[0]!.prix!;
    expect(p.nbPleins).toBe(2);
    expect(p.moyen).toBe(1.875);
    expect(p.min.valeur).toBe(1.75);
    expect(p.max.valeur).toBe(2);
    expect(a.parMois).toHaveLength(12);
    expect(a.parMois.at(-1)!.mois).toBe('2026-11');
    expect(a.parMois.reduce((s, m) => s + m.centimes, 0)).toBe(15000);
  });
});
