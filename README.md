# Cockpit automobile

Nom interne du projet. L'application construit la mémoire fiable et prouvée d'un véhicule à partir de ses documents : l'utilisateur ajoute une carte grise, une facture ou un procès-verbal de contrôle technique, et le cockpit en déduit la chronologie, les dépenses, les échéances et la prochaine action, chacune expliquée et rattachée à sa preuve.

Document d'architecture : [Cockpit automobile — Architecture et plan MVP](https://claude.ai/artifact/1bF3BcgP6BLFowvERb9kpN).

## État : phase 1, prototype local

Tout tourne sur l'ordinateur, sans compte, sans serveur et sans API payante.

- **Documents reconnus** : carte grise française, facture d'atelier, devis, procès-verbal de contrôle technique (PDF contenant du texte ou fichier `.txt`), saisie libre (« 87 452 km », « vibration au freinage »).
- **Pas encore** : photos et scans (OCR), dictée, e-mail, interface graphique, pays autres que la France.

## Démarrer

Node.js 22.13 ou plus récent.

```sh
npm install
npm run cockpit -- importer ~/Documents/voiture/*.pdf
npm run cockpit -- confirmer-vehicule <id affiché>
npm run cockpit -- cockpit
npm run cockpit -- historique
npm run cockpit -- exporter ~/Bureau/dossier-vendeur --vendeur
npm run cockpit -- aide
```

Les données sont écrites dans `./.cockpit-data` (option `--donnees <dossier>`) : `journal.db` (SQLite) et `coffre/` (originaux nommés par leur empreinte SHA-256).

## Principes appliqués dans le code

| Principe | Où |
| --- | --- |
| Chaque information est une assertion datée avec preuve, méthode, confiance et statut | `src/core/types.ts` |
| Journal append-only : l'undo ajoute une entrée, rien n'est effacé (verrouillé par des triggers SQLite) | `src/core/journal.ts` |
| L'état affiché est recalculé à partir du journal | `src/core/etat.ts`, `src/core/vues.ts` |
| Premier document → véhicule proposé, confirmé une seule fois ; ensuite rattachement automatique si plaque ou VIN identique, un seul candidat, aucune contradiction | `src/core/cockpit.ts` |
| Seuil d'application automatique par prédicat ; paiements et clôtures de défauts jamais automatiques | `src/core/catalogue.ts` |
| « Acquittée » reste une déclaration du garage, jamais un paiement confirmé | `facture.mention_acquittee` |
| Un symptôme reste une observation, sans diagnostic | `observation.symptome` |
| Une estimation de kilométrage n'est jamais enregistrée | `vueKilometrage` |
| Règles par pays en données versionnées, avec source et nature | `packs/fr/pack.json`, `src/rules/moteur.ts` |
| Abstention : document non reconnu → rien n'est appliqué | `src/extraction/classifier.ts` |
| Dossier vendeur sans identité, VIN partiel, sans originaux tant que le caviardage n'existe pas | `src/export.ts` |

Les règles du pack France portent `aVerifier: true` : leurs références doivent être relues contre les textes officiels avant toute diffusion.

## Vérifier

```sh
npm run check   # typecheck + tests
```

Les documents de `tests/fixtures/` sont fictifs.
