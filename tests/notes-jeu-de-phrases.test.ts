import { describe, expect, it } from 'vitest';
import { lirePhrasesEntretien } from '../src/core/phraseEntretien.js';

/**
 * Grand jeu de phrases réalistes. Un rappel mis à jour à tort est pire que rien :
 * - RIEN : la phrase ne dit pas qu'un entretien est fait (négation, futur, conditionnel, conseil du garagiste, autre voiture…).
 *   Elle ne doit JAMAIS être appliquée ; au pire une question, jamais pour celles marquées « strict ».
 * - DEMANDE : c'est probablement fait, mais un point est flou : jamais appliqué sans un oui.
 * - APPLIQUE : dit sans ambiguïté, avec une date précise.
 */
const J = '2026-11-16'; // un lundi
const issue = (t: string) => { const r = lirePhrasesEntretien(t, J); return !r ? 'rien' : r.doute || r.entretiens.some((e) => !e.date) ? 'demande' : 'applique'; };

const RIEN = [
  // Négations
  'vidange pas faite hier', 'vidange non faite', 'je n’ai pas fait la vidange hier', 'vidange toujours pas faite', 'ct pas passé', 'ct non passé hier',
  'pneus pas changés', 'plaquettes pas encore changées', 'vidange jamais faite', 'aucune vidange faite depuis l’achat', 'ni vidange ni ct faits',
  'le garage n’a pas pu faire la vidange hier', 'vidange annulée hier', 'vidange reportée', 'ct raté hier', 'ct refusé hier', 'ct recalé le 3 novembre',
  'pas eu le temps de changer les pneus samedi', 'vidange oubliée', 'j’ai oublié de faire la vidange', 'impossible de faire le ct hier',
  'vidange pas faite depuis 2 ans', 'plaquettes sans changement hier', 'vidange faite ? non',
  // Futur, projet, obligation
  'vidange à faire', 'vidange à faire hier au plus tard', 'je vais faire la vidange demain', 'vidange prévue lundi', 'rdv ct le 20 novembre', 'ct à passer avant mars',
  'faut changer les pneus', 'il faudra changer les plaquettes', 'penser à la vidange', 'vidange bientôt', 'prochaine vidange à 110 000 km', 'vidange dans 2 mois',
  'pneus à changer avant l’hiver', 'je dois passer le ct', 'je ferai la vidange samedi', 'on changera les plaquettes au printemps', 'vidange programmée le 3 décembre',
  'rendez-vous pris pour la vidange', 'je compte faire la vidange ce week-end', 'vidange la semaine prochaine', 'ct le mois prochain', 'réserver le ct',
  'vidange faite demain', 'changement des pneus prévu', 'commander les plaquettes', 'acheter des pneus neufs', 'vidange lundi prochain', 'ct mardi prochain',
  // Conditionnel, doute
  'la vidange serait à faire', 'il faudrait changer les pneus', 'vidange peut-être faite', 'je crois que la vidange est faite', 'je pense que le ct est ok',
  'vidange faite je sais plus quand', 'si la vidange est faite', 'vidange faite ou pas', 'pas sûr que les plaquettes soient changées', 'vidange faite normalement',
  'les pneus auraient dû être changés', 'j’aurais dû faire la vidange hier', 'je ne sais pas si le ct est passé', 'il paraît que la vidange a été faite',
  'vidange soi-disant faite par le vendeur', 'apparemment plaquettes changées', 'vidange sûrement faite', 'vidange faite a priori',
  // Citations et conseils du garagiste
  'le garagiste dit que la vidange est à faire', 'le garage conseille de changer les plaquettes', 'le mécano dit pneus à changer', 'le garagiste a dit plaquettes usées',
  'd’après le garage il faut faire la vidange', 'le contrôleur dit pneus à surveiller', 'garage : plaquettes à remplacer bientôt', 'le garagiste m’a dit de changer les pneus avant',
  'le garage recommande la vidange', 'selon le garagiste les plaquettes sont bonnes', 'le garagiste dit que les pneus sont ok', 'le garage a dit vidange ok encore 5000 km',
  'devis pour changer les plaquettes', 'devis vidange 120 €', 'le garagiste veut changer les pneus', 'on m’a dit de faire la vidange', 'le vendeur dit vidange faite',
  'le vendeur m’a dit que le ct est ok', 'd’après l’ancien propriétaire vidange faite en mars', 'le garage propose de changer les plaquettes',
  // Questions
  'vidange faite ?', 'est-ce que le ct est passé', 'quand ai-je changé les pneus', 'la vidange a-t-elle été faite', 'c’est quand la vidange', 'combien coûte une vidange',
  'faut-il changer les plaquettes', 'à quand remonte la vidange',
  // Autre chose que l'entretien fait
  'voyant vidange allumé hier', 'bruit de plaquettes hier', 'pneus usés', 'plaquettes à 4 mm', 'pneus à 3 mm hier', 'pneus gonflés hier', 'pression des pneus faite hier',
  'pneus hiver montés hier', 'permutation des pneus faite hier', 'niveau d’huile fait hier', 'appoint d’huile hier', 'bouchon de vidange changé hier',
  'pneu crevé hier', 'pneu réparé hier', 'facture vidange reçue hier', 'ct contre-visite hier', 'contre-visite passée hier', 'disques changés hier',
  'vidange de boîte faite hier', 'vidange du liquide de frein faite hier', 'liquide de refroidissement changé hier', 'filtre à huile changé hier',
  'vidange payée 89 € hier', 'pneus commandés hier', 'plaquettes achetées hier', 'pneus équilibrés hier', 'vérification des plaquettes faite hier',
  'contrôle des pneus fait hier', 'pneus contrôlés hier', 'plaquettes vérifiées hier', 'vidange de la tondeuse faite hier', 'huile achetée hier pour la vidange',
  // Fait à moitié, raté, intention
  'vidange mal faite hier', 'vidange faite à moitié hier', 'vidange presque faite hier', 'vidange faite hier j’espère', 'ct passé hier, à repasser', 'ct ko hier', 'ct échoué hier',
  'j’allais faire la vidange hier', 'je voulais faire la vidange hier', 'j’ai failli faire la vidange hier', 'j’ai essayé de changer les pneus hier', 'vidange faite hier mais pas le filtre',
  'ct passé hier avec contre-visite', 'la vidange n’a toujours pas été faite hier', 'vidange non effectuée', 'pneus inchangés', 'vidange faite mardi prochain', 'vidange faite le 16/11/2027',
  'vidange faite le 31 novembre', 'vidange faite hier, ct demain', 'roue de secours changée hier',
  // Une autre voiture, quelqu'un d'autre
  'vidange faite hier sur la voiture de ma femme', 'ct de la clio de mon fils passé hier', 'pneus changés hier sur l’autre voiture', 'vidange faite hier sur la clio et pas sur la 208',
  'mon voisin a fait sa vidange hier', 'vidange de la moto faite hier', 'ct du scooter passé hier', 'pneus du vélo changés hier',
  'plaquettes changées sur la voiture de mon père samedi', 'vidange faite sur l’ancienne voiture', 'pneus de la remorque changés hier', 'ct du camping-car passé hier',
];

/** La voiture est nommée : peut-être une autre. Une question au plus, jamais appliqué d'office. */
const JAMAIS_D_OFFICE = ['vidange de la twingo faite hier, ct de la 308 lundi', 'vidange de la clio faite hier', 'pneus changés hier sur la 208', 'ct de la zoé passé hier', 'vidange faite hier pour la clio'];

const DEMANDE = [
  'vidange faite', 'vidange faite en mars', 'vidange faite la semaine dernière', 'révision faite hier', 'freins changés hier', 'vidange hier', 'ct le 3/11',
  'vidange faite il y a 2 ans', 'pneus changés l’an dernier', 'vidange faite le mois dernier', 'ct ok', 'plaquettes changées', 'pneus neufs',
  'vidange faite en 2024', 'vidange faite cet été', 'pneus changés 2/4', 'entretien fait hier', 'vidange faite environ il y a 3 semaines',
  // Date incertaine, un seul pneu
  'vidange faite le 20 novembre', 'vidange faite hier ou avant-hier', 'vidange faite entre le 3 et le 5 novembre', 'vidange faite vers le 3 novembre', 'vidange faite après le 3 novembre',
  'vidange faite avant le 3 novembre', 'un pneu changé hier', 'pneu avant droit changé hier', '2 pneus changés hier', 'vidange faite ce week-end', 'ct passé fin octobre',
];

const APPLIQUE = [
  'vidange faite hier', 'vidange faite aujourd’hui', 'Vidange faite le 3 novembre à 95 900 km', 'ct passé hier', 'ct ok le 02/11/2026', 'contrôle technique passé avant-hier',
  'pneus avant changés le 3 novembre', 'plaquettes arrière remplacées hier', 'vidange et ct faits hier', 'vidange faite ce matin', 'videnge faite hier', 'plaquetes changées hier',
  'j’ai fait la vidange hier', 'pneux changés samedi dernier', 'vidange faite il y a 3 jours', 'ct ok jusqu’au 12 mars 2027', 'la vidange a été faite hier',
  '4 pneus neufs aujourd’hui', 'vidange effectuée le 10/11/2026', 'ct passé hier sans contre-visite', 'vidange faite hier, pneus avant changés le 3 novembre',
  'vidange faite hier chez norauto', 'vidange faite hier par le garage', 'vidange enfin faite hier', 'vidange faite mardi', 'pneus neufs montés hier', '2 pneus avant changés hier',
  'vidange faite hier sur ma voiture', 'plaquettes avant changées avant-hier', 'vidange faite hier sans problème',
];

describe('grand jeu de phrases : jamais de rappel mis à jour à tort', () => {
  it.each(RIEN)('rien n’est fait : « %s »', (t) => expect(issue(t)).toBe('rien'));
  it.each(JAMAIS_D_OFFICE)('voiture nommée : « %s »', (t) => expect(issue(t)).not.toBe('applique'));
  it.each(DEMANDE)('à confirmer : « %s »', (t) => expect(issue(t)).toBe('demande'));
  it.each(APPLIQUE)('dit clairement : « %s »', (t) => expect(issue(t)).toBe('applique'));
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Application } from '../src/serveur/application.js';

describe('deux voitures dans le garage', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'cockpit-phrases-'));
  const app = new Application(dossier, () => new Date('2026-11-16T10:00:00Z'));
  const creer = (marque: string, modele: string) => (app.creerVehicule({ marque, modele, km: '95 000' }) as { vehiculeId: string }).vehiculeId;
  const p208 = creer('Peugeot', '208');
  const clio = creer('Renault', 'Clio');
  const vidange = (id: string) => app.tableauDeBord(id).essentiel!.lignes.find((l) => l.cle === 'vidange')!.statut;

  it('une note qui nomme l’autre voiture va chez elle, avec une question ; rien ne change sur celle-ci', () => {
    const r = app.noter('vidange de la clio faite hier', p208);
    expect(r.vehiculeId).toBe(clio);
    expect(r.explication).toMatch(/^Pour RENAULT CLIO : ajouté à ses notes\. Mettre à jour vos rappels : vidange faite le 15\/11\/2026 \?/);
    expect(r.proposition?.entretiens).toEqual([{ type: 'vidange', date: '2026-11-15', km: '', ou: 'tous' }]);
    expect(app.penseBetes(p208)).toHaveLength(0);
    expect(vidange(p208)).toBe('inconnu');
    expect(vidange(clio)).toBe('inconnu');
    expect(app.noter('vidange faite hier sur la Renault', p208).vehiculeId).toBe(clio);
    expect(vidange(p208)).toBe('inconnu');
  });

  it('une note sans symptôme n’est pas « à signaler à un professionnel » ; un bruit, si', () => {
    app.noter('ct ok', p208);
    app.noter('vidange faite au printan', p208);
    const actions = () => { const t = app.tableauDeBord(p208); return [t.prioritaire, ...t.suivantes, ...t.autres].filter((x) => x !== null); };
    expect(actions().some((x) => x.id === 'symptomes')).toBe(false);
    app.noter('bruit à l’avant droit en freinant', p208);
    expect(actions().find((x) => x.id === 'symptomes')?.titre).toBe('Signaler votre observation à un professionnel');
  });

  it('date illisible ou contrôle technique sans date : jamais « aujourd’hui » proposé', () => {
    const a = app.noter('vidange faite au printan', p208);
    expect(a.proposition).toBeUndefined();
    expect(a.explication).toContain('ajoutez la date');
    const b = app.noter('ct ok', p208);
    expect(b.proposition).toBeUndefined();
    expect(b.explication).toContain('ct ok jusqu’au');
    // Sans rien d'autre dans la phrase, « aujourd'hui » reste la bonne question.
    expect(app.noter('vidange faite', p208).proposition?.question).toContain('vidange faite aujourd’hui');
    expect(app.noter('j’ai fait la vidange', p208).proposition?.question).toContain('aujourd’hui');
  });

  it('sans voiture désignée, rien n’est appliqué ni proposé', () => {
    const r = app.noter('vidange faite hier');
    expect(r.proposition).toBeUndefined();
    expect(vidange(p208)).toBe('inconnu');
    expect(vidange(clio)).toBe('inconnu');
  });

  it('la voiture nommée est celle de la fiche : une question, puis c’est noté', () => {
    const r = app.noter('vidange de la clio faite hier', clio);
    expect(r.proposition?.entretiens).toEqual([{ type: 'vidange', date: '2026-11-15', km: '', ou: 'tous' }]);
    expect(vidange(clio)).toBe('inconnu');
    expect(app.noter('vidange faite hier', clio).etat).toBe('applique');
    expect(vidange(clio)).not.toBe('inconnu');
    rmSync(dossier, { recursive: true, force: true });
  });
});
