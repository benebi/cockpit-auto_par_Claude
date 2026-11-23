import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { dateDot, dotsDuTexte } from '../src/core/pneusAge.js';

const neuve = (modele = 'Clio', debut = '2026-11-23T10:00:00Z') => {
  let maintenant = new Date(debut);
  const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-dot-')), () => maintenant);
  const id = app.creerVehicule({ marque: 'Renault', modele }).vehiculeId;
  return { app, id, avancer: (iso: string) => { maintenant = new Date(iso); } };
};
const pneus = (app: Application, id: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'pneus')!;

describe('code DOT', () => {
  it('lit la semaine et l’année, refuse une semaine impossible ou une date à venir', () => {
    expect(dotsDuTexte('DOT 2319 avant, dot:05 21 arrière, DOT 23190')).toEqual(['2319', '0521']);
    expect(dateDot('2319', '2026-11-23')).toBe('2019-06-03');
    expect(dateDot('0121', '2026-11-23')).toBe('2021-01-04');
    expect(dateDot('6019', '2026-11-23')).toBeNull();
    expect(dateDot('0130', '2026-11-23')).toBeNull();
  });

  it('« DOT 2319 avant » noté : l’âge s’affiche, et au-delà de 6 ans le conseil de vérifier', () => {
    const { app, id } = neuve();
    expect(app.noter('DOT 2319 avant', id).explication).toBe('Ajouté à vos notes, sur le cockpit. Pneu fabriqué en juin 2019 : 7 ans, à faire vérifier.');
    expect(pneus(app, id).detail).toContain('Fabriqués en juin 2019 (DOT 2319) : 7 ans.');
    expect(pneus(app, id).detail).toContain('le caoutchouc durcit, faites-les vérifier');
  });

  it('pneus récents : l’âge sans alarme ; le plus vieux des codes notés compte', () => {
    const { app, id } = neuve();
    app.noter('DOT 1224 avant', id);
    app.noter('DOT 4523 arrière', id);
    expect(pneus(app, id).detail).toContain('Fabriqués en novembre 2023 (DOT 4523) : 3 ans.');
    expect(pneus(app, id).detail).not.toContain('caoutchouc');
  });

  it('pneus neufs notés après le code : l’ancien code ne compte plus', () => {
    const { app, id, avancer } = neuve();
    app.noter('DOT 2316 avant', id);
    avancer('2026-11-24T10:00:00Z');
    app.declarerEntretien(id, { type: 'pneus', date: '2026-11-24', remplace: true, km: '' });
    expect(pneus(app, id).detail).not.toContain('DOT 2316');
  });

  it('deux jeux : le jeu monté, le jeu rangé avec son âge et ses kilomètres', () => {
    const { app, id, avancer } = neuve('Clio', '2025-11-03T10:00:00Z');
    app.noter('compteur 50 000 km', id);
    app.noter('pneus hiver montés', id);
    app.noter('dot 4018 sur les pneus hiver', id);
    avancer('2026-04-02T10:00:00Z');
    app.noter('compteur 55 000 km', id);
    app.noter('pneus été montés', id);
    avancer('2026-11-23T10:00:00Z');
    app.noter('compteur 62 000 km', id);
    const d = pneus(app, id).detail;
    expect(d).toMatch(/Jeu été monté : environ 7\s000 km roulés depuis le 2 avr\. 2026\./);
    expect(d).toMatch(/Jeu hiver rangé : environ 5\s000 km roulés depuis le 3 nov\. 2025, fabriqué en octobre 2018 \(8 ans\)\. Faites-le vérifier avant de le remonter\./);
  });
});

describe('électrique', () => {
  it('Zoé : pas de vidange, quatre points qui restent, pneus qui s’usent plus vite', () => {
    const { app, id } = neuve('Zoé');
    const e = app.tableauDeBord(id).essentiel!;
    expect(e.lignes.map((l) => l.cle)).not.toContain('vidange');
    expect(e.electrique!.map((x) => x.libelle)).toEqual(['Batterie 12 V', 'Liquide de frein', 'Filtre d’habitacle', 'Refroidissement de la batterie']);
    expect(e.electrique![1]!.texte).toBe('en général tous les 2 ans.');
    expect(pneus(app, id).detail).toContain('Sur une électrique, plus lourde, ils s’usent souvent plus vite.');
  });

  it('liquide de frein changé : la date et le prochain vers', () => {
    const { app, id } = neuve('Zoé');
    // Une facture lue, ou une intervention déclarée : comme le ferait la lecture d'une facture.
    (app as unknown as { cockpit: { declarerEntretien: (v: string, t: string, d: string, k: null, f: unknown[]) => string } }).cockpit
      .declarerEntretien(id, 'Liquide de frein remplacé', '2026-03-10', null, [{ predicat: 'operation.realisee', valeur: { type: 'operation', libelle: 'Remplacement du liquide de frein' } }]);
    expect(app.tableauDeBord(id).essentiel!.electrique![1]!.texte).toBe('changé le 10 mars 2026, prochain vers mars 2028.');
  });

  it('voiture à moteur : rien de tout cela', () => {
    const { app, id } = neuve();
    expect(app.tableauDeBord(id).essentiel!.electrique).toBeUndefined();
  });
});
