import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/core/cockpit.js';
import { identite } from '../src/core/etat.js';
import { JournalMemoire } from '../src/core/journal.js';
import { vueCouts, vueDernierCt, vueKilometrage } from '../src/core/vues.js';
import { calculerCockpit } from '../src/rules/moteur.js';

const fixture = (nom: string) => readFileSync(new URL(`./fixtures/${nom}`, import.meta.url), 'utf8');

function nouveauCockpit(date = '2026-04-01T09:00:00Z') {
  let maintenant = new Date(date);
  const horloge = () => maintenant;
  const c = new Cockpit(new JournalMemoire(horloge), horloge);
  return { c, avancer: (iso: string) => (maintenant = new Date(iso)) };
}

const importer = (c: Cockpit, nom: string) =>
  c.importerDocument({ nom, typeMime: 'text/plain', pages: [fixture(nom)], methode: 'texte_pdf' });

describe('premier document', () => {
  it('propose un véhicule incomplet et attend une confirmation unique', () => {
    const { c } = nouveauCockpit();
    const r = importer(c, 'carte-grise.txt');
    expect(r.type).toBe('carte_grise');
    expect(r.etat).toBe('en_attente');
    expect(r.vehiculeId).toBeTruthy();
    const etat = c.etat();
    expect(etat.vehicules.get(r.vehiculeId!)?.confirme).toBe(false);
    // Rien n'est actif tant que l'identité n'est pas confirmée.
    expect(identite(etat, r.vehiculeId!)['vehicule.plaque']).toBeUndefined();
    const proposee = identite(etat, r.vehiculeId!, true);
    expect(proposee['vehicule.plaque']?.valeur).toBe('GH-482-KT');
    expect(proposee['vehicule.vin']?.valeur).toBe('VF1RH000123456789');
    expect(proposee['vehicule.marque']?.valeur).toBe('RENAULT');
    expect(proposee['vehicule.date_premiere_immatriculation']?.valeur).toBe('2017-03-15');

    c.confirmerVehicule(r.vehiculeId!);
    expect(identite(c.etat(), r.vehiculeId!)['vehicule.plaque']?.valeur).toBe('GH-482-KT');
  });

  it("conserve la preuve exacte de chaque valeur", () => {
    const { c } = nouveauCockpit();
    const r = importer(c, 'carte-grise.txt');
    const a = identite(c.etat(), r.vehiculeId!, true)['vehicule.vin']!.assertion;
    const texte = fixture('carte-grise.txt');
    expect(a.preuve?.documentId).toBe(r.documentId);
    expect(texte.slice(a.preuve!.debut, a.preuve!.fin)).toContain('VF1RH000123456789');
    expect(a.methode).toBe('texte_pdf');
    expect(a.sensibilite).toBe('identifiant_vehicule');
  });
});

describe('documents suivants', () => {
  function vehiculeConfirme() {
    const env = nouveauCockpit();
    const r = importer(env.c, 'carte-grise.txt');
    env.c.confirmerVehicule(r.vehiculeId!);
    return { ...env, vehiculeId: r.vehiculeId! };
  }

  it('une carte grise scannée après un procès-verbal défavorable n’efface ni la contre-visite ni son échéance', () => {
    const { c, vehiculeId } = vehiculeConfirme();
    importer(c, 'pv-ct-2025.txt');
    const avant = calculerCockpit(c.etat(), vehiculeId, '2026-04-01');
    const r = c.importerDocument({ nom: 'carte-grise-2.txt', typeMime: 'text/plain', pages: [`${fixture('carte-grise.txt')}\nX.1 Visite avant le 20/05/2027\n`], methode: 'texte_pdf' });
    expect(r.vehiculeId).toBe(vehiculeId);
    const apres = calculerCockpit(c.etat(), vehiculeId, '2026-04-01');
    const ct = (v: typeof avant) => v.echeances.filter((e) => /contrôle technique|contre-visite/i.test(e.libelle)).map((e) => [e.libelle, e.date]);
    expect(ct(apres)).toEqual(ct(avant));
    expect(ct(apres).some(([, date]) => date === '2027-05-20')).toBe(false);
  });

  it("s'appliquent automatiquement quand la plaque correspond exactement", () => {
    const { c, vehiculeId } = vehiculeConfirme();
    const r = importer(c, 'pv-ct-2025.txt');
    expect(r.etat).toBe('applique');
    expect(r.vehiculeId).toBe(vehiculeId);
    expect(r.explication).toContain('la plaque GH-482-KT lue sur le document est la sienne');
    const ct = vueDernierCt(c.etat(), vehiculeId)!;
    expect(ct.date).toBe('2025-01-14');
    expect(ct.resultat).toBe('defavorable_majeure');
    expect(ct.defauts.map((d) => [d.code, d.gravite])).toEqual([
      ['1.2.1.b.2', 'majeure'],
      ['5.3.1.a.1', 'mineure'],
    ]);
    expect(ct.dateLimiteContreVisite).toBe('2025-03-14');
  });

  it('une facture propose la clôture d\'une défaillance sans la déclarer résolue', () => {
    const { c, vehiculeId } = vehiculeConfirme();
    importer(c, 'pv-ct-2025.txt');
    importer(c, 'facture-freins.txt');
    const ct = vueDernierCt(c.etat(), vehiculeId)!;
    expect(ct.defauts.find((d) => d.code === '1.2.1.b.2')?.clos).toBe(false);
    const proposition = c.enAttente().assertions.find((a) => a.libelle === 'Défaillance réparée');
    expect(proposition).toBeTruthy();
    c.confirmerAssertion(proposition!.id);
    expect(vueDernierCt(c.etat(), vehiculeId)!.defauts.find((d) => d.code === '1.2.1.b.2')?.clos).toBe(true);
  });

  it('une information à valider peut être ignorée sans effet, puis remise à valider', () => {
    const { c, vehiculeId } = vehiculeConfirme();
    importer(c, 'pv-ct-2025.txt');
    importer(c, 'facture-freins.txt');
    const proposition = c.enAttente().assertions.find((a) => a.libelle === 'Défaillance réparée')!;
    c.ignorerAssertion(proposition.id);
    expect(c.enAttente().assertions.some((a) => a.id === proposition.id)).toBe(false);
    expect(vueDernierCt(c.etat(), vehiculeId)!.defauts.find((d) => d.code === '1.2.1.b.2')?.clos).toBe(false);
    c.remettreAValider(proposition.id);
    expect(c.enAttente().assertions.some((a) => a.id === proposition.id)).toBe(true);
  });

  it('« acquittée » ne devient jamais un paiement confirmé', () => {
    const { c, vehiculeId } = vehiculeConfirme();
    importer(c, 'facture-freins.txt');
    const couts = vueCouts(c.etat(), vehiculeId);
    expect(couts.factureCentimes).toBe(31060);
    expect(couts.mentionsAcquittees).toBe(1);
    expect(couts.paiementsConfirmesCentimes).toBe(0);
    c.confirmerPaiement(vehiculeId, 31060, '2025-02-03', 'Relevé bancaire du 05/02/2025');
    expect(vueCouts(c.etat(), vehiculeId).paiementsConfirmesCentimes).toBe(31060);
  });

  it('met en attente un kilométrage incohérent au lieu de l\'appliquer', () => {
    const { c, vehiculeId, avancer } = vehiculeConfirme();
    importer(c, 'facture-vidange.txt');
    // La facture est datée du 01/06/2026 : elle est ajoutée le lendemain (une date de document à venir est écartée).
    avancer('2026-06-02T09:00:00Z');
    const r = importer(c, 'facture-km-incoherent.txt');
    expect(r.etat).toBe('en_attente');
    expect(r.contradictions[0]).toContain('Kilométrage incohérent');
    expect(vueKilometrage(c.etat(), vehiculeId, '2026-06-02').releves.map((x) => x.km)).toEqual([88120]);
  });

  it('un kilométrage qui bondit plus vite qu\'une voiture ne roule est seulement proposé, le reste du document est appliqué', () => {
    const { c, vehiculeId, avancer } = vehiculeConfirme();
    importer(c, 'facture-vidange.txt');
    avancer('2026-06-02T09:00:00Z');
    // 88 120 km le 01/06/2026, puis « 138 120 » lu deux semaines plus tard (un « 3 » pris pour un « 8 » ailleurs, un chiffre de trop).
    const texte = fixture('facture-km-incoherent.txt').replace('01/06/2026', '15/06/2026').replace('61 000 km', '138 120 km').replace('2026-0099', '2026-0120');
    avancer('2026-06-16T09:00:00Z');
    const r = c.importerDocument({ nom: 'bond.txt', typeMime: 'text/plain', pages: [texte], methode: 'texte_pdf' });
    expect(r.etat).toBe('applique');
    expect(r.explication).toContain('très loin de vos derniers relevés');
    const km = [...c.etat().assertions.values()].find((a) => a.lotId === r.lotId && a.predicat === 'odometre.releve');
    expect(km?.statut).toBe('proposee');
    expect([...c.etat().assertions.values()].some((a) => a.lotId === r.lotId && a.predicat === 'cout.facture' && a.statut === 'auto_appliquee')).toBe(true);
    // Le sens dangereux : un trajet ordinaire (1 500 km en deux semaines) reste appliqué d'office.
    const normal = c.importerDocument({ nom: 'normal.txt', typeMime: 'text/plain', pages: [texte.replace('138 120 km', '89 620 km').replace('2026-0120', '2026-0121')], methode: 'texte_pdf' });
    expect([...c.etat().assertions.values()].find((a) => a.lotId === normal.lotId && a.predicat === 'odometre.releve')?.statut).toBe('auto_appliquee');
    expect(vueKilometrage(c.etat(), vehiculeId, '2026-06-16').releves.map((x) => x.km)).toContain(89620);
  });

  it("ignore un document déjà importé", () => {
    const { c } = vehiculeConfirme();
    importer(c, 'facture-vidange.txt');
    const r = importer(c, 'facture-vidange.txt');
    expect(r.doublon).toBe(true);
  });

  it("n'applique rien pour un document non reconnu", () => {
    const { c } = vehiculeConfirme();
    const r = importer(c, 'autre-document.txt');
    expect(r.type).toBe('inconnu');
    expect(r.etat).toBe('en_attente');
    expect(r.nbAppliques).toBe(0);
  });

  it('annule tout ce qu\'un document a apporté, sans rien effacer du journal', () => {
    const { c, vehiculeId } = vehiculeConfirme();
    const r = importer(c, 'facture-vidange.txt');
    const avant = c.journal.toutes().length;
    c.annulerLot(r.lotId!);
    expect(c.journal.toutes().length).toBe(avant + 1);
    expect(vueCouts(c.etat(), vehiculeId).factureCentimes).toBe(0);
    expect(vueKilometrage(c.etat(), vehiculeId, '2026-04-01').dernier).toBeNull();
  });

  it('une correction remplace la valeur et garde l\'historique', () => {
    const { c, vehiculeId } = vehiculeConfirme();
    importer(c, 'facture-vidange.txt');
    const releve = vueKilometrage(c.etat(), vehiculeId, '2026-04-01').releves[0]!;
    c.corriger(releve.assertion.id, { type: 'nombre', nombre: 88210, unite: 'km' });
    const etat = c.etat();
    expect(vueKilometrage(etat, vehiculeId, '2026-04-01').dernier?.km).toBe(88210);
    expect(etat.assertions.get(releve.assertion.id)?.statut).toBe('corrigee');
  });
});

describe('cockpit', () => {
  it('donne une action prioritaire expliquée, deux suivantes et les échéances', () => {
    const { c } = nouveauCockpit('2026-04-01T09:00:00Z');
    const r = importer(c, 'carte-grise.txt');
    c.confirmerVehicule(r.vehiculeId!);
    importer(c, 'pv-ct-2025.txt');
    importer(c, 'facture-freins.txt');
    importer(c, 'facture-vidange.txt');
    const vue = calculerCockpit(c.etat(), r.vehiculeId!, '2026-04-01');
    // Contre-visite non faite dans les 2 mois : un contrôle complet est à refaire, c'est la priorité, avec sa source et ce qui la fermera.
    expect(vue.prioritaire?.id).toBe('ct-complet');
    expect(vue.prioritaire?.titre).toContain('nouveau contrôle technique complet');
    expect(vue.prioritaire?.source).toContain('F2878');
    expect(vue.prioritaire?.fermeture).toContain('contre-visite favorable');
    expect(vue.suivantes).toHaveLength(2);
    // Un contrôle défavorable ne donne jamais 2 ans de validité.
    expect(vue.echeances.find((e) => e.libelle === 'Prochain contrôle technique')).toBeUndefined();
    expect(vue.echeances.find((e) => e.libelle === 'Validité du contrôle technique (contrôle complet à refaire)')?.date).toBe('2025-03-14');
    expect(vue.kilometrage.dernier?.km).toBe(88120);
    expect(vue.resume).toBe('RENAULT CLIO GH-482-KT');
  });

  it('un symptôme reste une observation, sans diagnostic', () => {
    const { c } = nouveauCockpit();
    const r = importer(c, 'carte-grise.txt');
    c.confirmerVehicule(r.vehiculeId!);
    const n = c.noter('vibration au freinage à 90 km/h');
    expect(n.etat).toBe('applique');
    const obs = [...c.etat().assertions.values()].filter((a) => a.predicat === 'observation.symptome');
    expect(obs).toHaveLength(1);
    expect(obs[0]!.nature).toBe('declaration_utilisateur');
    const vue = calculerCockpit(c.etat(), r.vehiculeId!, '2026-04-01');
    expect(JSON.stringify(vue)).not.toMatch(/cause probable|probablement|diagnostic :/i);
    // Le symptôme est rappelé tel quel, comme observation de l'utilisateur.
    expect(vue.prioritaire?.id === 'symptomes' || vue.suivantes.some((a) => a.id === 'symptomes') || vue.autres.some((a) => a.id === 'symptomes')).toBe(true);
  });

  it('une saisie de kilométrage est un relevé déclaré, pas une estimation', () => {
    const { c } = nouveauCockpit();
    const r = importer(c, 'carte-grise.txt');
    c.confirmerVehicule(r.vehiculeId!);
    c.noter('compteur à 90 500 km');
    const km = vueKilometrage(c.etat(), r.vehiculeId!, '2026-04-01');
    expect(km.dernier).toMatchObject({ km: 90500, nature: 'declaration_utilisateur' });
  });
});

describe('lecture optique : valeurs acceptées par défaut', () => {
  const photo = (c: Cockpit, nom: string, confianceOcr: number) =>
    c.importerDocument({ nom, typeMime: 'image/jpeg', pages: [fixture(nom)], methode: 'ocr', confianceOcr });

  const proposees = (c: Cockpit) => [...c.etat().assertions.values()].filter((a) => a.statut === 'proposee').map((a) => a.predicat);

  it('une photo correcte ne laisse rien à valider champ par champ', () => {
    const { c } = nouveauCockpit();
    const cg = photo(c, 'carte-grise.txt', 0.8);
    c.identifierVehicule(cg.vehiculeId!, null);
    const r = photo(c, 'facture-vidange.txt', 0.8);
    expect(r.etat).toBe('applique');
    expect(r.nbProposes).toBe(0);
    expect(proposees(c)).toEqual([]);
  });

  it('une lecture vraiment douteuse reste proposée, sans rien bloquer', () => {
    const { c } = nouveauCockpit();
    const cg = photo(c, 'carte-grise.txt', 0.8);
    c.identifierVehicule(cg.vehiculeId!, null);
    const r = photo(c, 'facture-vidange.txt', 0.45);
    expect(r.nbProposes).toBeGreaterThan(0);
  });

  it('un paiement ou un défaut réparé ne sont jamais acceptés d’office', () => {
    const { c } = nouveauCockpit();
    const cg = importer(c, 'carte-grise.txt');
    c.identifierVehicule(cg.vehiculeId!, null);
    importer(c, 'pv-ct-2025.txt');
    importer(c, 'facture-freins.txt');
    expect(proposees(c).every((p) => p === 'ct.defaut_clos' || p === 'paiement.confirme')).toBe(true);
    expect(proposees(c).length).toBeGreaterThan(0);
  });
});
