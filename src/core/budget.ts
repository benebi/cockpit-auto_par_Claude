import { travauxNonRealises } from './achat.js';
import { vueAssurance, type ReglesAssurance } from './assurance.js';
import { vueEntretien } from './composants.js';
import { assertionsDe, identite, type Etat } from './etat.js';
import { ajouterMois, echeanceAnniversaire, premierCt, profilCt, regimeCt, reglesCtParDefaut, type ReglesCtPeriodique } from './reglesCt.js';
import { vueDernierCt } from './vues.js';

/**
 * Budget des 12 prochains mois. Chaque ligne repose sur un document (cotisation, devis)
 * ou sur votre propre historique (énergie). Ce qui n'a aucun montant connu reste « non chiffré » :
 * aucun prix n'est inventé, aucune panne n'est prévue.
 */

export interface LigneBudget {
  id: string;
  categorie: 'entretien' | 'energie' | 'assurance';
  libelle: string;
  centimes: number | null;
  /** Mois prévu (AAAA-MM) quand une échéance le fixe. */
  mois: string | null;
  base: 'document' | 'historique' | 'non_chiffre';
  explication: string;
  documentId: string | null;
}

export interface VueBudget {
  debut: string;
  fin: string;
  lignes: LigneBudget[];
  totalCentimes: number;
  nbNonChiffres: number;
  parCategorie: { categorie: LigneBudget['categorie']; centimes: number }[];
  avertissement: string;
}

const JOUR = 86_400_000;
const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const decaler = (iso: string, jours: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + jours * JOUR).toISOString().slice(0, 10);
const euros = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export function vueBudget(etat: Etat, vehiculeId: string, aujourdhui: string, regles: { assurance?: ReglesAssurance; ct: Partial<ReglesCtPeriodique> & { periodiciteAns: number } }): VueBudget {
  const fin = decaler(aujourdhui, 365);
  const lignes: LigneBudget[] = [];
  const ilYAUnAn = decaler(aujourdhui, -365);

  // Assurance : la cotisation indiquée sur l'attestation, sinon vos dépenses d'assurance de l'année écoulée.
  const a = regles.assurance ? vueAssurance(etat, vehiculeId, aujourdhui, regles.assurance) : null;
  const depensesAssurance = assertionsDe(etat, vehiculeId, 'cout.depense').filter((d) => d.valeur.type === 'montant' && d.valeur.categorie === 'assurance' && (d.dateEffet ?? '') >= ilYAUnAn);
  if (a && a.cotisationCentimes !== null && a.fin <= fin) {
    const echeance = a.fin < aujourdhui ? aujourdhui : decaler(a.fin, 1);
    lignes.push({
      id: 'assurance', categorie: 'assurance', libelle: "Renouvellement de l’assurance", centimes: a.cotisationCentimes, mois: echeance.slice(0, 7), base: 'document', documentId: a.documentId,
      explication: `Cotisation indiquée sur l'attestation valable jusqu'au ${dateFr(a.fin)}. Le montant du renouvellement peut changer.`,
    });
  } else if (depensesAssurance.length) {
    const total = depensesAssurance.reduce((s, d) => s + (d.valeur.type === 'montant' ? d.valeur.centimes : 0), 0);
    lignes.push({ id: 'assurance', categorie: 'assurance', libelle: 'Assurance', centimes: total, mois: null, base: 'historique', documentId: null, explication: `Vos dépenses d'assurance des 12 derniers mois (${euros(total)}), reconduites à l'identique.` });
  } else if (!a) {
    lignes.push({ id: 'assurance', categorie: 'assurance', libelle: 'Assurance', centimes: null, mois: null, base: 'non_chiffre', documentId: null, explication: "Aucune attestation ni dépense d’assurance connue." });
  } else if (a.fin <= fin) {
    const echeance = a.fin < aujourdhui ? aujourdhui : decaler(a.fin, 1);
    lignes.push({ id: 'assurance', categorie: 'assurance', libelle: "Renouvellement de l’assurance", centimes: null, mois: echeance.slice(0, 7), base: 'non_chiffre', documentId: a.documentId, explication: `L'attestation (valable jusqu'au ${dateFr(a.fin)}) n'indique pas de cotisation, et aucune dépense d'assurance n'est connue.` });
  }

  // Contrôle technique : seulement si l'échéance tombe dans les 12 mois. Prix connu seulement s'il figure sur un procès-verbal.
  // Même calcul que le cockpit : rythme selon le véhicule, veille de l'anniversaire, 1er contrôle compris.
  const reglesCt = { ...reglesCtParDefaut(), ...regles.ct };
  const profil = profilCt(identite(etat, vehiculeId));
  const regime = regimeCt(profil, reglesCt);
  const ct = vueDernierCt(etat, vehiculeId);
  let echeanceCt: { date: string; libelle: string } | null = null;
  if (regime.dispense) echeanceCt = null;
  else if (ct && (ct.resultat === 'defavorable_majeure' || ct.resultat === 'defavorable_critique')) {
    echeanceCt = { date: ct.dateLimiteContreVisite ?? ajouterMois(ct.dateControlePeriodique, 2), libelle: 'Contre-visite' };
  } else if (ct) {
    echeanceCt = { date: ct.dateValidite ?? echeanceAnniversaire(ct.dateControlePeriodique, regime.periodiciteMois), libelle: 'Contrôle technique' };
  } else {
    const premier = premierCt(profil, reglesCt);
    if (premier) echeanceCt = { date: premier.date, libelle: 'Premier contrôle technique' };
  }
  if (echeanceCt && echeanceCt.date <= fin) {
    const date = echeanceCt.date;
    const prix = assertionsDe(etat, vehiculeId, 'cout.facture').find((c) => assertionsDe(etat, vehiculeId, 'ct.date').some((d) => d.lotId === c.lotId));
    lignes.push({
      id: 'ct', categorie: 'entretien', libelle: echeanceCt.libelle, centimes: prix?.valeur.type === 'montant' ? prix.valeur.centimes : null,
      mois: (date < aujourdhui ? aujourdhui : date).slice(0, 7), base: prix ? 'historique' : 'non_chiffre', documentId: prix?.preuve?.documentId ?? null,
      explication: prix ? `Prix de votre dernier contrôle, échéance le ${dateFr(date)}.` : `Échéance le ${dateFr(date)}. Aucun prix de contrôle dans vos documents.`,
    });
  }

  // Travaux chiffrés par devis et non réalisés.
  const travaux = travauxNonRealises(etat, vehiculeId);
  travaux.forEach((t, i) => lignes.push({
    id: `devis-${i}`, categorie: 'entretien', libelle: t.libelle, centimes: t.centimes, mois: null, base: 'document', documentId: t.documentId,
    explication: `Devis du ${t.date ? dateFr(t.date) : 'date inconnue'}, sans facture de réalisation depuis. À planifier si vous décidez de le faire.`,
  }));

  // Recommandations d'atelier sans devis : listées, jamais chiffrées.
  const couverts = new Set(travaux.flatMap((t) => t.organes));
  for (const c of vueEntretien(etat, vehiculeId, aujourdhui).composants.filter((x) => x.recommandations.length && !couverts.has(x.id))) {
    lignes.push({ id: `reco-${c.id}`, categorie: 'entretien', libelle: c.libelle, centimes: null, mois: null, base: 'non_chiffre', documentId: null, explication: `Recommandé par l'atelier (${[...new Set(c.recommandations.map((r) => r.libelle))].join(' ; ')}), sans devis : à faire chiffrer.` });
  }

  // Énergie : votre rythme de dépense de l'année écoulée, s'il couvre au moins 3 mois.
  const pleins = assertionsDe(etat, vehiculeId, 'energie.plein').filter((p) => p.valeur.type === 'plein' && p.valeur.centimes !== null && p.dateEffet && p.dateEffet >= ilYAUnAn && p.dateEffet <= aujourdhui);
  if (pleins.length >= 3) {
    const premier = pleins.map((p) => p.dateEffet!).sort()[0]!;
    const jours = Math.max(1, (Date.parse(aujourdhui) - Date.parse(premier)) / JOUR);
    if (jours >= 90) {
      const total = pleins.reduce((s, p) => s + (p.valeur.type === 'plein' ? p.valeur.centimes ?? 0 : 0), 0);
      const annuel = Math.round((total * 365) / jours);
      lignes.push({
        id: 'energie', categorie: 'energie', libelle: 'Carburant ou recharge', centimes: annuel, mois: null, base: 'historique', documentId: null,
        explication: `Rythme de vos ${pleins.length} pleins ou recharges depuis le ${dateFr(premier)} (${euros(total)} en ${Math.round(jours / 30.4)} mois), ramené à 12 mois.`,
      });
    }
  }

  const chiffrees = lignes.filter((l) => l.centimes !== null);
  const parCategorie = (['entretien', 'energie', 'assurance'] as const)
    .map((categorie) => ({ categorie, centimes: chiffrees.filter((l) => l.categorie === categorie).reduce((s, l) => s + l.centimes!, 0) }))
    .filter((c) => c.centimes > 0);
  return {
    debut: aujourdhui, fin, lignes,
    totalCentimes: chiffrees.reduce((s, l) => s + l.centimes!, 0),
    nbNonChiffres: lignes.length - chiffrees.length,
    parCategorie,
    avertissement: "Prévision fondée sur vos documents et votre historique. Elle n’anticipe aucune panne et n’inclut pas les dépenses imprévisibles.",
  };
}
