/**
 * Défauts d'affichage déjà signalés au fil « interface » le 13/11/2026 (voir tailles.e2e.ts).
 * Chaque ligne est un morceau du message « page : défaut ». À retirer dès que le défaut est corrigé.
 */
export const CONNUS: string[] = [
  // Cockpit, toutes tailles : le motif et le montant d'un avis sont coupés en hauteur (dernière ligne illisible).
  'cockpit : texte coupé en hauteur : div.raison',
  'cockpit : texte coupé en hauteur : span.petit « Amende minorée',
  // Cockpit, texte agrandi à 130 % : libellés et valeurs des tuiles du haut tronqués.
  'cockpit : texte tronqué : span.petit « Compteur',
  'cockpit : texte tronqué : span.petit « Échéance',
  'cockpit : texte tronqué : span.petit « Dépenses',
  'cockpit : texte tronqué : strong',
  // Texte agrandi : le titre de la barre du haut (« Cockpit · PEUGEOT 308 ») est rogné par son cadre.
  'rogné par son cadre : h1',
  // Dossier, petit écran ou texte agrandi : noms de documents coupés par « … ».
  'dossier : texte tronqué : span.ligne-liste-titre',
  // Paysage : la feuille dépasse la hauteur de l'écran, la saisie d'une note est impossible clavier ouvert.
  'feuille Ajouter : bouton Fermer hors de l’écran',
  'clavier : note, clavier ouvert',
  'historique : champ « Rechercher dans l’historique » caché, clavier ouvert',
  'ateliers : champ « SELECT » caché, clavier ouvert',
];
