import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extraireCsvEnergie, extraireLangageNaturel } from '../src/extraction/langage.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';
import { creerServeur } from '../src/serveur/serveur.js';

describe('langage naturel', () => {
  it('reconnaît un plein avec quantité, prix et kilométrage', () => {
    const faits = extraireLangageNaturel('plein 42 L 76,50 € à 88500 km', '2026-11-12');
    const plein = faits.find((f) => f.predicat === 'energie.plein');
    expect(plein?.valeur).toMatchObject({ type: 'plein', quantite: 42, unite: 'L', centimes: 7650 });
    expect(faits.find((f) => f.predicat === 'odometre.releve')?.valeur).toMatchObject({ nombre: 88500 });
  });

  it('classe une dépense et garde un symptôme comme simple observation', () => {
    const depense = extraireLangageNaturel('péage 23,40 €', '2026-11-12');
    expect(depense.find((f) => f.predicat === 'cout.depense')?.valeur).toMatchObject({ centimes: 2340, categorie: 'peage_stationnement' });
    const symptome = extraireLangageNaturel("bruit à l'avant en tournant", '2026-11-12');
    expect(symptome.map((f) => f.predicat)).toEqual(['observation.symptome']);
  });
});

describe('relevé CSV', () => {
  it('lit une ligne par plein avec son kilométrage', () => {
    const csv = 'date;km;litres;montant\n2026-01-10;80000;40;70,00\n2026-02-10;80700;42,5;74,10\n';
    const faits = extraireCsvEnergie(csv);
    expect(faits.filter((f) => f.predicat === 'energie.plein')).toHaveLength(2);
    expect(faits.filter((f) => f.predicat === 'odometre.releve')).toHaveLength(2);
  });
});

describe('API locale avec la démonstration', () => {
  let dossier: string;
  let base: string;
  let fermer: () => void;

  beforeAll(async () => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-test-'));
    const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
    const serveur = creerServeur(app, 0);
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const port = (serveur.address() as AddressInfo).port;
    base = `http://127.0.0.1:${port}`;
    // Le serveur n'accepte que son propre port : on recrée un serveur lié au bon port.
    serveur.close();
    const s2 = creerServeur(app, port);
    await new Promise<void>((ok) => s2.listen(port, '127.0.0.1', ok));
    fermer = () => s2.close();
  });
  afterAll(() => {
    fermer?.();
    rmSync(dossier, { recursive: true, force: true });
  });

  it('expose trois véhicules confirmés, dont un à l’étude, et un cockpit cohérent', async () => {
    const { vehicules } = await (await fetch(`${base}/api/vehicules`)).json();
    expect(vehicules).toHaveLength(3);
    expect(vehicules.filter((v: { usage: string }) => v.usage === 'etude')).toHaveLength(1);
    const peugeot = vehicules.find((v: { plaque: string }) => v.plaque === 'FN-318-QR');
    expect(peugeot.vin).not.toContain('VF3LBYHZ8KS512345');
    const d = await (await fetch(`${base}/api/vehicules/${peugeot.id}/cockpit`)).json();
    expect(d.kilometrage.dernier.km).toBeGreaterThan(90000);
    expect(d.energie.consommation[0].unite).toBe('L');
    // « acquittée » n'est jamais compté comme payé.
    expect(d.couts.paiementsConfirmesCentimes).toBeLessThan(d.couts.factureCentimes);
  });

  it('refuse une écriture sans en-tête et un hôte étranger', async () => {
    expect((await fetch(`${base}/api/demo`, { method: 'POST' })).status).toBe(403);
    // fetch interdit de changer l'en-tête Host : on passe par node:http.
    const statut = await new Promise<number>((ok, ko) => {
      const r = request(`${base}/api/vehicules`, { headers: { Host: 'evil.example' } }, (res) => { res.resume(); ok(res.statusCode ?? 0); });
      r.on('error', ko);
      r.end();
    });
    expect(statut).toBe(421);
  });

  it('refuse les noms de fichiers hors du coffre', async () => {
    const r = await fetch(`${base}/api/coffre/..%2F..%2Fetc%2Fpasswd`);
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it('ne laisse pas fuir le VIN brut dans le journal', async () => {
    const texte = await (await fetch(`${base}/api/journal`)).text();
    expect(texte).not.toContain('VF3LBYHZ8KS512345');
  });
});
