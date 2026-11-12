# Cockpit automobile

Nom interne du projet. L'application construit la mémoire fiable et prouvée d'un véhicule à partir de ses documents : l'utilisateur ajoute une carte grise, une facture ou un procès-verbal de contrôle technique, et le cockpit en déduit la chronologie, les dépenses, les échéances et la prochaine action, chacune expliquée et rattachée à sa preuve.

Document d'architecture : [Cockpit automobile — Architecture et plan MVP](https://claude.ai/artifact/1bF3BcgP6BLFowvERb9kpN).

## État : phase 41, application locale installable

Tout tourne sur l'ordinateur, sans compte et sans API payante. Le serveur n'écoute que `127.0.0.1`.

- **Documents reconnus** : carte grise française, facture d'atelier, devis, procès-verbal de contrôle technique et de contre-visite, attestation d'assurance, ticket de carburant ou de recharge, relevé CSV de pleins. PDF texte, PDF scanné, photo (JPEG, PNG, WebP) ou `.txt`.
- **Lecture optique locale** (Tesseract, français) : chaque information lue sur une photo est encadrée sur l'image d'origine, et sa confiance est réduite selon la qualité de lecture.
- **Saisie en langage naturel**, au clavier ou en dictée du navigateur : « plein 42 L 76,50 € à 88 500 km », « péage 23,40 € », « 91 200 km », « bruit à l'avant en tournant » (gardé comme observation, jamais diagnostiqué).
- **Espaces principaux** : Cockpit (action prioritaire expliquée, échéances, kilométrage, KPI), Historique (frise filtrable, chaque fait ouvre sa preuve surlignée), Coûts (par catégorie et par année, paiements confirmés distincts des « acquittée »), Énergie (consommation plein-à-plein, prix), Dossier (export ZIP complet ou vendeur).
- **Entretien** : chaque organe (freins, pneus, vidange, distribution…) daté par sa dernière facture ; recommandations d'atelier closes par une facture postérieure ; repères généraux larges, le carnet du constructeur faisant foi.
- **Contrôle du dossier** : identité, contradictions, kilométrage, périodes sans document, régularité des contrôles techniques. Il porte sur les documents, jamais sur l'état du véhicule.
- **Pneus** : profondeur et pression saisies en langage naturel (« profondeur pneus AVG 3 mm », « pression avant 2,4 bar »), vue de dessus du véhicule, minimum légal appliqué à vos mesures, saison montée et période de la loi Montagne.
- **Freins** : épaisseur des plaquettes et des disques (avec le minimum gravé), teneur en eau du liquide, saisies en langage naturel et comparées à des repères sourcés.
- **Mon garage** : tous les véhicules d'un coup d'œil, le plus urgent en premier.
- **Achat d'occasion** : un véhicule « à l'étude » à partir des documents du vendeur, avec le kilométrage annoncé confronté aux relevés, les questions à poser, les travaux déjà chiffrés, le coût total et la comparaison des annonces ; « Je l'ai acheté » ouvre la démarche d'achat.
- **Démarches guidées** : vente, achat d'occasion, changement d'adresse, sinistre (délai en jours ouvrés), destruction du véhicule. Une étape n'est « prouvée » qu'avec un document ; l'application n'effectue aucune démarche.
- **Rappels et agenda** : les échéances de tout le garage sont regroupées dans Mon garage. Elles s'exportent en fichier `.ics`, avec un rappel 14 jours avant, par véhicule ou pour tout le garage. Une notification locale du navigateur peut être activée.
- **Assurance** : l'attestation donne l'assureur, le contrat (masqué) et la période. Une attestation expirée appelle la suivante, sans affirmer que le véhicule n'est plus assuré.
- **Crit'Air** : la classe probable est déduite de la carte grise (énergie, norme Euro V.9, date). L'application s'abstient si l'énergie est inconnue et rappelle que seule la vignette officielle fait foi.
- **Effacement définitif vérifiable** : un document ou un véhicule entier peut être effacé. Les originaux sont supprimés et le contenu est réécrit dans le journal. Une recherche dans les octets de la base confirme qu'il n'en reste rien.
- **Budget des 12 prochains mois** : cotisation d'assurance, devis non réalisés, contrôle technique et rythme de dépense en énergie. Chaque ligne indique si elle repose sur un document ou sur votre historique, et les postes sans montant connu restent « non chiffrés ».
- **Coût total de possession** : prix d'achat déclaré (ou dépense « achat »), dépenses connues depuis l'achat, valeur de revente estimée par vous. Le résultat donne le coût net, par mois et par kilomètre, et dit ce qu'il manque pour le compléter.
- **Recherche instantanée** (Ctrl+K ou /) : véhicules, informations extraites et texte des documents, sans accents ni casse. Chaque résultat ouvre sa preuve. Le nom du titulaire et le numéro de contrat ne sont jamais affichés, le VIN est masqué.
- **Sauvegarde complète** : le journal et les originaux sont réunis dans un ZIP avec les empreintes SHA-256. La restauration se fait dans un espace vide, après vérification de chaque empreinte.
- **Instantanés automatiques** : une copie complète par jour d'activité, gardée dans le dossier de données (les 7 dernières). Un effacement définitif les supprime toutes, puis en refait une sans le document effacé.
- **Carnet d'entretien imprimable** : interventions facturées, contrôles techniques, état des organes, mesures et échéances sur une page A4, avec des lignes vierges à compléter au garage (Ctrl+P pour un PDF).
- **Rappels d'entretien personnalisés** : chaque organe peut recevoir votre propre intervalle (mois et/ou km), qui remplace le repère général. La prochaine échéance est calculée depuis la dernière facture et rejoint l'agenda et les notifications.
- **Bilan de l'année** : kilomètres mesurés entre relevés réels (période affichée), dépenses par poste comparées à l'année précédente, énergie, interventions et contrôles.
- **Comparer des véhicules** : deux à quatre véhicules côte à côte (coûts, consommation, budget, entretien, contrôle technique), la valeur la plus basse signalée.
- **Import d'un dossier entier** : sous-dossiers compris, formats non lus ignorés, progression, arrêt, récapitulatif et annulation de tout l'import en un clic.
- **Guide « Découvrir »** : chaque fonctionnalité présentée avec un bouton pour l'essayer.
- **Accessibilité** : audit axe-core sans violation sur toutes les pages en thème clair et sombre, navigation complète au clavier (lien d'évitement, boîtes de dialogue avec Échap et focus confiné).
- **Application installable** (Chrome, Edge) : icône, fenêtre dédiée, raccourcis. Le service worker ne met en cache que l'interface, jamais les données ; si le serveur local est arrêté, une page explique comment le démarrer.
- **Énergie** : consommation habituelle (médiane), pleins inhabituels signalés sans diagnostic, prix payé, dépenses sur 12 mois.
- **Partage de consultation** : lien en lecture seule, sections choisies, expiration et coupure d'un clic ; ni VIN ni original ; seul le nombre de consultations est noté.
- **Mes ateliers** : garages et centres de contrôle tirés des documents, visites, travaux et montants facturés, sans avis ni classement.
- **Bilan annuel imprimable** : depuis la carte Bilan (page Coûts), une page autonome à enregistrer en PDF ; postes comparés à l'année précédente, interventions, contrôles.
- **Rapprochement bancaire** : un relevé CSV (formats français et anglais, en-têtes variés) est comparé aux factures sans paiement prouvé ; l'utilisateur confirme chaque ligne. Le relevé n'est ni écrit sur disque ni journalisé ; seul un libellé masqué est gardé pour la ligne confirmée.
- **Agenda du garage** : calendrier mensuel de toutes les échéances des véhicules possédés (2 ans), liste accessible du mois, export .ics.
- **Notifications locales** (sur demande, page Agenda) : échéance à 7 jours puis dépassée, une fois chacune ; seulement le libellé et le modèle du véhicule, sans plaque ; aucun service externe.
- **Pense-bêtes** : notes datées ou à un kilométrage, dans les échéances et l'agenda ; marquées faites par vous seul, annulables.
- **Version mobile** : la navigation reste en haut de l'écran et les colonnes s'empilent.
- **Thème** clair, sombre ou celui du système.
- **Validation** : file des documents et informations en attente, rattachement à un véhicule, annulation d'un document en un clic.
- **Dossier vendeur caviardé** : nom, adresse, VIN, IBAN, téléphone et e-mail sont recouverts sur les originaux (pixels remplacés sur les photos) ; un aperçu « Version partagée » montre ce que recevra l'acheteur. La carte grise n'est jamais incluse.
- **Pas encore** : pays autres que la France, interface en anglais.

## Version téléphone

`npm run build:telephone` produit `web/dist-telephone/`, une application web installable qui fonctionne **entièrement sur le téléphone**, sans serveur :

- le même cœur que sur l'ordinateur (`src/app/`) tourne dans la page ;
- journal et documents sont gardés dans IndexedDB, sur l'appareil, et le navigateur est prié de ne pas les effacer (`navigator.storage.persist`) ;
- les photos sont prises avec l'appareil photo (bouton « Photographier »), remises à l'endroit et réduites, puis lues par tesseract.js dans le navigateur ;
- le moteur OCR et le modèle français sont servis avec l'application (`/ocr/`) : aucune image et aucun document ne partent sur le réseau ;
- le service worker garde l'interface pour fonctionner hors ligne, et relaie au moteur de la page les images et les liens `/api/` (originaux, exports, pages imprimables), sans jamais mettre leur réponse en cache ;
- le partage par lien reste réservé à l'ordinateur, faute de serveur pour répondre.

Hébergement (Cloudflare Pages, choisi par Ben) : branche publiée `telephone`, commande de build `npm run build:telephone`, dossier de sortie `web/dist-telephone`, Node 22 (`.nvmrc`). Les en-têtes de sécurité (CSP sans aucune ressource tierce, `noindex`) sont dans `web/public/_headers`.

Pour l'essayer : `npm run dev:telephone`, puis ouvrir http://localhost:5174. Pour l'utiliser sur un téléphone, les fichiers de `web/dist-telephone/` doivent être hébergés en HTTPS. Ce sont uniquement le code et le modèle OCR, jamais vos données.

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
| Journal append-only : l'undo ajoute une entrée (verrouillé par des triggers SQLite) ; seule exception, l'effacement définitif demandé par l'utilisateur, tracé et vérifié | `src/core/journal.ts`, `Cockpit.effacerDocuments` |
| L'état affiché est recalculé à partir du journal | `src/core/etat.ts`, `src/core/vues.ts` |
| Premier document → véhicule proposé, confirmé une seule fois ; ensuite rattachement automatique si plaque ou VIN identique, un seul candidat, aucune contradiction | `src/core/cockpit.ts` |
| Seuil d'application automatique par prédicat ; paiements et clôtures de défauts jamais automatiques | `src/core/catalogue.ts` |
| « Acquittée » reste une déclaration du garage, jamais un paiement confirmé | `facture.mention_acquittee` |
| Un symptôme reste une observation, sans diagnostic | `observation.symptome` |
| Une estimation de kilométrage n'est jamais enregistrée | `vueKilometrage` |
| Règles par pays en données versionnées, avec source et nature | `packs/fr/pack.json`, `src/rules/moteur.ts` |
| Abstention : document non reconnu → rien n'est appliqué | `src/extraction/classifier.ts` |
| Dossier vendeur sans identité, VIN partiel, originaux caviardés ; carte grise et attestation d'assurance exclues | `src/export.ts`, `src/caviardage.ts` |
| Sauvegarde vérifiable par empreintes, restauration sans écrasement | `src/sauvegarde.ts` |
| Instantanés quotidiens locaux, purgés à chaque effacement | `src/instantanes.ts` |
| Cœur portable (ordinateur et téléphone) : stockage, empreintes, PNG et lecture des documents fournis par la plateforme ; un test vérifie qu'il se construit pour le navigateur | `src/app/`, `src/plateforme/` |

Les règles du pack France portent `aVerifier: true` : leurs références doivent être relues contre les textes officiels avant toute diffusion.

## Vérifier

```sh
npm run check   # typecheck (serveur et interface), tests, build de l'interface
```

Les documents de `tests/fixtures/` sont fictifs.
