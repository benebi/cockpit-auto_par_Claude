import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { PHRASE_AVANT_DEVIS } from '../src/core/devis.js';

/**
 * « Avant d'accepter ce devis » : sous chaque travail proposé, ce que disent les autres documents de la voiture.
 * Des faits (dernière intervention prouvée, « aucune trace », rappel réglé), jamais un avis. Documents fictifs.
 */
let dossier: string;
let app: Application;
let peugeot: string;

const DEVIS = `GARAGE DES ALPES
DEVIS N° D-2026-77
Date : 05/11/2026
Immatriculation : FN-318-QR   Kilométrage : 97 400 km
Remplacement plaquettes avant   1   89,00
Remplacement liquide de frein   1   59,00
Nettoyage injecteurs   1   79,00
Total TTC : 271,00 €
`;

beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), 'cockpit-devis-'));
  app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  chargerDemo(app);
  peugeot = app.vehicules().find((v) => v.plaque === 'FN-318-QR')!.id;
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('avant d’accepter un devis', () => {
  it('dit, sous chaque travail proposé, la dernière intervention prouvée ou « aucune trace », sans avis', async () => {
    const r = await app.importer('devis.txt', new TextEncoder().encode(DEVIS), peugeot);
    expect(r.type).toBe('devis');
    const doc = app.document(r.documentId)!;
    const a = doc.avantDevis!;
    expect(a.nature).toBe('devis');
    expect(a.rappel).toBe(PHRASE_AVANT_DEVIS);
    const ligne = (mot: RegExp) => a.lignes.find((l) => mot.test(l.libelle))!;
    // Freins avant : la facture de la démo (77 210 km), et l'écart jusqu'au kilométrage du devis.
    const freins = ligne(/plaquettes/i).constats.join(' ');
    expect(freins).toMatch(/^Freins avant : dernière intervention le \d{2}\/\d{2}\/\d{4} à 77.210 km/);
    expect(freins).toMatch(/\(facture\)/);
    expect(freins).toMatch(/Depuis : 20.190 km\./);
    // Liquide de frein : le repère général est dit, pas jugé.
    expect(ligne(/liquide de frein/i).constats.join(' ')).toMatch(/Liquide de frein : (aucune trace dans vos documents|dernière intervention)[^]*Repère général : tous les 2 ans\./);
    // Travail que l'appli ne suit pas : rien d'inventé.
    const injecteurs = a.lignes.find((l) => /injecteurs/i.test(l.libelle));
    if (injecteurs) expect(injecteurs.constats).toEqual(['L’appli ne suit pas ce travail : rien à comparer dans vos documents.']);
    // Jamais un verdict.
    const tout = a.lignes.flatMap((l) => l.constats).join(' ');
    expect(tout).not.toMatch(/inutile|refuser|accepter|arnaque|nécessaire|urgent|conseillons/i);
  });

  it('un document sans travail proposé n’a pas de bloc « avant d’accepter »', async () => {
    const r = await app.importer('facture.txt', new TextEncoder().encode('GARAGE DU LAC\nFACTURE N° 31 du 06/11/2026\nImmatriculation : FN-318-QR  Kilométrage : 97 450 km\nBalais essuie-glace 29,00\nTotal TTC : 29,00 €\n'), peugeot);
    expect(app.document(r.documentId)!.avantDevis).toBeNull();
  });

  it('une intervention postérieure au devis ne compte pas : le dossier tel qu’il était ce jour-là', async () => {
    const r = await app.importer('devis2.txt', new TextEncoder().encode(DEVIS.replace('D-2026-77', 'D-2026-78').replace('05/11/2026', '01/01/2020').replace('97 400', '40 000')), peugeot);
    const freins = app.document(r.documentId)!.avantDevis!.lignes.find((l) => /plaquettes/i.test(l.libelle))!.constats.join(' ');
    expect(freins).toMatch(/^Freins avant : aucune trace dans vos documents\./);
  });
});
