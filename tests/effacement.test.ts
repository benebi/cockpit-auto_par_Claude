import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { assertionsDe } from '../src/core/etat.js';
import { JournalMemoire } from '../src/core/journal.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

const FACTURE = "FACTURE N° 2026-118\nGarage du Pont Fictif\nImmatriculation : GH-482-KT\nDate : 12/03/2026\nKilométrage : 61 250 km\nVidange moteur et filtre à huile 129,00 €\nTotal TTC : 129,00 €";

function cockpit() {
  const horloge = () => new Date('2026-11-12T09:00:00Z');
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  return { c, v: r.vehiculeId! };
}

describe('effacement définitif dans le journal', () => {
  it('réécrit le contenu, retire les informations et laisse une trace', () => {
    const { c, v } = cockpit();
    const f = c.importerDocument({ nom: 'facture-pont.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: [FACTURE] });
    expect(assertionsDe(c.etat(), v, 'odometre.releve').length).toBe(1);
    const avant = c.journal.toutes().length;
    const r = c.effacerDocuments([f.documentId], 'test');
    const json = JSON.stringify(c.journal.toutes());
    expect(json).not.toContain('Garage du Pont Fictif');
    expect(json).not.toContain('61 250');
    expect(json).not.toContain('facture-pont.txt');
    expect(r.temoins).toContain('Garage du Pont Fictif');
    expect(assertionsDe(c.etat(), v, 'odometre.releve').length).toBe(0);
    const doc = c.etat().documents.get(f.documentId)!;
    expect(doc).toMatchObject({ efface: true, pages: [], empreinte: '' });
    // Aucune entrée supprimée : seulement réécrites, plus l'annulation du lot et la trace.
    const toutes = c.journal.toutes();
    expect(toutes.length).toBe(avant + 2);
    expect(toutes.at(-1)).toMatchObject({ type: 'effacement', documentIds: [f.documentId] });
    // La carte grise, elle, est intacte.
    expect(json).toContain('VF1RH000123456789');
  });

  it("un document effacé peut être importé à nouveau : il n'est plus vu comme un doublon", () => {
    const { c, v } = cockpit();
    const f = c.importerDocument({ nom: 'f.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: [FACTURE] });
    c.effacerDocuments([f.documentId], 'test');
    const r = c.importerDocument({ nom: 'f.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: [FACTURE] });
    expect(r.doublon).toBe(false);
    expect(assertionsDe(c.etat(), v, 'odometre.releve').length).toBe(1);
  });
});

describe('effacement vérifiable sur disque', () => {
  let dossier: string;
  let app: Application;
  const octets = () => readFileSync(join(dossier, 'journal.db'));
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-effacement-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it("efface un document : plus de fichier, plus de texte dans les octets de la base", () => {
    const v308 = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!;
    const att = app.dossier(v308.id).find((d) => d.type === 'attestation_assurance')!;
    expect(octets().includes(Buffer.from('MUTUELLE EXEMPLE'))).toBe(true);
    const r = app.effacerDocument(att.id);
    expect(r).toMatchObject({ verifie: true, fichiersSupprimes: 1, fichiersRestants: 0, temoinsTrouves: 0 });
    expect(r.temoinsCherches).toBeGreaterThan(0);
    expect(octets().includes(Buffer.from('MUTUELLE EXEMPLE'))).toBe(false);
    expect(app.document(att.id)).toBeNull();
    expect(app.dossier(v308.id).some((d) => d.id === att.id)).toBe(false);
    expect(() => app.effacerDocument(att.id)).toThrow(/déjà effacé/);
  });

  it('supprime un véhicule sans toucher aux autres', () => {
    const zoe = app.vehicules().find((v) => v.plaque === 'GK-552-ZE')!;
    const fichiersAvant = readdirSync(join(dossier, 'coffre')).length;
    const r = app.supprimerVehicule(zoe.id);
    expect(r.verifie).toBe(true);
    expect(readdirSync(join(dossier, 'coffre')).length).toBe(fichiersAvant - r.fichiersSupprimes);
    expect(app.vehicules().map((v) => v.plaque).sort()).toEqual(['EX-904-TB', 'FN-318-QR']);
    expect(octets().includes(Buffer.from('VF1AG000565432198'))).toBe(false);
    expect(octets().includes(Buffer.from('GK-552-ZE'))).toBe(false);
    expect(octets().includes(Buffer.from('VF3LBYHZ8KS512345'))).toBe(true);
  });

  it("le journal reste protégé contre toute réécriture hors effacement, et se relit à l'identique", () => {
    const db = new DatabaseSync(join(dossier, 'journal.db'));
    expect(() => db.exec("UPDATE journal SET contenu = '{}' WHERE seq = 1")).toThrow(/append-only/);
    expect(() => db.exec('DELETE FROM journal WHERE seq = 1')).toThrow(/append-only/);
    db.close();
    const avant = app.vehicules().map((v) => v.plaque);
    app.fermer();
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    expect(app.vehicules().map((v) => v.plaque)).toEqual(avant);
  });
});
