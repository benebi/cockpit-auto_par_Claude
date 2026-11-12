import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { traiterApi, type Requete } from '../src/app/routeur.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';

/** L'application telle que le téléphone l'utilisera : tout en mémoire, aucun fichier, aucun réseau. */
function appMemoire() {
  const horloge = () => new Date('2026-11-12T10:00:00Z');
  return new ApplicationCommune({
    journal: new JournalMemoire(horloge),
    coffre: new DepotMemoire(),
    donnees: new DepotMemoire(),
    instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => { throw new Error('pas de PDF ici'); }, ocr: async () => { throw new Error("pas d'OCR ici"); } },
    horloge,
  });
}

const requete = (methode: string, chemin: string, corps?: unknown, entetes: Record<string, string> = { 'x-cockpit': '1' }): Requete => {
  const url = new URL(`http://x${chemin}`);
  const octets = corps instanceof Uint8Array ? corps : new TextEncoder().encode(corps === undefined ? '' : JSON.stringify(corps));
  return {
    methode, chemin: url.pathname, query: url.searchParams, entetes,
    corps: async (limite) => { if (octets.length > limite) throw new Error('trop gros'); return octets; },
  };
};
const lire = (r: { corps: Uint8Array | string }) => JSON.parse(typeof r.corps === 'string' ? r.corps : new TextDecoder().decode(r.corps));

const CG = "CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nD.3 CLIO\nE. VF1RH000123456789\nP.3 ES";

describe('routes sans serveur (version téléphone)', () => {
  it('refuse une écriture sans en-tête de l’interface', async () => {
    const r = await traiterApi(appMemoire(), requete('POST', '/api/demo', {}, {}));
    expect(r.statut).toBe(403);
  });

  it('importe, confirme, affiche, exporte et efface de bout en bout, tout en mémoire', async () => {
    const app = appMemoire();
    const imp = await traiterApi(app, { ...requete('POST', '/api/import', new TextEncoder().encode(CG), { 'x-cockpit': '1', 'x-nom-fichier': 'cg.txt' }) });
    expect(imp.statut).toBe(200);
    // L'instantané automatique est pris après la réponse, jamais pendant.
    expect(app.instantanes.lister().length).toBe(0);
    await new Promise((ok) => setTimeout(ok, 5));
    const { vehiculeId, documentId } = lire(imp);
    expect((await traiterApi(app, requete('POST', `/api/vehicules/${vehiculeId}/confirmer`))).statut).toBe(200);
    const liste = lire(await traiterApi(app, requete('GET', '/api/vehicules')));
    expect(liste.vehicules[0].plaque).toBe('GH-482-KT');
    expect(app.instantanes.lister().length).toBe(1);
    const cockpit = await traiterApi(app, requete('GET', `/api/vehicules/${vehiculeId}/cockpit`));
    expect(cockpit.statut).toBe(200);
    const zip = await traiterApi(app, requete('GET', `/api/vehicules/${vehiculeId}/export?mode=vendeur`));
    expect(zip.entetes['Content-Type']).toBe('application/zip');
    expect(zip.corps).toBeInstanceOf(Uint8Array);
    const eff = lire(await traiterApi(app, requete('POST', `/api/documents/${documentId}/effacer`, { confirmation: true })));
    expect(eff).toMatchObject({ verifie: true, fichiersRestants: 0, temoinsTrouves: 0 });
    expect(app.coffre.noms()).toEqual([]);
  });

  it('erreurs lisibles : route inconnue, format refusé, données de démonstration', async () => {
    const app = appMemoire();
    expect((await traiterApi(app, requete('GET', '/api/nimporte'))).statut).toBe(404);
    const r = await traiterApi(app, requete('POST', '/api/import', new Uint8Array([1, 2]), { 'x-cockpit': '1', 'x-nom-fichier': 'a.exe' }));
    expect(r.statut).toBe(422);
    expect((await traiterApi(app, requete('POST', '/api/demo'))).statut).toBe(200);
    expect(lire(await traiterApi(app, requete('GET', '/api/vehicules'))).vehicules.length).toBe(3);
    expect((await traiterApi(app, requete('POST', '/api/demo'))).statut).toBe(400);
  });

  it('la démo se charge encore après un document retiré ou un véhicule supprimé (retour à l’accueil vide)', async () => {
    const app = appMemoire();
    const imp = lire(await traiterApi(app, requete('POST', '/api/import', new TextEncoder().encode(CG), { 'x-cockpit': '1', 'x-nom-fichier': 'cg.txt' })));
    expect(app.vehicules().length).toBe(1);
    app.supprimerVehicule(app.vehicules()[0]!.id);
    expect(app.estVide()).toBe(false);
    expect((await traiterApi(app, requete('POST', '/api/demo'))).statut).toBe(200);
    expect(app.vehicules().length).toBe(3);
    expect(imp).toBeTruthy();
  });
});
