import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';
import { langueDe, traduire } from '../src/extraction/langues.js';

const lire = (texte: string) => {
  const { type } = classer([texte]);
  return { type, faits: extraire(type, [texte]) };
};
const valeur = (faits: ReturnType<typeof extraire>, predicat: string) => faits.find((f) => f.predicat === predicat)?.valeur;

const ALLEMANDE = 'Autohaus Saarblick GmbH  Datum: 05.10.2026\nRECHNUNG\nRechnungs-Nr. 2026-10418\nKennzeichen: FG-318-LK · Kilometerstand: 84.215 km\nÖlwechsel inkl. Motoröl 5W-30  1  96,00\nÖlfilter  1  18,50\nArbeitslohn  1  63,50\nNettobetrag  178,00 €\nMwSt. 19 %  33,82 €\nGesamtbetrag  211,82 €\nBremsflüssigkeit geprüft, in Ordnung.\n';
const SUISSE = 'Garage Rheinblick AG  Basel, 14.08.2026\nRECHNUNG\nRechnung Nr. 88-3310\nKontrollschild: F GD-045-PV · Kilometerstand 61 980\nÖlwechsel  1  119.00\nÖlfilter  1  24.50\nTotal exkl. MWST  CHF 228.50\nMWST 8,1 %  CHF 18.51\nTotal CHF  247.01\n';
const ANGLAISE = 'Dover Road Motors Ltd  Date: 02/08/2026\nINVOICE\nInvoice No. 10233\nRegistration: FK-447-DM · Mileage: 52,318 miles\nOil change 5W-30  1  £64.00\nOil filter  1  £12.50\nSubtotal  £121.50\nVAT 20%  £24.30\nTotal due  £145.80\n';

describe('papiers de frontaliers : lus en mots français, jamais appliqués d’office', () => {
  it('facture allemande : type, date, kilométrage, montant et vidange, tous seulement proposés', () => {
    const { type, faits } = lire(ALLEMANDE);
    expect(type).toBe('facture');
    expect(valeur(faits, 'odometre.releve')).toMatchObject({ nombre: 84215 });
    expect(faits.some((f) => f.valeur.type === 'montant' && f.valeur.centimes === 21182)).toBe(true);
    expect(faits.some((f) => f.predicat === 'operation.realisee' && /vidange/i.test((f.valeur as { libelle: string }).libelle))).toBe(true);
    expect(faits.every((f) => f.confiance < 0.6)).toBe(true);
    // « Bremsflüssigkeit geprüft, in Ordnung » : contrôlé, pas purgé.
    expect(faits.some((f) => f.predicat === 'operation.realisee' && /liquide/i.test((f.valeur as { libelle: string }).libelle))).toBe(false);
  });

  it('la preuve surligne le mot d’origine, pas sa traduction', () => {
    const km = extraire('facture', [ALLEMANDE]).find((f) => f.predicat === 'odometre.releve')!;
    expect(ALLEMANDE.slice(km.preuve!.debut, km.preuve!.fin)).toMatch(/Kilometerstand: 84\.215/);
  });

  it('francs suisses et livres : aucun montant en euros ; miles : aucun kilométrage', () => {
    const ch = lire(SUISSE);
    expect(ch.type).toBe('facture');
    expect(ch.faits.some((f) => f.valeur.type === 'montant')).toBe(false);
    expect(valeur(ch.faits, 'odometre.releve')).toMatchObject({ nombre: 61980 });
    const uk = lire(ANGLAISE);
    expect(uk.type).toBe('facture');
    expect(uk.faits.some((f) => f.valeur.type === 'montant')).toBe(false);
    expect(uk.faits.some((f) => f.predicat.startsWith('odometre.'))).toBe(false);
    expect(uk.faits.some((f) => f.predicat === 'operation.realisee')).toBe(true);
  });

  it('un rapport de contrôle allemand (TÜV) n’est pas un contrôle technique français ; un papier français n’est jamais traduit', () => {
    expect(lire('Prüfstelle Saarbrücken-Süd  Datum: 03.11.2026\nUntersuchungsbericht HU nach § 29 StVZO\nKennzeichen: SB-KR 412 · Kilometerstand: 74.802\nBremsanlage  ohne Mängel\nNächste HU  11/2028').type).toBe('inconnu');
    expect(langueDe('GARAGE DU PONT  FACTURE n° 12\nVidange  89,00\nTotal TTC  89,00 €\nService rapide, invoice sur demande')).toBeNull();
  });

  it('traduction : positions remises sur le texte d’origine', () => {
    const t = traduire('Ölfilter  18,50', 'de');
    expect(t.texte).toBe('Filtre à huile  18,50');
    expect(t.versOrigine(t.texte.indexOf('18,50'))).toBe('Ölfilter  18,50'.indexOf('18,50'));
    expect(t.versOrigine(0)).toBe(0);
  });

  it('en français aussi : « Liquide de frein contrôlé, correct » n’est pas une purge', () => {
    const faits = extraire('facture', ['GARAGE X\nFacture n° 1\nPlaquettes de frein avant  1  89,00\nTotal TTC  89,00 €\nLiquide de frein contrôlé, correct.\n']);
    expect(faits.filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur as { libelle: string }).libelle)).toEqual(['Plaquettes de frein avant']);
  });
  it('libellés en clair : « inkl. Motoröl » traduit, prix en livres ôtés, atelier nommé par sa forme de société', () => {
    const libelles = (t: string) => extraire('facture', [t]).filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur as { libelle: string }).libelle);
    expect(libelles(ALLEMANDE)).toContain('Vidange avec huile moteur 5W-30');
    expect(libelles(ANGLAISE)).toEqual(['Vidange 5W-30', 'Filtre à huile']);
    const atelier = extraire('facture', [ALLEMANDE]).find((f) => f.predicat === 'atelier.nom')!;
    expect(atelier.valeur).toMatchObject({ texte: 'Autohaus Saarblick GmbH' });
    expect(ALLEMANDE.slice(atelier.preuve!.debut, atelier.preuve!.fin)).toBe('Autohaus Saarblick GmbH');
    expect(atelier.confiance).toBeLessThan(0.6);
    expect(extraire('facture', [ANGLAISE]).find((f) => f.predicat === 'atelier.nom')?.valeur).toMatchObject({ texte: 'Dover Road Motors Ltd' });
  });
});
