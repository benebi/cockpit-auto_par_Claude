import { assertionsDe, identite, texteValeur, type Etat } from './etat.js';
import type { Assertion } from './types.js';
import { vueKilometrage } from './vues.js';
import { ajouterMois } from './reglesCt.js';

/**
 * Suivi des organes d'entretien à partir des opérations prouvées par facture.
 * Aucune usure n'est déduite : on dit seulement quand et à quel kilométrage une intervention est prouvée,
 * et, pour quelques organes, on compare à un repère général (le carnet constructeur fait toujours foi).
 */

export interface RepereEntretien {
  mois?: number;
  km?: number;
}

export interface DefinitionComposant {
  id: string;
  libelle: string;
  famille: 'moteur' | 'freinage' | 'liaison_sol' | 'electrique' | 'confort';
  motifs: RegExp;
  /** Organes absents des véhicules 100 % électriques. */
  thermiqueSeulement?: boolean;
}

/**
 * Vidange du moteur. Une vidange de boîte de vitesses, de pont ou de liquide de refroidissement n'en est pas une ; un
 * appoint ou un contrôle de niveau d'huile non plus : ils ne doivent pas repousser le rappel de vidange. L'appoint d'un autre
 * liquide sur la ligne d'une vidange (« Vidange + appoint lave-glace ») n'empêche pas la vidange de compter.
 * Une vidange seulement annoncée (« prochaine vidange », « vidange à prévoir ») n'en est pas une.
 * « Huile 5W30 4,5 L », « Forfait entretien » : la vidange facturée sans le mot.
 */
const VIDANGE = /^(?!.*(?:(?:\bappoint|mise\s+[àa]\s+niveau|compl[ée]ment)\b[^;+,]{0,30}?huile|sans vidange|prochaine\s+vidange|vidange\s+(?:[àa]\s+(?:pr[ée]voir|faire|effectuer)|conseill[ée]e|recommand[ée]e|pr[ée]conis[ée]e)))(?:(?=.*(?:vidange|\bvid\.))|(?!.*(?:\bappoint|\bniveaux?\b|compl[ée]ment d.huile))).*(?:(?:vidange|\bvid\.)(?!\s+(?:de\s+(?:la\s+|l.)?|du\s+|des\s+)?(?:bo[îi]te|bv[am]?\b|pont|liquide|circuit|refroidissement|clim|freins?))|huile moteur|huile(?!\s+(?:de\s+|pour\s+)?(?:la\s+)?(?:bo[îi]te|bv[am]?\b|pont|direction|freins?|transmission))\b[^\n]{0,40}?\b\d{1,2}\s?w[\s-]?\d{2}|filtre (?:[àa] )?huile|r[ée]vision|forfait entretien|entretien\s+(?:p[ée]riodique|constructeur|annuel|complet))/i;

/**
 * Une intervention sur les pneus en place n'est pas un pneu neuf : permutation, réparation de crevaison, gonflage,
 * contrôle de pression, remontage des pneus du client (monte saisonnière, gardiennage). Le rappel des pneus continue.
 * Sauf si la ligne dit aussi un pneu neuf (« neufs », une dimension 205/55) : « 4 pneus neufs avant + gonflage azote ».
 */
const PAS_DE_PNEU_NEUF = String.raw`^(?!(?![^]*(?:\bneu(?:f|ve)s?\b|\d{3}\/\d{2}))[^]*(?:permut|crevaison|r[ée]par|gonfl|pression|gardiennage|monte\s+saisonni|vos\s+pneus|\bazote\b))[^]*?`;

export const COMPOSANTS: DefinitionComposant[] = [
  { id: 'vidange', libelle: 'Vidange et filtre à huile', famille: 'moteur', motifs: VIDANGE, thermiqueSeulement: true },
  { id: 'filtre_air', libelle: 'Filtre à air', famille: 'moteur', motifs: /filtre [àa] air|filtres? (huile, )?air/i, thermiqueSeulement: true },
  { id: 'filtre_habitacle', libelle: "Filtre d’habitacle", famille: 'confort', motifs: /habitacle|pollen/i },
  { id: 'distribution', libelle: 'Distribution', famille: 'moteur', motifs: /distribution|courroie crant/i, thermiqueSeulement: true },
  { id: 'freins_avant', libelle: 'Freins avant', famille: 'freinage', motifs: /(disques?|plaquettes?|freins?)[^;]*(?:avant|\bav\b)|avant[^;]*(disques?|plaquettes?)/i },
  { id: 'freins_arriere', libelle: 'Freins arrière', famille: 'freinage', motifs: /(disques?|plaquettes?|tambours?|m[âa]choires?|freins?)[^;]*(?:arri[èe]re|\bar\b)/i },
  { id: 'liquide_frein', libelle: 'Liquide de frein', famille: 'freinage', motifs: /liquide de frein|purge(?!.*refroid)/i },
  // Remplacement ou purge du liquide de refroidissement ; une mise à niveau ou un appoint ne compte pas. Une pièce du circuit
  // (« durite de refroidissement », « radiateur de refroidissement ») n'est pas le liquide : il faut le liquide ou le circuit vidé.
  { id: 'liquide_refroidissement', libelle: 'Liquide de refroidissement', famille: 'moteur', motifs: /^(?!.*(?:\bappoint|mise\s+[àa]\s+niveau|\bniveaux?\b|compl[ée]t|contr[ôo]l)).*(?:liquide\s+de\s+(?:refroidissement|r[ée]frig)|(?:vidange|purge|rin[çc]age|remplissage)[^;]*circuit\s+de\s+refroidissement|(?:remplac|vidange|purge|renouvel)[^;]*antigel)/i },
  { id: 'pneus_avant', libelle: 'Pneus avant', famille: 'liaison_sol', motifs: new RegExp(`${PAS_DE_PNEU_NEUF}(?:pneu[^;]*avant|\\d\\s*pneus? av)`, 'i') },
  { id: 'pneus_arriere', libelle: 'Pneus arrière', famille: 'liaison_sol', motifs: new RegExp(`${PAS_DE_PNEU_NEUF}(?:pneu[^;]*arri[èe]re|\\d\\s*pneus? ar)`, 'i') },
  { id: 'geometrie', libelle: 'Géométrie', famille: 'liaison_sol', motifs: /g[ée]om[ée]trie|parall[ée]lisme/i },
  { id: 'amortisseurs', libelle: 'Amortisseurs', famille: 'liaison_sol', motifs: /amortisseur/i },
  { id: 'batterie', libelle: 'Batterie 12 V', famille: 'electrique', motifs: /batterie/i },
  { id: 'balais', libelle: "Balais d’essuie-glace", famille: 'confort', motifs: /essuie|balais/i },
  { id: 'climatisation', libelle: 'Climatisation', famille: 'confort', motifs: /clim/i },
];

export interface EtatComposant {
  id: string;
  libelle: string;
  famille: DefinitionComposant['famille'];
  derniere: { date: string | null; km: number | null; libelle: string; lotId: string; documentId: string | null; assertionId: string } | null;
  nbInterventions: number;
  depuis: { jours: number | null; km: number | null };
  repere: (RepereEntretien & { source: string; personnel: boolean }) | null;
  /** Prochaine échéance selon le repère (réglage personnel ou repère général), à partir de la dernière intervention prouvée. */
  prochaine: { date: string | null; km: number | null } | null;
  /** inconnu : aucune intervention prouvée ; a_jour ; a_verifier : repère général dépassé ou recommandation ouverte. */
  statut: 'inconnu' | 'a_jour' | 'a_verifier';
  raison: string;
  recommandations: { libelle: string; date: string | null; assertionId: string }[];
  defautsCt: { code: string; libelle: string; gravite: string }[];
}

export interface VueEntretien {
  electrique: boolean;
  composants: EtatComposant[];
  /** Opérations qui n'ont été rattachées à aucun organe connu. */
  autres: { date: string | null; libelle: string; assertionId: string }[];
}

const joursEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const libelleOp = (a: Assertion) => (a.valeur.type === 'operation' ? a.valeur.libelle : texteValeur(a));

/** « Recommandation : remplacer … » → « Remplacer … ». */
const nettoyer = (t: string) => {
  const x = t.replace(/^\s*(recommandation|conseil|[àa] pr[ée]voir)\s*:\s*/i, '');
  return x.charAt(0).toUpperCase() + x.slice(1);
};

export function composantsDe(libelle: string): DefinitionComposant[] {
  return COMPOSANTS.filter((c) => c.motifs.test(libelle));
}

/** Kilométrage prouvé par le même document que l'opération. */
export function kmDuLot(etat: Etat, vehiculeId: string, lotId: string): number | null {
  const r = assertionsDe(etat, vehiculeId, 'odometre.releve').find((a) => a.lotId === lotId && a.valeur.type === 'nombre');
  return r?.valeur.type === 'nombre' ? r.valeur.nombre : null;
}

export function vueEntretien(
  etat: Etat,
  vehiculeId: string,
  aujourdhui: string,
  reperes: Record<string, RepereEntretien> = {},
  sourceReperes = 'Repère général : le carnet du constructeur fait foi.',
): VueEntretien {
  const id = identite(etat, vehiculeId);
  const energie = String(id['vehicule.energie']?.valeur ?? '').toUpperCase();
  // Électrique ou pile à combustible (H2) : pas d'organes thermiques (vidange, distribution…).
  const electrique = energie === 'EL' || energie === 'H2';
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  const kmActuel = km.dernier?.km ?? null;

  const operations = assertionsDe(etat, vehiculeId, 'operation.realisee').sort((a, b) => (a.dateEffet ?? '').localeCompare(b.dateEffet ?? ''));
  const recos = assertionsDe(etat, vehiculeId, 'recommandation.atelier');
  const ct = assertionsDe(etat, vehiculeId, 'ct.defaut');
  const clos = new Set(assertionsDe(etat, vehiculeId, 'ct.defaut_clos').map((a) => (a.valeur.type === 'texte' ? a.valeur.texte : '')));
  const rattachees = new Set<string>();
  // Réglages personnels : le plus récent par organe l'emporte ; mois et km nuls = retour au repère général.
  const personnels = new Map<string, RepereEntretien | null>();
  for (const a of assertionsDe(etat, vehiculeId, 'entretien.intervalle').sort((x, y) => x.enregistreeLe.localeCompare(y.enregistreeLe))) {
    if (a.valeur.type !== 'intervalle') continue;
    const { composant, mois, km } = a.valeur;
    personnels.set(composant, mois || km ? { ...(mois ? { mois } : {}), ...(km ? { km } : {}) } : null);
  }

  const composants: EtatComposant[] = [];
  for (const def of COMPOSANTS) {
    if (electrique && def.thermiqueSeulement) continue;
    const ops = operations.filter((o) => def.motifs.test(libelleOp(o)));
    ops.forEach((o) => rattachees.add(o.id));
    const d = ops.at(-1);
    const derniere = d ? { date: d.dateEffet, km: kmDuLot(etat, vehiculeId, d.lotId), libelle: libelleOp(d), lotId: d.lotId, documentId: etat.lots.get(d.lotId)?.documentId ?? null, assertionId: d.id } : null;
    const depuis = {
      jours: derniere?.date ? joursEntre(derniere.date, aujourdhui) : null,
      km: derniere?.km !== null && derniere?.km !== undefined && kmActuel !== null ? Math.max(0, kmActuel - derniere.km) : null,
    };
    // Une recommandation reste ouverte tant qu'aucune opération du même organe ne lui est postérieure.
    const ouvertes = recos
      .filter((r) => def.motifs.test(libelleOp(r)))
      .filter((r) => !ops.some((o) => (o.dateEffet ?? '') > (r.dateEffet ?? '')))
      .map((r) => ({ libelle: nettoyer(libelleOp(r)), date: r.dateEffet, assertionId: r.id }));
    const defauts = ct
      .filter((a) => a.valeur.type === 'defaut_ct' && def.motifs.test(a.valeur.libelle) && !clos.has(`${a.lotId}:${a.valeur.code}`))
      .filter((a) => !ops.some((o) => (o.dateEffet ?? '') >= (a.dateEffet ?? '')))
      .flatMap((a) => (a.valeur.type === 'defaut_ct' ? [{ code: a.valeur.code, libelle: a.valeur.libelle, gravite: a.valeur.gravite }] : []));

    const perso = personnels.get(def.id);
    const r = perso ?? reperes[def.id];
    let statut: EtatComposant['statut'] = derniere ? 'a_jour' : 'inconnu';
    let raison = derniere ? 'Intervention prouvée par facture.' : 'Aucune intervention prouvée dans les documents.';
    if (r && derniere) {
      const depasseMois = r.mois !== undefined && depuis.jours !== null && depuis.jours > r.mois * 30.4;
      const depasseKm = r.km !== undefined && depuis.km !== null && depuis.km > r.km;
      if (depasseMois || depasseKm) {
        statut = 'a_verifier';
        raison = `Dernière intervention prouvée il y a ${depasseMois ? `${Math.round(depuis.jours! / 30.4)} mois` : `${depuis.km!.toLocaleString('fr-FR')} km`} : ${perso ? 'au-delà de votre rappel' : 'au-delà du repère général'} (${[r.mois ? `${r.mois} mois` : '', r.km ? `${r.km.toLocaleString('fr-FR')} km` : ''].filter(Boolean).join(' ou ')}).`;
      }
    }
    if (ouvertes.length) {
      statut = 'a_verifier';
      raison = `Recommandation d'atelier non suivie : ${ouvertes.map((o) => o.libelle).join(' ; ')}.`;
    }
    const importants = defauts.filter((x) => x.gravite !== 'mineure');
    if (importants.length) {
      statut = 'a_verifier';
      raison = `Défaillance relevée au contrôle technique sans réparation prouvée : ${importants.map((x) => x.libelle).join(' ; ')}.`;
    } else if (defauts.length && statut !== 'a_verifier') {
      raison = `${raison} Défaillance mineure notée au contrôle technique : ${defauts.map((x) => x.libelle).join(' ; ')}.`;
    }
    composants.push({
      id: def.id, libelle: def.libelle, famille: def.famille, derniere, nbInterventions: ops.length, depuis,
      repere: r ? { ...r, source: perso ? 'Votre réglage : vous pouvez le modifier ou revenir au repère général.' : sourceReperes, personnel: !!perso } : null,
      prochaine: r && derniere ? {
        // Même jour du calendrier, un an (ou deux) plus tard : pas 365 jours, qui tombent la veille après un 29 février.
        date: r.mois && derniere.date ? (Number.isInteger(r.mois) ? ajouterMois(derniere.date, r.mois) : new Date(Date.parse(`${derniere.date}T00:00:00Z`) + Math.round(r.mois * 30.4375) * 86_400_000).toISOString().slice(0, 10)) : null,
        km: r.km && derniere.km !== null ? derniere.km + r.km : null,
      } : null,
      statut, raison, recommandations: ouvertes, defautsCt: defauts,
    });
  }

  return {
    electrique,
    composants,
    autres: operations.filter((o) => !rattachees.has(o.id)).map((o) => ({ date: o.dateEffet, libelle: libelleOp(o), assertionId: o.id })),
  };
}
