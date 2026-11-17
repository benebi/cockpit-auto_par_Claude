import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Application } from '../src/serveur/application.js';

/**
 * Du document lu jusqu'à « L'essentiel » : ce qu'une facture ou un procès-verbal change, ou ne doit pas changer,
 * aux quatre rappels (vidange, contrôle technique, plaquettes, pneus). Documents fictifs.
 */
const dossiers: string[] = [];
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

async function essentielApres(...documents: string[]) {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-lecture-'));
  dossiers.push(dossier);
  const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
  await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
  const id = app.vehicules()[0]!.id;
  app.cockpit.confirmerVehicule(id);
  for (const [i, d] of documents.entries()) await app.importer(`document-${i}.txt`, new TextEncoder().encode(d), id);
  const lignes = app.tableauDeBord(id).essentiel!.lignes;
  return (cle: string) => {
    const l = lignes.find((x) => x.cle === cle)!;
    return { statut: l.statut, quand: l.quand.replace(/[  ]/g, ' '), detail: l.detail.replace(/[  ]/g, ' ') };
  };
}

const entete = (n: number, date: string, km: string) => `GARAGE DU LAC\nFACTURE N° ${n} du ${date}\nImmatriculation : GH-482-KT  Kilométrage : ${km} km\n`;

describe('du document lu aux rappels de l’essentiel', () => {
  it('vidange de boîte et appoint d’huile : le rappel de vidange reste à renseigner', async () => {
    const e = await essentielApres(`${entete(12, '10/09/2026', '91 200')}Vidange boîte de vitesses automatique 189,00\nAppoint huile moteur 1L 14,00\nTotal TTC : 203,00 €\n`);
    expect(e('vidange').statut).toBe('inconnu');
  });

  it('vidange facturée : prochaine échéance calculée ; la facture la plus récente compte, quel que soit l’ordre d’ajout', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Vidange moteur 89,00\nTotal TTC : 89,00 €\n`, `${entete(11, '02/02/2025', '70 100')}Vidange moteur 85,00\nTotal TTC : 85,00 €\n`);
    expect(e('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 106 200 km ou septembre 2027' });
  });

  it('devis et avoir : rien n’est fait, aucun rappel ne bouge', async () => {
    const e = await essentielApres(
      'SPEEDY\nDEVIS N° D-55871\nEtabli le 03/06/2026\nGH-482-KT - 84 300 km\nForfait vidange 89,00\nRemplacement plaquettes avant 129,00\n4 pneus MICHELIN 205/55 R16 420,00\nTotal TTC 638,00 €\n',
      "GARAGE DU LAC\nFACTURE D'AVOIR N° AV-12 du 10/09/2026\nImmatriculation : GH-482-KT  Kilométrage : 91 200 km\nVidange moteur -89,00\nTotal TTC : -89,00 €\n",
    );
    for (const cle of ['vidange', 'plaquettes', 'pneus']) expect(e(cle).statut, cle).toBe('inconnu');
  });

  it('« plaquettes à 40 %, à surveiller » : la vidange est comptée, pas un changement de plaquettes', async () => {
    const e = await essentielApres('FEU VERT\nFACTURE N° 2026/118834  du 24/05/2026\nGH-482-KT - 82 455 kms\nForfait vidange 5W30 79,00\nContrôle gratuit 35 points : plaquettes AV à 40 %, à surveiller\nTOTAL TTC   79,00 EUR\n');
    expect(e('vidange').statut).toBe('ok');
    expect(e('plaquettes').statut).toBe('inconnu');
  });

  it('usure relevée par le garage : les plaquettes à 2 mm sont à changer, sans être notées comme changées', async () => {
    const e = await essentielApres(`${entete(31, '10/09/2026', '91 200')}Vidange moteur 89,00\nPlaquettes AV : 2 mm restants\nPneus arrière à 3 mm, à remplacer prochainement\nTotal TTC : 89,00 €\n`);
    expect(e('plaquettes').statut).not.toBe('ok');
    expect(e('plaquettes').detail).toMatch(/2 mm/);
    expect(e('plaquettes').detail).not.toMatch(/Changées/);
    expect(e('pneus').detail).toMatch(/3 mm/);
  });

  it('procès-verbal en deux colonnes : la limite de validité est la bonne', async () => {
    const e = await essentielApres('PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nCentre : AUTO BILAN LYON  N° PV : 25104567\nDate du contrôle  12/03/2026\nRésultat  A - FAVORABLE\nLimite de validité  11/03/2028\nImmatriculation  GH-482-KT\nKilométrage relevé  80 480 km\n');
    expect(e('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 11 mars 2028' });
  });

  it('contrôle défavorable puis contre-visite favorable : la contre-visite lève l’échéance proche', async () => {
    const defavorable = 'NORISKO\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate de visite : 20/10/2026   Nature : VTP\nN° immatriculation : GH-482-KT  Km compteur : 92 310\nRESULTAT : S - DEFAVORABLE POUR DEFAILLANCES MAJEURES\nContre-visite jusqu’au : 20/12/2026\n';
    expect((await essentielApres(defavorable))('ct')).toMatchObject({ statut: 'bientot', quand: 'Contre-visite jusqu’au 20 déc. 2026' });
    const e = await essentielApres(defavorable, 'NORISKO AUTO\nPROCES-VERBAL DE CONTRE-VISITE\nContre-visite du 02/11/2026 suite au contrôle du 20/10/2026\nImmatriculation : GH-482-KT   Kilométrage : 92 410 km\nRESULTAT DE LA CONTRE-VISITE : A - FAVORABLE\nProchain contrôle technique à effectuer avant le 20/10/2028\n');
    expect(e('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 20 oct. 2028' });
  });

  it('vidange facturée sans le mot : « Forfait entretien », « Huile 5W30 4,5 L »', async () => {
    const e = await essentielApres('RENAULT MINUTE\nFACTURE N° 77 du 10/09/2026\nImmat GH-482-KT  Km 91 200\nForfait entretien Renault 2 ans / 30 000 km 219,00\nHuile 5W30 RN17 4,5 L 58,00\nTotal TTC 277,00 €\n');
    expect(e('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 106 200 km ou septembre 2027' });
  });

  it('compteur et prochaine vidange sur la même ligne : le compteur du jour est gardé', async () => {
    const e = await essentielApres('GARAGE DU LAC\nFACTURE N° 30 du 10/09/2026\nImmatriculation : GH-482-KT\nKilométrage : 91 200 km   Prochaine vidange à 106 200 km\nVidange moteur 89,00\nTotal TTC : 89,00 €\n');
    expect(e('vidange').detail).toMatch(/à 91 200 km/);
  });

  it('facture datée dans l’avenir (année mal lue) : la vidange est gardée sans date, jamais datée d’un jour à venir', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2028', '91 200')}Vidange moteur 89,00\nTotal TTC : 89,00 €\n`);
    expect(e('vidange').detail).toMatch(/à 91 200 km/);
    expect(e('vidange').detail).not.toMatch(/2028/);
    expect(e('vidange').quand).not.toMatch(/2029/);
  });
  it('conseils datés en bas de facture (« à remplacer avant l’hiver », « à changer dans les 5 000 km ») : rien n’est changé', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Vidange moteur 89,00\nPneus arrière à remplacer avant l'hiver\nPlaquettes AV à changer dans les 5 000 km\nPlaquettes AR à remplacer d'ici 6 mois\nTotal TTC : 89,00 €\n`);
    expect(e('vidange').statut).toBe('ok');
    expect(e('pneus').statut).toBe('inconnu');
    expect(e('plaquettes').statut).toBe('inconnu');
  });

  it('libellés abrégés : « Vid. moteur + FH », « Remplt plaq. frein AV »', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Remplt plaq. frein AV 54,90\nVid. moteur + FH 79,00\nTotal TTC : 133,90 €\n`);
    expect(e('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 106 200 km ou septembre 2027' });
    expect(e('plaquettes').detail).toMatch(/Changées le 10 sept\. 2026/);
  });
  it('travaux refusés, reportés ou seulement chiffrés par devis : écrits sur la facture, mais pas faits', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Géométrie 79,00\nRemplacement plaquettes AV refusé par le client\nVidange non effectuée à la demande du client\nMontage pneus neufs : reporté\nDevis remis pour remplacement de 2 pneus AV\nTotal TTC : 79,00 €\n`);
    for (const cle of ['vidange', 'plaquettes', 'pneus']) expect(e(cle).statut).toBe('inconnu');
  });

  it('constats et conseils sans prix (« Plaquettes : RAS », « usés à 50 % », « nécessaire », « Prévoir… ») : rien n’est changé', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Géométrie 79,00\nPlaquettes : RAS\nPlaquettes AV usées à 70 %\nPneus AR usés à 50 %\nRemplacement des pneus avant nécessaire\nVidange conseillée dans 2 000 km\nPrévoir remplacement plaquettes arrière\nTotal TTC : 79,00 €\n`);
    for (const cle of ['vidange', 'plaquettes', 'pneus']) expect(e(cle).statut).toBe('inconnu');
  });

  it('travaux listés sans prix sous un forfait, ou pris sous garantie : ils sont faits', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Travaux effectués :\n- vidange moteur et remplacement filtre à huile\n- montage de 2 pneus neufs à l'avant\nRemplacement plaquettes AV sous garantie 0,00\nForfait 420,00\nTotal TTC : 420,00 €\n`);
    for (const cle of ['vidange', 'plaquettes', 'pneus']) expect(e(cle).statut).toBe('ok');
  });
  it('procès-verbal où le jour du contrôle est écrit « Date : … » : le dernier contrôle est bien celui du document', async () => {
    const e = await essentielApres('AUTOSUR\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nNature du contrôle : Visite technique périodique\nDate : 12/03/2026\nImmatriculation : GH-482-KT  Kilométrage : 80 480 km\nRésultat A\nProchain contrôle au plus tard le 12/03/2028\n');
    expect(e('ct')).toMatchObject({ statut: 'ok', quand: 'Jusqu’au 12 mars 2028', detail: 'Dernier contrôle le 12 mars 2026.' });
  });
  it('ticket de centre auto : « 60% d’usure » n’est pas un remplacement, « AV 5 MM  AR 3 MM » donne bien la plus faible', async () => {
    const e = await essentielApres("FEU VERT\nTICKET FACTURE N° 004512\nLe 10/09/2026 à 16:42\nGH482KT  PEUGEOT 308  91200 KM\nFORFAIT VIDANGE CONFORT 5W30      79,90\nPLAQUETTES AV : 60% D'USURE\nPNEUS AV 5 MM  AR 3 MM\nTOTAL TTC                         79,90\n");
    expect(e('vidange').statut).toBe('ok');
    expect(e('plaquettes').statut).toBe('inconnu');
    // 3 mm : le repère d’adhérence est atteint, la ligne passe « à changer bientôt ».
    // Mesurés à 3 mm le 10/09, plus d'un mois avant aujourd'hui : le délai conseillé est passé, c'est maintenant.
    expect(e('pneus')).toMatchObject({ statut: 'depasse', quand: 'À changer maintenant' });
    expect(e('pneus').detail).toMatch(/^3 mm à l’arrière/);
  });

  it('« Nous vous conseillons : remplacement des 2 pneus arrière sous 3 mois » : un conseil, pas un changement', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Révision avec vidange 139,00\nNous vous conseillons : remplacement des 2 pneus arrière sous 3 mois\nTotal TTC : 139,00 €\n`);
    expect(e('vidange').statut).toBe('ok');
    expect(e('pneus').statut).toBe('inconnu');
  });
  it('facture de concession en codes : « CARTOUCHE FILTRE HUILE », « HUILE TOTAL QUARTZ INEO FIRST 0W30 » valent une vidange', async () => {
    const e = await essentielApres('PEUGEOT - SOCIETE AUTOMOBILE DU RHONE\nFACTURE ATELIER N° 104512\nDate : 10/09/2026   OR n° 55120\nImmatriculation : GH-482-KT   Km : 91200\n1109CK   CARTOUCHE FILTRE HUILE              1    12,40\n9735K0   HUILE TOTAL QUARTZ INEO FIRST 0W30  4,25 76,50\nOP 4520  PLAQUETTES FREIN AV - REMPLACEMENT  T 0,80   68,00\nTOTAL TTC 388,56 EUR\n');
    expect(e('vidange')).toMatchObject({ statut: 'ok', quand: 'Vers 106 200 km ou septembre 2027' });
    expect(e('plaquettes').statut).toBe('ok');
  });

  it('huile de boîte ou de pont, même avec sa viscosité : pas une vidange moteur', async () => {
    const e = await essentielApres(`${entete(30, '10/09/2026', '91 200')}Huile de boîte TOTAL 75W80 2 L 38,00\nHuile pont arrière 80W90 24,00\nTotal TTC : 62,00 €\n`);
    expect(e('vidange').statut).toBe('inconnu');
  });
  it('carte grise : « X.1 VISITE AVANT LE … » encore à venir donne l’échéance du contrôle ; passée, la question reste posée', async () => {
    const carte = (x1: string) => `RÉPUBLIQUE FRANÇAISE\nCERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nB. 15/03/2017\nD.1 RENAULT\nD.3 CLIO\nE. VF1RH000123456789\nI. 02/09/2021\nP.3 ES\nX.1 VISITE AVANT LE ${x1}\n`;
    const ct = async (x1: string) => {
      const dossier = mkdtempSync(join(tmpdir(), 'cockpit-lecture-'));
      dossiers.push(dossier);
      const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
      await app.importer('carte-grise.txt', new TextEncoder().encode(carte(x1)));
      const id = app.vehicules()[0]!.id;
      app.cockpit.confirmerVehicule(id);
      return app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'ct')!;
    };
    expect((await ct('14/03/2027')).quand.replace(/[\u00a0\u202f]/g, ' ')).toBe('Jusqu’au 14 mars 2027');
    expect((await ct('14/03/2025')).statut).toBe('inconnu');
  });

  it('carte grise barrée « Vendu le … à 14H30 » : la plaque reste celle du champ A', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('carte_grise', ["CERTIFICAT D'IMMATRICULATION\nVENDU LE 12/10/2026 A 14H30\nA GH-482-KT\nB 15/06/2018\nD.1 PEUGEOT\nD.3 308\nE VF3LBHZTHJS123456\n"]);
    expect(faits.find((f) => f.predicat === 'vehicule.plaque')?.valeur).toMatchObject({ texte: 'GH-482-KT' });
  });
  it('relevé de compte et contrat de location : ils citent des factures sans en être, rien n’est affirmé', async () => {
    const { classer } = await import('../src/extraction/classifier.js');
    const releve = 'GARAGE DU LAC\nRELEVÉ DE COMPTE CLIENT au 30/09/2026\nFacture n° 30 du 10/09/2026   89,00\nFacture n° 31 du 20/09/2026  120,00\nSolde dû : 209,00 €\n';
    const location = 'EUROPCAR\nCONTRAT DE LOCATION N° 77\nVéhicule GH-482-KT  Km départ 12 400\nFacture de location à suivre\n';
    for (const t of [releve, location]) expect(classer([t]).type).not.toBe('facture');
  });

  it('facture d’acompte sur une commande de pneus : rien n’est encore monté', async () => {
    const e = await essentielApres("GARAGE DU LAC\nFACTURE D'ACOMPTE N° 30 du 10/09/2026\nImmatriculation : GH-482-KT\nAcompte sur commande de 4 pneus neufs 100,00\nTotal TTC : 100,00 €\n");
    expect(e('pneus').statut).toBe('inconnu');
  });
  it('rappel de facture impayée ou mise en demeure : une lettre qui cite une facture n’en est pas une', async () => {
    const { classer } = await import('../src/extraction/classifier.js');
    expect(classer(['PEUGEOT GRENOBLE\nRAPPEL DE FACTURE IMPAYEE\nFacture n° 88 du 20/10/2026 : 208,00 €\nMerci de régulariser sous 8 jours\n']).type).not.toBe('facture');
    expect(classer(['PEUGEOT GRENOBLE\nMise en demeure\nNotre facture n° 88 du 20/10/2026 de 208,00 € TTC reste impayée.\n']).type).not.toBe('facture');
    // Une vraie facture qui parle de relance dans ses conditions reste une facture.
    expect(classer(['GARAGE DU LAC\nFACTURE N° 88 du 20/10/2026\nVidange 89,00\nTotal TTC 89,00 €\nEn cas de retard, frais de relance de 40 €.\n']).type).toBe('facture');
  });
  it('devis d’assurance et constat amiable : ni devis de garage, ni attestation d’assurance', async () => {
    const { classer } = await import('../src/extraction/classifier.js');
    expect(classer(["MAIF\nDEVIS D'ASSURANCE AUTO\nVéhicule : PEUGEOT 308 GH-482-KT\nFormule Tous Risques : 612,00 € / an\nDevis valable 30 jours\n"]).type).not.toBe('devis');
    expect(classer(["CONSTAT AMIABLE D'ACCIDENT AUTOMOBILE\nDate de l'accident 10/09/2026\nVéhicule A  GH-482-KT  Société d'assurance MAIF  N° de contrat 1234567\nAttestation d'assurance valable du 01/01/2026 au 31/12/2026\n"]).type).not.toBe('attestation_assurance');
  });
  it('lettres lues à la place de chiffres (« 1O/09/2026 », « 91 2OO km ») : valeurs retrouvées mais à confirmer, jamais « 91 km »', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('facture', ['GARAGE DU LAC\nFACTURE N° 30 du 1O/09/2026\nImmatriculation : GH-482-KT  Kilométrage : 91 2OO km\nVidange moteur 89,00\nTotal TTC : 89,00 €\n'], '2026-11-12');
    const f = (p: string) => faits.find((x) => x.predicat === p)!;
    expect(f('document.date')).toMatchObject({ valeur: { date: '2026-09-10' }, confiance: 0.55 });
    expect(f('odometre.releve')).toMatchObject({ valeur: { nombre: 91200 }, confiance: 0.55 });
    // Ce qui a été lu net garde sa confiance.
    expect(f('vehicule.plaque').confiance).toBeGreaterThan(0.6);
    const coupe = extraire('facture', ['GARAGE DU LAC\nFACTURE N° 30 du 10/09/2026\nKilométrage : 9 1 200 km\nVidange moteur 89,00\n']);
    expect(coupe.find((x) => x.predicat === 'odometre.releve')).toBeUndefined();
  });

  it('« 91,200 km » ou « 91’200 km » : 91 200 proposé à confirmer, jamais « 91 km » ; date « 10 / 09 / 2026 » ou « 10 sept. 2026 » lue', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    for (const [date, km] of [['10 / 09 / 2026', '91,200'], ['10 sept. 2026', "91'200"]]) {
      const faits = extraire('facture', [`GARAGE DU LAC\nFACTURE N° 30 du ${date}\nImmatriculation : GH-482-KT  Kilométrage : ${km} km\nVidange moteur 89,00\nTotal TTC : 89,00 €\n`], '2026-11-12');
      expect(faits.find((x) => x.predicat === 'document.date')).toMatchObject({ valeur: { date: '2026-09-10' } });
      expect(faits.find((x) => x.predicat === 'odometre.releve')).toMatchObject({ valeur: { nombre: 91200 }, confiance: 0.55 });
    }
    // Compteur imprimé avec des décimales : « 91 200,00 km » est 91 200, pas 91.
    const decimales = extraire('facture', ['GARAGE DU LAC\nFACTURE N° 30 du 10/09/2026\nKilométrage: 91 200,00 km\nVidange moteur 89,00\n']);
    expect(decimales.find((x) => x.predicat === 'odometre.releve')).toMatchObject({ valeur: { nombre: 91200 } });
  });

  it('procès-verbal de contrôle technique daté « 12 / 03 / 2026 » ou « 12 mars 2026 » : contrôle, validité et limite de contre-visite lus', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const date = (faits: ReturnType<typeof extraire>, p: string) => (faits.find((x) => x.predicat === p)?.valeur as { date?: string } | undefined)?.date;
    const favorable = extraire('pv_ct', ['DEKRA\nPROCES-VERBAL DE CONTROLE TECHNIQUE\nDate du contrôle : 12 / 03 / 2026   N° PV : 26012345\nImmatriculation : GH-482-KT   Kilométrage relevé : 91 450\nRésultat : FAVORABLE\nLimite de validité du visa : 11 / 03 / 2028\n'], '2026-11-12');
    expect(date(favorable, 'ct.date')).toBe('2026-03-12');
    expect(date(favorable, 'ct.date_validite')).toBe('2028-03-11');
    const defavorable = extraire('pv_ct', ['SECURITEST\nPROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nVisite technique périodique du 12 mars 2026\nImmatriculation GH-482-KT  Kilométrage 91 450 km\nRésultat : S - DÉFAVORABLE pour défaillances majeures\nContre-visite à effectuer avant le 12 mai 2026\n'], '2026-11-12');
    expect(date(defavorable, 'ct.date')).toBe('2026-03-12');
    expect(date(defavorable, 'ct.date_limite_contre_visite')).toBe('2026-05-12');
  });

  it('carte grise : champ X.1 écrit « 12 / 01 / 2027 » lu ; facture manuscrite « Total 175 € » : montant proposé', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const carte = extraire('carte_grise', ["CERTIFICAT D'IMMATRICULATION\nA GH-482-KT\nB 12/01/2019\nD.1 PEUGEOT\nD.3 308\nX.1 12 / 01 / 2027\n"], '2026-11-12');
    expect(carte.find((x) => x.predicat === 'ct.date_validite')).toMatchObject({ valeur: { date: '2027-01-12' } });
    const facture = extraire('facture', ['GARAGE MARTIN\nFacture n° 17\nle 3 oct 2026\nGH 482 KT   92000 kms\nvidange + filtres   95 €\nplaquettes AR   80 €\nTotal   175 €\nPayé espèces\n'], '2026-11-12');
    expect(facture.find((x) => x.predicat === 'cout.facture')).toMatchObject({ valeur: { centimes: 17500 }, confiance: 0.7 });
    expect(facture.find((x) => x.predicat === 'document.date')).toMatchObject({ valeur: { date: '2026-10-03' } });
    // « Total HT 175 € » seul n'est pas un total à payer.
    const ht = extraire('facture', ['GARAGE MARTIN\nFacture n° 17 du 03/10/2026\nvidange 95 €\nTotal HT 175 €\n'], '2026-11-12');
    expect(ht.find((x) => x.predicat === 'cout.facture')).toBeUndefined();
    // Un mot après le montant change son sens : on s'abstient.
    for (const ligne of ['Total 175 € HT', 'Total 175 euros hors taxes', 'Total 30 € de remise']) {
      const f = extraire('facture', [`GARAGE MARTIN\nFacture n° 17 du 03/10/2026\nvidange 95 €\n${ligne}\n`], '2026-11-12');
      expect(f.find((x) => x.predicat === 'cout.facture'), ligne).toBeUndefined();
    }
  });

  it('visite technique volontaire ou contrôle complémentaire pollution : l’échéance du contrôle n’est pas repoussée de deux ans', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const pv = (nature: string, fin = '') => extraire('pv_ct', [`PROCES-VERBAL DE CONTROLE TECHNIQUE\n${nature}\nDate du contrôle : 12/03/2026\nImmatriculation GH-482-KT  Km 91 450\nRésultat : FAVORABLE\n${fin}`], '2026-11-12');
    const ct = (faits: ReturnType<typeof extraire>) => faits.filter((x) => x.predicat.startsWith('ct.')).map((x) => x.predicat);
    expect(ct(pv('Nature du contrôle : VISITE TECHNIQUE VOLONTAIRE'))).toEqual([]);
    expect(ct(pv('Contrôle complémentaire pollution'))).toEqual([]);
    // L'échéance imprimée, elle, reste lue ; le compteur aussi.
    const complementaire = pv('Contrôle complémentaire pollution', 'Prochain contrôle technique périodique avant le 11/03/2027\n');
    expect(ct(complementaire)).toEqual(['ct.date_validite']);
    expect(complementaire.find((x) => x.predicat === 'odometre.releve')).toMatchObject({ valeur: { nombre: 91450 } });
    // Le contrôle périodique n'est pas touché, même s'il annonce le prochain contrôle complémentaire.
    expect(ct(pv('Nature du contrôle : VISITE TECHNIQUE PERIODIQUE', 'Prochain contrôle complémentaire pollution avant le 11/03/2027\n'))).toEqual(['ct.date', 'ct.resultat']);
  });

  it('procès-verbal périodique d’utilitaire qui annonce « Contrôle complémentaire pollution à effectuer avant le … » : reste un contrôle périodique', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const ct = (texte: string) => extraire('pv_ct', [texte], '2026-11-12').filter((x) => x.predicat.startsWith('ct.')).map((x) => x.predicat);
    const corps = 'Date du contrôle : 12/03/2026\nImmatriculation GH-482-KT  Km 91 450\nRésultat : FAVORABLE\n';
    expect(ct(`PROCES-VERBAL DE CONTROLE TECHNIQUE\n${corps}Contrôle complémentaire pollution à effectuer avant le 11/03/2027\n`)).toEqual(['ct.date', 'ct.resultat']);
    expect(ct(`PROCES-VERBAL DE CONTROLE TECHNIQUE\nNature du contrôle : VISITE TECHNIQUE PERIODIQUE\n${corps}Contrôle complémentaire pollution\n`)).toEqual(['ct.date', 'ct.resultat']);
  });

  it('résultat coupé ou nié par la lecture : « DE FAV0RABLE » reste défavorable, « non favorable » n’est jamais favorable', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const resultat = (ligne: string) => {
      const f = extraire('pv_ct', [`PROCES-VERBAL DE CONTROLE TECHNIQUE\nImmatriculation GH-482-KT\nDate du contrôle : 12/03/2026\nKilométrage : 92000 km\n${ligne}\n`], '2026-11-12').find((x) => x.predicat === 'ct.resultat');
      return f && f.valeur.type === 'texte' ? f.valeur.texte : null;
    };
    expect(resultat('Résultat : DE FAV0RABLE')).toBe('defavorable_majeure');
    expect(resultat('Résultat : DÉ-FAVORABLE')).toBe('defavorable_majeure');
    expect(resultat('Résultat : non favorable')).toBeNull();
    expect(resultat('Résultat : FAV0RABLE')).toBe('favorable');
  });

  it('visite volontaire ou contrôle complémentaire annoncé en titre : le mot « périodique » ou une date sur la ligne ne le font pas passer pour un contrôle périodique', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const ct = (texte: string) => extraire('pv_ct', [texte], '2026-11-12').filter((x) => x.predicat.startsWith('ct.')).map((x) => x.predicat);
    const corps = 'Date du contrôle : 12/03/2026\nImmatriculation GH-482-KT  Km 91 450\nRésultat : FAVORABLE\n';
    expect(ct(`PROCES-VERBAL DE VISITE TECHNIQUE VOLONTAIRE\n${corps}Cette visite ne remplace pas la visite technique périodique obligatoire.\n`)).toEqual([]);
    expect(ct(`PROCES-VERBAL DE CONTROLE TECHNIQUE\nNature du contrôle : volontaire (hors périodique)\n${corps}`)).toEqual([]);
    expect(ct(`CONTROLE TECHNIQUE COMPLEMENTAIRE du 12/03/2026\n${corps}`)).toEqual([]);
  });

  it('carte grise lue sur une seule ligne, codes sans point : chaque valeur s’arrête au champ suivant', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('carte_grise', ["CERTIFICAT D'IMMATRICULATION\nA GH-482-KT B 12/01/2019 D.1 PEUGEOT D.2 LBHZTH D.3 308 E VF3LBHZTHKS012345 F.1 1840 J.1 VP P.3 GO I 03/02/2021 X.1 12/01/2027\n"], '2026-11-12');
    const texte = (p: string) => (faits.find((x) => x.predicat === p)?.valeur as { texte?: string } | undefined)?.texte;
    expect(texte('vehicule.modele')).toBe('308');
    expect(texte('vehicule.energie')).toBe('GO');
    expect(texte('vehicule.marque')).toBe('PEUGEOT');
  });

  it('procès-verbal mal lu (« contr6le », « RésuItat », « FAV0RABLE », « Lirnite ») ou résultat et validité sur une même ligne : tout est retrouvé', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const lu = (texte: string) => Object.fromEntries(extraire('pv_ct', [texte], '2026-11-12').filter((x) => x.predicat.startsWith('ct.')).map((x) => [x.predicat, (x.valeur as { date?: string; texte?: string }).date ?? (x.valeur as { texte?: string }).texte]));
    const attendu = { 'ct.date': '2026-03-12', 'ct.resultat': 'favorable', 'ct.date_validite': '2028-03-11' };
    expect(lu('PROCES-VERBAL DE CONTROLE TECHNlQUE\nDate du contr6le : 12/03/2026\nlmmatriculation GH-482-KT  Kilornétrage 91 450 km\nRésuItat : FAVORABLE\nLirnite de validité : 11/03/2028\n')).toEqual(attendu);
    expect(lu('PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle: 12/03/2026\nImmatriculation: GH-482-KT\nRésultat: FAV0RABLE\nValidité: 11/03/2028\n')).toEqual(attendu);
    expect(lu('PROCES-VERBAL DE CONTROLE TECHNIQUE\nDate du contrôle : 12/03/2026  Résultat : A  Limite de validité : 11/03/2028\nGH-482-KT  91 450 km\n')).toEqual(attendu);
    // Le sens dangereux : « DEFAV0RABLE » ne devient jamais favorable, et « Validité : » ne prend pas la date de contre-visite.
    const refuse = lu('PROCES-VERBAL DE CONTROLE TECHNIQUE\nDate du contrôle : 12/03/2026\nGH-482-KT\nRésultat : S  DEFAV0RABLE\nValidité : limitée\nContre-visite jusqu’au 12/05/2026\n');
    expect(refuse['ct.resultat']).toBe('defavorable_majeure');
    expect(refuse['ct.date_validite']).toBeUndefined();
  });

  it('photo floue : « 208 500 km 8u 06/10/2027 » sans libellé lisible reste une échéance, pas le compteur du jour', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('facture', ['PNEUS Services\nFACTURE  ATELIER N" F2601738\n5  702  PW-I2S-ET  178 605 kmg  24/102013\n238405  VIDANGE MOTEUR  1  29.00  29.00\nTOTAL TEC  14184€\n208 500 km 8u 06/10/2027\n'], '2026-11-12');
    expect(faits.find((f) => f.predicat === 'odometre.releve')?.valeur).not.toMatchObject({ nombre: 208500 });
  });
  it('plaque lue à un caractère près (photo floue) : rattaché à la voiture connue, à confirmer, sans créer une seconde voiture ni changer sa plaque', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-lecture-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
    const id = app.vehicules()[0]!.id;
    app.cockpit.confirmerVehicule(id);
    const facture = (plaque: string) => new TextEncoder().encode(`GARAGE DU LAC\nFACTURE N° 30 du 10/09/2026\nImmatriculation : ${plaque}  Kilométrage : 91 200 km\nVidange moteur 89,00\nTotal TTC : 89,00 €\n`);
    const proche = await app.importer('facture.txt', facture('GH-482-KY'));
    expect(proche).toMatchObject({ vehiculeId: id, etat: 'en_attente' });
    expect(proche.explication).toMatch(/diffère d'un caractère/);
    expect(app.vehicules()).toHaveLength(1);
    expect(app.vehicules()[0]!.plaque).toBe('GH-482-KT');
    // Confirmé d'un geste : la vidange compte, la plaque de la voiture ne bouge pas.
    app.cockpit.rattacherLot(proche.lotId!, id);
    expect(app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut).toBe('ok');
    expect(app.vehicules()[0]!.plaque).toBe('GH-482-KT');
    // Deux caractères d'écart : une autre voiture, proposée à part comme avant.
    const autre = await app.importer('facture-2.txt', facture('GM-482-KY'));
    expect(autre.vehiculeId).not.toBe(id);
  });
  it('carte grise photographiée : « B » lu « 8 » garde la bonne première immatriculation ; champ B perdu, la date du certificat n’est jamais prise pour elle', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const premiere = (t: string) => extraire('carte_grise', [t], '2026-11-12').find((f) => f.predicat === 'vehicule.date_premiere_immatriculation');
    const huit = premiere("CERTIFICAT D'IMMATRICULATION\nA. VM-487-QS  8.25/10/2021\nD.1 PEUGEOT\nE. VF3HZYF6YDL934208  I. 18/02/2022\n");
    expect(huit?.valeur).toMatchObject({ date: '2021-10-25' });
    expect(huit!.confiance).toBeLessThan(0.9);
    // Champ B absent du texte lu : seule la date du certificat (I) reste, elle n'est pas la première immatriculation.
    expect(premiere("CERTIFICAT D'IMMATRICULATION\nA. VM-487-QS\nD.1 PEUGEOT\nE. VF3HZYF6YDL934208  I. 18/02/2022\n")).toBeUndefined();
    // Un « 8 » qui n'est pas en début de case ne compte pas : le champ B lisible l'emporte.
    expect(premiere("CERTIFICAT D'IMMATRICULATION\nA. VM-487-QS  B. 25/10/2021\nF.1 1850 8. 12/03/2020\nI. 18/02/2022\n")?.valeur).toMatchObject({ date: '2021-10-25' });
  });

  it('contrôle technique photographié : « Km au compaer: 168669 » donne le compteur', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('pv_ct', ["PROCES-VERBAL DE CONTROLE TECHNIQUE\nDate du contrôle : 04/11/2024\nImmatriculation : AM-206-NB  Km au compaer: 168669\nRésultat du contrôle : A - Favorable\n"], '2026-11-12');
    expect(faits.find((f) => f.predicat === 'odometre.releve')?.valeur).toMatchObject({ nombre: 168669 });
    // Deux-points lu point-virgule.
    expect(extraire('pv_ct', ["PROCES-VERBAL DE CONTROLE TECHNIQUE\nDate du contrôle : 04/11/2024\nImmatriculation : AM-206-NB  Km au compteur ; 168669\n"], '2026-11-12').find((f) => f.predicat === 'odometre.releve')?.valeur).toMatchObject({ nombre: 168669 });
    // Sans « au » ni « du », un mot voisin de « compteur » n'annonce pas un relevé.
    const facture = extraire('facture', ["GARAGE DU LAC\nFACTURE du 10/09/2026\nGH-482-KT\nForfait 100 km compris 2026\nTotal TTC : 89,00 €\n"], '2026-11-12');
    expect(facture.find((f) => f.predicat === 'odometre.releve')).toBeUndefined();
  });
  it('garde-fous : « date de la contre-visite » sur un contrôle périodique n’est pas la date du contrôle ; un « 8. » daté après le certificat n’est pas le champ B', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const pv = extraire('pv_ct', ['PROCES-VERBAL DE CONTROLE TECHNIQUE\nImmatriculation GH-482-KT\nContrôle effectué le 12/03/2026\nRésultat : S DEFAVORABLE\nDate de la contre-visite : 11/05/2026\n'], '2026-11-12');
    expect(pv.find((x) => x.predicat === 'ct.date')?.valeur).not.toMatchObject({ date: '2026-05-11' });
    const carte = extraire('carte_grise', ["CERTIFICAT D'IMMATRICULATION\nA GH-482-KT\nD.1 PEUGEOT\nD.3 308\nP.1 1598  8. 12/01/2027\nI 03/02/2021\n"], '2026-11-12');
    expect(carte.find((x) => x.predicat === 'vehicule.date_premiere_immatriculation')).toBeUndefined();
  });

  it('PV de contre-visite : sa date est celle de la contre-visite, jamais celle du contrôle périodique rappelé', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('pv_ct', ["PROCES VERBAL DE CONTRE-VISITE\nContrôle technique périodique du 12/03/2026\nDate de la contre-visite : 20/04/2026\nGH-482-KT   91 650 km\nRésultat : DEFAVORABLE POUR DEFAILLANCES MAJEURES\nNouvelle contre-visite avant le 20/06/2026\n"], '2026-11-12');
    const de = (p: string) => faits.find((f) => f.predicat === p)?.valeur;
    expect(de('ct.date')).toMatchObject({ date: '2026-04-20' });
    expect(de('ct.nature')).toMatchObject({ texte: 'contre_visite' });
    expect(de('ct.resultat')).toMatchObject({ texte: 'defavorable_majeure' });
    expect(de('ct.date_limite_contre_visite')).toMatchObject({ date: '2026-06-20' });
    expect(de('ct.date_validite')).toBeUndefined();
  });

  it('facture de pneus : le libellé ne garde pas le « 4 x » du prix unitaire', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const faits = extraire('facture', ["PNEUS OUEST\nFacture n° F2026-0412   Date : 10/09/2026\nVéhicule : GH-482-KT  Kilométrage : 91 200 km\n4 MICHELIN PRIMACY 4 205/55 R16 91V   4 x 96,00   384,00\nMontage équilibrage x4   60,00\nTotal TTC   457,40 €\n"], '2026-11-12');
    expect(faits.find((f) => f.predicat === 'operation.realisee')?.valeur).toMatchObject({ libelle: 'Pneus neufs 4 MICHELIN PRIMACY 4 205/55 R16 91V' });
    expect(faits.find((f) => f.predicat === 'cout.facture')?.valeur).toMatchObject({ centimes: 45740 });
  });
  it('carte grise floue : une seule date lisible n’est jamais prise pour la première immatriculation ; « 8.1605/2016 » est proposé à confirmer', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const premiere = (t: string) => extraire('carte_grise', [t], '2026-11-12').find((f) => f.predicat === 'vehicule.date_premiere_immatriculation');
    // Champ I lu « 1. » : la seule date de la carte est celle du certificat.
    expect(premiere("CERTIFICAT D'IMMATRICULATION\nA.TK-158-SR\nD3T-ROC\n1.01/08/2025\n")).toBeUndefined();
    const colle = premiere("CERTIFICAT D'IMMATRICULATION\nA.TK-158-SR  8.1605/2016\nD3T-ROC\nEWVWSPSKRUNSOHHIS  1.01/08/2025\n");
    expect(colle?.valeur).toMatchObject({ date: '2016-05-16' });
    expect(colle!.confiance).toBeLessThan(0.6);
    // Date reconstituée postérieure au certificat : impossible, rien n'est proposé.
    expect(premiere("CERTIFICAT D'IMMATRICULATION\nA.TK-158-SR  8.1605/2030\nI. 01/08/2025\n")).toBeUndefined();
    // Deux dates lisibles, code B illisible : la plus ancienne reste la première immatriculation.
    expect(premiere("CERTIFICAT D'IMMATRICULATION\nA.TK-158-SR  R 16/05/2016\nD3T-ROC\n1.01/08/2025\n")?.valeur).toMatchObject({ date: '2016-05-16' });
  });

  it('avis de stationnement froissé : montant sous « Montant à régler » proposé, jamais un montant nul ni inférieur au minoré', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const montant = (t: string) => extraire('avis_fps', [t], '2026-11-12').find((f) => f.predicat === 'stationnement.montant');
    const lu = montant("AVIS DE PAIEMENT  FPS\nDate et heure du constat : 20/01/2024 à 17h17\nImmatriculation du véhicule : GQ-310-JL\nMontant à régler\nMtan40,00€\nMontant minoré si paiement sos 7 h:30,00 €\n");
    expect(lu?.valeur).toMatchObject({ centimes: 4000 });
    // Sous le seuil d'acceptation d'office (0,6) : le montant d'un libellé illisible reste à confirmer.
    expect(lu!.confiance).toBeLessThan(0.6);
    expect(montant("AVIS DE PAIEMENT  FPS\nGQ-310-JL\nMontant à régler\nMotat  f pt-tionnemen0,00€\nMontant minoré si paiement sous 72 h : 30,00 €\n")).toBeUndefined();
    expect(montant("AVIS DE PAIEMENT  FPS\nGQ-310-JL\nMontant à régler\nMontant minoré si paiement sous 72 h : 30,00 €\n")).toBeUndefined();
    expect(montant("AVIS DE PAIEMENT  FPS\nGQ-310-JL\nMontant à régler\nFrais 20,00 €\nMontant minoré si paiement sous 72 h : 30,00 €\n")).toBeUndefined();
  });

  it('ticket de carburant : « TOTAL 29, 68 EUR » lu ; sans monnaie derrière, l’espace n’est pas tolérée', async () => {
    const { extraire } = await import('../src/extraction/extracteurs.js');
    const plein = (t: string) => extraire('ticket_energie', [t], '2026-11-12').find((f) => f.predicat === 'energie.plein')?.valeur;
    expect(plein("STATION RN12\n25/09/2024 21:57\nPOMPE 5 GAZOLE\nVOLUME  15,22 L\nPRIX/L 1,950 EUR\nTOTAL 29, 68 EUR\n")).toMatchObject({ centimes: 2968, quantite: 15.22 });
    // Un total bien lu l'emporte sur un montant à espace placé avant lui.
    expect(plein("STATION RN12\n25/09/2024 21:57\nVOLUME  15,22 L\nMontant 12, 50 € lavage\nTOTAL 45,00 €\n")).toMatchObject({ centimes: 4500 });
    expect(plein("STATION RN12\n25/09/2024 21:57\nVOLUME  15,22 L\nTOTAL 29, 68 points fidélité\nTOTAL 31,00 EUR\n")).toMatchObject({ centimes: 3100 });
  });
});

describe('page de carnet d’entretien : la dernière révision, proposée puis confirmée', () => {
  it('« À valider » montre la révision datée ; confirmée, le rappel de vidange repart de cette date et de ce kilométrage', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-carnet-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
    const id = app.vehicules()[0]!.id;
    app.cockpit.confirmerVehicule(id);
    const carnet = "CARNET D'ENTRETIEN\nRévision des 60 000 km  Km : 59 870  Date : 22/04/2024\nRévision des 90 000 km  Km : 89 410  Date : 17/04/2026\nGARAGE MOREAU\n49400 DISTRÉ\n";
    await app.importer('carnet.txt', new TextEncoder().encode(carnet), id);
    const ligne = () => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!;
    // Proposé seulement : rien ne bouge avant la confirmation.
    expect(ligne().statut).toBe('inconnu');
    const attente = app.cockpit.enAttente().assertions.filter((a) => a.vehiculeId === id);
    const revision = attente.find((a) => /Révision \(carnet\)/.test(a.valeur));
    expect(revision).toBeDefined();
    const km = attente.find((a) => /89\s?410/.test(a.valeur.replace(/[\u00a0\u202f]/g, ' ')));
    expect(km).toBeDefined();
    app.cockpit.confirmerAssertion(revision!.id);
    app.cockpit.confirmerAssertion(km!.id);
    expect(ligne().statut).toBe('ok');
    expect(ligne().quand.replace(/[\u00a0\u202f]/g, ' ')).toBe('Vers 104 400 km ou avril 2027');
  });
});

describe('date de document mal lue (« 14/10/2025 » pour 2026, lue sûre par l’OCR)', () => {
  it('un relevé plus récent à un kilométrage plus bas : le document est mis en attente, rien n’est appliqué, la date est citée', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'cockpit-annee-'));
    dossiers.push(dossier);
    const app = new Application(dossier, () => new Date('2026-11-12T10:00:00Z'));
    await app.importer('carte-grise.txt', new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'carte-grise.txt'))));
    const id = app.vehicules()[0]!.id;
    app.cockpit.confirmerVehicule(id);
    await app.importer('a.txt', new TextEncoder().encode(`${entete(1, '12/05/2026', '98 000')}Vidange moteur 89,00\nTotal TTC : 89,00 €\n`), id);
    const r = await app.importer('b.txt', new TextEncoder().encode(`${entete(2, '14/10/2025', '102 650')}Diagnostic électronique 69,00\nTotal TTC : 69,00 €\n`), id);
    expect(r.etat).toBe('en_attente');
    expect(r.nbAppliques).toBe(0);
    expect(r.explication).toMatch(/la date du document/);
  });
});
