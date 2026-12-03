import { controlerDossier, type PointControle } from './coherence.js';
import { composantsDe, vueEntretien } from './composants.js';
import { assertionsDe, identite, texteValeur, type Etat } from './etat.js';
import { vueDernierCt, vueKilometrage } from './vues.js';
import { ctExigeALaVente, profilCt, reglesCtParDefaut } from './reglesCt.js';

/**
 * Achat d'occasion : ce que les documents du vendeur disent, ce qu'ils ne disent pas,
 * et les questions à lui poser. Aucune conclusion sur l'état mécanique n'est tirée.
 */

/** « vendue » : l’historique reste, les rappels s’arrêtent. */
export type Usage = 'possede' | 'etude' | 'vendue';

export interface Question {
  theme: 'documents' | 'kilometrage' | 'controle_technique' | 'entretien' | 'administratif';
  question: string;
  raison: string;
}

export interface VueAchat {
  usage: Usage;
  annonce: { centimes: number | null; km: number | null; date: string | null } | null;
  alertes: string[];
  points: PointControle[];
  questions: Question[];
  travaux: { libelle: string; centimes: number; date: string | null }[];
  coutTotal: number | null;
  avertissement: string;
}

const dateFr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : 'date inconnue');

export function usageDe(etat: Etat, vehiculeId: string): Usage {
  const u = assertionsDe(etat, vehiculeId, 'vehicule.usage').sort((a, b) => a.enregistreeLe.localeCompare(b.enregistreeLe)).at(-1);
  return u?.valeur.type === 'texte' && (u.valeur.texte === 'etude' || u.valeur.texte === 'vendue') ? u.valeur.texte : 'possede';
}

/** Travaux chiffrés par devis et non réalisés depuis (aucune facture postérieure sur le même organe). */
export function travauxNonRealises(etat: Etat, vehiculeId: string) {
  const operations = assertionsDe(etat, vehiculeId, 'operation.realisee');
  return assertionsDe(etat, vehiculeId, 'cout.devis').flatMap((d) => {
    if (d.valeur.type !== 'montant') return [];
    const lignes = assertionsDe(etat, vehiculeId, 'recommandation.atelier').filter((r) => r.lotId === d.lotId).map((r) => texteValeur(r));
    const organes = new Set(lignes.flatMap((l) => composantsDe(l).map((c) => c.id)));
    const fait = organes.size > 0 && operations.some((o) => (o.dateEffet ?? '') > (d.dateEffet ?? '') && composantsDe(texteValeur(o)).some((c) => organes.has(c.id)));
    return fait ? [] : [{ libelle: lignes.join(' ; ') || 'Devis', centimes: d.valeur.centimes, date: d.dateEffet, organes: [...organes], documentId: d.preuve?.documentId ?? null }];
  });
}

export function vueAchat(etat: Etat, vehiculeId: string, aujourdhui: string): VueAchat {
  const dernierDe = (p: string) => assertionsDe(etat, vehiculeId, p).sort((a, b) => a.enregistreeLe.localeCompare(b.enregistreeLe)).at(-1);
  const prix = dernierDe('annonce.prix');
  const kmA = dernierDe('annonce.kilometrage');
  const annonce = prix || kmA
    ? { centimes: prix?.valeur.type === 'montant' ? prix.valeur.centimes : null, km: kmA?.valeur.type === 'nombre' ? kmA.valeur.nombre : null, date: (prix ?? kmA)!.dateEffet }
    : null;

  const controle = controlerDossier(etat, vehiculeId, aujourdhui);
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  const ct = vueDernierCt(etat, vehiculeId);
  const id = identite(etat, vehiculeId, true);
  const entretien = vueEntretien(etat, vehiculeId, aujourdhui);
  const alertes: string[] = [];
  const questions: Question[] = [];
  const q = (theme: Question['theme'], question: string, raison: string) => questions.push({ theme, question, raison });

  // Kilométrage annoncé contre kilométrage documenté.
  if (annonce?.km !== null && annonce?.km !== undefined && km.dernier && annonce.km < km.dernier.km) {
    alertes.push(`Le kilométrage annoncé (${annonce.km.toLocaleString('fr-FR')} km) est inférieur au dernier relevé documenté (${km.dernier.km.toLocaleString('fr-FR')} km le ${dateFr(km.dernier.date)}).`);
    q('kilometrage', `Pourquoi le kilométrage annoncé est-il inférieur à celui du document du ${dateFr(km.dernier.date)} ?`, 'Un compteur ne recule pas : un remplacement de compteur doit être justifié par une facture.');
  }
  for (const p of controle.points.filter((x) => x.niveau !== 'ok')) {
    if (p.id === 'identite') q('documents', 'Pouvez-vous montrer le certificat d’immatriculation (carte grise) ?', p.detail);
    if (p.id === 'contradictions') q('documents', 'Pouvez-vous expliquer les écarts entre ces documents ?', p.detail);
    // La baisse n'est évoquée que si elle est constatée ; un historique trop court appelle seulement d'autres documents.
    if (p.id === 'kilometrage' && p.niveau === 'attention') q('kilometrage', 'Comment expliquez-vous la baisse du kilométrage entre deux documents ?', p.detail);
    if (p.id === 'kilometrage' && p.niveau === 'info') q('kilometrage', 'Avez-vous des documents mentionnant le kilométrage (factures, procès-verbaux de contrôle technique) ?', p.detail);
    if (p.id === 'trous') q('entretien', 'Avez-vous des factures d’entretien pour les périodes sans document ?', p.detail);
    if (p.id === 'ct' || p.id === 'ct-defauts') q('controle_technique', 'Pouvez-vous fournir les procès-verbaux de contrôle technique manquants ?', p.detail);
    if (p.id === 'factures' && p.niveau === 'attention') q('entretien', 'Avez-vous le carnet ou les factures d’entretien ?', p.detail);
    if (p.id === 'repetitions') q('entretien', 'Pourquoi ces interventions ont-elles été répétées ?', p.detail);
  }
  // CT de moins de 6 mois exigé seulement pour une voiture de plus de 4 ans (deux-roues : 5 ans) ;
  // les 6 mois s'apprécient à la date de votre demande de carte grise.
  const ctExige = ctExigeALaVente(profilCt(id), reglesCtParDefaut(), aujourdhui);
  if (ctExige && (!ct || Date.parse(aujourdhui) - Date.parse(ct.date) > 183 * 86_400_000)) {
    q('controle_technique', 'Pouvez-vous fournir un contrôle technique de moins de 6 mois ?', `${ct ? `Dernier contrôle connu le ${dateFr(ct.date)}.` : 'Aucun procès-verbal dans le dossier.'} Il doit dater de moins de 6 mois à la date de votre demande de carte grise.`);
  }
  for (const d of ct?.defauts.filter((x) => !x.clos) ?? []) {
    q('controle_technique', `La défaillance « ${d.libelle} » (${d.gravite}) a-t-elle été réparée ? Avez-vous la facture ?`, `Relevée au contrôle du ${dateFr(ct!.date)}.`);
  }
  for (const c of entretien.composants.filter((x) => x.recommandations.length)) {
    const r = c.recommandations;
    q('entretien', `${c.libelle} : ${r.length > 1 ? 'les recommandations' : 'la recommandation'} « ${[...new Set(r.map((x) => x.libelle))].join(' » ; « ')} » ${r.length > 1 ? 'ont-elles' : 'a-t-elle'} été suivie${r.length > 1 ? 's' : ''} ?`, `Formulée${r.length > 1 ? 's' : ''} le ${[...new Set(r.map((x) => dateFr(x.date)))].join(', ')} ; aucune facture postérieure ne concerne cet organe.`);
  }
  const distribution = entretien.composants.find((c) => c.id === 'distribution');
  if (distribution && distribution.statut === 'inconnu') {
    q('entretien', 'Le remplacement de la distribution prévu par le carnet a-t-il été fait ?', "Aucune facture ne le mentionne ; l’échéance dépend du moteur et figure dans le carnet du constructeur.");
  }
  q('administratif', 'Pouvez-vous fournir un certificat de situation administrative de moins de 15 jours ?', 'Il atteste l’absence de gage et d’opposition.');
  if (!id['vehicule.vin']) q('documents', 'Quel est le numéro VIN ? Correspond-il à celui frappé sur le véhicule ?', 'Le VIN identifie le véhicule de façon unique.');

  const travaux = travauxNonRealises(etat, vehiculeId).map(({ libelle, centimes, date }) => ({ libelle, centimes, date }));
  const sommeTravaux = travaux.reduce((s, t) => s + t.centimes, 0);

  return {
    usage: usageDe(etat, vehiculeId),
    annonce,
    alertes,
    points: controle.points,
    questions,
    travaux,
    coutTotal: annonce?.centimes != null ? annonce.centimes + sommeTravaux : null,
    avertissement:
      "Cette analyse porte sur les documents fournis. Elle ne remplace pas l’inspection du véhicule par un professionnel avant achat, ni l’essai sur route.",
  };
}
