import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';

const val = (f: ReturnType<typeof extraire>, p: string) => { const v = f.find((x) => x.predicat === p)?.valeur; return v?.type === 'texte' ? v.texte : undefined; };
const CT_FAVORABLE = "CONTRÔLE AUTO DU LITTORAL  PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre agréé n° S056T104\nZA de Kerpont - 56850 CAUDAN  D'UN VÉHICULE LÉGER\nTél. 02 00 00 56 85  N° du procès-verbal : 25168004127\nNature du contrôle  Date du contrôle  Résultat du contrôle  Limite de validité du contrôle\nVisite technique périodique  17/06/2025  A - FAVORABLE  16/06/2027\nImmatriculation et pays  Date de lère mise en circulation  Date d'immatriculation  Kilométrage relevé\nFA-218-NV F  24/09/2018  24/09/2018  104 233 km\n";
const CT_LIGNE = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nSÉCURITÉ CONTRÔLE 35 - Agrément S035C221 - 4 rue de la Rigourdière - 35510 CESSON-SÉVIGNÉ\nImmatriculation  Marque  Désignation commerciale  Énergie\nCX-705-RA  VOLKSWAGEN  POLO\nType de contrôle  Date du contrôle  Résultat\nContrôle technique périodique  08/10/2025  A - FAVORABLE\n";
const CT_SITE = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre : Autosur Lyon Gerland\n12 avenue Tony Garnier\n69007 LYON\nTél : 04.00.00.12.34 - www.autosur.fr\nImmatriculation : GH-482-KT\nDate du contrôle : 14/01/2025\nRésultat : A - Favorable\n";
const CONCESSION = "GARAGE DE L'ESTUAIRE SAS  M. ET MME BERTHIER\nConcessionnaire - Réparateur agréé  8 IMPASSE DES LILAS\n12 avenue des Chantiers - 44600 SAINT-NAZAIRE  44500 LA BAULE\nTél. 02 00 00 12 12 - atelier@estuaire.example\nFACTURE ATELIER\nN° facture  Date facture\nFA250902-0318  02/09/2025\nImmatriculation  Modèle  Kilométrage\nGT-517-MZ  CLIO V  45 120\nVidange huile moteur 5W30  74,11\nTotal TTC  387,64 €\n";
const LETTRE = "Garage Le Goff & Fils\nRéparateur indépendant depuis 1987\n2 rue de la Forge - 29800 LANDERNEAU - 02 00 00 29 80\nLanderneau, le 29 juillet 2025\nFACTURE n° 25-0731\nDoit : M. KERBRAT YVES, 11 hameau de Kerlaouen, 29800 PLOUÉDERN\nVéhicule : RENAULT KANGOO immatriculé BV-455-SE\nKilométrage au compteur : 211 480 km\nVidange moteur  62,00 €\nTotal TTC  99,00 €\n";
const SANS = "Garage du Centre (exemple fictif)\nFACTURE n° 2026-0031 du 20/03/2026\nImmatriculation : GH-482-KT\nVidange huile moteur et filtre à huile  89,90 €\nTotal TTC : 89,90 €\n";

describe('coordonnées du centre et de l’atelier, lues sous leur nom', () => {
  it('centre en tête sans libellé : nom, adresse, téléphone', () => {
    const f = extraire('pv_ct', [CT_FAVORABLE], '2026-12-05');
    expect(val(f, 'ct.centre')).toBe('CONTRÔLE AUTO DU LITTORAL');
    expect(val(f, 'ct.centre.adresse')).toBe('ZA de Kerpont, 56850 Caudan');
    expect(val(f, 'ct.centre.telephone')).toBe('02 00 00 56 85');
    expect(val(f, 'ct.centre.site')).toBeUndefined();
  });
  it('tout sur une ligne : le numéro d’agrément n’est ni le nom ni l’adresse', () => {
    const f = extraire('pv_ct', [CT_LIGNE], '2026-12-05');
    expect(val(f, 'ct.centre')).toBe('SÉCURITÉ CONTRÔLE 35');
    expect(val(f, 'ct.centre.adresse')).toBe('4 rue de la Rigourdière, 35510 Cesson-Sévigné');
    expect(val(f, 'ct.centre.telephone')).toBeUndefined();
  });
  it('site imprimé : gardé tel quel', () => {
    const f = extraire('pv_ct', [CT_SITE], '2026-12-05');
    expect(val(f, 'ct.centre')).toBe('Autosur Lyon Gerland');
    expect(val(f, 'ct.centre.adresse')).toBe('12 avenue Tony Garnier, 69007 Lyon');
    expect(val(f, 'ct.centre.telephone')).toBe('04 00 00 12 34');
    expect(val(f, 'ct.centre.site')).toBe('www.autosur.fr');
  });
  it('facture en deux colonnes : l’adresse du client n’est jamais celle du garage ; un courriel n’est pas un site', () => {
    const f = extraire('facture', [CONCESSION], '2026-12-05');
    expect(val(f, 'atelier.adresse')).toBe('12 avenue des Chantiers, 44600 Saint-Nazaire');
    expect(val(f, 'atelier.telephone')).toBe('02 00 00 12 12');
    expect(val(f, 'atelier.site')).toBeUndefined();
  });
  it('facture façon lettre : le bloc « Doit » du client arrête l’en-tête', () => {
    const f = extraire('facture', [LETTRE], '2026-12-05');
    expect(val(f, 'atelier.adresse')).toBe('2 rue de la Forge, 29800 Landerneau');
    expect(val(f, 'atelier.telephone')).toBe('02 00 00 29 80');
  });
  it('rien d’imprimé : rien d’inventé', () => {
    const f = extraire('facture', [SANS], '2026-12-05');
    expect(f.filter((x) => /^atelier\.(adresse|telephone|site)$/.test(x.predicat))).toEqual([]);
  });
});

describe('la ligne de l’essentiel dit où reprendre rendez-vous', () => {
  it('le centre du dernier contrôle et le garage de la dernière vidange, avec leurs coordonnées imprimées', async () => {
    const { mkdtempSync, readFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { Application } = await import('../src/serveur/application.js');
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-lieu-'));
    try {
      const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
      await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
      const id = app.vehicules()[0]!.id;
      app.cockpit.confirmerVehicule(id);
      const doc = (t: string) => new TextEncoder().encode(t);
      await app.importer('pv.txt', doc('PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre : Autosur Lyon Gerland\n12 avenue Tony Garnier\n69007 LYON\nTél : 04 00 00 12 34\nDate du contrôle : 14/01/2025\nImmatriculation : GH-482-KT\nKilométrage relevé : 78 310 km\nRésultat : A - Favorable\n'), id);
      await app.importer('f1.txt', doc('GARAGE DU LAC\n3 rue du Port - 74000 ANNECY - 04 00 00 74 74\nFACTURE N° 12 du 10/03/2026\nImmatriculation : GH-482-KT  Kilométrage : 88 200 km\nVidange huile moteur et filtre à huile 89,90 €\nTotal TTC : 89,90 €\n'), id);
      await app.importer('f2.txt', doc('PNEUS OUEST\nFACTURE N° 40 du 10/09/2026\nImmatriculation : GH-482-KT  Kilométrage : 91 200 km\n4 pneus MICHELIN PRIMACY 4 205/55 R16 384,00 €\nTotal TTC : 384,00 €\n'), id);
      const lignes = app.tableauDeBord(id).essentiel!.lignes;
      const lieu = (cle: string) => lignes.find((l) => l.cle === cle)?.lieu;
      expect(lieu('ct')).toEqual({ chez: 'Dernier contrôle', nom: 'Autosur Lyon Gerland', adresse: '12 avenue Tony Garnier, 69007 Lyon', ville: 'Lyon', telephone: '04 00 00 12 34' });
      expect(lieu('vidange')).toEqual({ chez: 'Dernière vidange', nom: 'GARAGE DU LAC', adresse: '3 rue du Port, 74000 Annecy', ville: 'Annecy', telephone: '04 00 00 74 74' });
      // Les pneus ont leur propre atelier ; les plaquettes, jamais facturées, renvoient au dernier garage, pas au marchand de pneus.
      expect(lieu('pneus')).toMatchObject({ chez: 'Derniers pneus', nom: 'PNEUS OUEST' });
      expect(lieu('plaquettes')).toMatchObject({ chez: 'Votre garage', nom: 'GARAGE DU LAC' });
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  });
});
