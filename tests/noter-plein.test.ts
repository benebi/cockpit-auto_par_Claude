import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { prixDuPlein } from '../src/extraction/langage.js';

/** Veille du 30/11 : le plein et l'AdBlue dans « Noter », la remise déduite, la réponse qui redit ce qui est compris. */
describe('plein et AdBlue dans « Noter »', () => {
  const neuve = () => {
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-plein-')), () => new Date('2026-11-30T10:00:00Z'));
    const id = app.creerVehicule({ marque: 'Peugeot', modele: '308', energie: 'GO' }).vehiculeId;
    return { app, id };
  };
  const faits = (app: Application, lotId: string | null) => [...app.cockpit.etat().assertions.values()].filter((a) => a.lotId === lotId);

  it.each([
    ['plein 42 L 76,50 €', 'Plein noté : 42 L, 76,50 € (1,821 €/L).'],
    ['plein gazole 45 litres 80 euros à 88 500 km', 'Plein noté : 45 L, 80,00 € (1,778 €/L). Compteur : 88\u202f500 km.'],
    ['plein 40l 72€ remise 3€', 'Plein noté : 40 L, 69,00 € après remise (1,725 €/L).'],
    ['plein 38,5 L à 1,79 €/L', 'Plein noté : 38,5 L, 68,92 € (1,79 €/L).'],
    ['appoint 20 L sp95 36 €', 'Appoint noté : 20 L, 36,00 € (1,80 €/L).'],
    ['adblue 10 L 15 €', 'AdBlue noté : 10 L, 15,00 €.'],
    ['mis 5 litres d’adblue', 'AdBlue noté : 5 L.'],
    ['gasoil 50€', 'Carburant noté : 50,00 €. Avec les litres (« plein 42 L 76,50 € »), l’appli calcule aussi la consommation.'],
  ])('« %s »', (texte, attendu) => {
    const { app, id } = neuve();
    expect(app.noter(texte, id).explication).toBe(attendu);
  });

  it('AdBlue : un appoint daté, compté avec l’énergie, jamais un plein de carburant', () => {
    const { app, id } = neuve();
    const r = app.noter('adblue 10 L 15 €', id);
    const f = faits(app, r.lotId);
    expect(f.map((a) => a.predicat).sort()).toEqual(['cout.depense', 'operation.realisee']);
    expect(f.find((a) => a.predicat === 'cout.depense')!.valeur).toMatchObject({ centimes: 1500, categorie: 'energie' });
  });

  it('la remise ne se confond ni avec le prix au litre ni avec le total', () => {
    expect(prixDuPlein('plein 40 l remise 3 € 72 €', 40)).toBe(6900);
    expect(prixDuPlein('plein 40 l 72 € -2,50 € fidelite', 40)).toBe(6950);
    expect(prixDuPlein('plein 40 l a 1,80 €/l', 40)).toBe(7200);
    expect(prixDuPlein('plein 40 l', 40)).toBeNull();
  });
});
