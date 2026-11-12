import DEMARCHES_FR from '../../packs/fr/demarches.json' with { type: 'json' };
import { controlerDossier } from './coherence.js';
import { assertionsDe, identite, type Etat } from './etat.js';
import { ajouterMois, ctExigeALaVente, profilCt, regimeCt, reglesCtParDefaut } from './reglesCt.js';
import { vueDernierCt } from './vues.js';

/**
 * Démarches guidées (vente, achat, changement d'adresse, sinistre, destruction).
 * Une étape n'est « prouvée » qu'avec un document du coffre ; une déclaration de l'utilisateur
 * reste affichée comme « déclarée, non prouvée ». L'application n'effectue aucune démarche elle-même.
 */

export interface DefinitionEtape {
  id: string;
  titre: string;
  detail: string;
  preuve: string;
  delaiJours?: number;
  /** Le délai se compte en jours ouvrés : samedis et dimanches exclus. Les jours fériés ne sont pas déduits, l'échéance affichée est donc prudente. */
  joursOuvres?: boolean;
  /** Le délai court à partir de cette étape (ex. la signature de la cession) ; sinon à partir de l'ouverture. */
  depuisEtape?: string;
  verification?: 'ct_moins_6_mois' | 'dossier_sans_attention';
  /** Précision affichée quand la plaque connue est à l'ancien format FNI (123 AB 01). */
  siPlaqueFni?: string;
}

export interface DefinitionDemarche {
  id: string;
  titre: string;
  resume: string;
  source: string;
  lien: string;
  aVerifier?: boolean;
  /** Date de la dernière relecture des références contre la source officielle. */
  verifieLe?: string;
  etapes: DefinitionEtape[];
}

/** Démarches du pays (seul « fr » existe), embarquées dans le code. */
export function chargerDemarches(_pays = 'fr'): DefinitionDemarche[] {
  return (structuredClone(DEMARCHES_FR) as unknown as { demarches: DefinitionDemarche[] }).demarches;
}

export type StatutEtape = 'a_faire' | 'declaree' | 'prouvee' | 'verifiee';

export interface EtapeVue extends DefinitionEtape {
  statut: StatutEtape;
  /** Explication du statut, notamment pour une vérification automatique. */
  explication: string;
  preuveDocument: { id: string; nom: string } | null;
  /** Lots à annuler pour revenir en arrière sur cette étape. */
  lots: string[];
  echeance: string | null;
  joursRestants: number | null;
}

export interface DemarcheVue {
  id: string;
  titre: string;
  resume: string;
  source: string;
  lien: string;
  verifieLe: string | null;
  ouverte: { date: string; lotId: string } | null;
  etapes: EtapeVue[];
  /** Toutes les étapes sont prouvées ou vérifiées : la démarche est close, preuves à l'appui. */
  close: boolean;
  avancement: { prouvees: number; declarees: number; total: number };
}

const jours = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);
const ajouterJours = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Ajoute n jours ouvrés (lundi à vendredi) ; les jours fériés ne sont pas déduits, ce qui avance l'échéance plutôt que la retarder. */
export const ajouterJoursOuvres = (date: string, n: number) => {
  let t = Date.parse(`${date}T00:00:00Z`);
  for (let restants = n; restants > 0;) {
    t += 86_400_000;
    const j = new Date(t).getUTCDay();
    if (j !== 0 && j !== 6) restants--;
  }
  return new Date(t).toISOString().slice(0, 10);
};
const dateFr = (iso: string) => iso.split('-').reverse().join('/');

function verifier(etat: Etat, vehiculeId: string, aujourdhui: string, v: DefinitionEtape['verification']): { ok: boolean; explication: string; documentId?: string } | null {
  if (v === 'ct_moins_6_mois') {
    // Pas de CT exigé pour une voiture de moins de 4 ans, ni pour un deux-roues de moins de 5 ans.
    const reglesCt = reglesCtParDefaut();
    const profil = profilCt(identite(etat, vehiculeId));
    if (!ctExigeALaVente(profil, reglesCt, aujourdhui)) {
      const ans = profil.famille === 'deux_roues' ? reglesCt.deux_roues?.premierCtAns ?? reglesCt.premierCtAns : reglesCt.premierCtAns;
      const dispense = regimeCt(profil, reglesCt).dispense;
      return { ok: true, explication: dispense ? `Non requis : ${dispense.charAt(0).toLowerCase()}${dispense.slice(1)}` : `Non requis : véhicule de moins de ${ans} ans (1re immatriculation le ${dateFr(profil.datePremiere!)}).` };
    }
    const ct = vueDernierCt(etat, vehiculeId);
    if (!ct) return { ok: false, explication: 'Aucun procès-verbal de contrôle technique dans le dossier.' };
    const age = jours(ct.date, aujourdhui);
    const lot = assertionsDe(etat, vehiculeId, 'ct.date').find((a) => a.dateEffet === ct.date)?.lotId;
    const documentId = lot ? etat.lots.get(lot)?.documentId : undefined;
    // Défaillance majeure de moins de 2 mois : la vente reste possible, la contre-visite est faite par l'acheteur.
    // Défaillance critique : à réparer avant de vendre à un particulier.
    if (ct.resultat === 'defavorable_majeure' || ct.resultat === 'defavorable_critique') {
      const limite = ct.dateLimiteContreVisite ?? ajouterMois(ct.dateControlePeriodique, 2);
      if (ct.resultat === 'defavorable_critique') return { ok: false, explication: `Défaillance critique au contrôle du ${dateFr(ct.date)} : à réparer, avec une contre-visite favorable, avant de vendre à un particulier.`, documentId };
      const ok = aujourdhui <= limite;
      return {
        ok,
        explication: ok
          ? `Contrôle du ${dateFr(ct.dateControlePeriodique)} avec défaillance majeure : la vente reste possible jusqu'au ${dateFr(limite)}, la contre-visite peut être faite par l'acheteur.`
          : `Contrôle du ${dateFr(ct.dateControlePeriodique)} défavorable et délai de contre-visite dépassé le ${dateFr(limite)} : un nouveau contrôle complet est nécessaire.`,
        documentId,
      };
    }
    if (ct.estContreVisite) {
      const ok = age <= 61 && jours(ct.dateControlePeriodique, aujourdhui) <= 183;
      return { ok, explication: ok ? `Contre-visite du ${dateFr(ct.date)} dans les délais.` : `Dernière contre-visite le ${dateFr(ct.date)}, contrôle d'origine le ${dateFr(ct.dateControlePeriodique)} : un nouveau contrôle est nécessaire.`, documentId };
    }
    const favorable = (ct.resultat ?? '').startsWith('favorable');
    const ok = age <= 183 && favorable;
    return {
      ok,
      explication: ok ? `Contrôle favorable du ${dateFr(ct.date)}, de moins de 6 mois.` : !favorable ? `Dernier contrôle du ${dateFr(ct.date)} défavorable : une contre-visite est nécessaire.` : `Dernier contrôle le ${dateFr(ct.date)}, il y a ${Math.round(age / 30.4)} mois : un nouveau contrôle est nécessaire.`,
      documentId,
    };
  }
  if (v === 'dossier_sans_attention') {
    const c = controlerDossier(etat, vehiculeId, aujourdhui);
    const points = c.points.filter((p) => p.niveau === 'attention');
    return { ok: points.length === 0, explication: points.length ? `À éclaircir : ${points.map((p) => p.titre.toLowerCase()).join(' ; ')}.` : 'Le contrôle du dossier ne relève aucun point à éclaircir (il ne renseigne pas sur l’état mécanique).' };
  }
  return null;
}

export function vueDemarches(etat: Etat, vehiculeId: string, aujourdhui: string, definitions: DefinitionDemarche[]): DemarcheVue[] {
  const texte = (p: string) =>
    assertionsDe(etat, vehiculeId, p)
      .filter((a) => a.valeur.type === 'texte' && etat.lots.get(a.lotId)?.etat === 'applique')
      .map((a) => ({ cle: a.valeur.type === 'texte' ? a.valeur.texte : '', a }));
  const ouvertures = texte('demarche.ouverte');
  const declarees = texte('demarche.etape_declaree');
  const prouvees = texte('demarche.etape_prouvee');
  const plaque = identite(etat, vehiculeId)['vehicule.plaque']?.valeur;
  const plaqueFni = typeof plaque === 'string' && /^\d{1,4} [A-Z]{1,3} (?:\d{2}|2A|2B|97\d)$/.test(plaque);

  return definitions.map((d) => {
    const o = ouvertures.filter((x) => x.cle === d.id).at(-1);
    const ouverte = o ? { date: o.a.dateEffet ?? aujourdhui, lotId: o.a.lotId } : null;
    const dateEtape = (id: string) => {
      const x = [...prouvees, ...declarees].filter((y) => y.cle === `${d.id}:${id}`).map((y) => y.a.dateEffet ?? '').sort()[0];
      return x || null;
    };
    const etapes: EtapeVue[] = d.etapes.map((e) => {
      const cle = `${d.id}:${e.id}`;
      const p = prouvees.filter((x) => x.cle === cle).at(-1);
      const dcl = declarees.filter((x) => x.cle === cle).at(-1);
      const auto = verifier(etat, vehiculeId, aujourdhui, e.verification);
      const base = e.depuisEtape ? dateEtape(e.depuisEtape) : ouverte?.date ?? null;
      const echeance = e.delaiJours && ouverte && base ? (e.joursOuvres ? ajouterJoursOuvres : ajouterJours)(base, e.delaiJours) : null;
      let statut: StatutEtape = 'a_faire';
      let explication = '';
      let preuveDocument: EtapeVue['preuveDocument'] = null;
      if (p?.a.preuve) {
        statut = 'prouvee';
        const doc = etat.documents.get(p.a.preuve.documentId);
        preuveDocument = { id: p.a.preuve.documentId, nom: doc?.nomOriginal ?? 'document' };
        explication = `Prouvée par « ${preuveDocument.nom} ».`;
      } else if (auto?.ok) {
        statut = 'verifiee';
        explication = auto.explication;
        if (auto.documentId) preuveDocument = { id: auto.documentId, nom: etat.documents.get(auto.documentId)?.nomOriginal ?? 'document' };
      } else if (dcl) {
        statut = 'declaree';
        explication = `Déclarée faite le ${dateFr(dcl.a.dateEffet ?? aujourdhui)}, sans document : non prouvée.`;
      } else if (auto) {
        explication = auto.explication;
      } else if (e.siPlaqueFni && plaqueFni) {
        explication = e.siPlaqueFni;
      }
      return {
        ...e, statut, explication, preuveDocument,
        lots: [p?.a.lotId, dcl?.a.lotId].filter((x): x is string => !!x),
        echeance, joursRestants: echeance ? jours(aujourdhui, echeance) : null,
      };
    });
    const nbProuvees = etapes.filter((e) => e.statut === 'prouvee' || e.statut === 'verifiee').length;
    return {
      id: d.id, titre: d.titre, resume: d.resume, source: d.source, lien: d.lien, verifieLe: d.verifieLe ?? null, ouverte, etapes,
      close: nbProuvees === etapes.length,
      avancement: { prouvees: nbProuvees, declarees: etapes.filter((e) => e.statut === 'declaree').length, total: etapes.length },
    };
  });
}
