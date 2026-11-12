# Cockpit automobile

Nom interne du projet. L'application construit la mémoire fiable et prouvée d'un véhicule à partir de ses documents : l'utilisateur ajoute une carte grise, une facture ou un procès-verbal de contrôle technique, et le cockpit en déduit la chronologie, les dépenses, les échéances et la prochaine action, chacune expliquée et rattachée à sa preuve.

Document d'architecture : [Cockpit automobile — Architecture et plan MVP](https://claude.ai/artifact/1bF3BcgP6BLFowvERb9kpN).

## État : phase 2, application locale avec interface

Tout tourne sur l'ordinateur, sans compte et sans API payante. Le serveur n'écoute que `127.0.0.1`.

- **Documents reconnus** : carte grise française, facture d'atelier, devis, procès-verbal de contrôle technique et de contre-visite, ticket de carburant ou de recharge, relevé CSV de pleins. PDF texte, PDF scanné, photo (JPEG, PNG, WebP) ou `.txt`.
- **Lecture optique locale** (Tesseract, français) : chaque information lue sur une photo est encadrée sur l'image d'origine, et sa confiance est réduite selon la qualité de lecture.
- **Saisie en langage naturel**, au clavier ou en dictée du navigateur : « plein 42 L 76,50 € à 88 500 km », « péage 23,40 € », « 91 200 km », « bruit à l'avant en tournant » (gardé comme observation, jamais diagnostiqué).
- **Espaces principaux** : Cockpit (action prioritaire expliquée, échéances, kilométrage, KPI), Historique (frise filtrable, chaque fait ouvre sa preuve surlignée), Coûts (par catégorie et par année, paiements confirmés distincts des « acquittée »), Énergie (consommation plein-à-plein, prix), Dossier (export ZIP complet ou vendeur).
- **Entretien** : chaque organe (freins, pneus, vidange, distribution…) daté par sa dernière facture ; recommandations d'atelier closes par une facture postérieure ; repères généraux larges, le carnet du constructeur faisant foi.
- **Contrôle du dossier** : identité, contradictions, kilométrage, périodes sans document, régularité des contrôles techniques. Il porte sur les documents, jamais sur l'état du véhicule.
- **Pneus** : profondeur et pression saisies en langage naturel (« profondeur pneus AVG 3 mm », « pression avant 2,4 bar »), vue de dessus du véhicule, minimum légal appliqué à vos mesures, saison montée et période de la loi Montagne.
- **Freins** : épaisseur des plaquettes et des disques (avec le minimum gravé), teneur en eau du liquide, saisies en langage naturel et comparées à des repères sourcés.
- **Mon garage** : tous les véhicules d'un coup d'œil, le plus urgent en premier.
- **Achat d'occasion** : un véhicule « à l'étude » à partir des documents du vendeur, avec le kilométrage annoncé confronté aux relevés, les questions à poser, les travaux déjà chiffrés, le coût total et la comparaison des annonces ; « Je l'ai acheté » ouvre la démarche d'achat.
- **Démarches guidées** : vente, achat d'occasion, changement d'adresse. Une étape n'est « prouvée » qu'avec un document ; l'application n'effectue aucune démarche.
- **Agenda** : les échéances s'exportent en fichier `.ics`, avec un rappel 14 jours avant.
- **Thème** clair, sombre ou celui du système.
- **Validation** : file des documents et informations en attente, rattachement à un véhicule, annulation d'un document en un clic.
- **Dossier vendeur caviardé** : nom, adresse, VIN, IBAN, téléphone et e-mail sont recouverts sur les originaux (pixels remplacés sur les photos) ; un aperçu « Version partagée » montre ce que recevra l'acheteur. La carte grise n'est jamais incluse.
- **Pas encore** : pays autres que la France, notifications.

## Démarrer

Node.js 22.13 ou plus récent.

```sh
npm install
npm run app
```

Ouvrez ensuite http://localhost:4317. Sur l'écran d'accueil, « Essayer avec des données de démonstration » charge trois véhicules fictifs (une Peugeot 308 diesel, une Renault Zoé électrique et une Citroën C3 à l’étude avant achat). Vous pouvez aussi glisser vos propres documents n'importe où dans la fenêtre.

Les données sont écrites dans `./.cockpit-data` (option `--donnees <dossier>` ou variable `COCKPIT_DONNEES`) : `journal.db` (SQLite) et `coffre/` (originaux nommés par leur empreinte SHA-256). Pour repartir de zéro, supprimez ce dossier.

Développement de l'interface avec rechargement à chaud : `npm run serveur` dans un terminal, `npm run dev:web` dans un autre.

La ligne de commande de la phase 1 reste disponible :

```sh
npm run cockpit -- importer ~/Documents/voiture/*.pdf
npm run cockpit -- cockpit
npm run cockpit -- exporter ~/Bureau/dossier-vendeur --vendeur
npm run cockpit -- aide
```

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
npm run check   # typecheck (serveur et interface), tests, build de l'interface
```

Les documents de `tests/fixtures/` sont fictifs.
