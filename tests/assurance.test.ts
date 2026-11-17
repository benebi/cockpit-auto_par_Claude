import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { vueAssurance } from '../src/core/assurance.js';
import { Cockpit } from '../src/core/cockpit.js';
import { JournalMemoire } from '../src/core/journal.js';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { calculerCockpit, chargerPack } from '../src/rules/moteur.js';
import { Application } from '../src/serveur/application.js';
import { chargerDemo } from '../src/app/demo.js';

const pack = chargerPack();
const regles = pack.regles.assurance!;
const attestation = (du: string, au: string, plus = '') =>
  `ATTESTATION D'ASSURANCE\nAssureur : MUTUELLE TEST\nN° de contrat : AB 1234 5678\nImmatriculation : GH-482-KT\nPériode de validité : du ${du} au ${au}\n${plus}`;

function vehicule(date = '2026-11-12') {
  const horloge = () => new Date(`${date}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  const r = c.importerDocument({ nom: 'cg.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: ["CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nE. VF1RH000123456789\nP.3 ES"] });
  c.confirmerVehicule(r.vehiculeId!);
  const ajouter = (texte: string) => c.importerDocument({ nom: 'attestation.txt', typeMime: 'text/plain', methode: 'texte_pdf', pages: [texte] });
  return { c, v: r.vehiculeId!, ajouter, date };
}

describe("lecture d'une attestation d'assurance", () => {
  it('est reconnue et donne la période, l’assureur, le contrat et la cotisation déclarée', () => {
    const t = attestation('05/01/2026', '04/01/2027', 'Cotisation annuelle TTC : 486,00 €');
    expect(classer([t]).type).toBe('attestation_assurance');
    const faits = extraire('attestation_assurance', [t]);
    const val = (p: string) => faits.find((f) => f.predicat === p)?.valeur;
    expect(val('assurance.debut')).toEqual({ type: 'date', date: '2026-01-05' });
    expect(val('assurance.fin')).toEqual({ type: 'date', date: '2027-01-04' });
    expect(val('assurance.assureur')).toEqual({ type: 'texte', texte: 'MUTUELLE TEST' });
    expect(val('assurance.contrat')).toEqual({ type: 'texte', texte: 'AB 1234 5678' });
    expect(val('vehicule.plaque')).toEqual({ type: 'texte', texte: 'GH-482-KT' });
    // La cotisation indiquée n'est ni une dépense ni un paiement.
    expect(faits.find((f) => f.predicat === 'assurance.cotisation')).toMatchObject({ nature: 'declaration_tiers', valeur: { centimes: 48600 } });
    expect(faits.some((f) => f.predicat.startsWith('cout.'))).toBe(false);
  });

  it("s'abstient sur une période incohérente", () => {
    const faits = extraire('attestation_assurance', [attestation('05/01/2027', '04/01/2026')]);
    expect(faits.some((f) => f.predicat === 'assurance.fin')).toBe(false);
  });
});

describe("suivi de l'assurance", () => {
  it('sans attestation, une action données ; le numéro de contrat reste masqué', () => {
    const { c, v, ajouter, date } = vehicule();
    const sans = calculerCockpit(c.etat(), v, date, pack);
    expect([sans.prioritaire, ...sans.suivantes, ...sans.autres].some((a) => a?.id === 'ajouter-attestation')).toBe(true);
    ajouter(attestation('05/01/2026', '04/01/2027'));
    const a = vueAssurance(c.etat(), v, date, regles)!;
    expect(a).toMatchObject({ fin: '2027-01-04', statut: 'valide', contrat: '••• 678' });
    expect(JSON.stringify(a)).not.toContain('1234');
  });

  it("une attestation expirée appelle la suivante, sans affirmer que le véhicule n'est pas assuré", () => {
    const { c, v, ajouter, date } = vehicule();
    ajouter(attestation('01/11/2025', '31/10/2026'));
    const vue = calculerCockpit(c.etat(), v, date, pack);
    const action = [vue.prioritaire, ...vue.suivantes, ...vue.autres].find((x) => x?.id === 'assurance-expiree')!;
    expect(action.gravite).toBe('legal');
    expect(action.pourquoi).toMatch(/Si le contrat a été reconduit/);
    expect(vue.echeances.some((e) => e.libelle === 'Fin de l’attestation d’assurance' && e.joursRestants === -12)).toBe(true);
    // La nouvelle attestation ferme l'action d'elle-même.
    ajouter(attestation('01/11/2026', '31/10/2027'));
    const apres = calculerCockpit(c.etat(), v, date, pack);
    expect([apres.prioritaire, ...apres.suivantes, ...apres.autres].some((x) => x?.id.startsWith('assurance-'))).toBe(false);
  });

  it('à moins de 30 jours, rappelle l’échéance et la résiliation possible après un an', () => {
    const { c, v, ajouter, date } = vehicule();
    ajouter(attestation('01/12/2025', '30/11/2026'));
    const vue = calculerCockpit(c.etat(), v, date, pack);
    const action = [vue.prioritaire, ...vue.suivantes, ...vue.autres].find((x) => x?.id === 'assurance-echeance')!;
    expect(action).toMatchObject({ gravite: 'financier', joursRestants: 18 });
    expect(action.pourquoi).toMatch(/résilié sans frais ni pénalités.*L113-15-2/);
  });
});

describe('assurance dans la démo et le dossier vendeur', () => {
  let dossier: string;
  let app: Application;
  beforeAll(() => {
    dossier = mkdtempSync(join(tmpdir(), 'cockpit-assurance-'));
    app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    chargerDemo(app);
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it("l'attestation n'est jamais partagée dans le dossier vendeur", async () => {
    const zoe = app.vehicules().find((v) => v.plaque === 'GK-552-ZE')!;
    const doc = app.dossier(zoe.id).find((d) => d.type === 'attestation_assurance')!;
    expect(doc.sensible).toBe(true);
    expect(await app.documentCaviarde(doc.id)).toMatchObject({ exclu: true });
    expect(app.tableauDeBord(zoe.id).prioritaire?.id).toBe('assurance-expiree');
  });

  it("un véhicule à l'étude n'a pas d'action d'assurance", () => {
    const c3 = app.vehicules().find((v) => v.usage === 'etude')!;
    const d = app.tableauDeBord(c3.id);
    expect([d.prioritaire, ...d.suivantes, ...d.autres].some((x) => x?.id.includes('attestation') || x?.id.startsWith('assurance'))).toBe(false);
  });
});
