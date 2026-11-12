import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { vuePossession } from '../src/core/possession.js';
import { vueKilometrage } from '../src/core/vues.js';

const AUJ = '2026-11-12';
function vehicule() {
  const horloge = () => new Date(`${AUJ}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  return { c, v: r.vehiculeId!, vue: () => vuePossession(c.etat(), r.vehiculeId!, AUJ) };
}

describe('coût total de possession', () => {
  it("sans prix d'achat, reste incomplet et le dit", () => {
    const { c, v, vue } = vehicule();
    c.noter('assurance 500 € le 10/01/2026', v);
    const p = vue();
    expect(p.coutNetCentimes).toBeNull();
    expect(p.depensesCentimes).toBe(50000);
    expect(p.manque[0]).toMatch(/prix d'achat/);
  });

  it("additionne l'achat et les dépenses postérieures, déduit la revente estimée", () => {
    const { c, v, vue } = vehicule();
    c.noter('assurance 400 € le 10/01/2023', v); // avant l'achat : non comptée
    c.declarerAchat(v, 1_200_000, '2024-11-12', 60_000);
    c.noter('assurance 500 € le 10/01/2025', v);
    c.noter('91 000 km', v);
    let p = vue();
    expect(p.achat).toMatchObject({ centimes: 1_200_000, date: '2024-11-12', km: 60_000, source: 'declaration' });
    expect(p.depensesCentimes).toBe(50000);
    expect(p.coutNetCentimes).toBe(1_250_000);
    expect(p.kmParcourus).toBe(31_000);
    expect(p.mois).toBe(24);
    c.declarerRevente(v, 900_000);
    p = vue();
    expect(p.coutNetCentimes).toBe(350_000);
    expect(p.coutParKm).toBeCloseTo(0.113, 3);
    expect(p.manque).toEqual([]);
  });

  it("le kilométrage déclaré à l'achat est un relevé déclaré, et la revente reste une estimation", () => {
    const { c, v } = vehicule();
    c.declarerAchat(v, 1_000_000, '2025-01-10', 50_000);
    c.declarerRevente(v, 800_000);
    const km = vueKilometrage(c.etat(), v, AUJ);
    expect(km.releves.find((r) => r.km === 50_000)?.assertion.nature).toBe('declaration_utilisateur');
    const rev = [...c.etat().assertions.values()].find((a) => a.predicat === 'revente.estimation')!;
    expect(rev.nature).toBe('estimation');
  });

  it('une dépense « achat » saisie en langage naturel sert de prix à défaut de déclaration', () => {
    const { c, v, vue } = vehicule();
    c.noter('achat 9 500 € le 01/02/2025', v);
    expect(vue().achat).toMatchObject({ centimes: 950_000, source: 'depense', date: '2025-02-01' });
    expect(vue().depensesCentimes).toBe(0);
  });
});

describe('saisie « achat »', () => {
  it('« achat pneus » reste de l’entretien', async () => {
    const { extraireLangageNaturel } = await import('../src/extraction/langage.js');
    const cat = (t: string) => extraireLangageNaturel(t, AUJ).find((f) => f.predicat === 'cout.depense')?.valeur;
    expect(cat('achat pneus 240 €')).toMatchObject({ categorie: 'entretien' });
    expect(cat('achat 9 500 €')).toMatchObject({ categorie: 'achat' });
  });
});
