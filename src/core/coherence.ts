import { vueEntretien } from './composants.js';
import { assertionsDe, identite, type Etat } from './etat.js';
import { vueCouts, vueDernierCt, vueKilometrage } from './vues.js';
import { premierCt, profilCt, regimeCt, reglesCtParDefaut } from './reglesCt.js';

/**
 * Contrôle de cohérence du dossier, utile à l'achat comme à la vente.
 * Il porte sur les documents, jamais sur l'état mécanique : aucun point « ok » ne signifie que le véhicule est sain.
 */

export interface PointControle {
  id: string;
  niveau: 'ok' | 'attention' | 'info';
  titre: string;
  detail: string;
}

export interface ControleDossier {
  points: PointControle[];
  /** Part des années couvertes par au moins un document daté, depuis la 1re immatriculation (ou le 1er document). */
  couverture: { premiereAnnee: number; annees: number; couvertes: number; manquantes: string[] } | null;
  avertissement: string;
}

const INTERNES = /^(demarche\.|annonce\.|vehicule\.usage$|entretien\.intervalle$|pense_bete\.)/;
const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const mois = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / (30.44 * 86_400_000);

export function controlerDossier(etat: Etat, vehiculeId: string, aujourdhui: string, trouMaxMois = 18): ControleDossier {
  const points: PointControle[] = [];
  const id = identite(etat, vehiculeId);
  const premiere = id['vehicule.date_premiere_immatriculation']?.valeur as string | undefined;

  // 1. Identité.
  const vin = !!id['vehicule.vin'];
  points.push(
    premiere && vin
      ? { id: 'identite', niveau: 'ok', titre: 'Identité établie', detail: `Carte grise présente : VIN et 1re immatriculation (${dateFr(premiere)}) connus.` }
      : { id: 'identite', niveau: 'attention', titre: 'Identité incomplète', detail: `Manquant : ${[!vin && 'VIN', !premiere && 'date de 1re immatriculation'].filter(Boolean).join(', ')}. Ajoutez la carte grise.` },
  );

  // 2. Contradictions détectées entre documents.
  // Les déclarations internes (démarches, statut, annonce) ne sont pas des documents du véhicule.
  const lotsInternes = new Set([...etat.assertions.values()].filter((a) => INTERNES.test(a.predicat)).map((a) => a.lotId));
  const lots = etat.ordreLots.map((l) => etat.lots.get(l)!).filter((l) => l.vehiculeId === vehiculeId && l.etat !== 'annule' && !lotsInternes.has(l.id));
  const contradictions = lots.flatMap((l) => l.contradictions);
  // Un document importé (photo, PDF), pas une déclaration tapée : seul lui se compare aux autres.
  const docs = lots.filter((l) => etat.documents.get(l.documentId)?.type !== 'texte_libre');
  points.push(
    contradictions.length
      ? { id: 'contradictions', niveau: 'attention', titre: `${contradictions.length} contradiction${contradictions.length > 1 ? 's' : ''} entre documents`, detail: contradictions.join(' ; ') }
      : docs.length === 0
        // Rien d'importé : il n'y a rien à confronter, et le dire « concordant » serait affirmer une vérification qui n'a pas eu lieu.
        ? { id: 'contradictions', niveau: 'info', titre: 'Aucun document à comparer', detail: 'Tout vient de vos déclarations. Des factures ou un procès-verbal de contrôle permettraient de vérifier le dossier.' }
        : { id: 'contradictions', niveau: 'ok', titre: 'Aucune contradiction entre documents', detail: `${id['vehicule.plaque'] && vin ? 'Plaque, VIN et kilométrages' : id['vehicule.plaque'] ? 'Plaque et kilométrages' : vin ? 'VIN et kilométrages' : 'Kilométrages'} concordent sur ${docs.length} document${docs.length > 1 ? 's' : ''} importé${docs.length > 1 ? 's' : ''}.` },
  );

  // 3. Kilométrage.
  const km = vueKilometrage(etat, vehiculeId, aujourdhui);
  if (km.incoherences.length) {
    points.push({ id: 'kilometrage', niveau: 'attention', titre: 'Kilométrage qui recule', detail: `${km.incoherences.join(' ; ')}. À faire expliquer par le vendeur ou l'atelier.` });
  } else if (km.releves.length >= 2) {
    const p = km.releves[0]!;
    const d = km.releves.at(-1)!;
    points.push({ id: 'kilometrage', niveau: 'ok', titre: 'Kilométrage croissant', detail: `${km.releves.length} relevés de ${p.km.toLocaleString('fr-FR')} km (${dateFr(p.date)}) à ${d.km.toLocaleString('fr-FR')} km (${dateFr(d.date)}).` });
  } else {
    points.push({ id: 'kilometrage', niveau: 'info', titre: 'Historique kilométrique trop court', detail: 'Moins de deux relevés : la progression ne peut pas être vérifiée.' });
  }

  // 4. Périodes sans aucun document.
  const datesDocs = [...new Set(
    [...etat.assertions.values()]
      .filter((a) => a.vehiculeId === vehiculeId && a.dateEffet && !INTERNES.test(a.predicat) && etat.lots.get(a.lotId)?.etat !== 'annule' && a.statut !== 'retiree' && a.statut !== 'corrigee')
      .map((a) => a.dateEffet!.slice(0, 10)),
  )].sort();
  const trous: string[] = [];
  for (let i = 1; i < datesDocs.length; i++) {
    if (mois(datesDocs[i - 1]!, datesDocs[i]!) > trouMaxMois) trous.push(`du ${dateFr(datesDocs[i - 1]!)} au ${dateFr(datesDocs[i]!)}`);
  }
  if (premiere && datesDocs[0] && mois(premiere, datesDocs[0]) > trouMaxMois && datesDocs[0] !== premiere) {
    trous.unshift(`de la 1re immatriculation (${dateFr(premiere)}) au ${dateFr(datesDocs[0])}`);
  }
  if (trous.length) {
    points.push({ id: 'trous', niveau: 'info', titre: `${trous.length} période${trous.length > 1 ? 's' : ''} sans document`, detail: `Plus de ${trouMaxMois} mois sans trace : ${trous.join(' ; ')}. Des factures de cette période compléteraient le dossier.` });
  }

  // 5. Historique des contrôles techniques.
  const ctDates = assertionsDe(etat, vehiculeId, 'ct.date').map((a) => a.dateEffet ?? '').filter(Boolean).sort();
  const ctPeriodiques = ctDates.filter((d, i) => i === 0 || mois(ctDates[i - 1]!, d) > 3);
  // Rythme propre au véhicule : 2 ans (voiture, utilitaire), 3 ans (deux-roues), 5 ans (collection), dispense (collection d'avant 1960).
  const reglesCt = reglesCtParDefaut();
  const profil = profilCt(id);
  const regime = regimeCt(profil, reglesCt);
  const echeancePremier = premierCt(profil, reglesCt)?.date;
  const ans = regime.periodiciteMois / 12;
  if (premiere && !regime.dispense && echeancePremier && echeancePremier < aujourdhui) {
    const ecarts: string[] = [];
    for (let i = 1; i < ctPeriodiques.length; i++) {
      if (mois(ctPeriodiques[i - 1]!, ctPeriodiques[i]!) > regime.periodiciteMois + 2) ecarts.push(`${dateFr(ctPeriodiques[i - 1]!)} → ${dateFr(ctPeriodiques[i]!)}`);
    }
    const dernier = ctPeriodiques.at(-1);
    if (!dernier) {
      points.push({ id: 'ct', niveau: 'attention', titre: 'Aucun contrôle technique dans le dossier', detail: `Le 1er contrôle était dû au plus tard le ${dateFr(echeancePremier)} : au moins un procès-verbal est attendu.` });
    } else if (ecarts.length || mois(dernier, aujourdhui) > regime.periodiciteMois) {
      points.push({ id: 'ct', niveau: 'attention', titre: `Contrôles techniques espacés de plus de ${ans} ans`, detail: [ecarts.length ? `Écart${ecarts.length > 1 ? 's' : ''} : ${ecarts.join(' ; ')}` : '', mois(dernier, aujourdhui) > regime.periodiciteMois ? `Dernier contrôle le ${dateFr(dernier)}` : ''].filter(Boolean).join('. ') + '. Un procès-verbal intermédiaire manque peut-être au dossier.' });
    } else {
      points.push({ id: 'ct', niveau: 'ok', titre: 'Contrôles techniques réguliers', detail: `${ctPeriodiques.length} contrôle${ctPeriodiques.length > 1 ? 's' : ''} périodique${ctPeriodiques.length > 1 ? 's' : ''} présent${ctPeriodiques.length > 1 ? 's' : ''}, le dernier le ${dateFr(dernier)}.` });
    }
  }
  const ct = vueDernierCt(etat, vehiculeId);
  const ouverts = ct?.defauts.filter((d) => !d.clos && d.gravite !== 'mineure' && !ct.estContreVisite) ?? [];
  if (ct && (ct.resultat ?? '').startsWith('defavorable') && !ct.estContreVisite) {
    points.push({ id: 'ct-defauts', niveau: 'attention', titre: 'Dernier contrôle défavorable sans contre-visite', detail: `Contrôle du ${dateFr(ct.date)} : ${ouverts.map((d) => d.libelle).join(' ; ') || 'voir le procès-verbal'}.` });
  }
  const mineures = ct?.defauts.filter((d) => d.gravite === 'mineure') ?? [];
  if (mineures.length) {
    points.push({ id: 'ct-mineures', niveau: 'info', titre: `${mineures.length} défaillance${mineures.length > 1 ? 's' : ''} mineure${mineures.length > 1 ? 's' : ''} au dernier contrôle`, detail: mineures.map((d) => d.libelle).join(' ; ') });
  }

  // 6. Factures et paiements.
  const couts = vueCouts(etat, vehiculeId);
  if (couts.nbFactures) {
    points.push({ id: 'factures', niveau: 'info', titre: `${couts.nbFactures} facture${couts.nbFactures > 1 ? 's' : ''} d'entretien`, detail: `${(couts.factureCentimes / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} facturés. La mention « acquittée » est une déclaration de l'atelier, pas une preuve de paiement.` });
  } else {
    points.push({ id: 'factures', niveau: 'attention', titre: "Aucune facture d’entretien", detail: "Sans facture, l’entretien du véhicule ne peut pas être retracé." });
  }

  // 7. Interventions répétées sur un même organe : signalées comme question à poser, jamais interprétées.
  const entretien = vueEntretien(etat, vehiculeId, aujourdhui);
  const repetes = entretien.composants.filter((c) => c.nbInterventions >= 2 && c.id !== 'vidange' && c.id !== 'balais' && c.id !== 'filtre_air' && c.id !== 'filtre_habitacle');
  if (repetes.length) {
    points.push({ id: 'repetitions', niveau: 'info', titre: 'Interventions répétées', detail: `${repetes.map((c) => `${c.libelle} (${c.nbInterventions} fois)`).join(' ; ')}. Une question à poser au vendeur ou à l'atelier, pas un diagnostic.` });
  }
  const recos = entretien.composants.flatMap((c) => c.recommandations.map((r) => r.libelle));
  if (recos.length) {
    points.push({ id: 'recommandations', niveau: 'info', titre: `${recos.length} recommandation${recos.length > 1 ? 's' : ''} d'atelier sans suite prouvée`, detail: [...new Set(recos)].join(' ; ') });
  }

  // Couverture par année.
  let couverture: ControleDossier['couverture'] = null;
  const debut = premiere ?? datesDocs[0];
  if (debut) {
    const anDebut = Number(debut.slice(0, 4));
    const anFin = Number(aujourdhui.slice(0, 4));
    const annees = new Set(datesDocs.map((d) => d.slice(0, 4)));
    const manquantes: string[] = [];
    for (let a = anDebut; a <= anFin; a++) if (!annees.has(String(a))) manquantes.push(String(a));
    couverture = { premiereAnnee: anDebut, annees: anFin - anDebut + 1, couvertes: anFin - anDebut + 1 - manquantes.length, manquantes };
  }

  return {
    points,
    couverture,
    avertissement: "Ce contrôle porte sur la cohérence des documents, pas sur l’état du véhicule. Seule une inspection par un professionnel renseigne sur son état réel.",
  };
}
