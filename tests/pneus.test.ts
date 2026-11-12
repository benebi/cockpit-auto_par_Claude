import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { vuePneus } from '../src/core/pneus.js';
import { extraireLangageNaturel } from '../src/extraction/langage.js';
import { calculerCockpit, chargerPack } from '../src/rules/moteur.js';

const regles = chargerPack().regles.pneus!;

function vehicule(date = '2026-11-12T09:00:00Z') {
  const horloge = () => new Date(date);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ['CERTIFICAT D\'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES'] });
  c.confirmerVehicule(r.vehiculeId!);
  return { c, v: r.vehiculeId! };
}

describe('saisie des pneus', () => {
  it('rattache chaque mesure à sa roue et ignore dates et kilométrages', () => {
    const f = extraireLangageNaturel('profondeur pneus AVG 3,2 mm ARD 1,4 mm à 96 100 km le 05/11/2026', '2026-11-12');
    const mesures = f.filter((x) => x.predicat === 'pneu.mesure').map((x) => x.valeur);
    expect(mesures).toEqual([
      { type: 'pneu', mesure: 'profondeur', position: 'avant_gauche', valeur: 3.2, unite: 'mm' },
      { type: 'pneu', mesure: 'profondeur', position: 'arriere_droit', valeur: 1.4, unite: 'mm' },
    ]);
    expect(f.find((x) => x.predicat === 'odometre.releve')?.valeur).toMatchObject({ nombre: 96100 });
    expect(f[0]?.dateEffet).toBe('2026-11-05');
  });

  it('écarte une valeur invraisemblable plutôt que de la mal interpréter', () => {
    expect(extraireLangageNaturel('pression avant 24 bar', '2026-11-12').filter((x) => x.predicat === 'pneu.mesure')).toHaveLength(0);
  });
});

describe('vue et actions pneus', () => {
  it('applique le minimum légal à la mesure de l’utilisateur', () => {
    const { c, v } = vehicule();
    c.noter('profondeur pneus avant 3,5 mm arrière 1,4 mm', v);
    const p = vuePneus(c.etat(), v, '2026-11-12', regles);
    expect(p.roues.find((r) => r.roue === 'arriere_gauche')?.statut).toBe('sous_minimum');
    expect(p.roues.find((r) => r.roue === 'avant_droit')?.statut).toBe('ok');
    const cockpit = calculerCockpit(c.etat(), v, '2026-11-12');
    expect(cockpit.prioritaire?.id).toBe('pneus-minimum');
    expect(cockpit.prioritaire?.gravite).toBe('securite');
  });

  it('une mesure plus précise et plus récente remplace la mesure d’essieu', () => {
    const { c, v } = vehicule();
    c.noter('profondeur pneus arrière 2 mm le 01/10/2026', v);
    c.noter('profondeur pneus ARG 5 mm le 01/11/2026', v);
    const p = vuePneus(c.etat(), v, '2026-11-12', regles);
    expect(p.roues.find((r) => r.roue === 'arriere_gauche')?.profondeur?.mm).toBe(5);
    expect(p.roues.find((r) => r.roue === 'arriere_droit')?.profondeur?.mm).toBe(2);
  });

  it('signale la période de la loi Montagne et la saison montée', () => {
    const { c, v } = vehicule();
    c.noter('pneus été montés le 01/04/2026', v);
    const p = vuePneus(c.etat(), v, '2026-11-12', regles);
    expect(p.saison?.saison).toBe('ete');
    expect(p.loiMontagne.periode).toBe(true);
    expect(p.loiMontagne.texte).toMatch(/pneus été/);
    expect(vuePneus(c.etat(), v, '2026-06-12', regles).loiMontagne.periode).toBe(false);
  });
});
