import { describe, expect, it } from 'vitest';
import { vueAchat } from '../src/core/achat.js';
import { vueBudget } from '../src/core/budget.js';
import { Cockpit } from '../src/core/cockpit.js';
import { controlerDossier } from '../src/core/coherence.js';
import { vueContraventions } from '../src/core/contraventions.js';
import { vueCritair } from '../src/core/critair.js';
import { chargerDemarches, vueDemarches } from '../src/core/demarches.js';
import { JournalMemoire } from '../src/core/journal.js';
import { ajouterMois, echeanceAnniversaire } from '../src/core/reglesCt.js';
import { vueDernierCt } from '../src/core/vues.js';
import { classer } from '../src/extraction/classifier.js';
import { extraire, normeEuroV9 } from '../src/extraction/extracteurs.js';
import { calculerCockpit, chargerPack, type VueCockpit } from '../src/rules/moteur.js';

/**
 * Cas de la revue métier du 12/11/2026 : délais d'amende, contre-visite, deux-roues, collection,
 * utilitaires, Crit'Air, vente et achat. Chaque cas reprend l'entrée et le résultat attendu de la revue.
 */

const pack = chargerPack();

function dossier(docs: string[], aujourdhui: string) {
  const horloge = () => new Date(`${aujourdhui}T09:00:00Z`);
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  let v: string | undefined;
  for (const [i, d] of docs.entries()) {
    const r = c.importerDocument({ nom: `d${i}.txt`, typeMime: 'text/plain', methode: 'texte_pdf', pages: [d], ...(v ? { vehiculeId: v } : {}) });
    if (!v && r.vehiculeId) {
      v = r.vehiculeId;
      c.confirmerVehicule(v);
    }
  }
  return { c, v: v!, e: c.etat(), cockpit: () => calculerCockpit(c.etat(), v!, aujourdhui, pack) };
}

const actions = (k: VueCockpit) => [k.prioritaire, ...k.suivantes, ...k.autres].filter((a) => a !== null);
const CG = (lignes: string) => `CERTIFICAT D'IMMATRICULATION\nA. GH-482-KT\nE. VF1RH000123456789\n${lignes}`;
const PV = (date: string, resultat: string, suite = '') =>
  `PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nImmatriculation : GH-482-KT\nDate du contrôle : ${date}\nRésultat : ${resultat}\n${suite}`;
const CV = (date: string, resultat: string) => `PROCÈS-VERBAL DE CONTRE-VISITE\nImmatriculation : GH-482-KT\nDate du contrôle : ${date}\nRésultat : ${resultat}`;
const MAJEURE = 'Défaillances majeures\n1.2.1.b.2 Disque de frein avant usé';

describe('dates : fin de mois et veille de l’anniversaire', () => {
  it('ajoute des mois sans déborder sur le mois suivant', () => {
    expect(ajouterMois('2025-12-31', 2)).toBe('2026-02-28');
    expect(ajouterMois('2027-12-31', 2)).toBe('2028-02-29');
    expect(ajouterMois('2026-07-31', 2)).toBe('2026-09-30');
    expect(ajouterMois('2025-12-30', 2)).toBe('2026-02-28');
    expect(ajouterMois('2024-02-29', 24)).toBe('2026-02-28');
    expect(ajouterMois('2026-05-14', 2)).toBe('2026-07-14');
  });

  it('arrête la validité à la veille de l’anniversaire (29 février : dernier jour du mois)', () => {
    expect(echeanceAnniversaire('2025-05-14', 24)).toBe('2027-05-13');
    expect(echeanceAnniversaire('2024-02-29', 24)).toBe('2026-02-28');
    expect(echeanceAnniversaire('2022-10-01', 48)).toBe('2026-09-30');
    expect(echeanceAnniversaire('2026-03-01', 24)).toBe('2028-02-29');
  });
});

describe('amendes : délais du paiement en ligne (T1 à T3)', () => {
  const AVIS = "AVIS DE CONTRAVENTION\nANTAI\nImmatriculation : GH-482-KT\nDate d'envoi de l'avis : 02/11/2026\nMontant de l'amende forfaitaire minorée : 90,00 €\nMontant de l'amende forfaitaire : 135,00 €\nMontant de l'amende forfaitaire majorée : 375,00 €";
  const action = (k: VueCockpit) => actions(k).find((a) => a.id.startsWith('contravention'))!;

  it('du 16e au 30e jour, la minorée reste payable en ligne', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 GO'), AVIS], '2026-11-22');
    const avis = vueContraventions(d.e, d.v, '2026-11-22', pack.regles.contravention!)[0]!;
    expect(avis.etape).toBe('minoree_en_ligne');
    expect(avis.prochaineLimite?.date).toBe('2026-12-02');
    const a = action(d.cockpit());
    expect(a.titre).toContain('90 €');
    expect(a.titre).not.toContain('135');
    expect(a.pourquoi).toContain('90 € si vous payez en ligne avant le 02/12/2026');
    expect(a.echeance).toBe('2026-12-02');
  });

  it('du 46e au 60e jour, la forfaitaire reste payable en ligne, sans titre « dépassé »', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 GO'), AVIS], '2026-12-27');
    const avis = vueContraventions(d.e, d.v, '2026-12-27', pack.regles.contravention!)[0]!;
    expect(avis.etape).toBe('forfaitaire_en_ligne');
    expect(avis.prochaineLimite?.date).toBe('2027-01-01');
    const a = action(d.cockpit());
    expect(a.titre).toContain('135 €');
    expect(a.titre).not.toMatch(/dépassé/);
    expect(a.pourquoi).toContain('135 € si vous payez en ligne avant le 01/01/2027');
    expect(a.pourquoi).toContain('reconnaissance de l');
  });

  it('au-delà du 60e jour, la majoration est possible', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 GO'), AVIS], '2027-01-02');
    expect(vueContraventions(d.e, d.v, '2027-01-02', pack.regles.contravention!)[0]!.etape).toBe('majoree_possible');
    expect(action(d.cockpit()).titre).toContain('délai de paiement dépassé');
  });

  it('sans minorée : forfaitaire et contestation au 45e jour, 60e en ligne', () => {
    const sans = "AVIS DE CONTRAVENTION\nANTAI\nImmatriculation : GH-482-KT\nDate d'envoi de l'avis : 02/11/2026\nMontant de l'amende forfaitaire : 35,00 €\nMontant de l'amende forfaitaire majorée : 75,00 €";
    const d = dossier([CG('B. 10/01/2015\nP.3 GO'), sans], '2026-11-12');
    expect(vueContraventions(d.e, d.v, '2026-11-12', pack.regles.contravention!)[0]!.limites).toMatchObject({
      minoree: null, forfaitaire: '2026-12-17', forfaitaireTelepaiement: '2027-01-01', contestation: '2026-12-17',
    });
  });

  it('renvoie vers le site de l’ANTAI pour contester', () => {
    expect(pack.regles.contravention!.contestation).toBe('antai.gouv.fr');
  });
});

describe('contrôle technique : contre-visite et validité (T4 à T10, T27)', () => {
  const contreVisite = (k: VueCockpit) => k.echeances.find((e) => e.libelle === 'Contre-visite')?.date;

  it('date limite de contre-visite plafonnée au dernier jour du mois', () => {
    expect(contreVisite(dossier([CG('B. 10/01/2015\nP.3 GO'), PV('31/12/2025', 'Défavorable pour défaillances majeures', MAJEURE)], '2026-01-05').cockpit())).toBe('2026-02-28');
    expect(contreVisite(dossier([CG('B. 10/01/2015\nP.3 GO'), PV('31/07/2026', 'Défavorable pour défaillances majeures', MAJEURE)], '2026-08-02').cockpit())).toBe('2026-09-30');
    const k = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('31/12/2025', 'Défavorable pour défaillances majeures', MAJEURE)], '2026-01-05').cockpit();
    expect(actions(k).find((a) => a.id === 'contre-visite')?.titre).toBe('Passer la contre-visite au plus tard le 28/02/2026');
  });

  it('prochain contrôle d’un PV favorable : veille de l’anniversaire', () => {
    const prochain = (date: string) => dossier([CG('B. 10/01/2015\nP.3 GO'), PV(date, 'Favorable')], '2026-01-05').cockpit().echeances.find((e) => e.libelle === 'Prochain contrôle technique')?.date;
    expect(prochain('29/02/2024')).toBe('2026-02-28');
    expect(prochain('14/05/2025')).toBe('2027-05-13');
  });

  it('1er contrôle d’une voiture : au plus tard la veille du 4e anniversaire (T8)', () => {
    const k = dossier([CG('B. 01/10/2022\nJ.1 VP\nP.3 ES')], '2026-08-01').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Premier contrôle technique')?.date).toBe('2026-09-30');
    expect(actions(k).find((a) => a.id === 'ct-premier')?.titre).toBe('Faire le premier contrôle technique au plus tard le 30/09/2026');
  });

  it('1er contrôle calculé depuis la date B, jamais depuis la date I du certificat (T26)', () => {
    const k = dossier([CG('B. 10/04/2019\nI. 14/09/2022\nP.3 ES')], '2023-03-01').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Premier contrôle technique')?.date).toBe('2023-04-09');
  });

  it('défavorable sans contre-visite dans les 2 mois : contrôle complet nécessaire, aucune validité de 2 ans (T9)', () => {
    const k = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('01/03/2026', 'Défavorable pour défaillances majeures', MAJEURE)], '2026-11-12').cockpit();
    expect(k.echeances.some((e) => e.date.startsWith('2028'))).toBe(false);
    const a = actions(k).find((x) => x.id === 'ct-complet')!;
    expect(a.titre).toBe('Délai de contre-visite dépassé : un nouveau contrôle technique complet est nécessaire');
    expect(a.pourquoi).toContain("n'a plus de contrôle valide");
    expect(a.pourquoi).toContain('135 €');
    expect(a.gravite).toBe('legal');
    expect(k.echeances.find((e) => e.libelle === 'Validité du contrôle technique (contrôle complet à refaire)')?.date).toBe('2026-05-01');
  });

  it('défavorable dans le délai : validité jusqu’à la limite, pas de prochain contrôle à 2 ans', () => {
    const k = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('01/10/2026', 'Défavorable pour défaillances majeures', MAJEURE)], '2026-11-12').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Prochain contrôle technique')).toBeUndefined();
    expect(actions(k).find((a) => a.id === 'contre-visite')?.pourquoi).toContain("n'est valable que jusqu'au 01/12/2026");
  });

  it('contre-visite défavorable : délai toujours compté depuis le contrôle initial (T10)', () => {
    const docs = [CG('B. 10/01/2015\nP.3 GO'), PV('01/10/2026', 'Défavorable pour défaillances majeures', MAJEURE), CV('25/11/2026', 'Défavorable')];
    const avant = dossier(docs, '2026-11-26').cockpit();
    expect(contreVisite(avant)).toBe('2026-12-01');
    const apres = dossier(docs, '2026-12-02').cockpit();
    expect(actions(apres).some((a) => a.id === 'ct-complet')).toBe(true);
  });

  it('défaillance critique : alerte de circulation et validité limitée au jour du contrôle (T27)', () => {
    const k = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('10/11/2026', 'Défavorable pour défaillances critiques', 'Défaillances critiques\n1.1.1.a.3 Frein de service inefficace')], '2026-11-12').cockpit();
    expect(k.alertes.some((x) => x.includes('ne peut plus circuler') && x.includes('10/11/2026'))).toBe(true);
    expect(k.alertes.some((x) => x.includes('jusqu\'à la réparation et une contre-visite favorable'))).toBe(true);
    expect(k.echeances.find((e) => e.libelle.startsWith('Validité du contrôle technique'))?.date).toBe('2026-11-10');
    expect(k.echeances.some((e) => e.libelle === 'Prochain contrôle technique')).toBe(false);
  });

  it('un contrôle de plus de 2 ans rappelle la sanction', () => {
    const k = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('01/03/2024', 'Favorable')], '2026-11-12').cockpit();
    expect(actions(k).find((a) => a.id === 'ct-periodique')?.pourquoi).toMatch(/135 €.*immobilisation/);
  });
});

describe('procès-verbal : résultat A / S / R et dates (T11, T12)', () => {
  const resultat = (texte: string) => extraire('pv_ct', [texte]).find((f) => f.predicat === 'ct.resultat');

  it('lit le code du résultat', () => {
    expect(resultat(PV('01/10/2026', 'S'))?.valeur).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
    expect(resultat(PV('01/10/2026', 'R'))?.valeur).toEqual({ type: 'texte', texte: 'defavorable_critique' });
    expect(resultat(PV('01/10/2026', 'A'))?.valeur).toEqual({ type: 'texte', texte: 'favorable' });
    expect(resultat(PV('01/10/2026', '(S)'))?.valeur).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
    expect(resultat(PV('01/10/2026', 'S - Défavorable'))?.valeur).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
  });

  it('sans ligne de résultat, une défaillance majeure rend le contrôle défavorable, à confirmer', () => {
    const r = resultat(`PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 01/10/2026\n${MAJEURE}`);
    expect(r?.valeur).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
    expect(r!.confiance).toBeLessThan(0.9);
  });

  it('un PV « S » demande une contre-visite, jamais un prochain contrôle à 2 ans', () => {
    const k = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('01/10/2026', 'S')], '2026-11-12').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Contre-visite')?.date).toBe('2026-12-01');
    expect(k.echeances.some((e) => e.libelle === 'Prochain contrôle technique')).toBe(false);
  });

  it('« prochain contrôle avant le » d’un PV favorable est une date de validité, pas une contre-visite', () => {
    const texte = PV('01/10/2026', 'Favorable', 'Prochain contrôle à effectuer avant le : 30/09/2028\nDéfaillances mineures\n0.1.1.a.1 Plaque, fixation');
    const faits = extraire('pv_ct', [texte]);
    expect(faits.find((f) => f.predicat === 'ct.date_validite')?.valeur).toEqual({ type: 'date', date: '2028-09-30' });
    expect(faits.some((f) => f.predicat === 'ct.date_limite_contre_visite')).toBe(false);
    const d = dossier([CG('B. 10/01/2015\nP.3 GO'), texte], '2026-11-12');
    expect(d.cockpit().echeances.find((e) => e.libelle === 'Prochain contrôle technique')?.date).toBe('2028-09-30');
    expect(vueDernierCt(d.e, d.v)?.dateLimiteContreVisite).toBeNull();
  });

  it('la date du PV fait foi devant le calcul, et l’écart est signalé', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 GO'), PV('01/10/2026', 'Favorable', 'Date limite de validité : 15/09/2028')], '2026-11-12');
    const k = d.cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Prochain contrôle technique')?.date).toBe('2028-09-15');
    expect(k.alertes.some((a) => a.includes('15/09/2028') && a.includes('30/09/2028'))).toBe(true);
  });

  it('la date limite d’un PV défavorable reste lue', () => {
    const faits = extraire('pv_ct', [PV('14/01/2025', 'Défavorable pour défaillances majeures (contre-visite)', `${MAJEURE}\nDate limite de contre-visite : 14/03/2025`)]);
    expect(faits.find((f) => f.predicat === 'ct.date_limite_contre_visite')?.valeur).toEqual({ type: 'date', date: '2025-03-14' });
    expect(faits.some((f) => f.predicat === 'ct.date_validite')).toBe(false);
  });
});

describe('deux-roues, tricycles et quadricycles : catégorie L (T13, T14)', () => {
  it('lit la catégorie J et le genre J.1 de la carte grise', () => {
    const faits = extraire('carte_grise', [CG('B. 10/06/2022\nJ. L3e\nJ.1 MTL\nP.3 ES')]);
    expect(faits.find((f) => f.predicat === 'vehicule.categorie')?.valeur).toEqual({ type: 'texte', texte: 'L3E' });
    expect(faits.find((f) => f.predicat === 'vehicule.genre')?.valeur).toEqual({ type: 'texte', texte: 'MTL' });
  });

  it('1er contrôle avant le 5e anniversaire, puis tous les 3 ans', () => {
    const k = dossier([CG('B. 10/06/2022\nJ. L3e\nJ.1 MTL\nP.3 ES')], '2026-03-01').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Premier contrôle technique')?.date).toBe('2027-06-09');
    const moto = dossier([CG('B. 10/06/2017\nJ.1 MTL\nP.3 ES'), PV('14/05/2025', 'Favorable')], '2026-03-01').cockpit();
    expect(moto.echeances.find((e) => e.libelle === 'Prochain contrôle technique')?.date).toBe('2028-05-13');
  });

  it('calendrier transitoire : véhicule de 2021 contrôlé au plus tard 4 mois après l’anniversaire 2026', () => {
    const k = dossier([CG('B. 20/06/2021\nJ.1 MTL\nP.3 ES')], '2026-08-01').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Premier contrôle technique')?.date).toBe('2026-10-20');
    expect(actions(k).find((a) => a.id === 'ct-premier')?.pourquoi).toContain('Calendrier de mise en place');
  });

  it('calendrier transitoire : véhicule de 2018, contrôle de 2025 dépassé', () => {
    const k = dossier([CG('B. 15/03/2018\nJ.1 MTL\nP.3 ES')], '2026-03-01').cockpit();
    expect(actions(k).some((a) => a.id === 'ajouter-pv-ct')).toBe(true);
    expect(k.echeances.some((e) => e.libelle === 'Premier contrôle technique')).toBe(false);
  });

  it('catégorie inconnue : la règle des voitures est appliquée, et dite', () => {
    const k = dossier([CG('B. 10/06/2022\nP.3 ES')], '2026-04-01').cockpit();
    expect(actions(k).find((a) => a.id === 'ct-premier')?.pourquoi).toContain('Règle des voitures appliquée (catégorie non lue');
  });

  it('pneus d’un deux-roues : pas de minimum légal de 1,6 mm affiché', () => {
    const d = dossier([CG('B. 10/06/2022\nJ.1 MTL\nP.3 ES')], '2026-11-12');
    d.c.noter('profondeur pneus avant 1,2 mm le 05/11/2026', d.v);
    const a = actions(d.cockpit());
    expect(a.some((x) => x.id === 'pneus-minimum')).toBe(false);
    expect(a.find((x) => x.id === 'pneus-surveiller')?.pourquoi).toContain("témoin d'usure");
  });
});

describe('véhicule de collection (T15, T16)', () => {
  it('contrôle tous les 5 ans, sans alerte « espacés de plus de 2 ans »', () => {
    const d = dossier([CG('B. 10/06/1975\nJ.1 VP\nP.3 ES\nZ.1 VEHICULE DE COLLECTION'), PV('01/03/2024', 'Favorable')], '2026-11-12');
    expect(d.cockpit().echeances.find((e) => e.libelle === 'Prochain contrôle technique')?.date).toBe('2029-02-28');
    const ct = controlerDossier(d.e, d.v, '2026-11-12').points.find((p) => p.id === 'ct');
    expect(ct?.niveau).toBe('ok');
  });

  it('mis en circulation avant 1960 : aucune action de contrôle technique', () => {
    const k = dossier([CG('B. 10/06/1957\nP.3 ES\nZ.1 VEHICULE DE COLLECTION')], '2026-11-12').cockpit();
    expect(actions(k).some((a) => /^(ct-|ajouter-pv-ct|contre-visite)/.test(a.id))).toBe(false);
    expect(k.echeances.some((e) => /contrôle technique/i.test(e.libelle))).toBe(false);
  });

  it('un véhicule ancien non déclaré en collection garde le rythme de 2 ans', () => {
    const k = dossier([CG('B. 10/06/1975\nJ.1 VP\nP.3 ES'), PV('01/03/2024', 'Favorable')], '2026-11-12').cockpit();
    expect(k.echeances.find((e) => e.libelle === 'Prochain contrôle technique')?.date).toBe('2026-02-28');
  });
});

describe('utilitaire léger : contrôle pollution complémentaire (T17)', () => {
  it('fenêtre de 2 mois avant la fin de l’année qui suit le contrôle', () => {
    const k = dossier([CG('B. 10/06/2011\nJ. N1\nJ.1 CTTE\nP.3 GO'), PV('01/10/2025', 'Favorable')], '2026-08-15').cockpit();
    expect(k.echeances.find((e) => e.libelle.startsWith('Contrôle pollution complémentaire'))).toMatchObject({ date: '2026-09-30', libelle: 'Contrôle pollution complémentaire (à partir du 01/08/2026)' });
    expect(actions(k).find((a) => a.id === 'ct-pollution')?.titre).toBe('Faire le contrôle pollution complémentaire entre le 01/08/2026 et le 30/09/2026');
  });

  it('aucun contrôle complémentaire pour un utilitaire électrique', () => {
    const k = dossier([CG('B. 10/06/2019\nJ.1 CTTE\nP.3 EL'), PV('01/10/2025', 'Favorable')], '2026-08-15').cockpit();
    expect(k.echeances.some((e) => e.libelle.startsWith('Contrôle pollution'))).toBe(false);
  });
});

describe("Crit'Air : norme Euro sans le mot « EURO », deux-roues, utilitaires (T18 à T20)", () => {
  const classe = (lignes: string) => {
    const d = dossier([CG(lignes)], '2026-11-12');
    return vueCritair(d.e, d.v, pack.regles.critair!);
  };

  it('déduit la norme de la directive du champ V.9', () => {
    expect(normeEuroV9('98/69B')?.norme).toBe(4);
    expect(normeEuroV9('98/69A')?.norme).toBe(3);
    expect(normeEuroV9('2002/80B')?.norme).toBe(4);
    expect(normeEuroV9('715/2007*692/2008')?.norme).toBe(5);
    expect(normeEuroV9('715/2007*2018/1832')?.norme).toBe(6);
    expect(normeEuroV9('70/220*2007/715EURO5')?.norme).toBe(5);
    expect(normeEuroV9('88/76')).toBeNull();
  });

  it('essence 2005 « 98/69B » : Euro 4, classe 2 ; diesel 2010 « 715/2007*692/2008 » : classe 2', () => {
    expect(classe('B. 10/06/2005\nP.3 ES\nV.9 98/69B')).toMatchObject({ classe: 2, base: 'norme_euro' });
    expect(classe('B. 10/06/2010\nP.3 GO\nV.9 715/2007*692/2008')).toMatchObject({ classe: 2, base: 'norme_euro' });
  });

  it('moto essence : 2015 en classe 2, 1999 non classée', () => {
    expect(classe('B. 10/06/2015\nJ.1 MTL\nP.3 ES')).toMatchObject({ classe: 2 });
    expect(classe('B. 10/06/1999\nJ.1 MTL\nP.3 ES')).toMatchObject({ classe: null, nonClasse: true });
  });

  it('utilitaire essence de juin 1997 : non classé', () => {
    expect(classe('B. 15/06/1997\nJ.1 CTTE\nP.3 ES')).toMatchObject({ classe: null, nonClasse: true });
  });

  it('genre inconnu : la table des voitures est appliquée, et dite', () => {
    expect(classe('B. 10/06/2015\nP.3 ES').raison).toContain('table des voitures particulières appliquée');
  });
});

describe('carte grise : ancienne plaque FNI (T21)', () => {
  it('« A 3456 RS 29 », sans point, donne la plaque', () => {
    const faits = extraire('carte_grise', ["CERTIFICAT D'IMMATRICULATION\nA 3456 RS 29\nB 10/06/2005\nE VF1RH000123456789"]);
    expect(faits.find((f) => f.predicat === 'vehicule.plaque')?.valeur).toEqual({ type: 'texte', texte: '3456 RS 29' });
  });

  it('changement d’adresse avec une plaque FNI : nouvelles plaques à poser', () => {
    const d = dossier(["CERTIFICAT D'IMMATRICULATION\nA. 3456 RS 29\nB. 10/06/2005\nE. VF1RH000123456789\nP.3 ES"], '2026-11-12');
    d.c.declarerDemarche(d.v, 'demarche.ouverte', 'adresse', 'ouverte');
    const etape = vueDemarches(d.c.etat(), d.v, '2026-11-12', chargerDemarches()).find((x) => x.id === 'adresse')!.etapes.find((e) => e.id === 'document')!;
    expect(etape.explication).toContain('nouvelles plaques');
  });
});

describe('vente et achat (T22, T23)', () => {
  const etapeCt = (lignes: string, extra: string[] = [], jour = '2026-11-12') => {
    const d = dossier([CG(lignes), ...extra], jour);
    d.c.declarerDemarche(d.v, 'demarche.ouverte', 'vente', 'ouverte');
    return vueDemarches(d.c.etat(), d.v, jour, chargerDemarches()).find((x) => x.id === 'vente')!.etapes.find((e) => e.id === 'ct')!;
  };

  it('voiture de moins de 4 ans : CT non requis à la vente', () => {
    const e = etapeCt('B. 10/01/2025\nP.3 ES');
    expect(e.statut).toBe('verifiee');
    expect(e.explication).toContain('moins de 4 ans');
  });

  it('voiture de plus de 4 ans sans PV : à faire', () => {
    expect(etapeCt('B. 10/01/2015\nP.3 ES').statut).toBe('a_faire');
  });

  it('défaillance majeure de moins de 2 mois : vente possible, contre-visite par l’acheteur', () => {
    const e = etapeCt('B. 10/01/2015\nP.3 ES', [PV('01/10/2026', 'Défavorable pour défaillances majeures', MAJEURE)]);
    expect(e.statut).toBe('verifiee');
    expect(e.explication).toContain("contre-visite peut être faite par l'acheteur");
  });

  it('défaillance critique : réparer avant de vendre', () => {
    const e = etapeCt('B. 10/01/2015\nP.3 ES', [PV('10/11/2026', 'Défavorable pour défaillances critiques')]);
    expect(e.statut).toBe('a_faire');
    expect(e.explication).toContain('avant de vendre à un particulier');
  });

  it('vente : prévenir l’assureur, garantie suspendue le lendemain à 0 h', () => {
    const vente = chargerDemarches().find((x) => x.id === 'vente')!;
    const assurance = vente.etapes.find((e) => e.id === 'assurance')!;
    expect(assurance.detail).toContain('suspendue le lendemain de la cession à 0 h');
    expect(assurance.detail).not.toContain('résilié à la date de la vente');
  });

  it('achat d’une voiture de 2024 : ni question de CT, ni question de « baisse » du kilométrage', () => {
    const d = dossier([CG('B. 10/01/2024\nP.3 ES')], '2026-11-12');
    const questions = vueAchat(d.e, d.v, '2026-11-12').questions.map((q) => q.question);
    expect(questions.some((q) => /contrôle technique de moins de 6 mois/.test(q))).toBe(false);
    expect(questions.some((q) => /baisse/.test(q))).toBe(false);
    expect(questions.some((q) => /documents mentionnant le kilométrage/.test(q))).toBe(true);
  });

  it('achat d’une voiture de 2015 sans PV : le CT de moins de 6 mois est demandé', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 ES')], '2026-11-12');
    expect(vueAchat(d.e, d.v, '2026-11-12').questions.some((q) => /contrôle technique de moins de 6 mois/.test(q.question))).toBe(true);
  });
});

describe('assurance', () => {
  it('rappelle l’obligation même à l’arrêt', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 ES'), "ATTESTATION D'ASSURANCE\nAssureur : Exemple Assurances\nImmatriculation : GH-482-KT\nPériode de validité du 01/01/2026 au 30/06/2026"], '2026-11-12');
    const a = actions(d.cockpit()).find((x) => x.id === 'assurance-expiree');
    expect(a?.pourquoi).toContain("même à l'arrêt");
    expect(a?.pourquoi).not.toContain('qui circule');
  });
});

describe('pneus et freins : un contrôle n’est pas un remplacement (T24)', () => {
  it('« Contrôle pression des pneus » n’efface pas une mesure sous le minimum légal', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 ES')], '2026-11-12');
    d.c.noter('profondeur pneus AVG 1,2 mm le 01/10/2026', d.v);
    d.c.importerDocument({ nom: 'f.txt', typeMime: 'text/plain', methode: 'texte_pdf', vehiculeId: d.v, pages: ['Garage Exemple\nFACTURE n° 1 du 05/10/2026\nImmatriculation : GH-482-KT\nContrôle pression des pneus 0,00 €\nTotal TTC : 0,00 €'] });
    expect(actions(d.cockpit()).some((a) => a.id === 'pneus-minimum')).toBe(true);
  });

  it('un remplacement facturé, lui, rend la mesure caduque', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 ES')], '2026-11-12');
    d.c.noter('profondeur pneus AVG 1,2 mm le 01/10/2026', d.v);
    d.c.importerDocument({ nom: 'f.txt', typeMime: 'text/plain', methode: 'texte_pdf', vehiculeId: d.v, pages: ['Garage Exemple\nFACTURE n° 2 du 05/10/2026\nImmatriculation : GH-482-KT\nRemplacement 2 pneus avant 180,00 €\nTotal TTC : 180,00 €'] });
    expect(actions(d.cockpit()).some((a) => a.id === 'pneus-minimum')).toBe(false);
  });

  it('« Contrôle plaquettes » n’efface pas une mesure de plaquettes', () => {
    const d = dossier([CG('B. 10/01/2015\nP.3 ES')], '2026-11-12');
    d.c.noter('contrôle freins : plaquettes avant 2 mm le 01/10/2026', d.v);
    d.c.importerDocument({ nom: 'f.txt', typeMime: 'text/plain', methode: 'texte_pdf', vehiculeId: d.v, pages: ['Garage Exemple\nFACTURE n° 3 du 05/10/2026\nImmatriculation : GH-482-KT\nContrôle plaquettes avant 0,00 €\nTotal TTC : 0,00 €'] });
    expect(actions(d.cockpit()).some((a) => a.id.startsWith('freins-plaquettes'))).toBe(true);
  });
});

describe('budget : premier contrôle technique (T25)', () => {
  it('le 1er CT d’une voiture de janvier 2023 est budgété en janvier 2027', () => {
    const d = dossier([CG('B. 10/01/2023\nP.3 ES')], '2026-11-12');
    const ligne = vueBudget(d.e, d.v, '2026-11-12', { assurance: pack.regles.assurance!, ct: pack.regles.ct_periodique }).lignes.find((l) => l.id === 'ct');
    expect(ligne).toMatchObject({ libelle: 'Premier contrôle technique', mois: '2027-01' });
  });
});

describe('forfait post-stationnement (T28)', () => {
  it('n’est pas traité comme un avis de contravention', () => {
    expect(classer(['AVIS DE PAIEMENT\nForfait post-stationnement (FPS)\nMontant : 35,00 €\nVille de Paris']).type).not.toBe('avis_contravention');
  });
});
