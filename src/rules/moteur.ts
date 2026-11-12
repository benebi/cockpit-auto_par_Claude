import { vuePenseBetes } from '../core/pensebetes.js';
import { assertionsDe, identite, texteValeur, type Etat } from '../core/etat.js';
import { composantsDe, vueEntretien, type RepereEntretien } from '../core/composants.js';
import type { DemarcheVue } from '../core/demarches.js';
import { vuePneus, type ReglesPneus } from '../core/pneus.js';
import { libelleMesureFrein, vueFreins, type ReglesFreins } from '../core/freins.js';
import { chronologie, vueCouts, vueDernierCt, vueKilometrage, type VueCouts, type VueKilometrage } from '../core/vues.js';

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
  /** 1 = une photo ou un clic, 3 = un rendez-vous. */
  effort: 1 | 2 | 3;
  score: number;
}

import type { ReglesCritair } from '../core/critair.js';
import { vueAssurance, type ReglesAssurance } from '../core/assurance.js';
import { vueContraventions, type ReglesContravention } from '../core/contraventions.js';
import { vueStationnement, type ReglesStationnement } from '../core/stationnement.js';
import { usageDe } from '../core/achat.js';
import PACK_FR from '../../packs/fr/pack.json' with { type: 'json' };
import { analyserEnergie, type ReglesEnergie } from '../core/energie.js';


export interface Pack {
  id: string;
  version: string;
  pays: string;
  regles: {
    ct_periodique: { premierCtAns: number; periodiciteAns: number; rappelJoursAvant: number; source: string };
    contre_visite: { delaiMois: number; source: string };
    defaillance_critique: { explication: string; source: string };
    fraicheur_kilometrage: { joursMax: number };
    entretien_reperes?: { source: string; composants: Record<string, RepereEntretien> };
    dossier?: { trouMaxMois: number };
    pneus?: ReglesPneus;
    freins?: ReglesFreins;
    critair?: ReglesCritair;
    assurance?: ReglesAssurance;
    contravention?: ReglesContravention;
    stationnement?: ReglesStationnement;
    energie?: ReglesEnergie;
  };
}

/** Pack de règles du pays (seul « fr » existe), embarqué dans le code : aucun fichier lu à l'exécution. */
export function chargerPack(_id = 'fr'): Pack {
  return structuredClone(PACK_FR) as unknown as Pack;
}

const ajouterMois = (date: string, mois: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + mois);
  return d.toISOString().slice(0, 10);
};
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
  return { ...a, score: POIDS[a.gravite] + urgence - 5 * a.effort };
}

export interface VueCockpit {
  vehiculeId: string;
  confirme: boolean;
  resume: string;
  prioritaire: Action | null;
  suivantes: Action[];
  autres: Action[];
  echeances: { libelle: string; date: string; joursRestants: number }[];
  kilometrage: VueKilometrage;
  couts: VueCouts;
  dernieres: { titre: string; date: string | null; explication: string; lotId: string; etat: string }[];
  manques: string[];
  alertes: string[];
}

export function calculerCockpit(etat: Etat, vehiculeId: string, aujourdhui: string, pack: Pack = chargerPack(), demarches: DemarcheVue[] = []): VueCockpit {
  const v = etat.vehicules.get(vehiculeId);
  if (!v) throw new Error(`Véhicule inconnu : ${vehiculeId}`);
  const id = identite(etat, vehiculeId, !v.confirme);
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  const couts = vueCouts(etat, vehiculeId);
  const ct = vueDernierCt(etat, vehiculeId);
  const actions: Omit<Action, 'score'>[] = [];
  const echeances: VueCockpit['echeances'] = [];
  const manques: string[] = [];
  const alertes: string[] = [];
  const R = pack.regles;

  if (!v.confirme) {
    actions.push({
      id: 'confirmer-vehicule', titre: "Confirmer l'identité du véhicule",
      pourquoi: `Proposé à partir du premier document : ${[id['vehicule.marque']?.valeur, id['vehicule.modele']?.valeur, id['vehicule.plaque']?.valeur].filter(Boolean).join(' ') || 'identité incomplète'}. Une seule confirmation suffit ; les documents suivants seront rattachés automatiquement.`,
      fermeture: 'Votre confirmation.', gravite: 'donnees', nature: 'donnees', effort: 1, joursRestants: 0,
    });
  }

  const attente = [...etat.assertions.values()].filter((a) => a.vehiculeId === vehiculeId && a.statut === 'proposee' && etat.lots.get(a.lotId)?.etat === 'applique');
  if (attente.length) {
    actions.push({
      id: 'verifier-propositions', titre: `Vérifier ${attente.length} information${attente.length > 1 ? 's' : ''} proposée${attente.length > 1 ? 's' : ''}`,
      pourquoi: "Ces valeurs n'ont pas atteint le seuil de confiance ou exigent une preuve contrôlée : elles ne sont pas prises en compte tant que vous ne les avez pas confirmées.",
      fermeture: 'Confirmation ou correction de chaque valeur.', gravite: 'donnees', nature: 'donnees', effort: 1,
    });
  }

  // Contrôle technique.
  const premiereImmat = id['vehicule.date_premiere_immatriculation']?.assertion;
  const datePremiere = premiereImmat?.valeur.type === 'date' ? premiereImmat.valeur.date : null;
  if (ct) {
    const ouverts = ct.defauts.filter((d) => !d.clos && d.gravite !== 'mineure');
    if (ct.resultat === 'defavorable_critique') {
      alertes.push(`Défaillance critique au contrôle du ${dateFr(ct.date)}. ${R.defaillance_critique.explication}`);
    }
    if (ct.resultat === 'defavorable_critique' || ct.resultat === 'defavorable_majeure') {
      const limite = ct.dateLimiteContreVisite ?? ajouterMois(ct.date, R.contre_visite.delaiMois);
      const restants = jours(aujourdhui, limite);
      echeances.push({ libelle: 'Contre-visite', date: limite, joursRestants: restants });
      actions.push({
        id: 'contre-visite',
        titre: restants < 0 ? `Contre-visite non prouvée : échéance du ${dateFr(limite)} dépassée` : `Passer la contre-visite avant le ${dateFr(limite)}`,
        pourquoi: `Contrôle du ${dateFr(ct.date)} défavorable. Défaillances à faire réparer : ${ouverts.map((d) => `${d.libelle} (${d.gravite})`).join(' ; ') || 'voir le procès-verbal'}.${ct.dateLimiteContreVisite ? '' : ` Date calculée : contrôle + ${R.contre_visite.delaiMois} mois.`}`,
        fermeture: 'Un procès-verbal de contre-visite favorable.', gravite: ct.resultat === 'defavorable_critique' ? 'securite' : 'legal',
        nature: 'regle_officielle', source: R.contre_visite.source, echeance: limite, joursRestants: restants, effort: 3,
      });
    }
    const prochain = ajouterMois(ct.dateControlePeriodique, 12 * R.ct_periodique.periodiciteAns);
    const restants = jours(aujourdhui, prochain);
    echeances.push({ libelle: 'Prochain contrôle technique', date: prochain, joursRestants: restants });
    if (restants <= R.ct_periodique.rappelJoursAvant) {
      actions.push({
        id: 'ct-periodique', titre: `Faire le contrôle technique avant le ${dateFr(prochain)}`,
        pourquoi: `Dernier contrôle périodique connu le ${dateFr(ct.dateControlePeriodique)} ; périodicité de ${R.ct_periodique.periodiciteAns} ans.`,
        fermeture: 'Un procès-verbal de contrôle technique plus récent.', gravite: 'legal', nature: 'regle_officielle',
        source: R.ct_periodique.source, echeance: prochain, joursRestants: restants, effort: 3,
      });
    }
  } else if (datePremiere) {
    const premier = ajouterMois(datePremiere, 12 * R.ct_periodique.premierCtAns);
    const restants = jours(aujourdhui, premier);
    if (restants < 0) {
      manques.push('Dernier procès-verbal de contrôle technique');
      actions.push({
        id: 'ajouter-pv-ct', titre: 'Ajouter le dernier procès-verbal de contrôle technique',
        pourquoi: `Le véhicule a plus de ${R.ct_periodique.premierCtAns} ans (1re immatriculation le ${dateFr(datePremiere)}) et aucun contrôle n'est connu : impossible de calculer l'échéance.`,
        fermeture: 'Un procès-verbal de contrôle technique.', gravite: 'legal', nature: 'donnees', source: R.ct_periodique.source, effort: 1,
      });
    } else {
      echeances.push({ libelle: 'Premier contrôle technique', date: premier, joursRestants: restants });
      if (restants <= R.ct_periodique.rappelJoursAvant) {
        actions.push({
          id: 'ct-premier', titre: `Faire le premier contrôle technique avant le ${dateFr(premier)}`,
          pourquoi: `1re immatriculation le ${dateFr(datePremiere)}.`, fermeture: 'Un procès-verbal de contrôle technique.',
          gravite: 'legal', nature: 'regle_officielle', source: R.ct_periodique.source, echeance: premier, joursRestants: restants, effort: 3,
        });
      }
    }
  }

  // Assurance : seulement pour un véhicule possédé et confirmé.
  if (R.assurance && v.confirme && usageDe(etat, vehiculeId) === 'possede') {
    const a = vueAssurance(etat, vehiculeId, aujourdhui, R.assurance);
    const qui = a?.assureur ? ` (${a.assureur})` : '';
    if (!a) {
      manques.push("Attestation d'assurance");
      actions.push({
        id: 'ajouter-attestation', titre: "Ajouter l'attestation d'assurance",
        pourquoi: "Aucune attestation n'est connue : l'échéance du contrat ne peut pas être suivie.",
        fermeture: "Une attestation d'assurance lisible.", gravite: 'donnees', nature: 'donnees', source: R.assurance.source, effort: 1,
      });
    } else {
      echeances.push({ libelle: "Fin de l'attestation d'assurance", date: a.fin, joursRestants: a.joursRestants });
      if (a.statut === 'expiree') {
        actions.push({
          id: 'assurance-expiree', titre: "Ajouter l'attestation d'assurance en cours",
          pourquoi: `La dernière attestation connue${qui} n'est plus valable depuis le ${dateFr(a.fin)}. Si le contrat a été reconduit, ajoutez la nouvelle attestation. Un véhicule qui circule doit être assuré.`,
          fermeture: "Une attestation dont la période couvre aujourd'hui.", gravite: 'legal', nature: 'regle_officielle', source: R.assurance.source,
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
  if (R.contravention) {
    const RC = R.contravention;
    const eur = (c: number | null) => (c === null ? null : `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`);
    for (const c of vueContraventions(etat, vehiculeId, aujourdhui, RC)) {
      if (c.etape === 'traitee') continue;
      const quoi = c.infraction ? ` (${c.infraction})` : '';
      const quand = c.dateInfraction ? ` du ${dateFr(c.dateInfraction)}` : '';
      const fin = 'Pour payer : ' + RC.paiement + ' ; pour contester ou désigner le conducteur : ' + RC.contestation + ". L'application ne paie rien et n'envoie rien.";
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
      const montantDu = c.etape === 'minoree' ? eur(c.minoreeCentimes) : c.etape === 'forfaitaire' ? eur(c.forfaitaireCentimes) : eur(c.majoreeCentimes);
      const details = [
        l.minoree && c.etape === 'minoree' ? `${eur(c.minoreeCentimes)} jusqu'au ${dateFr(l.minoree)} (${dateFr(l.minoreeTelepaiement!)} en paiement en ligne)` : null,
        c.etape !== 'majoree_possible' ? `${eur(c.forfaitaireCentimes) ?? "l'amende forfaitaire"} jusqu'au ${dateFr(l.forfaitaire)} (${dateFr(l.forfaitaireTelepaiement)} en paiement en ligne)` : null,
        c.majoreeCentimes ? `au-delà, ${eur(c.majoreeCentimes)} (amende majorée)` : "au-delà, l'amende peut être majorée",
      ].filter(Boolean).join(', puis ');
      actions.push({
        id: `contravention-${c.id}`,
        titre: c.etape === 'majoree_possible' ? `Avis de contravention${quand} : délai de paiement dépassé` : `Payer ou contester l'avis de contravention${montantDu ? ` (${montantDu})` : ''}`,
        pourquoi: `Avis envoyé le ${dateFr(c.dateEnvoi!)}${quoi}${c.points ? `, ${c.points} point${c.points > 1 ? 's' : ''} en jeu` : ''}. D'après les délais officiels : ${details}. Contestation ou désignation du conducteur avant le ${dateFr(l.contestation)}. ${fin}`,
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
      pourquoi: 'Sans date de 1re immatriculation, les échéances de contrôle technique ne peuvent pas être calculées.',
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
  for (const c of entretien.composants.filter((x) => x.repere?.personnel && x.prochaine?.date)) {
    echeances.push({ libelle: `${c.libelle} (votre rappel)`, date: c.prochaine!.date!, joursRestants: Math.round((Date.parse(c.prochaine!.date!) - Date.parse(aujourdhui)) / 86_400_000) });
  }
  // Pense-bêtes : notes de l'utilisateur, rappelées à leur échéance ; seul l'utilisateur les marque faits.
  for (const p of vuePenseBetes(etat, vehiculeId, aujourdhui).filter((x) => x.etat !== 'fait')) {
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
      fermeture: "Une facture d'intervention plus récente, ou un kilométrage qui confirme que l'échéance n'est pas atteinte.",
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
  const symptomes = assertionsDe(etat, vehiculeId, 'observation.symptome').filter((a) => (a.dateEffet ?? '') > derniereFacture && !reglees.has(a.id));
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
    const sous = pn.roues.filter((r) => r.statut === 'sous_minimum');
    const proches = pn.roues.filter((r) => r.statut === 'a_surveiller');
    if (sous.length) {
      actions.push({
        id: 'pneus-minimum', titre: `Pneu${sous.length > 1 ? 's' : ''} ${sous.map((r) => nom(r.roue)).join(', ')} sous le minimum légal`,
        pourquoi: `Votre mesure : ${sous.map((r) => `${r.profondeur!.mm.toLocaleString('fr-FR')} mm (${nom(r.roue)}, ${dateFr(r.profondeur!.date ?? '')})`).join(' ; ')}. Le minimum est de ${R.pneus.minimumLegalMm.toLocaleString('fr-FR')} mm.`,
        fermeture: 'Une facture de remplacement ou une nouvelle mesure.', gravite: 'securite', nature: 'regle_officielle', source: R.pneus.sourceMinimum, effort: 3,
      });
    } else if (proches.length) {
      actions.push({
        id: 'pneus-surveiller', titre: `Pneu${proches.length > 1 ? 's' : ''} ${proches.map((r) => nom(r.roue)).join(', ')} à faire vérifier`,
        pourquoi: `Votre mesure : ${proches.map((r) => `${r.profondeur!.mm.toLocaleString('fr-FR')} mm`).join(', ')}, sous le repère de ${R.pneus.conseilMm} mm (le minimum légal est de ${R.pneus.minimumLegalMm.toLocaleString('fr-FR')} mm).`,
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

  const notees = actions.map(noter).sort((a, b) => b.score - a.score);
  const evts = chronologie(etat, vehiculeId);
  const recents = [...etat.ordreLots].reverse().map((l) => etat.lots.get(l)!).filter((l) => l.vehiculeId === vehiculeId).slice(0, 5);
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
      return { titre: e?.titre ?? 'Document', date: e?.date ?? null, explication: l.explication, lotId: l.id, etat: l.etat };
    }),
    manques,
    alertes,
  };
}
