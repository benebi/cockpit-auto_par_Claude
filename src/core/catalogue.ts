import type { Sensibilite } from './types.js';

export interface DefinitionPredicat {
  libelle: string;
  sensibilite: Sensibilite;
  /** Confiance minimale pour une application automatique. */
  seuilAuto: number;
  /** Jamais appliqué automatiquement : exige une preuve contrôlée ou une confirmation. */
  jamaisAuto?: boolean;
  /** Une seule valeur courante (identité) ou une série (relevés, montants). */
  cardinalite: 'unique' | 'multiple';
}

/**
 * Catalogue versionné des prédicats. Les identifiants sont neutres ; seuls les
 * libellés dépendent de la langue. Ajouter un sujet = ajouter une entrée ici,
 * jamais une table.
 */
export const VERSION_CATALOGUE = '2026.11.0';

export const CATALOGUE: Record<string, DefinitionPredicat> = {
  'vehicule.plaque': { libelle: 'Immatriculation', sensibilite: 'identifiant_vehicule', seuilAuto: 0.95, cardinalite: 'unique' },
  'vehicule.vin': { libelle: 'Numéro VIN', sensibilite: 'identifiant_vehicule', seuilAuto: 0.95, cardinalite: 'unique' },
  'vehicule.marque': { libelle: 'Marque', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'unique' },
  'vehicule.modele': { libelle: 'Modèle', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'unique' },
  'vehicule.date_premiere_immatriculation': { libelle: '1re immatriculation', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'unique' },
  'vehicule.energie': { libelle: 'Énergie', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'unique' },
  'vehicule.norme_euro': { libelle: 'Norme Euro', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'unique' },
  // Catégorie européenne (champ J : M1, N1, L3e…) et genre national (J.1 : VP, CTTE, MTL…) : ils fixent les règles du contrôle technique et du Crit'Air.
  'vehicule.categorie': { libelle: 'Catégorie du véhicule', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'unique' },
  'vehicule.genre': { libelle: 'Genre national', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'unique' },
  'vehicule.collection': { libelle: 'Véhicule de collection', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'unique' },
  'titulaire.nom': { libelle: 'Titulaire', sensibilite: 'identite', seuilAuto: 0.9, cardinalite: 'unique' },
  'odometre.releve': { libelle: 'Kilométrage', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'multiple' },
  'document.date': { libelle: 'Date du document', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'multiple' },
  'atelier.nom': { libelle: 'Atelier', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  // Coordonnées imprimées sous le nom de l'atelier ou du centre : rapportées telles quelles, pour le prochain rendez-vous.
  'atelier.adresse': { libelle: 'Adresse de l’atelier', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'atelier.telephone': { libelle: 'Téléphone de l’atelier', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'atelier.site': { libelle: 'Site de l’atelier', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'cout.facture': { libelle: 'Montant facturé', sensibilite: 'financier', seuilAuto: 0.9, cardinalite: 'multiple' },
  'cout.devis': { libelle: 'Montant du devis', sensibilite: 'financier', seuilAuto: 0.9, cardinalite: 'multiple' },
  // « Acquittée » sur une facture reste une déclaration du vendeur, jamais un paiement.
  'facture.mention_acquittee': { libelle: 'Mention « acquittée »', sensibilite: 'financier', seuilAuto: 0.9, cardinalite: 'multiple' },
  'paiement.confirme': { libelle: 'Paiement confirmé', sensibilite: 'financier', seuilAuto: 1, jamaisAuto: true, cardinalite: 'multiple' },
  'operation.realisee': { libelle: 'Opération réalisée', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'recommandation.atelier': { libelle: 'Recommandation atelier', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'ct.date': { libelle: 'Date du contrôle technique', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'multiple' },
  'ct.resultat': { libelle: 'Résultat du contrôle technique', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'multiple' },
  'ct.nature': { libelle: 'Nature du contrôle', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'multiple' },
  'ct.centre': { libelle: 'Centre de contrôle', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'ct.centre.adresse': { libelle: 'Adresse du centre de contrôle', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'ct.centre.telephone': { libelle: 'Téléphone du centre de contrôle', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'ct.centre.site': { libelle: 'Site du centre de contrôle', sensibilite: 'technique', seuilAuto: 0.7, cardinalite: 'multiple' },
  'ct.defaut': { libelle: 'Défaillance constatée', sensibilite: 'technique', seuilAuto: 0.85, cardinalite: 'multiple' },
  // Depuis 2026, le contrôle consulte les rappels graves des constructeurs (airbags Takata) : « arret_immediat » pour un
  // rappel « stop drive » non réparé (défaillance critique), « rappel_grave » pour une simple mention sur le procès-verbal.
  'ct.rappel_constructeur': { libelle: 'Rappel du constructeur signalé au contrôle', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'multiple' },
  'ct.date_limite_contre_visite': { libelle: 'Date limite de contre-visite', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'multiple' },
  // « Prochain contrôle avant le … » d'un procès-verbal favorable : la date du procès-verbal fait foi.
  'ct.date_validite': { libelle: 'Prochain contrôle à faire avant le', sensibilite: 'technique', seuilAuto: 0.9, cardinalite: 'multiple' },
  // Une facture peut proposer la clôture d'un défaut, jamais la déclarer seule.
  'ct.defaut_clos': { libelle: 'Défaillance réparée', sensibilite: 'technique', seuilAuto: 1, jamaisAuto: true, cardinalite: 'multiple' },
  'energie.plein': { libelle: 'Plein ou recharge', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'multiple' },
  'assurance.assureur': { libelle: 'Assureur', sensibilite: 'administratif', seuilAuto: 0.8, cardinalite: 'multiple' },
  'assurance.contrat': { libelle: "Numéro de contrat d’assurance", sensibilite: 'identite', seuilAuto: 0.85, cardinalite: 'multiple' },
  'assurance.debut': { libelle: "Début de validité de l’attestation d’assurance", sensibilite: 'administratif', seuilAuto: 0.9, cardinalite: 'multiple' },
  'assurance.fin': { libelle: "Fin de validité de l’attestation d’assurance", sensibilite: 'administratif', seuilAuto: 0.9, cardinalite: 'multiple' },
  'assurance.cotisation': { libelle: "Cotisation annuelle indiquée", sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  // Avis de contravention : ce que dit l'avis. Les montants ne sont pas des dépenses tant que le paiement n'est pas indiqué.
  'contravention.numero': { libelle: "Numéro de l’avis de contravention", sensibilite: 'identite', seuilAuto: 0.85, cardinalite: 'multiple' },
  'contravention.date_infraction': { libelle: "Date de l’infraction", sensibilite: 'administratif', seuilAuto: 0.85, cardinalite: 'multiple' },
  'contravention.date_envoi': { libelle: "Date d’envoi de l’avis", sensibilite: 'administratif', seuilAuto: 0.85, cardinalite: 'multiple' },
  'contravention.infraction': { libelle: 'Infraction indiquée', sensibilite: 'administratif', seuilAuto: 0.8, cardinalite: 'multiple' },
  'contravention.montant_minore': { libelle: 'Amende minorée indiquée', sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  'contravention.montant_forfaitaire': { libelle: 'Amende forfaitaire indiquée', sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  'contravention.montant_majore': { libelle: 'Amende majorée indiquée', sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  'contravention.points': { libelle: 'Points en jeu', sensibilite: 'administratif', seuilAuto: 0.85, cardinalite: 'multiple' },
  // Avis de paiement d'un forfait post-stationnement (FPS) : une redevance de la commune, pas une amende.
  'stationnement.numero': { libelle: "Numéro de l’avis de paiement (stationnement)", sensibilite: 'identite', seuilAuto: 0.85, cardinalite: 'multiple' },
  'stationnement.date_constat': { libelle: 'Date du stationnement constaté', sensibilite: 'administratif', seuilAuto: 0.85, cardinalite: 'multiple' },
  'stationnement.date_avis': { libelle: "Date de l’avis de paiement", sensibilite: 'administratif', seuilAuto: 0.85, cardinalite: 'multiple' },
  'stationnement.date_limite': { libelle: 'Date limite de paiement indiquée', sensibilite: 'administratif', seuilAuto: 0.85, cardinalite: 'multiple' },
  'stationnement.lieu': { libelle: 'Lieu du stationnement', sensibilite: 'administratif', seuilAuto: 0.8, cardinalite: 'multiple' },
  'stationnement.montant': { libelle: 'Forfait de post-stationnement indiqué', sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  'stationnement.montant_minore': { libelle: 'Forfait minoré indiqué', sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  'stationnement.suite': { libelle: "Suite donnée à l’avis de stationnement", sensibilite: 'administratif', seuilAuto: 1, cardinalite: 'multiple' },
  'contravention.suite': { libelle: "Suite donnée à l’avis", sensibilite: 'administratif', seuilAuto: 1, cardinalite: 'multiple' },
  'achat.prix': { libelle: "Prix d’achat", sensibilite: 'financier', seuilAuto: 1, cardinalite: 'multiple' },
  'achat.date': { libelle: "Date d’achat", sensibilite: 'financier', seuilAuto: 1, cardinalite: 'multiple' },
  'revente.estimation': { libelle: 'Valeur de revente estimée', sensibilite: 'financier', seuilAuto: 1, cardinalite: 'multiple' },
  'cout.depense': { libelle: 'Dépense', sensibilite: 'financier', seuilAuto: 0.85, cardinalite: 'multiple' },
  'demarche.ouverte': { libelle: 'Démarche commencée', sensibilite: 'administratif', seuilAuto: 1, cardinalite: 'multiple' },
  'demarche.etape_declaree': { libelle: 'Étape déclarée faite', sensibilite: 'administratif', seuilAuto: 1, cardinalite: 'multiple' },
  'demarche.etape_prouvee': { libelle: 'Étape prouvée par un document', sensibilite: 'administratif', seuilAuto: 1, cardinalite: 'multiple' },
  'pneu.mesure': { libelle: 'Mesure de pneu', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'multiple' },
  'pneu.montage': { libelle: 'Montage de pneus', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'multiple' },
  'frein.mesure': { libelle: 'Mesure de freinage', sensibilite: 'technique', seuilAuto: 0.8, cardinalite: 'multiple' },
  // Lu sur une étiquette d'atelier : toujours proposé, jamais appliqué d'office.
  'entretien.prochain_annonce': { libelle: "Prochain entretien annoncé par l'atelier", sensibilite: 'technique', seuilAuto: 1, jamaisAuto: true, cardinalite: 'multiple' },
  'entretien.intervalle': { libelle: "Rappel d’entretien personnalisé", sensibilite: 'technique', seuilAuto: 1, cardinalite: 'multiple' },
  'usage.km_annuel': { libelle: 'Kilomètres par an (indiqués)', sensibilite: 'technique', seuilAuto: 1, cardinalite: 'unique' },
  'entretien.historique_inconnu': { libelle: 'Date inconnue pour', sensibilite: 'technique', seuilAuto: 1, cardinalite: 'multiple' },
  'pense_bete.note': { libelle: 'Note', sensibilite: 'technique', seuilAuto: 1, cardinalite: 'multiple' },
  'pense_bete.fait': { libelle: 'Note faite', sensibilite: 'technique', seuilAuto: 1, cardinalite: 'multiple' },
  'vehicule.usage': { libelle: 'Statut du véhicule', sensibilite: 'administratif', seuilAuto: 1, cardinalite: 'multiple' },
  'annonce.prix': { libelle: "Prix demandé dans l’annonce", sensibilite: 'financier', seuilAuto: 1, cardinalite: 'multiple' },
  'annonce.kilometrage': { libelle: "Kilométrage annoncé par le vendeur", sensibilite: 'technique', seuilAuto: 1, cardinalite: 'multiple' },
  'observation.symptome': { libelle: 'Symptôme observé', sensibilite: 'technique', seuilAuto: 0.5, cardinalite: 'multiple' },
};

export function definition(predicat: string): DefinitionPredicat {
  const def = CATALOGUE[predicat];
  if (!def) throw new Error(`Prédicat absent du catalogue : ${predicat}`);
  return def;
}
