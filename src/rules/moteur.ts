import { vuePenseBetes } from '../core/pensebetes.js';
import { assertionsDe, identite, texteValeur, type Etat } from '../core/etat.js';
import { composantsDe, vueEntretien, type RepereEntretien } from '../core/composants.js';
import type { DemarcheVue } from '../core/demarches.js';
import { vuePneus, type ReglesPneus } from '../core/pneus.js';
import { libelleMesureFrein, vueFreins, type ReglesFreins } from '../core/freins.js';
import { chronologie, TITRES, vueCouts, vueDernierCt, vueKilometrage, type VueCouts, type VueKilometrage } from '../core/vues.js';

/** Nature de l'information présentée : l'application l'affiche toujours. */
export type NatureConseil = 'regle_officielle' | 'recommandation_constructeur' | 'conseil_preventif' | 'observation_utilisateur' | 'donnees';
export type Gravite = 'securite' | 'legal' | 'financier' | 'donnees' | 'confort';

export interface Action {
  id: string;
  titre: string;
  pourquoi: string;
  /** Ce qui fermera l'action automatiquement. */
  fermeture: string;
  gravite: Gravite;
  nature: NatureConseil;
  source?: string;
  echeance?: string;
  joursRestants?: number;
  /** Retard compté au compteur (vidange d'un gros rouleur) : dit en kilomètres partout, comme sur l'écran principal. */
  retardKm?: number;
  /** Retard compté sur un compteur estimé : dit « environ ». */
  retardKmEnviron?: boolean;
  /** 1 = une photo ou un clic, 3 = un rendez-vous. */
  effort: 1 | 2 | 3;
  score: number;
}

import type { ReglesCritair } from '../core/critair.js';
import { vueAssurance, type ReglesAssurance } from '../core/assurance.js';
import { vueContraventions, type ReglesContravention } from '../core/contraventions.js';

/** Les contraventions ne sont plus suivies (simplification du 17/11/2026) ; le code reste, éteint, pour plus tard. */
const SUIVRE_CONTRAVENTIONS = false;
import { vueStationnement, type ReglesStationnement } from '../core/stationnement.js';
import { usageDe } from '../core/achat.js';
import PACK_FR from '../../packs/fr/pack.json' with { type: 'json' };
import { estProvisoire, vueEssentiel, type ReglesEssentiel, type VueEssentiel } from '../core/essentiel.js';
import { analyserEnergie, type ReglesEnergie } from '../core/energie.js';
import { ressembleASymptome } from '../core/symptome.js';
import { ajouterMois, echeanceAnniversaire, pollutionUtilitaire, premierCt, profilCt, regimeCt, type ReglesCtPeriodique } from '../core/reglesCt.js';

/** « contrôle pollution fait » noté depuis `depuis` (notes ou observations) : l'utilisateur le dit, on le croit. Tapé vite (« ctrl polution fé le 20/02 ») aussi. */
function pollutionNoteeDepuis(etat: Etat, vehiculeId: string, depuis: string): boolean {
  return [...assertionsDe(etat, vehiculeId, 'observation.symptome'), ...assertionsDe(etat, vehiculeId, 'pense_bete.note')].some((a) => {
    const texte = a.valeur.type === 'texte' || a.valeur.type === 'pense_bete' ? (a.valeur as { texte: string }).texte : '';
    return !!texte && ((a.enregistreeLe ?? '').slice(0, 10) >= depuis || (a.dateEffet ?? '') >= depuis)
      && /poll?ution/i.test(texte) && /(?:^|[\s,.;:!])(faite?s?|f[ée]|fais|pass[ée]e?|effectu[ée]e?|ok|valid[ée]e?)(?=$|[\s,.;:!])/i.test(texte) && !/\b(pas|à faire|a faire|faut|rdv|rendez)\b/i.test(texte);
  });
}

export interface Pack {
  id: string;
  version: string;
  pays: string;
  regles: {
    ct_periodique: ReglesCtPeriodique & { sanction?: string };
    contre_visite: { delaiMois: number; source: string };
    defaillance_critique: { explication: string; source: string };
    fraicheur_kilometrage: { joursMax: number; relanceJours?: number };
    entretien_reperes?: { source: string; composants: Record<string, RepereEntretien> };
    dossier?: { trouMaxMois: number };
    pneus?: ReglesPneus;
    freins?: ReglesFreins;
    critair?: ReglesCritair;
    assurance?: ReglesAssurance;
    contravention?: ReglesContravention;
    stationnement?: ReglesStationnement;
    energie?: ReglesEnergie;
    essentiel?: ReglesEssentiel;
  };
}

/** Pack de règles du pays (seul « fr » existe), embarqué dans le code : aucun fichier lu à l'exécution. */
export function chargerPack(_id = 'fr'): Pack {
  return structuredClone(PACK_FR) as unknown as Pack;
}

const jours = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);
const dateFr = (iso: string) => iso.split('-').reverse().join('/');

const POIDS: Record<Gravite, number> = { securite: 100, legal: 80, financier: 45, donnees: 40, confort: 20 };

/** Score transparent : gravité + urgence − effort. Pas de modèle opaque. */
function noter(a: Omit<Action, 'score'>): Action {
  let urgence = 0;
  if (a.joursRestants !== undefined) {
    if (a.joursRestants < 0) urgence = 70;
    else if (a.joursRestants <= 30) urgence = 45;
    else if (a.joursRestants <= 90) urgence = 20;
    else urgence = -30;
  }
  if (a.gravite === 'securite') urgence = Math.max(urgence, 70); // Un défaut de sécurité constaté (pneus, freins sous le minimum) est à traiter maintenant : il passe avant une échéance dépassée.
  return { ...a, score: POIDS[a.gravite] + urgence - 5 * a.effort };
}

export interface VueCockpit {
  vehiculeId: string;
  confirme: boolean;
  resume: string;
  prioritaire: Action | null;
  suivantes: Action[];
  autres: Action[];
  echeances: { libelle: string; date: string; joursRestants: number; estimee?: boolean; auMois?: boolean; km?: number; /** En retard au compteur : de combien de kilomètres. */ retardKm?: number; retardKmEnviron?: boolean }[];
  kilometrage: VueKilometrage;
  couts: VueCouts;
  dernieres: { titre: string; date: string | null; explication: string; lotId: string; etat: string; saisie: boolean; /** Venu d'un document importé (photo, PDF), pas d'une saisie. */ document?: boolean }[];
  manques: string[];
  alertes: string[];
  /** Vidange, contrôle technique, plaquettes, pneus : une réponse par ligne. */
  essentiel: VueEssentiel | null;
}

export function calculerCockpit(etat: Etat, vehiculeId: string, aujourdhui: string, pack: Pack = chargerPack(), demarches: DemarcheVue[] = []): VueCockpit {
  const v = etat.vehicules.get(vehiculeId);
  if (!v) throw new Error(`Véhicule inconnu : ${vehiculeId}`);
  const id = identite(etat, vehiculeId, !v.confirme);
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  const couts = vueCouts(etat, vehiculeId);
  const ctConnu = vueDernierCt(etat, vehiculeId);
  const actions: Omit<Action, 'score'>[] = [];
  const echeances: VueCockpit['echeances'] = [];
  const manques: string[] = [];
  const alertes: string[] = [];
  const R = pack.regles;

  if (!v.confirme) {
    actions.push({
      id: 'confirmer-vehicule', titre: "Confirmer l’identité du véhicule",
      pourquoi: `Proposé à partir du premier document : ${[id['vehicule.marque']?.valeur, id['vehicule.modele']?.valeur, id['vehicule.plaque']?.valeur].filter(Boolean).join(' ') || 'identité incomplète'}. Une seule confirmation suffit ; les documents suivants seront rattachés automatiquement.`,
      fermeture: 'Votre confirmation.', gravite: 'donnees', nature: 'donnees', effort: 1, joursRestants: 0,
    });
  }

  const attente = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.statut === 'proposee' && etat.lots.get(a.lotId)?.etat === 'applique');
  if (attente.length) {
    actions.push({
      id: 'verifier-propositions', titre: `Vérifier ${attente.length} information${attente.length > 1 ? 's' : ''} proposée${attente.length > 1 ? 's' : ''}`,
      pourquoi: "Ces valeurs n’ont pas atteint le seuil de confiance ou exigent une preuve contrôlée : elles ne sont pas prises en compte tant que vous ne les avez pas confirmées.",
      fermeture: 'Confirmation ou correction de chaque valeur.', gravite: 'donnees', nature: 'donnees', effort: 1,
    });
  }

  // Contrôle technique : règles selon le véhicule (voiture, utilitaire, deux-roues, collection), voir reglesCt.ts.
  const premiereImmat = id['vehicule.date_premiere_immatriculation']?.assertion;
  const datePremiere = premiereImmat?.valeur.type === 'date' ? premiereImmat.valeur.date : null;
  const profil = profilCt(id);
  const regime = regimeCt(profil, R.ct_periodique);
  const sanction = R.ct_periodique.sanction ?? '';
  // « Valable jusqu'au … » indiqué par l'utilisateur sans procès-verbal (dernière réponse donnée).
  // Elle l'emporte aussi sur un contrôle connu quand elle a été donnée après lui : c'est le dernier mot de l'utilisateur
  // (il a repassé le contrôle depuis). Donnée avant, c'est le contrôle, plus récent dans ce qu'on sait, qui fait foi.
  const lotsCt = new Set(assertionsDe(etat, vehiculeId, 'ct.date').map((a) => a.lotId));
  const rang = (lot: string) => etat.ordreLots.indexOf(lot);
  const dernierRangCt = Math.max(-1, ...[...lotsCt].map(rang));
  // Un vieux contrôle ajouté après coup (ancien procès-verbal retrouvé) ne raccourcit pas une validité déclarée plus lointaine.
  const finCtConnu = ctConnu ? ctConnu.dateValidite ?? echeanceAnniversaire(ctConnu.dateControlePeriodique, regime.periodiciteMois) : '';
  const validiteSeule = assertionsDe(etat, vehiculeId, 'ct.date_validite').filter((a) => !lotsCt.has(a.lotId))
    .sort((a, b) => a.enregistreeLe.localeCompare(b.enregistreeLe) || rang(a.lotId) - rang(b.lotId)).filter((a) => !ctConnu || (a.nature === 'declaration_utilisateur' && (rang(a.lotId) > dernierRangCt || (a.valeur.type === 'date' && a.valeur.date > finCtConnu)))).at(-1);
  const ct = validiteSeule ? null : ctConnu;
  // Un contrôle donné au mois (« octobre 2026 ») est redit au mois : « contrôle d’octobre 2026 », jamais « du 01/10/2026 ».
  const moisCt = ct ? new Date(`${ct.dateControlePeriodique}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const duCt = ct ? (ct.periodiqueAuMois ? `${/^[aeiou]/.test(moisCt) ? 'd’' : 'de '}${moisCt}` : `du ${dateFr(ct.dateControlePeriodique)}`) : '';
  const validiteDeclaree = validiteSeule?.valeur.type === 'date' ? validiteSeule.valeur.date : null;
  let premierCtDu: string | null = null;
  // Lue sur un document (champ X.1 de la carte grise) plutôt que dite par l'utilisateur : on ne lui attribue pas ce qu'il n'a pas dit.
  const validiteLue = !!validiteSeule && validiteSeule.nature !== 'declaration_utilisateur';
  if (regime.dispense) {
    // Collection d'avant 1960 : dispensé, aucune échéance ni action de contrôle technique.
  } else if (ct) {
    const ouverts = ct.defauts.filter((d) => !d.clos && d.gravite !== 'mineure');
    const critique = ct.resultat === 'defavorable_critique';
    if (critique) {
      alertes.push(`Défaillance critique au contrôle du ${dateFr(ct.date)} : validité du contrôle limitée au ${dateFr(ct.date)}. ${R.defaillance_critique.explication}`);
      echeances.push({ libelle: 'Validité du contrôle technique (défaillance critique)', date: ct.date, joursRestants: jours(aujourdhui, ct.date) });
    }
    if (critique || ct.resultat === 'defavorable_majeure') {
      // Le délai court toujours depuis le contrôle périodique, même après une contre-visite défavorable.
      const limite = ct.dateLimiteContreVisite ?? ajouterMois(ct.dateControlePeriodique, R.contre_visite.delaiMois);
      const restants = jours(aujourdhui, limite);
      const defaillances = ouverts.map((d) => `${d.libelle} (${d.gravite})`).join(' ; ') || 'voir le procès-verbal';
      const calcul = ct.dateLimiteContreVisite ? '' : ` Date calculée : contrôle ${duCt} + ${R.contre_visite.delaiMois} mois.`;
      const cvDefavorable = ct.estContreVisite ? ` La contre-visite du ${dateFr(ct.date)} est elle aussi défavorable : le délai reste compté depuis le contrôle initial.` : '';
      // Contre-visite demandée, passée ou non : « Je ne sais pas ». Une fois le délai passé, on demande de vérifier, sans affirmer que le contrôle n'est plus valable.
      const cvInconnue = !ct.estContreVisite && assertionsDe(etat, vehiculeId, 'entretien.historique_inconnu').some((a) => texteValeur(a) === 'ct-contre-visite' && a.dateEffet === ct.dateControlePeriodique);
      // Contrôle donné au mois (« mars 2027 ») : compté du 1er, le délai peut sembler passé alors qu'il court encore si le contrôle date du 20.
      // Tant que le dernier jour possible n'est pas passé, on demande la date du procès-verbal au lieu d'affirmer « plus de contrôle valide ».
      const finMois = ct.periodiqueAuMois && !ct.dateLimiteContreVisite ? new Date(Date.UTC(Number(ct.dateControlePeriodique.slice(0, 4)), Number(ct.dateControlePeriodique.slice(5, 7)), 0)).toISOString().slice(0, 10) : null;
      const douteJour = !cvInconnue && restants < 0 && !!finMois && jours(aujourdhui, ajouterMois(finMois, R.contre_visite.delaiMois)) >= 0;
      if (douteJour) {
        echeances.push({ libelle: 'Vérifier si la contre-visite a été passée', date: aujourdhui, joursRestants: 0 });
        actions.push({
          id: 'ct-contre-visite-inconnue',
          titre: 'Contre-visite : regardez la date du contrôle sur le procès-verbal',
          pourquoi: `Contrôle ${duCt}, sans le jour : le délai de contre-visite (${R.contre_visite.delaiMois} mois) finit entre le ${dateFr(limite)} et le ${dateFr(ajouterMois(finMois!, R.contre_visite.delaiMois))}. Indiquez le jour exact du contrôle : s'il reste du temps, passez la contre-visite ; sinon, un contrôle complet est à refaire.`,
          fermeture: 'Le jour exact du contrôle, ou la date de la contre-visite.',
          gravite: 'legal', nature: 'regle_officielle', source: R.contre_visite.source, echeance: aujourdhui, joursRestants: 0, effort: 1,
        });
      } else if (restants < 0 && cvInconnue) {
        echeances.push({ libelle: 'Vérifier si la contre-visite a été passée', date: aujourdhui, joursRestants: 0 });
        actions.push({
          id: 'ct-contre-visite-inconnue',
          titre: 'Contre-visite passée ou non : à vérifier',
          pourquoi: `Contrôle ${duCt} avec contre-visite demandée, à passer avant le ${dateFr(limite)}. Si elle a été passée, indiquez-la : le contrôle reste valable deux ans. Sinon, un contrôle complet est à refaire. Le procès-verbal de contre-visite, ou la vignette du pare-brise, le dit.`,
          fermeture: 'La date de la contre-visite, ou d’un nouveau contrôle complet.',
          gravite: 'legal', nature: 'regle_officielle', source: R.contre_visite.source, echeance: aujourdhui, joursRestants: 0, effort: 1,
        });
      } else if (restants < 0) {
        echeances.push({ libelle: 'Validité du contrôle technique (contrôle complet à refaire)', date: limite, joursRestants: restants });
        actions.push({
          id: 'ct-complet',
          titre: 'Délai de contre-visite dépassé : un nouveau contrôle technique complet est nécessaire',
          pourquoi: `Contrôle ${duCt} défavorable, sans contre-visite favorable connue avant le ${dateFr(limite)}.${cvDefavorable} Le véhicule n'a plus de contrôle valide. ${sanction} Si une contre-visite favorable a eu lieu dans le délai, ajoutez son procès-verbal. Défaillances relevées : ${defaillances}.${calcul}`,
          fermeture: 'Un procès-verbal de contre-visite favorable passée dans le délai, ou d’un nouveau contrôle technique complet.',
          gravite: critique ? 'securite' : 'legal', nature: 'regle_officielle', source: R.contre_visite.source, echeance: limite, joursRestants: restants, effort: 3,
        });
      } else {
        echeances.push({ libelle: 'Contre-visite', date: limite, joursRestants: restants });
        actions.push({
          id: 'contre-visite',
          titre: `Passer la contre-visite au plus tard le ${dateFr(limite)}`,
          pourquoi: `Contrôle ${duCt} défavorable : il n'est valable que jusqu'au ${dateFr(critique ? ct.date : limite)}.${cvDefavorable} Défaillances à faire réparer : ${defaillances}.${calcul} Après le ${dateFr(limite)}, un contrôle complet est à refaire.`,
          fermeture: 'Un procès-verbal de contre-visite favorable.', gravite: critique ? 'securite' : 'legal',
          nature: 'regle_officielle', source: R.contre_visite.source, echeance: limite, joursRestants: restants, effort: 3,
        });
      }
    } else {
      // Résultat favorable (ou non lu) : la date du procès-verbal fait foi, le calcul sert de contrôle.
      const calcule = echeanceAnniversaire(ct.dateControlePeriodique, regime.periodiciteMois);
      const prochain = ct.dateValidite ?? calcule;
      if (ct.dateValidite && ct.dateValidite !== calcule) {
        alertes.push(`Le procès-verbal indique un prochain contrôle avant le ${dateFr(ct.dateValidite)}, le calcul donne le ${dateFr(calcule)} : la date du procès-verbal est retenue, vérifiez-la.`);
      }
      const restants = jours(aujourdhui, prochain);
      echeances.push({ libelle: 'Prochain contrôle technique', date: prochain, joursRestants: restants });
      if (restants <= R.ct_periodique.rappelJoursAvant) {
        actions.push({
          // Contrôle donné au mois : la fin de validité n'a pas de jour sûr, elle se dit au mois (« jusqu’en février 2027 »).
          id: 'ct-periodique', titre: (() => { const moisV = new Date(Date.parse(`${prochain}T00:00:00Z`) + 86_400_000).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); return ct.periodiqueAuMois && !ct.dateValidite ? (restants < 0 ? `Repasser le contrôle technique (valable jusqu’en ${moisV} au plus tard)` : `Faire le contrôle technique en ${moisV} au plus tard`) : restants < 0 ? `Repasser le contrôle technique (il était valable jusqu’au ${dateFr(prochain)})` : `Faire le contrôle technique au plus tard le ${dateFr(prochain)}`; })(),
          pourquoi: `Dernier contrôle périodique connu ${ct.periodiqueAuMois ? `vers ${new Date(`${ct.dateControlePeriodique}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` : `le ${dateFr(ct.dateControlePeriodique)}`}. ${regime.explication}${restants < 0 && sanction ? ` ${sanction}` : ''}`,
          fermeture: 'Un procès-verbal de contrôle technique plus récent.', gravite: 'legal', nature: 'regle_officielle',
          source: regime.source, echeance: prochain, joursRestants: restants, effort: 3,
        });
      }
      // Utilitaire léger : contrôle pollution complémentaire un an après chaque contrôle.
      const pollution = pollutionUtilitaire(profil, R.ct_periodique, ct.dateControlePeriodique);
      // Fenêtre passée : rien ne dit s'il a été fait, et aucun procès-verbal ne peut plus le prouver ici. On n'affirme pas un retard : le prochain rendez-vous est le contrôle technique.
      // « contrôle pollution fait » noté depuis ce contrôle technique : l'utilisateur le dit, on le croit, le rappel se retire.
      // Tapé vite (« ctrl polution fé le 20/02 ») ou noté dans les notes datées : c'est la même déclaration.
      const pollutionDite = pollutionNoteeDepuis(etat, vehiculeId, ct.dateControlePeriodique!);
      if (pollution && pollution.fin < prochain && pollution.fin >= aujourdhui && !pollutionDite) {
        const r = jours(aujourdhui, pollution.fin);
        echeances.push({ libelle: `Contrôle pollution complémentaire (à partir du ${dateFr(pollution.debut)})`, date: pollution.fin, joursRestants: r });
        if (r <= R.ct_periodique.rappelJoursAvant) {
          actions.push({
            id: 'ct-pollution', titre: `Faire le contrôle pollution complémentaire entre le ${dateFr(pollution.debut)} et le ${dateFr(pollution.fin)}`,
            pourquoi: `Utilitaire léger : un contrôle antipollution complémentaire est dû dans les 2 mois qui précèdent la fin d'un délai d'un an après le contrôle du ${dateFr(ct.dateControlePeriodique)}.`,
            fermeture: 'Un procès-verbal de contrôle complémentaire, ou la note « contrôle pollution fait ».', gravite: 'legal', nature: 'regle_officielle',
            source: pollution.source, echeance: pollution.fin, joursRestants: r, effort: 3,
          });
        }
      } else if (pollution && pollution.fin < aujourdhui && pollution.fin < prochain && !pollutionDite) {
        // Fenêtre passée sans que rien ne dise qu'il a été fait : pas de retard affirmé (il a pu être fait sans qu'on le note),
        // mais la question est posée, car un oubli se paie comme un contrôle technique manquant.
        actions.push({
          id: 'ct-pollution-passe', titre: `Contrôle pollution complémentaire : était-il fait avant le ${dateFr(pollution.fin)} ?`,
          pourquoi: `Utilitaire léger : un contrôle antipollution complémentaire est dû un an après le contrôle technique du ${dateFr(ct.dateControlePeriodique)}, au plus tard le ${dateFr(pollution.fin)}. Rien ne dit ici qu’il a été passé. S’il ne l’a pas été, faites-le sans attendre dans un centre de contrôle.`,
          fermeture: 'Un procès-verbal de contrôle complémentaire, ou la note « contrôle pollution fait ».', gravite: 'legal', nature: 'regle_officielle',
          source: pollution.source, echeance: pollution.fin, joursRestants: jours(aujourdhui, pollution.fin), effort: 3,
        });
      }
    }
  } else if (validiteDeclaree) {
    // Aucun procès-verbal, mais la date limite du timbre de la carte grise a été indiquée : elle fait foi, rien n'est calculé.
    // Indiquée au 1er du mois par vous (la vignette ne donne que le mois et l'année) : dite au mois, jamais « au plus tard le 1er ».
    const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    const auMois = !validiteLue && validiteDeclaree.endsWith('-01');
    // Le jour exact du mois n'est pas connu : le contrôle n'est en retard qu'une fois ce mois fini (écran, action, agenda, calendrier, alertes : la même règle).
    const finMois = new Date(Date.UTC(Number(validiteDeclaree.slice(0, 4)), Number(validiteDeclaree.slice(5, 7)), 0)).toISOString().slice(0, 10);
    // Avant le mois, on compte jusqu'à son début (prudent) ; pendant le mois, jusqu'à sa fin ; après, le retard court depuis sa fin.
    const restants = jours(aujourdhui, auMois && aujourdhui >= validiteDeclaree ? finMois : validiteDeclaree);
    const mois = `${MOIS_LONGS[Number(validiteDeclaree.slice(5, 7)) - 1]} ${validiteDeclaree.slice(0, 4)}`;
    echeances.push({ libelle: 'Prochain contrôle technique', date: validiteDeclaree, joursRestants: restants, ...(auMois ? { auMois: true } : {}) });
    if (restants <= R.ct_periodique.rappelJoursAvant) {
      actions.push({
        id: 'ct-periodique', titre: restants < 0 ? `Repasser le contrôle technique (il était valable jusqu’${auMois ? `en ${mois}` : `au ${dateFr(validiteDeclaree)}`})` : auMois ? `Faire le contrôle technique en ${mois} au plus tard` : `Faire le contrôle technique au plus tard le ${dateFr(validiteDeclaree)}`,
        pourquoi: `${validiteLue ? 'Date limite de validité lue sur votre carte grise.' : 'Date limite de validité indiquée par vous (vignette du pare-brise, carte grise ou procès-verbal).'} ${regime.explication}${restants < 0 && sanction ? ` ${sanction}` : ''}`,
        fermeture: 'Un procès-verbal de contrôle technique plus récent.', gravite: 'legal', nature: 'regle_officielle',
        source: regime.source, echeance: validiteDeclaree, joursRestants: restants, effort: 3,
      });
    }
    // Utilitaire léger, seule la date limite connue : le contrôle d'alors s'en déduit (deux ans avant, au mois près), et le contrôle pollution
    // d'un an après lui aussi. Passé sans rien qui dise qu'il a été fait : la question est posée, sans affirmer de retard.
    const ctDeduit = ajouterMois(auMois ? finMois : validiteDeclaree, -regime.periodiciteMois);
    const pollution = regime.periodiciteMois === 24 ? pollutionUtilitaire(profil, R.ct_periodique, ctDeduit) : null;
    const moisFr = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    if (pollution && pollution.fin < validiteDeclaree && !pollutionNoteeDepuis(etat, vehiculeId, ctDeduit)) {
      if (pollution.fin >= aujourdhui) {
        echeances.push({ libelle: `Contrôle pollution complémentaire (à partir de ${moisFr(pollution.debut)})`, date: pollution.fin, joursRestants: jours(aujourdhui, pollution.fin), estimee: true });
      } else {
        actions.push({
          id: 'ct-pollution-passe', titre: `Contrôle pollution complémentaire : était-il fait vers ${moisFr(pollution.fin)} ?`,
          pourquoi: `Utilitaire léger : un contrôle antipollution complémentaire est dû un an après chaque contrôle technique. Votre contrôle valable jusqu’${auMois ? `en ${mois}` : `au ${dateFr(validiteDeclaree)}`} a été passé vers ${moisFr(ctDeduit)} : le contrôle pollution était dû vers ${moisFr(pollution.fin)}. Rien ne dit ici qu’il a été passé. S’il l’a été, notez « contrôle pollution fait » ; sinon, passez-le dès que possible.`,
          fermeture: 'Un procès-verbal de contrôle complémentaire, ou la note « contrôle pollution fait ».', gravite: 'legal', nature: 'regle_officielle',
          source: pollution.source, echeance: pollution.fin, joursRestants: jours(aujourdhui, pollution.fin), effort: 3,
        });
      }
    }
  } else if (datePremiere) {
    const p = premierCt(profil, R.ct_periodique)!;
    const premier = p.date;
    const restants = jours(aujourdhui, premier);
    const transitoire = p.transitoire ? ' Calendrier de mise en place du contrôle des deux-roues : au plus tard 4 mois après la date anniversaire, et au plus tard le 31 décembre.' : '';
    if (restants < 0) {
      // Seul le premier contrôle est en jeu (le suivant ne serait pas encore dû) : on garde sa date à l'écran au lieu de l'oublier le lendemain.
      if (ajouterMois(premier, regime.periodiciteMois) > aujourdhui) premierCtDu = premier;
      manques.push('Dernier procès-verbal de contrôle technique');
      actions.push({
        id: 'ajouter-pv-ct', titre: 'Ajouter le dernier procès-verbal de contrôle technique',
        pourquoi: `Le 1er contrôle était dû au plus tard le ${dateFr(premier)} (1re immatriculation le ${dateFr(datePremiere)}) et aucun contrôle n'est connu : impossible de calculer l'échéance. ${regime.explication}${transitoire}${sanction ? ` ${sanction}` : ''}`,
        fermeture: 'Un procès-verbal de contrôle technique.', gravite: 'legal', nature: 'donnees', source: regime.source, effort: 1,
      });
    } else {
      echeances.push({ libelle: 'Premier contrôle technique', date: premier, joursRestants: restants });
      if (restants <= R.ct_periodique.rappelJoursAvant) {
        actions.push({
          id: 'ct-premier', titre: `Faire le premier contrôle technique au plus tard le ${dateFr(premier)}`,
          pourquoi: `1re immatriculation le ${dateFr(datePremiere)}. ${regime.explication}${transitoire}`, fermeture: 'Un procès-verbal de contrôle technique.',
          gravite: 'legal', nature: 'regle_officielle', source: regime.source, echeance: premier, joursRestants: restants, effort: 3,
        });
      }
    }
  }

  // Assurance : seulement pour un véhicule possédé et confirmé.
  if (R.assurance && v.confirme && usageDe(etat, vehiculeId) === 'possede') {
    const a = vueAssurance(etat, vehiculeId, aujourdhui, R.assurance);
    const qui = a?.assureur ? ` (${a.assureur})` : '';
    if (!a) {
      manques.push("Attestation d’assurance");
      actions.push({
        id: 'ajouter-attestation', titre: "Ajouter l’attestation d’assurance",
        pourquoi: "Aucune attestation n’est connue : l’échéance du contrat ne peut pas être suivie.",
        fermeture: "Une attestation d’assurance lisible.", gravite: 'donnees', nature: 'donnees', source: R.assurance.source, effort: 1,
      });
    } else {
      echeances.push({ libelle: "Fin de l’attestation d’assurance", date: a.fin, joursRestants: a.joursRestants });
      if (a.statut === 'expiree') {
        actions.push({
          id: 'assurance-expiree', titre: "Ajouter l’attestation d’assurance en cours",
          pourquoi: `La dernière attestation connue${qui} n'est plus valable depuis le ${dateFr(a.fin)}. Si le contrat a été reconduit, ajoutez la nouvelle attestation. ${R.assurance.obligation ?? "Un véhicule doit être assuré même à l’arrêt, sauf s’il est retiré de la circulation."}`,
          fermeture: "Une attestation dont la période couvre aujourd’hui.", gravite: 'legal', nature: 'regle_officielle', source: R.assurance.source,
          echeance: a.fin, joursRestants: a.joursRestants, effort: 1,
        });
      } else if (a.statut === 'bientot') {
        actions.push({
          id: 'assurance-echeance', titre: `Échéance de l'assurance le ${dateFr(a.fin)}`,
          pourquoi: `L'attestation en cours${qui} prend fin dans ${a.joursRestants} jour${a.joursRestants > 1 ? 's' : ''}. Le contrat est souvent reconduit automatiquement : ajoutez la nouvelle attestation dès réception. ${R.assurance.resiliation}`,
          fermeture: 'Une attestation couvrant la période suivante.', gravite: 'financier', nature: 'regle_officielle', source: R.assurance.source,
          echeance: a.fin, joursRestants: a.joursRestants, effort: 1,
        });
      }
    }
  }

  // Avis de contravention : délais de paiement et de contestation, comptés depuis l'envoi de l'avis.
  // Plus suivis depuis le 17/11/2026 (demande de Ben) : un ancien avis enregistré ne donne ni action, ni échéance, ni notification.
  if (R.contravention && SUIVRE_CONTRAVENTIONS) {
    const RC = R.contravention;
    const eur = (c: number | null) => (c === null ? null : `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`);
    for (const c of vueContraventions(etat, vehiculeId, aujourdhui, RC)) {
      if (c.etape === 'traitee') continue;
      const quoi = c.infraction ? ` (${c.infraction})` : '';
      const quand = c.dateInfraction ? ` du ${dateFr(c.dateInfraction)}` : '';
      const fin = 'Pour payer : ' + RC.paiement + ' ; pour contester ou désigner le conducteur : ' + RC.contestation + ". L’application ne paie rien et n’envoie rien.";
      if (!c.limites) {
        actions.push({
          id: `contravention-${c.id}`, titre: `Avis de contravention${quand} : vérifier la date d'envoi`,
          pourquoi: `La date d'envoi de l'avis${quoi} n'a pas pu être lue : les délais en dépendent. Elle figure sur l'avis. ${fin}`,
          fermeture: 'Votre indication : payée, contestée ou conducteur désigné.', gravite: 'legal', nature: 'regle_officielle', source: RC.source, effort: 1,
        });
        continue;
      }
      const l = c.limites;
      if (l.minoree) echeances.push({ libelle: `Amende minorée${eur(c.minoreeCentimes) ? ` (${eur(c.minoreeCentimes)})` : ''}`, date: l.minoree, joursRestants: jours(aujourdhui, l.minoree) });
      echeances.push({ libelle: `Amende forfaitaire${eur(c.forfaitaireCentimes) ? ` (${eur(c.forfaitaireCentimes)})` : ''}`, date: l.forfaitaire, joursRestants: jours(aujourdhui, l.forfaitaire) });
      if (c.etape === 'minoree_en_ligne') echeances.push({ libelle: `Amende minorée en paiement en ligne${eur(c.minoreeCentimes) ? ` (${eur(c.minoreeCentimes)})` : ''}`, date: l.minoreeTelepaiement!, joursRestants: jours(aujourdhui, l.minoreeTelepaiement!) });
      if (c.etape === 'forfaitaire_en_ligne') echeances.push({ libelle: `Amende forfaitaire en paiement en ligne${eur(c.forfaitaireCentimes) ? ` (${eur(c.forfaitaireCentimes)})` : ''}`, date: l.forfaitaireTelepaiement, joursRestants: jours(aujourdhui, l.forfaitaireTelepaiement) });
      // Le montant reste celui de l'étape tant que le délai du paiement en ligne n'est pas passé.
      const enLigne = c.etape === 'minoree_en_ligne' || c.etape === 'forfaitaire_en_ligne';
      const montantDu = c.etape === 'minoree' || c.etape === 'minoree_en_ligne' ? eur(c.minoreeCentimes)
        : c.etape === 'forfaitaire' || c.etape === 'forfaitaire_en_ligne' ? eur(c.forfaitaireCentimes) : eur(c.majoreeCentimes);
      const details = [
        l.minoree && c.etape === 'minoree' ? `${eur(c.minoreeCentimes)} jusqu'au ${dateFr(l.minoree)} (${dateFr(l.minoreeTelepaiement!)} en paiement en ligne)` : null,
        l.minoreeTelepaiement && c.etape === 'minoree_en_ligne' ? `${eur(c.minoreeCentimes)} si vous payez en ligne avant le ${dateFr(l.minoreeTelepaiement)} inclus (le délai par courrier ou au guichet a pris fin le ${dateFr(l.minoree!)})` : null,
        c.etape === 'minoree' || c.etape === 'minoree_en_ligne' || c.etape === 'forfaitaire' ? `${eur(c.forfaitaireCentimes) ?? "l’amende forfaitaire"} jusqu'au ${dateFr(l.forfaitaire)} (${dateFr(l.forfaitaireTelepaiement)} en paiement en ligne)` : null,
        c.etape === 'forfaitaire_en_ligne' ? `${eur(c.forfaitaireCentimes) ?? "l’amende forfaitaire"} si vous payez en ligne avant le ${dateFr(l.forfaitaireTelepaiement)} inclus (le délai par courrier ou au guichet a pris fin le ${dateFr(l.forfaitaire)})` : null,
        c.majoreeCentimes ? `au-delà, ${eur(c.majoreeCentimes)} (amende majorée)` : "au-delà, l’amende peut être majorée",
      ].filter(Boolean).join(', puis ');
      const contestation = aujourdhui <= l.contestation
        ? `Contestation ou désignation du conducteur avant le ${dateFr(l.contestation)}.`
        : `Le délai de contestation ou de désignation du conducteur a pris fin le ${dateFr(l.contestation)}.`;
      actions.push({
        id: `contravention-${c.id}`,
        titre: c.etape === 'majoree_possible' ? `Avis de contravention${quand} : délai de paiement dépassé`
          : enLigne ? `Payer en ligne l'avis de contravention${montantDu ? ` (${montantDu})` : ''} avant le ${dateFr(c.prochaineLimite!.date)}`
          : `Payer ou contester l'avis de contravention${montantDu ? ` (${montantDu})` : ''}`,
        pourquoi: `Avis envoyé le ${dateFr(c.dateEnvoi!)}${quoi}${c.points ? `, ${c.points} point${c.points > 1 ? 's' : ''} en jeu` : ''}. D'après les délais officiels : ${details}. ${contestation}${RC.avertissementPaiement ? ` ${RC.avertissementPaiement}` : ''} ${fin}`,
        fermeture: 'Votre indication : payée, contestée ou conducteur désigné.', gravite: 'legal', nature: 'regle_officielle', source: RC.source,
        echeance: c.prochaineLimite!.date, joursRestants: c.prochaineLimite!.joursRestants, effort: 1,
      });
    }
  }

  // Avis de paiement d'un forfait post-stationnement : une redevance de la commune, avec ses délais à elle.
  if (R.stationnement) {
    const RS = R.stationnement;
    const eur = (c: number | null) => (c === null ? null : `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`);
    for (const s of vueStationnement(etat, vehiculeId, aujourdhui, RS)) {
      if (s.suite) continue;
      const quand = s.dateConstat ? ` du ${dateFr(s.dateConstat)}` : '';
      const montant = eur(s.montantCentimes);
      const minore = s.minoreCentimes !== null ? ` Un tarif minoré (${eur(s.minoreCentimes)}) est indiqué sur l'avis pour un paiement rapide : son délai y figure aussi.` : '';
      const delais = s.dateLimiteAvis
        ? `L'avis indique une date limite de paiement : le ${dateFr(s.dateLimiteAvis)}.`
        : `Le paiement est dû sous ${RS.paiementMois} mois après réception de l'avis${s.reperes ? ` (au plus tôt vers le ${dateFr(s.reperes.paiement)})` : ''} ; la date limite exacte est imprimée sur l'avis.`;
      const majoration = `Sans paiement dans ce délai, le forfait est majoré de ${RS.majorationPourcent} % (au moins ${eur(RS.majorationMinCentimes)}).`;
      const recours = `Pour le contester : recours administratif préalable (RAPO) auprès de la commune ou de l'organisme indiqué sur l'avis, sous ${RS.rapoMois} mois après réception ; il ne suspend pas le délai de paiement.`;
      if (s.prochaineLimite) echeances.push({ libelle: `Stationnement${montant ? ` (${montant})` : ''}`, date: s.prochaineLimite.date, joursRestants: s.prochaineLimite.joursRestants });
      actions.push({
        id: `stationnement-${s.id}`,
        titre: `Payer ou contester le forfait de stationnement${quand}${montant ? ` (${montant})` : ''}`,
        pourquoi: `Avis de paiement d'un forfait post-stationnement : ce n'est pas une amende, mais la redevance due à la commune pour un stationnement payant non réglé. ${delais}${minore} ${majoration} ${recours} L'application ne paie rien et n'envoie rien.`,
        fermeture: 'Votre indication : payé, ou recours envoyé.', gravite: 'financier', nature: 'regle_officielle', source: RS.source,
        ...(s.prochaineLimite ? { echeance: s.prochaineLimite.date, joursRestants: s.prochaineLimite.joursRestants } : {}), effort: 1,
      });
    }
  }

  if (!datePremiere) {
    manques.push('Carte grise (date de 1re immatriculation)');
    actions.push({
      id: 'ajouter-carte-grise', titre: 'Ajouter la carte grise',
      pourquoi: echeances.some((e) => /contrôle technique/i.test(e.libelle)) ? 'La carte grise donne la date de mise en circulation et l’énergie de la voiture : vos rappels en seront plus justes.' : 'Sans la date de mise en circulation, écrite sur la carte grise, le premier contrôle technique ne peut pas être calculé.',
      fermeture: 'Une carte grise lisible.', gravite: 'donnees', nature: 'donnees', effort: 1,
    });
  }

  // Kilométrage : une estimation n'est jamais un relevé.
  if (!km.dernier) {
    manques.push('Kilométrage');
    actions.push({
      id: 'kilometrage', titre: 'Indiquer le kilométrage actuel',
      pourquoi: 'Aucun relevé connu.', fermeture: 'Une photo du compteur, une saisie ou un document récent.',
      gravite: 'donnees', nature: 'donnees', effort: 1,
    });
  } else if (km.dernier.ageJours > R.fraicheur_kilometrage.joursMax) {
    actions.push({
      id: 'kilometrage', titre: 'Mettre à jour le kilométrage',
      pourquoi: `Dernier relevé : ${km.dernier.km.toLocaleString('fr-FR')} km il y a ${km.dernier.ageJours} jours${km.estimationAujourdhui ? ` (estimation actuelle ≈ ${km.estimationAujourdhui.toLocaleString('fr-FR')} km, non enregistrée)` : ''}.`,
      fermeture: 'Une photo du compteur, une saisie ou un document récent.', gravite: 'donnees', nature: 'conseil_preventif', effort: 1,
    });
  }
  for (const inc of km.incoherences) alertes.push(`Kilométrage incohérent : ${inc}.`);

  // Entretien : recommandations d'atelier non suivies et repères généraux dépassés, jamais transformés en diagnostic.
  const entretien = vueEntretien(etat, vehiculeId, aujourdhui, R.entretien_reperes?.composants, R.entretien_reperes?.source);
  const recos = [...new Set(entretien.composants.flatMap((c) => c.recommandations.map((r) => r.libelle)))];
  // Les recommandations qui ne concernent aucun organe suivi restent affichées telles quelles.
  const recosAutres = assertionsDe(etat, vehiculeId, 'recommandation.atelier').map((r) => texteValeur(r)).filter((t) => composantsDe(t).length === 0);
  const toutes = [...recos, ...recosAutres];
  if (toutes.length) {
    actions.push({
      id: 'recommandations', titre: `${toutes.length} recommandation${toutes.length > 1 ? 's' : ''} d'atelier à examiner`,
      pourquoi: toutes.join(' ; '), fermeture: 'Une facture de réalisation ou votre décision de ne pas la suivre.',
      gravite: 'confort', nature: 'recommandation_constructeur', effort: 2,
    });
  }
  // Rappels réglés par l'utilisateur : leur échéance datée rejoint les autres (agenda, notifications, carnet).
  for (const c of entretien.composants.filter((x) => (x.repere?.personnel || x.id === 'vidange') && x.prochaine?.date)) {
    echeances.push({ libelle: c.repere!.personnel ? `${c.libelle} (votre rappel)` : 'Vidange (conseil habituel)', date: c.prochaine!.date!, joursRestants: Math.round((Date.parse(c.prochaine!.date!) - Date.parse(aujourdhui)) / 86_400_000) });
  }
  // Pense-bêtes : notes de l'utilisateur, rappelées à leur échéance ; seul l'utilisateur les marque faits.
  // Un rendez-vous passé n'est pas une échéance « dépassée » : la note le dit déjà (« Rendez-vous du …, passé »).
  for (const p of vuePenseBetes(etat, vehiculeId, aujourdhui).filter((x) => x.etat !== 'fait' && x.etat !== 'passe')) {
    if (p.date) echeances.push({ libelle: `Note : ${p.texte}`, date: p.date, joursRestants: p.joursRestants! });
    if (p.etat === 'du') {
      const kmAtteint = p.kmRestants !== null && p.kmRestants <= 0;
      actions.push({
        id: `pense-bete-${p.id}`, titre: `Note : ${p.texte}`,
        pourquoi: kmAtteint ? `Vous l'aviez prévu à ${p.km!.toLocaleString('fr-FR')} km ; le dernier kilométrage connu l'atteint.` : `Vous l'aviez prévu pour le ${dateFr(p.date!)}.`,
        fermeture: 'Marquez-la faite dans vos notes, sur le cockpit (annulable).',
        // Sans urgence calculée : un pense-bête personnel ne passe jamais devant un constat du véhicule.
        gravite: 'confort', nature: 'observation_utilisateur', effort: 3,
      });
    }
  }
  for (const c of entretien.composants.filter((x) => x.statut === 'a_verifier' && x.repere && !x.recommandations.length && !x.defautsCt.some((d) => d.gravite !== 'mineure'))) {
    actions.push({
      id: `entretien-${c.id}`, titre: c.repere!.personnel ? `${c.libelle} : l'échéance de votre rappel est atteinte` : `${c.libelle} : vérifier l'échéance dans le carnet d'entretien`,
      pourquoi: c.repere!.personnel ? c.raison : `${c.raison} Le carnet du constructeur peut prévoir un intervalle différent.`,
      fermeture: "Une facture d’intervention plus récente, ou un kilométrage qui confirme que l’échéance n’est pas atteinte.",
      gravite: 'confort', nature: 'conseil_preventif', source: c.repere!.source, effort: 2,
    });
  }

  // Consommation : deux mesures de suite nettement au-dessus de l'habitude. Constat chiffré, jamais une cause.
  if (R.energie) {
    for (const u of analyserEnergie(etat, vehiculeId, aujourdhui, R.energie).unites.filter((x) => x.alerte)) {
      const f = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${u.unite}/100 km`;
      actions.push({
        id: `surconsommation-${u.unite}`, titre: 'Consommation plus élevée que d\'habitude',
        pourquoi: `Vos deux dernières mesures (${u.alerte!.mesures.map((m) => `${f(m.conso)} le ${dateFr(m.date)}`).join(', ')}) dépassent d'au moins ${u.alerte!.ecartPourcent} % votre consommation habituelle (${f(u.habituelle!)}, médiane de ${u.nbMesures} mesures). ${R.energie.explication}`,
        fermeture: 'Un plein complet suivant revenu près de votre consommation habituelle.',
        gravite: 'confort', nature: 'conseil_preventif', effort: 1,
      });
    }
  }

  // Symptômes déclarés : rappelés tels quels pour le prochain passage chez un professionnel, sans interprétation.
  const derniereFacture = assertionsDe(etat, vehiculeId, 'cout.facture').map((a) => a.dateEffet ?? '').sort().at(-1) ?? '';
  const reglees = new Set(vuePenseBetes(etat, vehiculeId, aujourdhui).filter((p) => p.origine === 'remarque' && p.fait).map((p) => p.id));
  // Une intervention déclarée depuis, sur le même sujet (« plaquettes avant usées », puis « plaquettes changées »), règle la remarque ;
  // une contre-visite passée depuis règle ce que le contrôle avait relevé.
  const faitsDepuis = (d: string) => assertionsDe(etat, vehiculeId, 'operation.realisee').filter((o) => (o.dateEffet ?? '') >= d).map((o) => (o.valeur.type === 'operation' ? o.valeur.libelle : '').toLowerCase());
  const cvDepuis = (d: string) => assertionsDe(etat, vehiculeId, 'ct.nature').some((c) => (c.dateEffet ?? '') >= d && c.valeur.type === 'texte' && /contre/.test(c.valeur.texte));
  const SUJETS: [RegExp, RegExp][] = [[/plaquette|frein/i, /plaquettes/], [/pneu/i, /pneus/], [/vidange|huile/i, /vidange/]];
  const regleeDepuis = (a: (typeof etat.assertions extends Map<string, infer V> ? V : never)) => {
    const t = texteValeur(a); const d = a.dateEffet ?? '';
    if (/contre[- ]?visite|\bct\b|contr[ôo]le technique/i.test(t) && cvDepuis(d)) return true;
    return SUJETS.some(([sujet, op]) => sujet.test(t) && faitsDepuis(d).some((l) => op.test(l) && !/contr[ôo]le/.test(l)));
  };
  const symptomes = assertionsDe(etat, vehiculeId, 'observation.symptome').filter((a) => (a.dateEffet ?? '') > derniereFacture && !reglees.has(a.id) && ressembleASymptome(texteValeur(a)) && !regleeDepuis(a));
  if (symptomes.length) {
    actions.push({
      id: 'symptomes', titre: `Signaler ${symptomes.length > 1 ? `${symptomes.length} observations` : 'votre observation'} à un professionnel`,
      pourquoi: `${symptomes.map((s) => { const t = texteValeur(s); const d = dateFr(s.dateEffet ?? ''); return t.includes(d) ? `« ${t} »` : `« ${t} » (${d})`; }).join(' ; ')}. L'application ne pose aucun diagnostic, seul un professionnel peut établir une cause.`,
      fermeture: 'Une facture ou un compte rendu postérieur à l’observation, ou la remarque marquée faite dans vos notes.', gravite: 'confort', nature: 'observation_utilisateur', effort: 2,
    });
  }

  if (couts.mentionsAcquittees > 0 && couts.paiementsConfirmesCentimes === 0) {
    actions.push({
      id: 'confirmer-paiements', titre: 'Confirmer le règlement des factures',
      pourquoi: `${couts.mentionsAcquittees} facture${couts.mentionsAcquittees > 1 ? 's portent' : ' porte'} la mention « acquittée » : c'est une déclaration du garage, le paiement reste inconnu sans preuve.`,
      fermeture: 'Un relevé ou une confirmation explicite de votre part.', gravite: 'donnees', nature: 'donnees', effort: 1,
    });
  }

  // Pneus : seuils appliqués à vos mesures, jamais à une usure supposée.
  if (R.pneus) {
    const pn = vuePneus(etat, vehiculeId, aujourdhui, R.pneus);
    const nom = (r: string) => r.replace('_', ' ').replace('arriere', 'arrière');
    // « Les 4 pneus », « Pneus avant » : on ne récite pas chaque roue quand elles sont toutes dans le même cas.
    const lesquels = (roues: { roue: string }[]) => {
      const r = new Set(roues.map((x) => x.roue));
      const tous = (...noms: string[]) => noms.every((n) => r.has(n)) && r.size === noms.length;
      if (tous('avant_gauche', 'avant_droit', 'arriere_gauche', 'arriere_droit')) return 'Les 4 pneus';
      if (tous('avant_gauche', 'avant_droit')) return 'Pneus avant';
      if (tous('arriere_gauche', 'arriere_droit')) return 'Pneus arrière';
      return `Pneu${roues.length > 1 ? 's' : ''} ${roues.map((x) => nom(x.roue)).join(', ')}`;
    };
    // Une même mesure, prise le même jour sur plusieurs roues, se dit une seule fois.
    const mesuresDites = (roues: { roue: string; profondeur?: { mm: number; date?: string | null } | null }[], avecDate: boolean) => {
      const mm = (x: (typeof roues)[number]) => `${x.profondeur!.mm.toLocaleString('fr-FR')} mm`;
      const memes = roues.every((x) => x.profondeur!.mm === roues[0]!.profondeur!.mm && x.profondeur!.date === roues[0]!.profondeur!.date);
      if (memes && roues.length > 1) return `${mm(roues[0]!)}${avecDate && roues[0]!.profondeur!.date ? ` (${dateFr(roues[0]!.profondeur!.date)})` : ''}`;
      return roues.map((x) => (avecDate ? `${mm(x)} (${nom(x.roue)}, ${dateFr(x.profondeur!.date ?? '')})` : mm(x))).join(avecDate ? ' ; ' : ', ');
    };
    // Deux-roues : l'arrêté du 24/10/1994 ne fixe aucun minimum chiffré ; une mesure basse est un conseil, pas une infraction.
    const deuxRoues = profil.famille === 'deux_roues';
    const sous = deuxRoues ? [] : pn.roues.filter((r) => r.statut === 'sous_minimum');
    const proches = pn.roues.filter((r) => r.statut === 'a_surveiller' || (deuxRoues && r.statut === 'sous_minimum'));
    if (deuxRoues && proches.length) {
      actions.push({
        id: 'pneus-surveiller', titre: `Pneu${proches.length > 1 ? 's' : ''} à faire vérifier`,
        pourquoi: `Votre mesure : ${proches.map((r) => `${r.profondeur!.mm.toLocaleString('fr-FR')} mm`).join(', ')}. ${R.pneus.deuxRoues ?? "Pour un deux-roues, fiez-vous au témoin d’usure du pneu."}`,
        fermeture: 'Une facture de remplacement ou une nouvelle mesure.', gravite: 'confort', nature: 'conseil_preventif', source: R.pneus.sourceMinimum, effort: 2,
      });
    } else if (sous.length) {
      actions.push({
        id: 'pneus-minimum', titre: `${lesquels(sous)} sous le minimum légal`,
        pourquoi: `Votre mesure : ${mesuresDites(sous, true)}. Le minimum est de ${R.pneus.minimumLegalMm.toLocaleString('fr-FR')} mm.`,
        fermeture: 'Une facture de remplacement ou une nouvelle mesure.', gravite: 'securite', nature: 'regle_officielle', source: R.pneus.sourceMinimum, effort: 3,
      });
    } else if (proches.length) {
      actions.push({
        id: 'pneus-surveiller', titre: `${lesquels(proches)} à faire vérifier`,
        pourquoi: `Votre mesure : ${mesuresDites(proches, false)}, sous le repère de ${R.pneus.conseilMm} mm (le minimum légal est de ${R.pneus.minimumLegalMm.toLocaleString('fr-FR')} mm).`,
        fermeture: 'Une facture de remplacement ou une nouvelle mesure.', gravite: 'confort', nature: 'conseil_preventif', source: R.pneus.sourceConseil, effort: 2,
      });
    }
  }

  // Freins : seuils appliqués aux seules mesures connues.
  if (R.freins) {
    for (const m of vueFreins(etat, vehiculeId, R.freins).mesures.filter((x) => x.statut !== 'ok')) {
      const securite = m.statut === 'sous_minimum';
      actions.push({
        id: `freins-${m.element}-${m.essieu}`,
        titre: `${libelleMesureFrein(m)} : ${securite ? 'sous le minimum du fabricant' : 'à faire vérifier par un professionnel'}`,
        pourquoi: `Votre mesure du ${dateFr(m.date ?? '')} : ${m.valeur.toLocaleString('fr-FR')} ${m.unite}. ${m.explication}`,
        fermeture: 'Une facture de remplacement ou une nouvelle mesure.', gravite: securite ? 'securite' : 'confort',
        nature: securite ? 'recommandation_constructeur' : 'conseil_preventif', source: R.freins.source, effort: securite ? 3 : 2,
      });
    }
  }

  // Démarches en cours : l'application rappelle les étapes, elle ne les effectue jamais.
  for (const d of demarches.filter((x) => x.ouverte && !x.close)) {
    const restantes = d.etapes.filter((e) => e.statut !== 'prouvee' && e.statut !== 'verifiee');
    const datees = restantes.filter((e) => e.echeance).sort((a, b) => a.echeance!.localeCompare(b.echeance!));
    for (const e of datees) echeances.push({ libelle: `${d.titre} : ${e.titre.toLowerCase()}`, date: e.echeance!, joursRestants: e.joursRestants! });
    const proche = datees[0];
    actions.push({
      id: `demarche-${d.id}`, titre: `${d.titre} : ${restantes.length} étape${restantes.length > 1 ? 's' : ''} à prouver`,
      pourquoi: `${restantes.map((e) => `${e.titre}${e.statut === 'declaree' ? ' (déclarée, sans preuve)' : ''}`).join(' ; ')}.`,
      fermeture: 'Un document pour chaque étape.', gravite: proche ? 'legal' : 'donnees', nature: 'regle_officielle', source: d.source,
      ...(proche ? { echeance: proche.echeance!, joursRestants: proche.joursRestants! } : {}), effort: 2,
    });
  }

  // L'essentiel : la réponse courte aux quatre questions d'entretien, à partir de ce qui vient d'être calculé.
  const echeanceCt = echeances.find((e) => /^(Validité du contrôle technique|Contre-visite|Prochain contrôle technique|Premier contrôle technique|Vérifier si la contre-visite)/.test(e.libelle)) ?? null;
  // Moto ou scooter : un pneu arrière dure souvent 10 000 km ; le contrôle se rapproche (5 000 km ou 12 mois), au lieu du repère d'une voiture.
  const reglesEssentiel = R.essentiel && profil.famille === 'deux_roues' ? { ...R.essentiel, pneus: { ...R.essentiel.pneus, controleKm: 5000, controleMois: 12 } } : R.essentiel;
  const essentiel = reglesEssentiel ? vueEssentiel(etat, vehiculeId, aujourdhui, reglesEssentiel, {
    entretien, km,
    pneus: R.pneus ? vuePneus(etat, vehiculeId, aujourdhui, R.pneus) : null,
    freins: R.freins ? vueFreins(etat, vehiculeId, R.freins) : null,
    ct: { echeance: echeanceCt, dispense: !!regime.dispense, manquant: manques.includes('Dernier procès-verbal de contrôle technique'), dernier: ct?.dateControlePeriodique ?? null, declare: !!validiteDeclaree, lu: !!validiteDeclaree && validiteLue, premierDu: premierCtDu },
    deuxRoues: profil.famille === 'deux_roues',
    premiereImmatriculation: datePremiere,
  }) : null;
  if (essentiel) {
    // Le genre lu sur une carte grise ne se discute pas ici ; celui d'une voiture décrite à la main se rectifie d'un toucher.
    const lus = ['vehicule.genre', 'vehicule.categorie'].some((p) => { const a = id[p]?.assertion; return !!a && a.methode !== 'humain'; });
    essentiel.voiture = { miseEnCirculation: datePremiere ?? null, utilitaire: profil.famille === 'utilitaire', utilitaireModifiable: !lus && profil.famille !== 'deux_roues', deuxRoues: profil.famille === 'deux_roues', genreModifiable: !lus, energie: id['vehicule.energie'] ? String(id['vehicule.energie'].valeur).toUpperCase() : null, ...(id['vehicule.vin'] ? { vin: String(id['vehicule.vin'].valeur) } : {}) };
  }

  // Ce que « L'essentiel » affiche avec une date part aussi dans le calendrier : le contrôle conseillé des plaquettes et des pneus.
  // Gros rouleur : quand les kilomètres arriveront avant la date, le rappel part à la date estimée d'après son rythme, pas six mois trop tard.
  const dansJours = (n: number) => new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const vidange = essentiel?.lignes.find((l) => l.cle === 'vidange');
  // Dernière vidange inconnue, prochaine écrite (étiquette, ordinateur de bord) : elle part au calendrier à la date estimée d'après le rythme.
  if (vidange && !echeances.some((e) => /^Vidange/.test(e.libelle)) && /^(?:Indiqué par l’ordinateur de bord|Indiqué par vous|Annoncé par l’atelier)/.test(vidange.detail ?? '') && typeof vidange.joursEstimes === 'number') {
    echeances.push({ libelle: 'Vidange', date: dansJours(Math.max(0, vidange.joursEstimes)), joursRestants: Math.max(0, vidange.joursEstimes), estimee: true });
  }
  const echeanceVidange = echeances.find((e) => /^Vidange/.test(e.libelle));
  // Le kilométrage visé part avec l'échéance : un rappel « vidange » sans les kilomètres ne sert pas au gros rouleur.
  const kmVise = (quand: string | undefined) => { const k = /(?:vers|^à) ([\d\s\u202f\u00a0]+) km/i.exec(quand ?? '')?.[1]; return k ? Number(k.replace(/\D/g, '')) : undefined; };
  if (vidange && echeanceVidange && kmVise(vidange.quand)) echeanceVidange.km = kmVise(vidange.quand);
  // Seulement quand ce sont bien les kilomètres qui arrivent d'abord (« vers 173 500 km ») : chez un petit rouleur, l'écart vient du mois arrondi, pas du rythme.
  const parKm = !!vidange && !!echeanceVidange && /km/.test(vidange.restant ?? '') && typeof vidange.joursEstimes === 'number' && vidange.joursEstimes > 0 && vidange.joursEstimes < echeanceVidange.joursRestants - 14;
  if (parKm) {
    Object.assign(echeanceVidange!, { date: dansJours(vidange!.joursEstimes!), joursRestants: vidange!.joursEstimes!, estimee: true });
  }
  // Réponse « il y a environ un an » : l'échéance qui en découle n'a pas de jour sûr, elle se dit « vers ».
  // Les kilomètres arrivent avant (gros rouleur), comptés depuis un compteur donné : la date vient du rythme, au jour près ; la ramener au 1er du mois avancerait le rappel de deux semaines.
  if (vidange?.approx && echeanceVidange && !(parKm && !/Compteur de ce jour-là estimé/.test(vidange.detail ?? ''))) {
    // Au premier du mois dit, sans jour : « en novembre 2026 ». Le mois en cours ne part plus au calendrier (la ligne dit « ce mois-ci »).
    const premier = `${echeanceVidange.date.slice(0, 8)}01`;
    Object.assign(echeanceVidange, { date: premier, joursRestants: premier.slice(0, 7) === aujourdhui.slice(0, 7) ? 0 : jours(aujourdhui, premier), estimee: true, auMois: true });
  }
  // Vidange dépassée au compteur alors que sa date est encore loin : plus aucun rappel futur, le retard est daté d'après le rythme.
  // Même dite au mois (« en février »), une vidange dépassée au compteur est en retard : jamais « à faire ce mois-ci ».
  if (vidange?.statut === 'depasse' && echeanceVidange && echeanceVidange.joursRestants >= 0) {
    delete echeanceVidange.auMois;
    const retardKm = Number((/en retard d(?:e|’environ) ([\d\s\u202f\u00a0]+) km/.exec(vidange.restant ?? '')?.[1] ?? '').replace(/\D/g, ''));
    const retard = Math.max(1, Math.round(retardKm && km.rythmeJournalier ? retardKm / km.rythmeJournalier : 1));
    Object.assign(echeanceVidange, { date: dansJours(-retard), joursRestants: -retard, estimee: true });
  }
  // En retard au compteur : le retard se dit en kilomètres à l'agenda et au garage, comme sur l'écran principal (« en retard de 2 400 km », pas « 11 j »).
  const retardKmVidange = vidange?.statut === 'depasse' ? Number((/en retard d(?:e|’environ) ([\d\s\u202f\u00a0]+) km/.exec(vidange.restant ?? '')?.[1] ?? '').replace(/\D/g, '')) : 0;
  const environ = /d’environ/.test(vidange?.restant ?? '');
  if (retardKmVidange && echeanceVidange) Object.assign(echeanceVidange, { retardKm: retardKmVidange, ...(environ ? { retardKmEnviron: true } : {}) });
  for (const l of essentiel?.lignes ?? []) {
    // Usure mesurée « à changer » : un rappel au calendrier aussi, un mois après la mesure (ou tout de suite sous le minimum).
    if (l.dateChangement && (l.cle === 'plaquettes' || l.cle === 'pneus')) {
      echeances.push({ libelle: `${l.cle === 'pneus' ? 'Changer les pneus' : 'Changer les plaquettes de frein'}${l.aChangerDit ? ` (${l.aChangerDit})` : ''}`, date: l.dateChangement, joursRestants: jours(aujourdhui, l.dateChangement), ...(l.statut !== 'depasse' ? { estimee: true } : {}) });
      // (Délai estimé d'après le roulage, pas une limite : « vers le 19 février », jamais « avant le ».)
    }
    if (l.dateControle && (l.cle === 'plaquettes' || l.cle === 'pneus')) {
      // Même logique que la vidange : si les kilomètres arrivent bien avant la date, le rappel part à la date estimée.
      const j = jours(aujourdhui, l.dateControle);
      // Le même seuil que la ligne de l'écran (qui ne redit plus la date quand les kilomètres arrivent plus de deux semaines avant).
      const tot = typeof l.joursEstimes === 'number' && l.joursEstimes > 0 && l.joursEstimes < j - 14;
      // Repère déjà passé (« repère dépassé de 1 300 km ») : c'est maintenant, pas à la date lointaine — l'écran, l'agenda et le calendrier disent pareil.
      const atteint = l.quand === 'À faire contrôler';
      echeances.push({ libelle: l.cle === 'pneus' ? 'Faire contrôler les pneus' : 'Faire contrôler les plaquettes de frein', date: atteint ? aujourdhui : tot ? dansJours(l.joursEstimes!) : l.dateControle, joursRestants: atteint ? 0 : tot ? l.joursEstimes! : l.approx && l.dateControle.slice(0, 7) === aujourdhui.slice(0, 7) ? Math.max(0, j) : j, ...(kmVise(l.quand) ? { km: kmVise(l.quand) } : {}), ...(tot || l.approx ? { estimee: true } : {}), ...(l.approx && !tot ? { auMois: true } : {}) });
    }
  }

  // Le kilométrage n'est redemandé que s'il change une réponse : une échéance en kilomètres approche, ou le relevé est vraiment ancien.
  if (essentiel && km.dernier) {
    const i = actions.findIndex((a) => a.id === 'kilometrage');
    const enKm = essentiel.lignes.some((l) => l.cle !== 'ct' && (l.statut === 'bientot' || l.statut === 'depasse') && /km/.test(`${l.quand} ${l.restant ?? ''}`));
    if (i >= 0 && !enKm && km.dernier.ageJours <= (R.fraicheur_kilometrage.relanceJours ?? 90)) actions.splice(i, 1);
  }

  const notees = actions.map(noter).map((a) => (retardKmVidange && a.id === 'entretien-vidange' ? { ...a, retardKm: retardKmVidange, ...(environ ? { retardKmEnviron: true } : {}) } : a)).sort((a, b) => b.score - a.score);
  const evts = chronologie(etat, vehiculeId);
  // Une note ou une réponse annulée ne laisse pas de ligne « annulé » ici : elle reste dans l'historique, qui sait la rétablir.
  const recents = [...etat.ordreLots].reverse().map((l) => etat.lots.get(l)!).filter((l) => l.vehiculeId === vehiculeId && !(l.etat === 'annule' && etat.documents.get(l.documentId)?.type === 'texte_libre')).slice(0, 5);
  return {
    vehiculeId,
    confirme: v.confirme,
    resume: [id['vehicule.marque']?.valeur, id['vehicule.modele']?.valeur, id['vehicule.plaque']?.valeur].filter(Boolean).join(' ') || 'Véhicule sans identité connue',
    prioritaire: notees[0] ?? null,
    suivantes: notees.slice(1, 3),
    autres: notees.slice(3),
    echeances: echeances.sort((a, b) => a.date.localeCompare(b.date)),
    kilometrage: km,
    couts,
    dernieres: recents.map((l) => {
      const e = evts.find((x) => x.lotId === l.id);
      // Un document annulé garde son nom (« Carte grise annulée »), jamais un « Document · date inconnue » anonyme.
      // Une note écrite à la main n'est pas un document : on ne dit ni « document » ni « gardé » à son sujet.
      const saisie = etat.documents.get(l.documentId)?.type === 'texte_libre';
      if (l.etat === 'annule') {
        const type = etat.documents.get(l.documentId)?.type ?? 'inconnu';
        return saisie
          ? { titre: 'Note retirée', date: null, explication: 'Cette note n’est plus prise en compte.', lotId: l.id, etat: l.etat, saisie }
          : { titre: `${TITRES[type] ?? 'Document'} · retiré`, date: null, explication: 'Ce que ce document avait apporté n’est plus pris en compte. Le document lui-même n’est pas effacé.', lotId: l.id, etat: l.etat, saisie };
      }
      // Une réponse donnée ici porte le nom de son sujet (« Vidange », pas « Entretien fait »), et aucun jour si elle a été donnée à peu près.
      const sujet = /^Déclaré par vous : (Vidange|Contrôle technique|Premier contrôle technique|Plaquettes de frein|Pneus|Mise en circulation|Énergie|Véhicule utilitaire|Voiture particulière)/.exec(l.explication)?.[1];
      return { titre: sujet ?? e?.titre ?? 'Document', date: estProvisoire(etat, l.id) ? null : e?.date ?? null, explication: l.explication, lotId: l.id, etat: l.etat, saisie, ...(etat.documents.get(l.documentId)?.type !== 'texte_libre' ? { document: true } : {}) };
    }),
    manques,
    alertes,
    essentiel,
  };
}
