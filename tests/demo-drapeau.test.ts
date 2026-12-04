import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { traiterApi } from '../src/app/routeur.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';

/**
 * Drapeau « démo » (revue M2) : déduit des données par le moteur, il disparaît avec les voitures de démo,
 * et il ne couvre jamais ce que l'utilisateur ajoute ensuite (« Quitter la démo » ne doit pas l'effacer).
 */
function appMemoire(debut = Date.parse('2026-11-12T10:00:00Z')) {
  let t = debut;
  const horloge = () => new Date(t);
  const app = new ApplicationCommune({
    journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => [], ocr: async () => { throw new Error("pas d'OCR"); } }, horloge, differer: () => {},
  });
  return { app, avancer: (minutes: number) => { t += minutes * 60_000; } };
}
const CG = "CERTIFICAT D'IMMATRICULATION\nA. AB-123-CD\nB. 15/03/2017\nD.1 RENAULT\nD.3 CLIO\nE. VF1RH000123456789\nP.3 ES";
const routeVehicules = async (app: ApplicationCommune) => {
  const r = await traiterApi(app, { methode: 'GET', chemin: '/api/vehicules', query: new URLSearchParams(), entetes: {}, corps: async () => new Uint8Array() });
  return JSON.parse(String(r.corps)) as { vehicules: { id: string; demo: boolean; plaque: string | null }[]; demo: ReturnType<ApplicationCommune['etatDemo']> };
};

describe('drapeau démo déduit des données', () => {
  it('juste après le chargement : présente et seule, chaque voiture marquée', async () => {
    const { app } = appMemoire();
    chargerDemo(app);
    const r = await routeVehicules(app);
    expect(r.demo).toMatchObject({ presente: true, seule: true, vehiculesPerso: 0, documentsPerso: 0 });
    expect(r.vehicules.every((v) => v.demo)).toBe(true);
    expect(r.demo.vehicules.length).toBe(3);
  });

  it("essai du 4/12 : une note ajoutée dans une voiture de démo part avec elle ; l'espace reste jetable d'un geste", () => {
    const { app, avancer } = appMemoire();
    chargerDemo(app);
    avancer(5);
    app.cockpit.noter('87 452 km', app.vehicules()[0]!.id);
    expect(app.etatDemo()).toMatchObject({ presente: true, seule: true, documentsPerso: 0 });
  });

  it('scénario de la revue : voitures de démo supprimées puis vraie voiture ajoutée → plus de démo du tout', async () => {
    const { app, avancer } = appMemoire();
    chargerDemo(app);
    avancer(3);
    for (const v of app.vehicules()) app.supprimerVehicule(v.id);
    expect(app.etatDemo()).toMatchObject({ presente: false, seule: false });
    await app.importer('cg.txt', new TextEncoder().encode(CG));
    const r = await routeVehicules(app);
    expect(r.vehicules.map((v) => [v.plaque, v.demo])).toEqual([['AB-123-CD', false]]);
    expect(r.demo).toMatchObject({ presente: false, seule: false, vehicules: [], vehiculesPerso: 1 });
  });

  it('une vraie voiture à côté de la démo : seules les voitures de démo sont désignées', async () => {
    const { app, avancer } = appMemoire();
    chargerDemo(app);
    avancer(60);
    await app.importer('cg.txt', new TextEncoder().encode(CG));
    const etat = app.etatDemo();
    expect(etat).toMatchObject({ presente: true, seule: false, vehiculesPerso: 1 });
    const vraie = app.vehicules().find((v) => v.plaque === 'AB-123-CD')!;
    expect(etat.vehicules).not.toContain(vraie.id);
    // Ce que fait « Quitter la démo » dans ce cas : supprimer seulement les voitures désignées.
    for (const id of etat.vehicules) app.supprimerVehicule(id);
    expect(app.vehicules().map((v) => v.plaque)).toEqual(['AB-123-CD']);
    expect(app.etatDemo().presente).toBe(false);
  });

  it('démo chargée par une version antérieure (sans marque) : reconnue à ses documents fictifs, et elle seulement', async () => {
    const { app, avancer } = appMemoire();
    chargerDemo(app);
    // Ancienne version : pas de fichier de marque.
    (app as unknown as { donnees: DepotMemoire }).donnees.supprimer('demo.json');
    expect(app.etatDemo()).toMatchObject({ presente: true, seule: true });
    avancer(60);
    await app.importer('cg.txt', new TextEncoder().encode(CG));
    expect(app.etatDemo()).toMatchObject({ presente: true, seule: false, vehiculesPerso: 1 });
  });

  it("un espace sans démo n'est jamais marqué", async () => {
    const { app } = appMemoire();
    await app.importer('cg.txt', new TextEncoder().encode(CG));
    expect(app.etatDemo()).toMatchObject({ presente: false, seule: false, vehicules: [] });
  });
});
