import { describe, expect, it } from 'vitest';
import { alertesEcheances } from '../src/core/alertes.js';
import { HEURE_ALERTE, numero, planifier, PLAFOND } from '../web/src/natif/plan.js';

const alertes = (echeances: { libelle: string; date: string }[], aPartirDe = '2026-11-15') => alertesEcheances('v1', 'PEUGEOT 308 FN-318-QR', echeances, aPartirDe);
const matin = new Date(2026, 10, 15, 8, 0);

describe('notifications du téléphone (application installée)', () => {
  it('programme chaque alerte du cœur à 9 h, heure du téléphone, un mois puis une semaine avant', () => {
    const plan = planifier(alertes([{ libelle: 'Contrôle technique', date: '2027-03-01' }]), [], matin);
    expect(plan.aProgrammer.map((n) => [n.at.getFullYear(), n.at.getMonth() + 1, n.at.getDate(), n.at.getHours()])).toEqual([[2027, 1, 30, HEURE_ALERTE], [2027, 2, 22, HEURE_ALERTE]]);
    // Le libellé du délai appartient au cœur (« dans 4 semaines », avec ou sans deux-points selon sa version).
    expect(plan.aProgrammer[0]!.title).toMatch(/^Contrôle technique( :)? dans (4 semaines|un mois|1 mois|30 jours)$/);
    expect(plan.aProgrammer[1]!.title).toMatch(/^Contrôle technique( :)? dans (une semaine|1 semaine|7 jours)$/);
  });

  it("n'écrit jamais la plaque dans le texte (écran verrouillé)", () => {
    const plan = planifier(alertes([{ libelle: 'Vidange', date: '2027-03-01' }]), [], matin);
    expect(plan.aProgrammer[0]!.body).toBe('Vidange · PEUGEOT 308 · avant le 1er mars 2027');
  });

  it('donne le même numéro à la même alerte, et annule celles qui ne sont plus voulues', () => {
    const avant = planifier(alertes([{ libelle: 'Vidange', date: '2027-03-01' }]), [], matin);
    const ids = avant.aProgrammer.map((n) => n.id);
    expect(planifier(alertes([{ libelle: 'Vidange', date: '2027-03-01' }]), ids, matin)).toMatchObject({ aAnnuler: [] });
    // « C'est fait » : l'échéance part à l'an prochain, les deux anciennes alertes sont annulées.
    const apres = planifier(alertes([{ libelle: 'Vidange', date: '2028-03-01' }]), ids, matin);
    expect(apres.aAnnuler).toEqual(ids);
    expect(apres.aProgrammer.map((n) => n.id)).not.toEqual(ids);
    expect(planifier([], ids, matin)).toEqual({ aAnnuler: ids, aProgrammer: [] });
  });

  it('ne programme rien dans le passé : une alerte du jour, après 9 h, est laissée à l’application ouverte', () => {
    const duJour = alertes([{ libelle: 'Vidange', date: '2026-11-22' }]); // alerte « 1 semaine » aujourd'hui
    expect(planifier(duJour, [], new Date(2026, 10, 15, 8, 0)).aProgrammer).toHaveLength(1);
    expect(planifier(duJour, [], new Date(2026, 10, 15, 10, 0)).aProgrammer).toHaveLength(0);
  });

  it('reste sous le plafond de l’iPhone en gardant les alertes les plus proches', () => {
    const beaucoup = alertes(Array.from({ length: 50 }, (_, i) => ({ libelle: `Échéance ${i}`, date: `2027-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}` })));
    const plan = planifier(beaucoup, [], matin);
    expect(plan.aProgrammer).toHaveLength(PLAFOND);
    const dernier = plan.aProgrammer.at(-1)!.at.getTime();
    expect(beaucoup.filter((a) => new Date(`${a.date}T09:00`).getTime() < dernier).length).toBeLessThanOrEqual(PLAFOND);
  });

  it('numérote en entier 32 bits strictement positif', () => {
    for (const cle of ['', 'a', 'v1|Vidange|2027-03-01|28', 'é'.repeat(500)]) {
      const n = numero(cle);
      expect(Number.isInteger(n) && n > 0 && n < 2 ** 31).toBe(true);
    }
  });
});
