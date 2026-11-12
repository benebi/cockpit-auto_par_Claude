import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { vueBudget } from '../src/core/budget.js';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { chargerPack } from '../src/rules/moteur.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

const pack = chargerPack();
const regles = { assurance: pack.regles.assurance!, ct: pack.regles.ct_periodique };
const AUJ = '2026-11-12';

function vehicule() {
  const horloge = () => new Date(`${AUJ}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  const doc = (nom: string, texte: string) => c.importerDocument({ nom, typeMime: 'text/plain', methode: 'texte_pdf', pages: [texte] });
  return { c, v: r.vehiculeId!, doc, budget: () => vueBudget(c.etat(), r.vehiculeId!, AUJ, regles) };
}

describe('budget des 12 prochains mois', () => {
  it("sans document, n'invente aucun montant", () => {
    const { budget } = vehicule();
    const b = budget();
    expect(b.totalCentimes).toBe(0);
    expect(b.lignes.every((l) => l.centimes === null && l.base === 'non_chiffre')).toBe(true);
    expect(b.avertissement).toMatch(/aucune panne/);
  });

  it("reprend la cotisation de l'attestation au mois du renouvellement", () => {
    const { doc, budget } = vehicule();
    doc('att.txt', "ATTESTATION D'ASSURANCE\nAssureur : MUTUELLE TEST\nImmatriculation : GH-482-KT\nPériode de validité : du 05/01/2026 au 04/01/2027\nCotisation annuelle TTC : 486,00 €");
    const l = budget().lignes.find((x) => x.id === 'assurance')!;
    expect(l).toMatchObject({ centimes: 48600, mois: '2027-01', base: 'document' });
  });

  it('à défaut, reconduit les dépenses d’assurance déclarées sur l’année écoulée', () => {
    const { c, v, budget } = vehicule();
    c.noter('assurance 540 € le 10/02/2026', v);
    expect(budget().lignes.find((x) => x.id === 'assurance')).toMatchObject({ centimes: 54000, base: 'historique' });
  });

  it('compte un devis non réalisé, et le retire dès la facture de réalisation', () => {
    const { doc, budget } = vehicule();
    doc('devis.txt', 'DEVIS N° 12\nGarage Test\nImmatriculation : GH-482-KT\nDate : 01/09/2026\nRecommandation : remplacement amortisseurs avant\nTotal TTC : 420,00 €');
    expect(budget().lignes.some((l) => l.base === 'document' && l.centimes === 42000)).toBe(true);
    doc('facture.txt', 'FACTURE N° 88\nGarage Test\nImmatriculation : GH-482-KT\nDate : 15/10/2026\nKilométrage : 70 000 km\nRemplacement amortisseurs avant 420,00 €\nTotal TTC : 420,00 €');
    expect(budget().lignes.some((l) => l.centimes === 42000)).toBe(false);
  });

  it("projette l'énergie seulement sur au moins 3 mois d'historique", () => {
    const { c, v, budget } = vehicule();
    c.noter('plein 40 L 70 € à 60 000 km le 01/10/2026', v);
    c.noter('plein 40 L 70 € à 60 600 km le 20/10/2026', v);
    c.noter('plein 40 L 70 € à 61 200 km le 05/11/2026', v);
    expect(budget().lignes.some((l) => l.categorie === 'energie')).toBe(false);
    c.noter('plein 40 L 70 € à 55 000 km le 01/06/2026', v);
    const e = budget().lignes.find((l) => l.categorie === 'energie')!;
    // 280 € sur 164 jours, ramenés à 365 jours.
    expect(e).toMatchObject({ base: 'historique', centimes: Math.round((28000 * 365) / 164) });
  });
});

describe('budget dans la démo', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-budget-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it('le total du garage ne compte que les véhicules possédés', () => {
    const g = app.garage();
    expect(g.find((v) => v.usage === 'etude')!.budget12Mois).toBeNull();
    const v308 = g.find((v) => v.plaque === 'FN-318-QR')!;
    expect(v308.budget12Mois).toBe(app.budget(v308.id).totalCentimes);
    expect(app.budget(v308.id).lignes.find((l) => l.id === 'assurance')?.centimes).toBe(48600);
  });
});
