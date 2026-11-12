import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { vueFreins } from '../src/core/freins.js';
import { JournalMemoire } from '../src/core/journal.js';
import { extraireLangageNaturel } from '../src/extraction/langage.js';
import { calculerCockpit, chargerPack } from '../src/rules/moteur.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

const regles = chargerPack().regles.freins!;
const mesures = (t: string) => extraireLangageNaturel(t, '2026-11-12').filter((f) => f.predicat === 'frein.mesure').map((f) => f.valeur);

function vehicule() {
  const horloge = () => new Date('2026-11-12T09:00:00Z');
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  return { c, v: r.vehiculeId! };
}

describe('saisie des freins', () => {
  it('rattache chaque épaisseur à son élément et à son essieu', () => {
    expect(mesures('plaquettes avant 2,5 mm arrière 6 mm')).toEqual([
      { type: 'frein', element: 'plaquettes', essieu: 'avant', valeur: 2.5, unite: 'mm' },
      { type: 'frein', element: 'plaquettes', essieu: 'arriere', valeur: 6, unite: 'mm' },
    ]);
    expect(mesures('disques avant 24,5 mm mini 22 mm')).toEqual([{ type: 'frein', element: 'disques', essieu: 'avant', valeur: 24.5, unite: 'mm', minimum: 22 }]);
    expect(mesures("liquide de frein 3,5 % d'eau")).toEqual([{ type: 'frein', element: 'liquide', essieu: 'tous', valeur: 3.5, unite: '%' }]);
  });

  it('une intervention sans mesure reste une note, pas une mesure', () => {
    expect(mesures('remplacement disques et plaquettes avant')).toEqual([]);
  });
});

describe('repères de freinage', () => {
  it('un disque au minimum gravé devient une action sécurité ; sans minimum, pas de jugement', () => {
    const { c, v } = vehicule();
    c.noter('disques avant 21,8 mm mini 22 mm', v);
    c.noter('disques arrière 9 mm', v);
    const f = vueFreins(c.etat(), v, regles);
    expect(f.mesures.find((m) => m.essieu === 'avant')?.statut).toBe('sous_minimum');
    expect(f.mesures.find((m) => m.essieu === 'arriere')?.statut).toBe('ok');
    expect(f.mesures.find((m) => m.essieu === 'arriere')?.explication).toMatch(/Minimum gravé inconnu/);
    const cockpit = calculerCockpit(c.etat(), v, '2026-11-12');
    expect(cockpit.prioritaire?.id).toBe('freins-disques-avant');
    expect(cockpit.prioritaire?.gravite).toBe('securite');
  });

  it('le minimum gravé ne s’applique qu’aux disques', () => {
    const { c, v } = vehicule();
    c.noter('plaquettes avant 6 mm, disques avant 24 mm mini 22 mm', v);
    const f = vueFreins(c.etat(), v, regles);
    expect(f.mesures.find((m) => m.element === 'plaquettes')?.minimum).toBeNull();
  });
});

describe('mon garage', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-garage-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('résume chaque véhicule sans exposer le VIN complet', () => {
    const g = app.garage();
    expect(g).toHaveLength(3);
    expect(JSON.stringify(g)).not.toContain('VF3LBYHZ8KS512345');
    const p = g.find((v) => v.plaque === 'FN-318-QR')!;
    expect(p.kilometrage?.km).toBeGreaterThan(90000);
    expect(p.depenses12Mois).toBeGreaterThan(0);
    expect(p.prochaine?.libelle).toBeTruthy();
  });
});
