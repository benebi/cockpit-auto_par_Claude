import { definition } from './catalogue.js';
import { estActive, identite, texteValeur, type Etat } from './etat.js';
import type { Assertion } from './types.js';

/**
 * Recherche locale dans les véhicules, les informations et le texte des documents.
 * Tous les mots doivent figurer (sans accents ni casse). Les données d'identité (nom du titulaire,
 * numéro de contrat) ne sont jamais renvoyées ; le VIN l'est masqué.
 */

export interface ResultatRecherche {
  type: 'vehicule' | 'information' | 'document';
  titre: string;
  detail: string;
  vehiculeId: string | null;
  documentId: string | null;
  assertionId: string | null;
  date: string | null;
}

const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const dateFr = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : null);

/** Extrait autour de la première occurrence, sur la même ligne. */
function extrait(texte: string, mot: string): string {
  const i = sansAccents(texte).indexOf(mot);
  if (i < 0) return texte.slice(0, 90);
  const debut = Math.max(0, texte.lastIndexOf('\n', i) + 1, i - 50);
  const finLigne = texte.indexOf('\n', i);
  const fin = Math.min(finLigne < 0 ? texte.length : finLigne, i + 70);
  return `${debut > 0 && texte[debut - 1] !== '\n' ? '…' : ''}${texte.slice(debut, fin).trim()}${fin < texte.length && texte[fin] !== '\n' ? '…' : ''}`;
}

export function rechercher(etat: Etat, requete: string, masquerVin: (vin: string) => string, limite = 30): ResultatRecherche[] {
  const mots = sansAccents(requete).split(/[\s,;]+/).filter((m) => m.length >= 2);
  if (!mots.length) return [];
  const correspond = (t: string) => {
    const n = sansAccents(t);
    return mots.every((m) => n.includes(m));
  };
  const res: ResultatRecherche[] = [];
  const nomVehicule = new Map<string, string>();
  for (const v of etat.vehicules.values()) {
    const id = identite(etat, v.id, true);
    const nom = [id['vehicule.marque']?.valeur, id['vehicule.modele']?.valeur].filter(Boolean).join(' ') || 'Véhicule';
    const plaque = id['vehicule.plaque']?.valeur ?? '';
    nomVehicule.set(v.id, `${nom}${plaque ? ` · ${plaque}` : ''}`);
    if (correspond(`${nom} ${plaque} ${plaque.replace(/-/g, '')} ${id['vehicule.energie']?.valeur ?? ''}`)) {
      res.push({ type: 'vehicule', titre: nomVehicule.get(v.id)!, detail: 'Véhicule', vehiculeId: v.id, documentId: null, assertionId: null, date: null });
    }
  }

  const visible = (a: Assertion) => a.sensibilite !== 'identite' && a.statut !== 'retiree' && a.statut !== 'corrigee' && !!a.vehiculeId && etat.vehicules.has(a.vehiculeId);
  const vueValeur = (a: Assertion) => (a.predicat === 'vehicule.vin' && a.valeur.type === 'texte' ? masquerVin(a.valeur.texte) : texteValeur(a).replace(/^(recommandation|conseil|à prévoir)\s*:\s*/i, ''));
  const infos = [...etat.assertions.values()]
    .filter((a) => visible(a) && estActive(etat, a) && !/^(demarche\.|vehicule\.usage$)/.test(a.predicat))
    .filter((a) => correspond(`${definition(a.predicat).libelle} ${vueValeur(a)} ${nomVehicule.get(a.vehiculeId!) ?? ''}`))
    .sort((a, b) => (b.dateEffet ?? '').localeCompare(a.dateEffet ?? ''));
  for (const a of infos) {
    res.push({
      type: 'information', titre: `${definition(a.predicat).libelle} : ${vueValeur(a)}`,
      detail: [nomVehicule.get(a.vehiculeId!), dateFr(a.dateEffet)].filter(Boolean).join(' · '),
      vehiculeId: a.vehiculeId, documentId: a.preuve?.documentId ?? null, assertionId: a.id, date: a.dateEffet,
    });
  }

  // Documents : nom et texte lu. Les notes internes et les documents effacés sont exclus.
  const vehiculeDuDocument = new Map<string, string | null>();
  for (const l of etat.lots.values()) if (l.etat !== 'annule' || !vehiculeDuDocument.has(l.documentId)) vehiculeDuDocument.set(l.documentId, l.vehiculeId);
  for (const d of etat.documents.values()) {
    if (d.efface || (d.type === 'texte_libre' && ['démarche', 'annonce', 'achat', 'estimation'].includes(d.nomOriginal))) continue;
    const vId = vehiculeDuDocument.get(d.id) ?? null;
    if (vId && !etat.vehicules.has(vId)) continue;
    const texte = d.pages.join('\n');
    if (!correspond(`${d.nomOriginal} ${texte} ${vId ? nomVehicule.get(vId) ?? '' : ''}`)) continue;
    const mot = mots.find((m) => sansAccents(texte).includes(m));
    res.push({
      type: 'document', titre: d.type === 'texte_libre' ? `Note : ${texte.slice(0, 60)}` : d.nomOriginal,
      detail: [vId ? nomVehicule.get(vId) : 'Non rattaché', mot && d.type !== 'texte_libre' && d.type !== 'carte_grise' && d.type !== 'attestation_assurance' && d.type !== 'avis_contravention' ? extrait(texte, mot) : dateFr(d.recuLe)].filter(Boolean).join(' · '),
      vehiculeId: vId, documentId: d.id, assertionId: null, date: d.recuLe.slice(0, 10),
    });
  }
  const ordre = { vehicule: 0, information: 1, document: 2 };
  return res.sort((a, b) => ordre[a.type] - ordre[b.type]).slice(0, limite);
}
