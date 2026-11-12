import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { cleAtelier, vueAteliers } from '../src/core/ateliers.js';

const AUJ = '2026-11-12';
const facture = (atelier: string, date: string, total: string, op: string) =>
  `${atelier}\nFACTURE n° 1 du ${date}\nImmatriculation : GH-482-KT\nKilométrage : 80 000 km\n${op}\nTotal TTC : ${total} €`;

function garage() {
  const horloge = () => new Date(`${AUJ}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  const v = { id: r.vehiculeId!, titre: 'RENAULT', plaque: 'GH-482-KT', etude: false };
  const importer = (nom: string, texte: string) => c.importerDocument({ nom, typeMime: 'text/plain', methode: 'texte_pdf', pages: [texte], vehiculeId: v.id });
  return { c, v, importer, vue: () => vueAteliers(c.etat(), [v], AUJ) };
}

describe('mes ateliers', () => {
  it('normalise les graphies : casse, accents, forme juridique', () => {
    expect(cleAtelier('GARAGE DUPONT SARL')).toBe(cleAtelier('Garage Dupont'));
    expect(cleAtelier('Garage Éric')).toBe(cleAtelier('garage eric'));
    expect(cleAtelier('Garage Dupont')).not.toBe(cleAtelier('Garage Durand'));
  });

  it('regroupe les factures d’un même atelier, compte les visites et totalise les montants facturés', () => {
    const { importer, vue } = garage();
    importer('f1.txt', facture('Garage Dupont', '10/03/2025', '120,00', 'Vidange huile moteur      120,00 €'));
    importer('f2.txt', facture('GARAGE DUPONT SARL', '02/02/2026', '80,50', 'Remplacement balais essuie-glace      80,50 €'));
    importer('f3.txt', facture('Garage Durand', '05/06/2025', '300,00', 'Plaquettes de frein avant      300,00 €'));
    const l = vue();
    expect(l).toHaveLength(2);
    const dupont = l.find((a) => cleAtelier(a.nom) === 'garage dupont')!;
    expect(dupont.nbVisites).toBe(2);
    expect(dupont.totalCentimes).toBe(20050);
    expect(dupont.premiere).toBe('2025-03-10');
    expect(dupont.derniere).toBe('2026-02-02');
    expect(dupont.variantes).toHaveLength(2);
    expect(dupont.visites[0]!.date).toBe('2026-02-02'); // la plus récente d'abord
    expect(l[0]).toBe(dupont); // l'atelier vu le plus récemment en premier
  });

  it("ne rend aucun avis et ne liste rien sans document qui nomme l'atelier", () => {
    const { vue, c, v } = garage();
    c.noter('vidange 90 € le 01/02/2026', v.id);
    expect(vue()).toEqual([]);
    expect(JSON.stringify(vue())).not.toMatch(/note|avis|fiable|recommand/i);
  });
});
