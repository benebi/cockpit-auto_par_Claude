import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lireMontantReleve, lireReleve, masquerLibelle } from '../src/core/rapprochement.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/serveur/demo.js';

describe('lecture des relevés bancaires', () => {
  it('lit les montants français et anglais, débits négatifs', () => {
    expect(lireMontantReleve('-1 234,56')).toBe(-123456);
    expect(lireMontantReleve('1234.56')).toBe(123456);
    expect(lireMontantReleve('1.234,56 €')).toBe(123456);
    expect(lireMontantReleve('-189,9')).toBe(-18990);
    expect(lireMontantReleve('abc')).toBeNull();
  });

  it("trouve l'en-tête après les lignes d'information, avec colonne montant ou débit/crédit", () => {
    const a = lireReleve('Compte courant;FR76 3000 4000 0500 0012 3456 789\nPériode;01/03/2024 au 31/03/2024\n\nDate opération;Libellé;Montant (EUR)\n18/03/2024;"CB GARAGE EXEMPLE; MECANIQUE";-189,90\n20/03/2024;VIR SALAIRE;2 100,00\n');
    expect(a).toEqual([
      { date: '2024-03-18', libelle: 'CB GARAGE EXEMPLE; MECANIQUE', centimes: -18990 },
      { date: '2024-03-20', libelle: 'VIR SALAIRE', centimes: 210000 },
    ]);
    const b = lireReleve('Date,Description,Debit,Credit\n2024-11-07,CARTE CENTRE AUTO,312.00,\n2024-11-08,REMBOURSEMENT,,20.00\n');
    expect(b.map((x) => x.centimes)).toEqual([-31200, 2000]);
  });

  it('refuse un fichier sans date ni montant', () => {
    expect(() => lireReleve('nom;prenom\nDupont;Jean')).toThrow(/illisible/);
  });

  it('masque cartes, comptes, IBAN et e-mails dans les libellés', () => {
    const m = masquerLibelle('CB GARAGE 4974 1234 5678 9012 FR7630004000050001234567890 jean.dupont@exemple.fr');
    expect(m).not.toMatch(/\d{4}/);
    expect(m).not.toContain('@');
    expect(m).toContain('GARAGE');
  });
});

describe('rapprochement avec les factures', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-rappro-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  const RELEVE = 'Date;Libellé;Montant\n15/04/2025;CB GARAGE EXEMPLE 4974XXXXXXXX1234;-318,40\n15/04/2025;CB BOULANGERIE;-318,40\n01/01/2024;CB GARAGE ANCIEN;-318,40\n10/11/2024;CB CENTRE AUTO;-312,00\n12/11/2024;REMBOURSEMENT;312,00\n';

  it('propose les débits du même montant autour de la date de facture, sans rien enregistrer', () => {
    const avant = app.journal.toutes().length;
    const fichiers = readdirSync(dossier, { recursive: true }).length;
    const r = app.rapprochement(RELEVE);
    expect(app.journal.toutes().length).toBe(avant);
    expect(readdirSync(dossier, { recursive: true }).length).toBe(fichiers);
    expect(r.releve).toMatchObject({ nbLignes: 5, nbDebits: 4 });
    const freins = r.suggestions.find((s) => s.centimes === 31840)!;
    expect(freins.candidats.map((c) => c.date)).toEqual(['2025-04-15', '2025-04-15']); // pas celui de 2024, trop ancien
    expect(freins.candidats[0]!.libelle).not.toMatch(/\d{4}/);
    const pneus = r.suggestions.find((s) => s.centimes === 31200)!;
    expect(pneus.candidats).toHaveLength(1); // le crédit n'est pas un paiement
    expect(pneus.candidats[0]!.ecartJours).toBe(5);
  });

  it("une facture dont le paiement est déjà prouvé n'est plus proposée", () => {
    const r = app.rapprochement(RELEVE);
    const s = r.suggestions.find((x) => x.centimes === 31200)!;
    expect(s).toBeDefined();
    expect(r.suggestions.some((x) => x.centimes === 18990)).toBe(false); // vidange déjà prouvée dans la démo
    app.cockpit.confirmerPaiement(s.vehiculeId, 31200, '2024-11-10', 'Relevé bancaire : « CB CENTRE AUTO »');
    expect(app.rapprochement(RELEVE).suggestions.some((x) => x.centimes === 31200)).toBe(false);
  });
});
