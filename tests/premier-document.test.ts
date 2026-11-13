import { describe, expect, it } from 'vitest';
import { ApplicationCommune } from '../src/app/application.js';
import { JournalMemoire } from '../src/core/journal.js';
import { DepotMemoire } from '../src/plateforme/depot.js';

/** Application en mémoire dont la « lecture optique » rend un texte donné (le vrai OCR est testé dans photos.test.ts). */
function application(textes: Record<string, string>) {
  const horloge = () => new Date('2026-11-12T10:00:00Z');
  let dernier = '';
  const app = new ApplicationCommune({
    journal: new JournalMemoire(horloge), coffre: new DepotMemoire(), donnees: new DepotMemoire(), instantanes: new DepotMemoire(),
    lecteur: { pdf: async () => { throw new Error('pas de PDF'); }, ocr: async () => ({ texte: textes[dernier] ?? '', mots: [], confiance: 0.9, largeur: 1, hauteur: 1 }) },
    horloge,
  });
  const importer = (nom: string) => { dernier = nom; return app.importer(nom, new TextEncoder().encode(nom)); };
  return { app, importer };
}

const contravention = `AVIS DE CONTRAVENTION
Date de l'avis : 09/10/2026
Immatriculation du véhicule :[F6-417-RM ]
Marque : PEUGEOT
Date et heure de l'infraction : 03/10/2026 à 14h32
Montant de l'amende forfaitaire : 135,00 €`;

describe('premier document : le véhicule est proposé tout de suite', () => {
  it("une contravention scannée propose le véhicule avec sa plaque, même mal lue", async () => {
    const { app, importer } = application({ 'avis.jpg': contravention });
    const r = await importer('avis.jpg');
    expect(r.vehicule).toMatchObject({ nouveau: true, confirme: false, plaque: 'FG-417-RM' });
    // Un geste suffit : le véhicule est créé et le document appliqué, sans autre question.
    const fait = app.identifierVehicule(r.vehiculeId!, 'FG-417-RM');
    expect(fait.vehicule).toMatchObject({ confirme: true, plaque: 'FG-417-RM' });
    expect(fait.appliques).toContain(r.lotId);
    expect(app.vehicules()).toHaveLength(1);
  });

  it('la plaque corrigée par l’utilisateur remplace celle qui a été lue', async () => {
    const { app, importer } = application({ 'avis.jpg': contravention.replace('F6-417-RM', 'FG-417-RN') });
    const r = await importer('avis.jpg');
    app.identifierVehicule(r.vehiculeId!, 'fg 417 rm');
    expect(app.vehicules()[0]).toMatchObject({ plaque: 'FG-417-RM', confirme: true });
  });

  it("un document non reconnu qui porte une plaque propose aussi le véhicule", async () => {
    const { importer } = application({ 'courrier.jpg': 'Courrier divers\nconcernant votre véhicule immatriculé GH-482-KT\nCordialement' });
    const r = await importer('courrier.jpg');
    expect(r.type).toBe('inconnu');
    expect(r.vehicule).toMatchObject({ nouveau: true, plaque: 'GH-482-KT' });
  });

  it('sans plaque lisible, la plaque tapée est enregistrée comme déclaration', async () => {
    const { app, importer } = application({ 'facture.jpg': 'FACTURE\nDate : 18/06/2026\nVidange moteur 69,90\nTotal TTC : 69,90 €' });
    const r = await importer('facture.jpg');
    expect(r.vehicule).toMatchObject({ nouveau: true, plaque: null });
    app.identifierVehicule(r.vehiculeId!, 'ek209pd');
    expect(app.vehicules()[0]).toMatchObject({ plaque: 'EK-209-PD', confirme: true });
  });

  it("l'option « à l'étude » range le véhicule parmi les achats envisagés", async () => {
    const { app, importer } = application({ 'avis.jpg': contravention });
    const r = await importer('avis.jpg');
    app.identifierVehicule(r.vehiculeId!, '', 'etude');
    expect(app.vehicules()[0]).toMatchObject({ usage: 'etude', plaque: 'FG-417-RM' });
  });

  it('un second document du même véhicule est rattaché sans rien proposer', async () => {
    const { app, importer } = application({ 'avis.jpg': contravention, 'ct.jpg': 'PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 22/04/2026\nImmatriculation : FG-417-RM\nRésultat : Favorable' });
    const r = await importer('avis.jpg');
    app.identifierVehicule(r.vehiculeId!, 'FG-417-RM');
    const r2 = await importer('ct.jpg');
    expect(r2.vehicule).toMatchObject({ nouveau: false, confirme: true });
    expect(r2.etat).toBe('applique');
  });

  it('refuse une plaque illisible', async () => {
    const { app, importer } = application({ 'avis.jpg': contravention });
    const r = await importer('avis.jpg');
    expect(() => app.identifierVehicule(r.vehiculeId!, '#')).toThrow(/Plaque illisible/);
  });
});

describe('retirer un document mal lu', () => {
  it("ne laisse rien : ni document, ni véhicule proposé, et la même photo peut être réimportée", async () => {
    const { app, importer } = application({ 'flou.jpg': 'FACTURE\nDate : 18/O6/2026\nTotal TTC : 4l2 € illisible' });
    const r = await importer('flou.jpg');
    expect(app.vehicules()).toHaveLength(1);
    const rapport = app.abandonnerImport(r.documentId);
    expect(rapport.vehiculesRetires).toEqual([r.vehiculeId]);
    expect(app.vehicules()).toHaveLength(0);
    const r2 = await importer('flou.jpg');
    expect(r2.doublon).toBe(false);
  });

  it("garde le véhicule s'il a d'autres documents", async () => {
    const { app, importer } = application({ 'avis.jpg': contravention, 'flou.jpg': 'illisible' });
    const r = await importer('avis.jpg');
    app.identifierVehicule(r.vehiculeId!, 'FG-417-RM');
    const r2 = await importer('flou.jpg');
    expect(app.abandonnerImport(r2.documentId).vehiculesRetires).toEqual([]);
    expect(app.vehicules()).toHaveLength(1);
  });
});

describe('« Annuler » un document qui avait fait créer le véhicule', () => {
  it('retire aussi le véhicule vide, sinon le bouton semble ne rien faire', async () => {
    const { app, importer } = application({ 'avis.jpg': contravention });
    const r = await importer('avis.jpg');
    app.identifierVehicule(r.vehiculeId!, 'FG-417-RM');
    const lot = app.cockpit.etat().lots.get(r.lotId!)!;
    expect(app.cockpit.annulerLot(lot.id).vehiculesRetires).toEqual([r.vehiculeId]);
    expect(app.vehicules()).toHaveLength(0);
    // Deuxième clic (double toucher) : sans effet ni erreur.
    expect(app.cockpit.annulerLot(lot.id).vehiculesRetires).toEqual([]);
  });

  it("garde le véhicule quand d'autres documents le font vivre", async () => {
    const { app, importer } = application({ 'avis.jpg': contravention, 'avis2.jpg': contravention.replace('09/10/2026', '10/10/2026').replace('03/10/2026', '04/10/2026') });
    const r = await importer('avis.jpg');
    app.identifierVehicule(r.vehiculeId!, 'FG-417-RM');
    await importer('avis2.jpg');
    expect(app.cockpit.annulerLot(r.lotId!).vehiculesRetires).toEqual([]);
    expect(app.vehicules()).toHaveLength(1);
  });
});

describe('« Retirer tout cet import », document par document', () => {
  it('le dernier document retiré emporte le véhicule, quel que soit l’ordre', async () => {
    const { app, importer } = application({ 'avis.jpg': contravention, 'avis2.jpg': contravention.replace('09/10/2026', '10/10/2026').replace('03/10/2026', '04/10/2026') });
    const r1 = await importer('avis.jpg');
    const r2 = await importer('avis2.jpg');
    expect(app.vehicules()).toHaveLength(1);
    app.abandonnerImport(r1.documentId);
    expect(app.vehicules()).toHaveLength(1);
    expect(app.abandonnerImport(r2.documentId).vehiculesRetires).toHaveLength(1);
    expect(app.vehicules()).toHaveLength(0);
  });
});

describe('document non reconnu : on dit ce qu’on a lu, l’utilisateur choisit le type', () => {
  const avis = `Ville de Rennes
Madame, Monsieur, vous trouverez ci-dessous le détail.
Date et heure du constat : 14/10/2026 à 15h42
Immatriculation : GH-482-KT
Montant du forfait de post-stationnement : 35,00 €`;

  it('annonce la plaque lue sans inventer le type, puis relit le document comme le type choisi', async () => {
    const { app, importer } = application({ 'fps.jpg': avis.replace('forfait de post-stationnement', 'montant dû') });
    const r = await importer('fps.jpg');
    expect(r.type).toBe('inconnu');
    expect(r.explication).toMatch(/^J'ai lu la plaque GH-482-KT, mais je ne reconnais pas ce document/);
    expect(r.vehicule).toMatchObject({ nouveau: true, plaque: 'GH-482-KT' });
    const r2 = app.reclasserDocument(r.documentId, 'avis_fps');
    expect(r2.type).toBe('avis_fps');
    expect(r2.vehiculeId).toBe(r.vehiculeId);
    expect(r2.vehicule).toMatchObject({ nouveau: true, plaque: 'GH-482-KT' });
    expect(app.vehicules()).toHaveLength(1);
    expect(() => app.reclasserDocument(r.documentId, 'n_importe_quoi')).toThrow();
  });
});
