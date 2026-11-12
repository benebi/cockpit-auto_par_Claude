import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { vueContraventions } from '../src/core/contraventions.js';
import { vueDepenses } from '../src/core/vues.js';
import { chargerPack } from '../src/rules/moteur.js';
import { ApplicationCommune } from '../src/app/application.js';
import { chargerDemo } from '../src/app/demo.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';

function applicationMemoire(jour: string) {
  const horloge = () => new Date(`${jour}T10:00:00Z`);
  return new ApplicationCommune({
    journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => { throw new Error('pas de PDF'); }, ocr: async () => { throw new Error("pas d'OCR"); } },
    horloge,
  });
}

const avis = (envoi = '04/11/2026', infraction = '28/10/2026') => `AVIS DE CONTRAVENTION
Agence nationale de traitement automatisé des infractions (ANTAI)
N° de l'avis : 1234567890
Date d'envoi de l'avis : ${envoi}
Infraction constatée le ${infraction} à 14 h 12
Nature de l'infraction : excès de vitesse inférieur à 20 km/h
Immatriculation : FN-318-QR
Montant de l'amende forfaitaire minorée : 90,00 €
Montant de l'amende forfaitaire : 135,00 €
Montant de l'amende forfaitaire majorée : 375,00 €
Retrait de 1 point du permis de conduire`;

describe('avis de contravention', () => {
  it('est reconnu et lu : dates, montants, points, plaque', () => {
    expect(classer([avis()]).type).toBe('avis_contravention');
    const faits = extraire('avis_contravention', [avis()]);
    const val = (p: string) => faits.find((f) => f.predicat === p)?.valeur;
    expect(val('contravention.date_envoi')).toEqual({ type: 'date', date: '2026-11-04' });
    expect(val('contravention.date_infraction')).toEqual({ type: 'date', date: '2026-10-28' });
    expect(val('contravention.montant_minore')).toMatchObject({ centimes: 9000 });
    expect(val('contravention.montant_forfaitaire')).toMatchObject({ centimes: 13500 });
    expect(val('contravention.montant_majore')).toMatchObject({ centimes: 37500 });
    expect(val('contravention.points')).toMatchObject({ nombre: 1 });
    expect(val('vehicule.plaque')).toEqual({ type: 'texte', texte: 'FN-318-QR' });
    // Un montant indiqué sur l'avis n'est jamais une dépense : c'est ce que dit l'administration.
    expect(faits.filter((f) => f.predicat.startsWith('contravention.montant_')).every((f) => f.nature === 'declaration_tiers')).toBe(true);
  });

  it("s'abstient sur une date d'envoi antérieure à l'infraction et sur des montants incohérents", () => {
    const faits = extraire('avis_contravention', [avis('01/10/2026', '28/10/2026').replace('135,00 €', '60,00 €')]);
    expect(faits.some((f) => f.predicat === 'contravention.date_envoi')).toBe(false);
    expect(faits.some((f) => f.predicat.startsWith('contravention.montant_'))).toBe(false);
  });

  it('calcule les délais depuis la date d’envoi, puis se ferme sur la suite indiquée', () => {
    const app: ApplicationCommune = applicationMemoire('2026-11-12');
    chargerDemo(app);
    const v = app.vehicules().find((x) => x.plaque === 'FN-318-QR')!;
    const [c] = app.contraventions(v.id);
    expect(c).toMatchObject({ etape: 'minoree', dateEnvoi: '2026-11-04', numero: '••• 890' });
    expect(c!.limites).toEqual({ minoree: '2026-11-19', minoreeTelepaiement: '2026-12-04', forfaitaire: '2026-12-19', forfaitaireTelepaiement: '2027-01-03', contestation: '2026-12-19' });
    const cockpit = app.tableauDeBord(v.id);
    const action = [cockpit.prioritaire, ...cockpit.suivantes, ...cockpit.autres].find((a) => a?.id === `contravention-${c!.id}`);
    expect(action?.titre).toContain('90 €');
    expect(action?.pourquoi).toContain('amendes.gouv.fr');
    expect(cockpit.echeances.some((e) => e.date === '2026-11-19')).toBe(true);
    app.suiteContravention(v.id, c!.id, 'payee');
    expect(app.contraventions(v.id)[0]).toMatchObject({ etape: 'traitee', suite: { type: 'payee' } });
    const apres = app.tableauDeBord(v.id);
    expect([apres.prioritaire, ...apres.suivantes, ...apres.autres].some((a) => a?.id.startsWith('contravention-'))).toBe(false);
  });

  it('ne suppose jamais le montant payé : seul le montant indiqué compte dans les coûts', () => {
    const app = applicationMemoire('2026-11-12');
    chargerDemo(app);
    const v = app.vehicules().find((x) => x.plaque === 'FN-318-QR')!;
    const [c] = app.contraventions(v.id);
    const amendes = () => vueDepenses(app.cockpit.etat(), v.id).lignes.filter((l) => l.categorie === 'amende');
    expect(amendes()).toHaveLength(0);
    // Payée sans montant : l'avis est traité, rien n'entre dans les coûts.
    const sans = app.suiteContravention(v.id, c!.id, 'payee');
    expect(app.contraventions(v.id)[0]?.suite).toMatchObject({ type: 'payee', centimesPayes: null });
    expect(amendes()).toHaveLength(0);
    app.cockpit.annulerLot(sans);
    // Payée au tarif forfaitaire : 135 € comptés, et l'annulation les retire.
    const lot = app.suiteContravention(v.id, c!.id, 'payee', 13500);
    expect(app.contraventions(v.id)[0]?.suite).toMatchObject({ type: 'payee', centimesPayes: 13500 });
    expect(amendes().map((l) => l.centimes)).toEqual([13500]);
    app.cockpit.annulerLot(lot);
    expect(amendes()).toHaveLength(0);
    expect(() => app.suiteContravention(v.id, c!.id, 'contestee', 9000)).toThrow();
    expect(() => app.suiteContravention(v.id, c!.id, 'payee', -5)).toThrow();
  });

  it('passe en délai dépassé après 45 jours', () => {
    const r = chargerPack().regles.contravention!;
    const app = applicationMemoire('2026-11-12');
    chargerDemo(app);
    const v = app.vehicules().find((x) => x.plaque === 'FN-318-QR')!;
    expect(vueContraventions(app.cockpit.etat(), v.id, '2027-01-10', r)[0]?.etape).toBe('majoree_possible');
  });
});
