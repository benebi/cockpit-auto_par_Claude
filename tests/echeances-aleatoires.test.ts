import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/**
 * Le moteur d'échéances mis à l'épreuve de centaines d'histoires tirées au hasard (dates, kilométrages, entretiens,
 * mois qui passent). Le hasard est rejouable : chaque histoire porte un numéro, cité dans le message d'échec.
 * Ce qui doit toujours tenir, quoi qu'il arrive :
 *  1. aucun texte absurde : « dans 0 km », « dans 0 jours », un nombre négatif, NaN, undefined, une date invalide ;
 *  2. une ligne en retard ne dit jamais « dans … », une ligne à jour ne dit jamais « dépassé » ni « maintenant » ;
 *  3. une échéance datée dit le bon nombre de jours, et une date passée n'est jamais annoncée comme à venir ;
 *  4. une alerte n'est jamais dans le passé, ni après son échéance ;
 *  5. « Prochain entretien » n'apparaît que si rien n'est à prévoir ;
 *  6. le temps qui passe, sans rien faire, n'arrange jamais une échéance ;
 *  7. la sécurité d'abord : s'il y a une action de sécurité, c'est elle qui est en tête.
 */
function hasard(graine: number) {
  let a = graine >>> 0;
  const suivant = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { entre: (min: number, max: number) => min + Math.floor(suivant() * (max - min + 1)), chance: (p: number) => suivant() < p, parmi: <T,>(l: readonly T[]): T => l[Math.floor(suivant() * l.length)]! };
}
const JOUR = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const ecart = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / JOUR);
const propre = (s: string) => s.replace(/[  ]/g, ' ');
const RANG = { ok: 0, bientot: 1, depasse: 2 } as const;

describe('échéances : histoires tirées au hasard', () => {
  const dossiers: string[] = [];
  afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

  const HISTOIRES = 240;
  it(`${HISTOIRES} histoires, cinq moments chacune : les sept règles tiennent toujours`, () => {
    let controles = 0;
    for (let graine = 1; graine <= HISTOIRES; graine++) {
      const h = hasard(graine);
      const depart = Date.UTC(h.entre(2024, 2028), h.entre(0, 11), h.entre(1, 28));
      const horloge = { t: depart };
      const dossier = mkdtempSync(join(tmpdir(), 'cockpit-hasard-'));
      dossiers.push(dossier);
      const app = new Application(dossier, () => new Date(horloge.t + 10 * 3_600_000));
      const kmDepart = h.chance(0.8) ? h.entre(3_000, 260_000) : null;
      const parJour = h.entre(5, 90);
      const energie = h.parmi(['ES', 'GO', 'EH', 'EL', ''] as const);
      const id = app.creerVehicule({
        marque: 'Renault', modele: 'Clio', energie,
        ...(kmDepart !== null ? { km: String(kmDepart) } : {}),
        ...(h.chance(0.6) ? { miseEnCirculation: iso(depart - h.entre(30, 7300) * JOUR) } : {}),
      }).vehiculeId;
      const histoire: string[] = [`voiture ${energie || 'sans énergie'} ${kmDepart ?? 'sans compteur'} km`];
      const tenter = (quoi: string, faire: () => unknown) => { try { faire(); histoire.push(quoi); } catch { /* refus légitime (kilométrage incohérent, dispense, électrique) : l'histoire continue */ } };
      const entretien = (maintenant: number) => {
        const ilYA = h.entre(0, 900);
        const date = iso(maintenant - ilYA * JOUR);
        const km = kmDepart !== null && h.chance(0.7) ? String(Math.max(0, kmDepart + Math.round(((maintenant - depart) / JOUR - ilYA) * parJour))) : '';
        const ou = h.parmi(['tous', 'avant', 'arriere'] as const);
        const type = h.parmi(['vidange', 'ct', 'ct-validite', 'plaquettes', 'plaquettes-mesure', 'pneus', 'pneus-mesure', 'vidange-inconnu', 'pneus-inconnu'] as const);
        const corps: Record<string, unknown> = type === 'ct-validite' ? { type, date: iso(maintenant + h.entre(-400, 700) * JOUR) }
          : type.endsWith('-mesure') ? { type, date, km, ou, mm: String(h.entre(0, type === 'pneus-mesure' ? 80 : 120) / 10) }
            : { type, date, km, ou };
        tenter(`${type} ${JSON.stringify(corps)}`, () => app.declarerEntretien(id, corps));
      };
      for (let i = h.entre(0, 5); i > 0; i--) entretien(depart);
      if (h.chance(0.3)) tenter('rappel de vidange réglé', () => app.definirIntervalle(id, 'vidange', String(h.parmi([12, 24])), String(h.parmi([10_000, 15_000, 20_000, 30_000]))));

      let avant: Record<string, number> | null = null;
      for (let moment = 0; moment < 5; moment++) {
        const aujourdhui = iso(horloge.t);
        const contexte = `histoire ${graine}, moment ${moment} (${aujourdhui}) : ${histoire.join(' ; ')}`;
        const tb = app.tableauDeBord(id);
        const lignes = tb.essentiel?.lignes ?? [];
        const textes = propre(JSON.stringify({ essentiel: tb.essentiel, echeances: tb.echeances, actions: [tb.prioritaire, ...tb.suivantes, ...tb.autres], garage: app.garage(), alertes: app.alertes(id), agenda: app.agenda(id) }));
        // 1. Aucun texte absurde.
        expect(textes, contexte).not.toMatch(/\bdans 0 (km|jours?|semaines?|mois|ans?)\b|dépassée? (de|depuis) 0 |\bNaN\b|undefined|Invalid Date|dans -\d|(?<![\d-])-\d[\d ]* km\b|\bil y a -/);
        for (const l of lignes) {
          const dit = propre(`${l.quand} | ${l.restant ?? ''}`);
          // 2. Le statut et les mots vont ensemble.
          if (l.statut === 'depasse') expect(l.restant ?? '', `${contexte} → ${l.cle} : ${dit}`).not.toMatch(/^dans /);
          if (l.statut === 'ok') expect(dit, `${contexte} → ${l.cle}`).not.toMatch(/dépassé|maintenant|À faire|À refaire/);
          if (l.statut === 'ok' && l.joursEstimes != null) expect(l.joursEstimes, `${contexte} → ${l.cle} : ${dit}`).toBeGreaterThan(0);
          if (l.statut === 'inconnu') expect(l.restant ?? '', `${contexte} → ${l.cle}`).not.toMatch(/^dans \d/);
        }
        // 3. Les échéances datées comptent juste ; passées, elles ne se disent jamais « dans ».
        for (const e of tb.echeances) {
          expect(e.joursRestants, `${contexte} → ${e.libelle} ${e.date}`).toBe(ecart(aujourdhui, e.date));
        }
        // 4. Les alertes sont utiles : jamais passées ; après l'échéance, seulement les relances d'une échéance dépassée.
        for (const a of app.alertes(id)) {
          expect(a.date >= aujourdhui && (a.date <= a.echeance || (a.joursAvant < 0 && a.echeance < aujourdhui)), `${contexte} → alerte ${a.date} pour ${a.echeance} : ${a.titre}`).toBe(true);
        }
        // 5. « Prochain entretien » seulement quand rien n'est à prévoir.
        if (tb.essentiel?.prochain) expect(lignes.filter((l) => l.statut === 'depasse' || l.statut === 'bientot').map((l) => l.cle), contexte).toEqual([]);
        // 6. Le temps seul n'arrange rien.
        const rangs: Record<string, number> = {};
        for (const l of lignes) if (l.statut !== 'inconnu') rangs[l.cle] = RANG[l.statut];
        if (avant) for (const [cle, rang] of Object.entries(avant)) if (rangs[cle] !== undefined) expect(rangs[cle], `${contexte} → ${cle} s'est arrangé tout seul`).toBeGreaterThanOrEqual(rang);
        // 7. La sécurité d'abord.
        const actions = [tb.prioritaire, ...tb.suivantes, ...tb.autres].filter((a): a is NonNullable<typeof a> => !!a);
        if (actions.some((a) => a.gravite === 'securite')) expect(tb.prioritaire?.gravite, `${contexte} → en tête : ${tb.prioritaire?.titre}`).toBe('securite');
        controles++;

        // Le temps passe ; parfois un geste entre deux moments (l'état de référence repart alors de zéro).
        horloge.t += h.entre(0, 420) * JOUR;
        avant = rangs;
        if (h.chance(0.35)) { entretien(horloge.t); avant = null; }
        if (kmDepart !== null && h.chance(0.3)) {
          const km = kmDepart + Math.round(((horloge.t - depart) / JOUR) * parJour);
          tenter(`compteur ${km}`, () => app.noter(`${km} km`, id));
          avant = null;
        }
      }
    }
    expect(controles).toBe(HISTOIRES * 5);
  }, 240_000);

  it('pneus sous le minimum légal : ils passent avant un contrôle technique dépassé', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-hasard-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
    const id = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES' }).vehiculeId;
    app.declarerEntretien(id, { type: 'ct', date: '2023-06-19' });
    app.declarerEntretien(id, { type: 'pneus-mesure', date: '2026-11-10', ou: 'avant', mm: '0.6' });
    const tb = app.tableauDeBord(id);
    expect(tb.prioritaire?.id).toBe('pneus-minimum');
    expect([tb.prioritaire, ...tb.suivantes].map((a) => a?.id)).toContain('ct-periodique');
  });

  it('contrôle technique : le dernier mot de l’utilisateur l’emporte, dans les deux sens', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-hasard-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-15T10:00:00Z'));
    const ct = (id: string) => app.tableauDeBord(id).echeances.find((e) => /contrôle technique/i.test(e.libelle))?.date;
    // Un vieux contrôle connu, puis « valable jusqu'au … » : il a été repassé depuis, la date dite fait foi.
    const a = app.creerVehicule({ marque: 'Renault', modele: 'Clio', energie: 'ES' }).vehiculeId;
    app.declarerEntretien(a, { type: 'ct', date: '2023-06-19' });
    expect(ct(a)).toBe('2025-06-18');
    app.declarerEntretien(a, { type: 'ct-validite', date: '2027-09-30' });
    expect(ct(a)).toBe('2027-09-30');
    // Puis un contrôle passé aujourd'hui : c'est lui qui compte.
    app.declarerEntretien(a, { type: 'ct', date: '2026-11-15' });
    expect(ct(a)).toBe('2028-11-14');
  });
});
