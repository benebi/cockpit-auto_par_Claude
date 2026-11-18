import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { filtrerAlertes, PREVENIR_PAR_DEFAUT } from '../web/src/prevenir.js';

/** Essai à froid du 18/11 : voiture d'occasion sans papiers, décrite à la main ; chaque rappel doit faire sonner le téléphone. */
describe('occasion sans papiers : chaque rappel sonne', () => {
  const neuve = () => {
    let maintenant = new Date('2026-11-18T10:00:00Z');
    const app = new Application(mkdtempSync(join(tmpdir(), 'cockpit-occasion-')), () => maintenant);
    const id = app.creerVehicule({ marque: 'Peugeot', modele: '208' }).vehiculeId;
    return { app, id, avancer: (iso: string) => { maintenant = new Date(iso); } };
  };
  const sonnent = (app: Application, id: string) => filtrerAlertes(app.alertes(id), PREVENIR_PAR_DEFAUT).map((a) => [a.date, a.texte]);

  it('quatre « Je ne sais pas » : deux notifications, deux semaines après la réponse', () => {
    const { app, id } = neuve();
    for (const type of ['vidange-inconnu', 'ct-inconnu', 'plaquettes-inconnu', 'pneus-inconnu']) app.declarerEntretien(id, { type });
    expect(sonnent(app, id)).toEqual([
      ['2026-12-02', 'Faire vérifier au garage : vidange, plaquettes de frein et pneus (historique inconnu)'],
      ['2026-12-02', 'Vérifier la date du dernier contrôle technique (vignette du pare-brise)'],
    ]);
  });

  it('pneus « il y a 2 ans » (à faire contrôler) : une notification une semaine après, puis des relances', () => {
    const { app, id, avancer } = neuve();
    app.declarerEntretien(id, { type: 'pneus', date: '2024-11-18', approx: true, remplace: true, km: '' });
    expect(sonnent(app, id)).toContainEqual(['2026-11-25', 'Faire contrôler les pneus']);
    avancer('2027-01-20T10:00:00Z');
    expect(sonnent(app, id)[0]).toEqual(['2027-01-31', 'Faire contrôler les pneus : toujours à faire']);
  });
});
