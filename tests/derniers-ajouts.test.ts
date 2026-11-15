import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { calculerCockpit } from '../src/rules/moteur.js';

/** « Derniers ajouts » : ce qui est dit d'un ajout retiré (essai à froid du 15/11/2026). */
function garage() {
  const horloge = () => new Date('2026-11-12T09:00:00Z');
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  return { c, v: r.vehiculeId! };
}

describe('derniers ajouts', () => {
  it('une note retirée ne parle ni de document ni de date inconnue', () => {
    const { c, v } = garage();
    const n = c.noter('plein 50 € le 01/11/2026', v);
    c.annulerLot(n.lotId!);
    const ligne = calculerCockpit(c.etat(), v, '2026-11-12').dernieres.find((d) => d.lotId === n.lotId)!;
    expect(ligne.titre).toBe('Note retirée');
    expect(ligne.saisie).toBe(true);
    expect(`${ligne.titre} ${ligne.explication}`).not.toMatch(/document|annulé|inconnu/i);
  });

  it('un document retiré garde son nom, et rien ne laisse croire qu’il est effacé', () => {
    const { c, v } = garage();
    const f = c.importerDocument({ nom: 'f.txt', typeMime: 'text/plain', methode: 'texte_pdf', vehiculeId: v, pages: ['Garage Dupont\nFACTURE n° 1 du 10/03/2026\nImmatriculation : GH-482-KT\nKilométrage : 80 000 km\nVidange huile moteur 120,00 €\nTotal TTC : 120,00 €'] });
    c.annulerLot(f.lotId!);
    const ligne = calculerCockpit(c.etat(), v, '2026-11-12').dernieres.find((d) => d.lotId === f.lotId)!;
    expect(ligne.titre).toMatch(/· retiré$/);
    expect(ligne.saisie).toBe(false);
    expect(ligne.explication).toContain('n’est pas effacé');
  });
});
