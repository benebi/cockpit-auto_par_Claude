import { assertionsDe, identite, texteValeur, type Etat } from './etat.js';
import { COMPOSANTS, kmDuLot, type RepereEntretien } from './composants.js';

/**
 * « Avant d'accepter ce devis » : sous chaque travail proposé par le garage (devis, ou conseil noté sur une facture),
 * ce que disent les documents de la voiture. Des faits seulement : la dernière intervention prouvée sur le même organe,
 * ou « aucune trace », et le rappel réglé. Jamais d'avis sur l'utilité du travail ni sur l'état de la voiture.
 */

export interface LigneAvantDevis {
  /** Le travail tel que le garage l'a écrit. */
  libelle: string;
  /** Une phrase par organe concerné, dans l'ordre du catalogue. */
  constats: string[];
}

export interface AvantDevis {
  /** devis : le document est un devis ; conseil : des travaux conseillés notés sur une facture. */
  nature: 'devis' | 'conseil';
  lignes: LigneAvantDevis[];
  /** Phrase fixe, toujours affichée sous la liste. */
  rappel: string;
}

export const PHRASE_AVANT_DEVIS = 'Ce sont vos documents, pas un avis sur l’état de la voiture. Posez la question au garage.';

const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const km = (n: number) => `${n.toLocaleString('fr-FR')} km`;
const libelleOp = (v: { type: string; libelle?: string }, texte: string) => (v.type === 'operation' && v.libelle ? v.libelle : texte);

/** D'où vient la preuve d'une intervention, dit simplement. */
const SOURCES: Record<string, string> = {
  facture: 'facture',
  carnet_entretien: 'carnet d’entretien',
  etiquette_entretien: 'étiquette d’entretien',
  texte_libre: 'votre note',
  releve_csv: 'relevé importé',
};

function frequence(r: RepereEntretien): string {
  const morceaux = [r.km ? km(r.km) : '', r.mois ? (r.mois % 12 === 0 ? `${r.mois / 12} an${r.mois > 12 ? 's' : ''}` : `${r.mois} mois`) : ''].filter(Boolean);
  return `tous les ${morceaux.join(' ou ')}`;
}

/**
 * Ce que disent les documents pour chaque travail proposé dans le document `lotId`.
 * Seules comptent les interventions antérieures (ou du même jour) à ce document, prouvées par un autre document.
 * Renvoie null quand le document ne propose aucun travail.
 */
export function avantDevis(
  etat: Etat,
  vehiculeId: string,
  lotId: string,
  reperes: Record<string, RepereEntretien> = {},
): AvantDevis | null {
  const lot = etat.lots.get(lotId);
  if (!lot) return null;
  const proposes = assertionsDe(etat, vehiculeId, 'recommandation.atelier').filter((a) => a.lotId === lotId);
  if (!proposes.length) return null;
  const type = lot.documentId ? etat.documents.get(lot.documentId)?.type : undefined;

  const energie = String(identite(etat, vehiculeId)['vehicule.energie']?.valeur ?? '').toUpperCase();
  const electrique = energie === 'EL' || energie === 'H2';
  const definitions = COMPOSANTS.filter((c) => !(electrique && c.thermiqueSeulement));
  const operations = assertionsDe(etat, vehiculeId, 'operation.realisee')
    .filter((o) => o.lotId !== lotId)
    .sort((a, b) => (a.dateEffet ?? '').localeCompare(b.dateEffet ?? ''));
  // Rappels réglés par l'utilisateur : le plus récent par organe ; un réglage vide revient au repère général.
  const personnels = new Map<string, RepereEntretien | null>();
  for (const a of assertionsDe(etat, vehiculeId, 'entretien.intervalle').sort((x, y) => x.enregistreeLe.localeCompare(y.enregistreeLe))) {
    if (a.valeur.type !== 'intervalle') continue;
    const { composant, mois, km: k } = a.valeur;
    personnels.set(composant, mois || k ? { ...(mois ? { mois } : {}), ...(k ? { km: k } : {}) } : null);
  }
  const kmDocument = kmDuLot(etat, vehiculeId, lotId);

  const vus = new Set<string>();
  const lignes: LigneAvantDevis[] = [];
  for (const p of proposes) {
    const libelle = libelleOp(p.valeur as { type: string; libelle?: string }, texteValeur(p))
      .replace(/^\s*(recommandation|conseil|[àa] pr[ée]voir|pr[ée]conisation)\s*:\s*/i, '').trim();
    const cle = libelle.toLowerCase();
    if (!libelle || vus.has(cle)) continue;
    vus.add(cle);
    const dateDocument = p.dateEffet;
    const organes = definitions.filter((d) => d.motifs.test(libelle));
    if (!organes.length) {
      lignes.push({ libelle, constats: ['L’appli ne suit pas ce travail : rien à comparer dans vos documents.'] });
      continue;
    }
    const constats = organes.map((d) => {
      const anterieures = operations.filter((o) => d.motifs.test(libelleOp(o.valeur as { type: string; libelle?: string }, texteValeur(o)))
        && (!dateDocument || !o.dateEffet || o.dateEffet <= dateDocument));
      const derniere = anterieures.at(-1);
      let phrase: string;
      if (!derniere) {
        phrase = `${d.libelle} : aucune trace dans vos documents.`;
      } else {
        const kmOp = kmDuLot(etat, vehiculeId, derniere.lotId);
        const typeOp = etat.lots.get(derniere.lotId)?.documentId ? etat.documents.get(etat.lots.get(derniere.lotId)!.documentId!)?.type : undefined;
        const source = (typeOp && SOURCES[typeOp]) ?? 'document';
        const quand = derniere.dateEffet ? ` le ${dateFr(derniere.dateEffet)}` : '';
        const ou = kmOp !== null ? ` à ${km(kmOp)}` : '';
        const ecart = kmOp !== null && kmDocument !== null && kmDocument >= kmOp ? ` Depuis : ${km(kmDocument - kmOp)}.` : '';
        phrase = `${d.libelle} : dernière intervention${quand}${ou}, «\u00a0${libelleOp(derniere.valeur as { type: string; libelle?: string }, texteValeur(derniere))}\u00a0» (${source}).${ecart}`;
      }
      const perso = personnels.get(d.id);
      const repere = perso ?? reperes[d.id];
      if (repere && (repere.km || repere.mois)) phrase += ` ${perso ? 'Votre rappel' : 'Repère général'} : ${frequence(repere)}.`;
      return phrase;
    });
    lignes.push({ libelle, constats });
  }
  return { nature: type === 'devis' ? 'devis' : 'conseil', lignes, rappel: PHRASE_AVANT_DEVIS };
}
