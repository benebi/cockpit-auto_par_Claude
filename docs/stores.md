# Application pour les stores (Android et iPhone)

La version téléphone (`npm run build:telephone`) est emballée telle quelle par [Capacitor](https://capacitorjs.com) :
même interface, même lecture des documents, mêmes données, toutes sur le téléphone. Aucun serveur, aucun compte.
La version web n'est pas modifiée : dans un navigateur, `estNatif()` est faux et rien de natif n'est chargé.

État : **prototype**. Rien n'est publié. Les projets `android/` et `ios/` sont générés ; ils n'ont pas encore été
compilés ni essayés sur un téléphone.

## Ce qui change dans l'application installée

| Sujet | Web | Application installée |
| --- | --- | --- |
| Rappels | fichier calendrier (.ics) | notifications programmées dans le téléphone, 4 puis 2 semaines avant, à 9 h |
| « Me prévenir » | télécharge le calendrier | demande l'autorisation puis programme les notifications |
| Fichiers (sauvegarde, exports) | téléchargement ou partage du navigateur | feuille de partage du système |
| Invitation à installer | affichée | jamais (l'application est installée) |

Fichiers :

- `web/src/natif/plan.ts` : fonction pure, alertes du cœur (`src/core/alertes.ts`) → notifications à programmer et à annuler.
- `web/src/natif/pont.ts` : appels aux modules Capacitor (notifications locales, fichiers, partage), chargés à la demande.
- `web/src/notifications.ts`, `web/src/telechargement.ts` : aiguillage web / installée.
- `GET /api/alertes` (`src/app/routeur.ts`) : la liste que le téléphone programme.
- `capacitor.config.ts` : identifiant (provisoire), nom, dossier embarqué.

Règles tenues par le plan : jamais la plaque dans le texte (écran verrouillé) ; même alerte, même numéro (pas de
doublon) ; à chaque changement des échéances la liste entière est redonnée, ce qui n'a plus lieu d'être est annulé ;
60 notifications au plus (l'iPhone en garde 64) ; rien dans le passé. L'autorisation n'est demandée que sur un geste.

## Commandes

```
npm run store:preparer     # construit la version téléphone et la copie dans android/ et ios/
npm run store:apk-essai    # + fabrique android/app/build/outputs/apk/debug/app-debug.apk (JDK 21 et SDK Android requis)
npm run store:aab          # + fabrique le paquet Google Play : android/app/build/outputs/bundle/release/app-release.aab
npx cap open ios           # ouvre le projet dans Xcode (Mac)
```

Le workflow « Application Android d'essai » (`.github/workflows/apk-essai.yml`, lancement manuel) fabrique le même APK.

Fabrication locale vérifiée le 15/11/2026 : SDK Android (plateforme 36, outils 36.0.0 et 35.0.0) sous `ANDROID_HOME`,
puis `gradle assembleDebug` dans `android/` (APK de 27 Mo, moteur de lecture compris). L'APK n'a pas été lancé :
pas d'émulateur dans l'environnement de fabrication.

Piège Android : la fabrication décompresse les fichiers `.gz` du dossier embarqué et leur retire ce suffixe
(`ocr/fra.traineddata.gz` devient `ocr/fra.traineddata`). Le lecteur tesseract le sait (`gzip` désactivé sur Android,
`web/src/local/lecteur.ts`). Dans l'application installée, le moteur de lecture n'est ni préchargé ni recopié dans le
cache du service worker : il est déjà dans le paquet.

### Paquet Google Play (AAB) et signature

`npm run store:aab` produit le paquet au format exigé par Google Play. Vérifié le 15/11/2026 avec une clé jetable
(paquet de 24 Mo, signature valide) ; cette clé et ce paquet n'ont pas été conservés.

La vraie clé d'envoi est créée une fois par le propriétaire du projet, qui la garde hors du dépôt :

```
keytool -genkeypair -keystore cle-envoi.jks -alias envoi -keyalg RSA -keysize 2048 -validity 10000
```

Ses coordonnées vont dans `android/keystore.properties` (ignoré par git) : `storeFile`, `storePassword`, `keyAlias`,
`keyPassword`. Sans ce fichier, le paquet sort non signé. Avec la signature par Google Play activée, cette clé ne sert
qu'à l'envoi : perdue, elle se remplace sur demande à Google ; la clé de l'application reste chez Google.

Avant chaque envoi : augmenter `versionCode` (entier, strictement croissant) et `versionName` dans
`android/app/build.gradle`.

Diagnostic : dans l'application installée, la carte des notifications de l'agenda propose « Essayer », qui programme
une notification d'essai dix secondes plus tard.

### Barre d'état et barre de navigation (Android)

Défaut vu sur un vrai téléphone le 15/11/2026 : le haut de l'application passait sous l'heure et le wifi. Cause :
avec `viewport-fit=cover`, l'emballage laisse la page s'étendre sous les barres du système (moteur web 140 et plus),
et le CSS ne réserve le haut qu'en mode « web app installée ». Correction : la copie Android n'a plus
`viewport-fit=cover` (`scripts/store-android.mjs`, lancé par `store:preparer`, qui refuse la fabrication sinon ;
`compat.js` le retire aussi à l'exécution). L'emballage réserve alors lui-même les deux bandes, sur toutes les
versions, y compris en défilant ; elles prennent la couleur de fond de l'application (clair et sombre).
iPhone : `ios.contentInset: 'always'` décale la vue web sous la barre d'état ; non vérifié sur un iPhone. Si un
thème porte un jour lui-même cette marge (`env(safe-area-inset-top)` dans la barre du haut, comme la PR 114 mise de
côté), retirer ce réglage pour ne pas la compter deux fois. Sur Android la question ne se pose pas : la marge vaut 0.

Non vérifié à l'écran : l'émulateur Android démarre dans l'environnement de fabrication, mais sans accélération
matérielle il ne répond pas assez pour afficher l'application. À faire dès que GitHub Actions revient : lancer
l'application dans un émulateur accéléré et contrôler que la vue web ne chevauche aucune barre du système.

Essai du 16/11/2026 dans un émulateur Android 15 (API 35, moteur web 124) sans accélération : l'application
démarre et l'emballage réserve bien les deux bandes (barre d'état en haut, barre de navigation en bas, couleur de
fond de l'application) alors qu'Android 15 impose le bord à bord ; capture
`/mnt/project-files/store/captures/emulateur-android15-bandes-reservees.png` (icônes du système pas encore
dessinées). La page elle-même n'a pas eu le temps de s'afficher : le système entier de l'émulateur a fini par
planter (lenteur sans accélération). Second essai le même jour, petit écran (768 × 1280) et applications Google
coupées : le système lui-même ne répond plus. Ce n'est donc pas encore le contrôle à l'écran attendu ; il
faut un vrai téléphone ou l'émulateur accéléré de GitHub.

### Contrôle à l'écran (émulateur) et captures

- `scripts/essai-emulateur.mjs` + `.github/workflows/essai-ecran.yml` : lance le vrai APK dans un émulateur accéléré
  et contrôle les barres du système, l'ouverture, la lecture d'une photo, la demande d'autorisation et l'arrivée d'une
  notification. Écrit le 15/11/2026, **jamais encore exécuté** (GitHub Actions bloqué, pas d'accélération en local) :
  prévoir des retouches à la première exécution.
- `node scripts/store-captures.mjs dossier` : captures de fiche aux formats Google Play (1080 × 1920) et App Store
  6,9 pouces (1290 × 2796), prises dans la version téléphone construite, voiture de démonstration, plus un document
  lu par photo (procès-verbal fictif des jeux d'essai).

### Hors connexion et mise à jour

- `npm run store:essai-emballage` : sert la copie Android comme dans le paquet (fichiers `.gz` décompressés et
  renommés), charge le vrai pont Capacitor, refuse et compte toute requête vers l'extérieur. Vérifié le 16/11/2026 :
  ouverture, pas de bord à bord, photo d'un contrôle technique lue par le moteur embarqué, voiture et choix
  « Me prévenir » retrouvés après fermeture et réouverture, service worker actif, **aucune requête vers l'extérieur**.
  Ce n'est pas un téléphone (moteur web de Chromium, modules du système simulés).
- La même commande essaie ensuite la copie iPhone (`node scripts/essai-emballage.mjs --iphone`) : fichiers servis
  tels quels, **aucun service worker** (comme dans la vue web de l'iPhone), pont Capacitor pour iOS. Vérifié le
  16/11/2026 : ouverture, modèle de secours sous son nom compressé, données gardées, photo lue (moteur principal et
  lecteur de secours), original du document affiché par adresse locale, aucune requête vers l'extérieur. Le moteur
  reste celui de Chromium, pas WebKit : seule une compilation sur Mac le remplace.
- Mise à jour par le store (vérifié par `store:essai-emballage`, Android et iPhone) : la nouvelle version s'ouvre dès
  la première ouverture, sans bandeau « Nouvelle version », données gardées. Sur Android, le service worker en mode
  installé (`sw.js?natif=1`) ne garde plus aucune copie de l'interface : il ne fait que relayer `/api/`, les pages et
  fichiers viennent du paquet. Avant ce correctif (16/11 au soir), l'ancienne version restait affichée à la première
  ouverture après une mise à jour ; les APK d'essai antérieurs ont encore ce comportement une fois.
- Mise à jour : les données (IndexedDB de la vue web) sont gardées quand un paquet remplace le précédent **signé par
  la même clé**. Les fichiers d'essai sont désormais signés par une clé de débogage gardée dans le dépôt
  (`android/app/essai-debug.keystore`, mot de passe public, sans valeur de sécurité, même empreinte que les essais du
  15/11) : chaque essai s'installe par-dessus le précédent, quelle que soit la machine qui le fabrique.
- Passage d'un fichier d'essai à la version du store : la clé change, Android refuse le remplacement, il faut
  désinstaller l'essai, donc **enregistrer une sauvegarde avant** et la restaurer après.
- `scripts/essai-emulateur.mjs` rejoue ces deux points sur le vrai paquet (mode avion, réinstallation), jamais exécuté.

### iPhone

- Projet `ios/` : français déclaré, iOS 16.4 au minimum, textes d'autorisation de l'appareil photo et de la
  photothèque dans `Info.plist`. Les notifications locales ne demandent aucun texte dans `Info.plist` : la demande
  est celle du système, faite au toucher de « Me prévenir ».
- Pas de service worker dans la vue web embarquée : l'image de l'original passe par `web/src/natif/adresse.ts`
  (adresse `blob:` demandée au moteur de la page) et tout lien `/api/…` (original, carnet, bilan imprimables) est
  préparé dans la page puis remis par la feuille de partage. Testé par simulation dans `e2e/store.e2e.ts`
  (service worker interdit, plateforme annoncée « ios »), **jamais sur un iPhone**.
- `.github/workflows/iphone-essai.yml` : compile pour le simulateur sur une machine macOS de GitHub (sans compte
  Apple ni signature), lance l'application et joint des captures. Jamais exécuté (quota GitHub).
- Restent sans Mac ni compte Apple impossibles : signature, TestFlight, essai sur un vrai iPhone.

### Poids, démarrage, exigences techniques (16/11/2026)

**Poids.** Fichier d'essai : 27,1 Mo → 23,2 Mo. Paquet de publication : **19,0 Mo** (APK), 19,6 Mo (AAB).
- Retirés des copies Android et iPhone (`scripts/store-android.mjs`) : deux des trois variantes du lecteur de
  secours (3,4 Mo ; `lecteur.ts` n'en charge qu'une dans l'application installée, vérifié par
  `store:essai-emballage` en coupant le moteur principal), l'aperçu pour réseaux sociaux, les fichiers de l'hébergeur.
- Paquet de publication : code Java inutilisé retiré (R8, `minifyEnabled` + `shrinkResources`), 3,5 Mo → 0,5 Mo.
  Les règles de conservation viennent de Capacitor ; les modules sont bien présents dans le paquet réduit, mais
  **ce paquet réduit n'a jamais tourné** : le contrôle à l'écran devra le lancer lui aussi.
- Le service worker ne garde plus le moteur de lecture en cache dans l'application installée (`sw.js?natif=1`) :
  il est déjà dans le paquet, le cache doublait la place prise sur le téléphone (24 Mo).
- Ce qui reste : modèles de lecture 11,9 Mo (incompressibles), moteur d'exécution 3,5 Mo, lecteur de secours 2,4 Mo,
  application 1,2 Mo. Descendre plus bas demanderait de toucher aux modèles de lecture : non fait, la qualité de
  lecture passe avant.

**Démarrage à froid.** `store:essai-emballage` : accueil utilisable en 0,5 s avec un processeur ralenti 4 fois
(1 Mo chargé ; le moteur de lecture n'est chargé qu'à la première photo). Ordre de grandeur seulement : le temps de
lancement de la vue web du téléphone s'y ajoute et ne se mesure que sur un appareil.

**Google Play.** Niveau d'API cible 36, minimum 24. Pages mémoire de 16 Ko : le paquet ne contient aucune
bibliothèque native (`.so`) et son alignement est vérifié (`zipalign -c -P 16`). Autorisations du paquet final :
`INTERNET` (exigée par la vue web même pour un contenu local ; l'application ne fait aucune requête extérieure),
`POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED` (reprogrammer les rappels après redémarrage), `WAKE_LOCK` (déclarée
par le module de notifications). Ni appareil photo (la photo passe par l'application Appareil photo du téléphone),
ni stockage, ni position, ni alarme exacte.

**Notifications Android : deux pièges du module (16/11/2026).** (1) Depuis sa version 8.3, le module programme par
défaut en alarme exacte et, sans cette autorisation, ouvre l'écran des réglages « Alarmes et rappels » **à chaque
programmation** : chaque notification est donc programmée avec `isExactNotification: false` (heure approximative,
`setAndAllowWhileIdle`, suffisant pour un rappel à quatre semaines ; vérifié par `e2e/store.e2e.ts` et
`tests/fichiers-natifs.test.ts`). Les APK d'essai antérieurs au « d » du 16/11 ont ce défaut. (2) Sans `smallIcon`,
la barre d'état montre l'icône « i » générique d'Android : `res/drawable/ic_stat_cockpit.xml` (cadran blanc,
indépendant de l'icône à choisir).

**Notifications sur un vrai téléphone (revue du 18/11/2026).**

| Situation | Android | iPhone |
|---|---|---|
| Autorisation | Android 13+ : `POST_NOTIFICATIONS` demandée au toucher de « Me prévenir », relue à chaque ouverture (retrait possible dans les réglages). | Demandée au toucher de « Me prévenir ». |
| Heure | Alarme approximative `setAndAllowWhileIdle`, sans autorisation « alarme exacte » : quelques minutes de décalage au pire, y compris en veille profonde (Doze) et en économie d'énergie. | Déclencheur à intervalle, à l'instant prévu. |
| Son | Canal « Échéances de la voiture » (importance normale, vibration, visible écran verrouillé, sans plaque). Le canal « Default » du module sonnait sur le flux **alarme**, même téléphone en silencieux ; les alertes d'avant sont annulées et reprogrammées une fois (clé `notifications-canal`). Android 7 (sans canaux) : canal par défaut, rien de bloqué. | Son de notification. Application ouverte : bannière quand même (réglage par défaut du module). |
| Redémarrage | Le module reprogramme tout au démarrage ; une alerte tombée pendant que le téléphone était éteint arrive 15 s après. | Gardé par le système. |
| Mise à jour de l'appli | Android garde les alarmes ; en plus, le récepteur du module écoute `MY_PACKAGE_REPLACED` (manifeste de l'appli) pour les fabricants qui les effacent. | Gardé par le système. |
| Appli « arrêtée de force » ou fabricant agressif (Xiaomi, Huawei, Oppo…) | Les alarmes sont effacées et le démarrage automatique peut être bloqué : tout revient à la prochaine ouverture de l'appli (la liste est redonnée à chaque ouverture). À dire dans l'aide : autoriser le démarrage automatique, batterie « sans restriction ». « Essayer » (Agenda) vérifie en 10 s. | Sans objet. |
| Plafond | 60 alertes programmées (les plus proches). | Plafond système 64. |

Le changement d'heure ou de fuseau garde l'instant prévu : l'heure affichée bouge, et l'ouverture suivante remet 9 h.

**App Store.** Manifeste de confidentialité `ios/App/App/PrivacyInfo.xcprivacy` : pas de suivi, aucune donnée
collectée, deux interfaces à motif déclaré (dates de fichiers C617.1 pour la remise de fichiers, préférences CA92.1).
Appareils arm64, iOS 16.4 au minimum. À vérifier à la première compilation (jamais compilé).

### Bouton Retour d'Android

Sans le module `@capacitor/app`, Retour fermait l'application depuis n'importe quel écran (c'était le cas des
fichiers d'essai du 15/11). Règle unique désormais (`ecouterRetour` dans `web/src/natif/pont.ts`) : Retour ferme la
feuille ouverte, sinon revient à l'écran précédent, et quand il n'y a plus rien derrière l'application passe en
arrière-plan sans être tuée. Testé avec le vrai pont dans `e2e/store.e2e.ts` ; la vraie touche est à l'étape 8 du
contrôle à l'écran.

### Scanner de documents du système (16/11/2026)

« Photographier » ouvre, dans l'application installée sur iPhone, le scanner de documents d'Apple (VisionKit, par
`@capgo/capacitor-document-scanner`) : bords de la feuille trouvés, perspective redressée, page recadrée, puis lue
comme une photo (`scannerDocument` dans `web/src/natif/pont.ts`). Aucun filtre ni « nettoyage », plusieurs pages
permises (chacune lue comme un document). S'il ne peut pas servir, l'appareil photo ordinaire prend le relais sans
message, et le scanner n'est plus proposé jusqu'à la prochaine ouverture. VisionKit ne transmet rien.

Android : le scanner de Google (ML Kit, livré par les services Google Play) lit aussi sur le téléphone (« the entire
document scanner flow operates on-device »), mais ML Kit envoie à Google des mesures d'usage : modèle et version du
système, nom et version de l'application, identifiant, durées, codes d'erreur
(https://developers.google.com/ml-kit/android-data-disclosure). Cela contredit « rien n'est envoyé » et devrait être
déclaré sur Google Play. Il n'est donc **pas embarqué** sur Android : `android.includePlugins` dans
`capacitor.config.ts` (liste fermée : tout nouveau module Capacitor doit y être ajouté pour exister sur Android) et
`SCANNER_ANDROID = false` dans `pont.ts`. Le propriétaire du projet a choisi le 16/11/2026 de le garder coupé (« rien n'est envoyé » d'abord). Le scanner
de Google ne fonctionne pas dans un émulateur : à essayer sur un vrai téléphone s'il est activé.

### « Partager vers Cockpit » (Android, 16/11/2026)

Un PDF ou une photo partagé depuis une autre application (courriel, galerie, fichiers) ouvre Cockpit et y est lu
comme un document choisi. Module propre à l'application, sans dépendance : `android/app/src/main/java/fr/cockpitauto/app/PartageRecu.java`
(déclaré dans `MainActivity.java`), filtre d'intentions `SEND` et `SEND_MULTIPLE` dans `AndroidManifest.xml`
(PDF, JPEG, PNG, WebP, HEIC). Les documents sont recopiés dans le cache (60 Mo et 20 documents au plus, copies de
plus d'un jour retirées), attendent dans une file et sont remis une seule fois à la page (`documentsPartagesNatifs`,
appelé par `fichiersPartages` dans `web/src/importation.ts`), application fermée (intention de lancement) comme
ouverte (événement `recu`).

iPhone : « Ouvrir dans Cockpit » (feuille de partage de Mail, Fichiers, Photos) sans extension : types de documents
déclarés dans `Info.plist` (`CFBundleDocumentTypes` : PDF, JPEG, PNG, HEIC, WebP, rang « Alternate »,
`LSSupportsOpeningDocumentsInPlace` faux). iOS recopie le document dans l'application et la prévient par une adresse
`file://` (événement `appUrlOpen` de `@capacitor/app`, ou `getLaunchUrl` si le document l'a lancée) ; la page la lit
par `convertFileSrc`. Simulé dans `e2e/store.e2e.ts`, jamais essayé sur un iPhone. Une vraie extension de partage
(cible Xcode à part, pour apparaître dans la rangée des applications de la feuille) reste possible plus tard.

### Raccourcis de l'icône (16/11/2026)

Appui long sur l'icône : « Relever le compteur », « Ma voiture », « Mon garage », « Sauvegarde » (les mêmes que le
manifeste web ; l'écran `#/compteur` vient de la PR du fil de l'essentiel). Android : `res/xml/raccourcis.xml`
(intentions explicites vers `MainActivity`, aucune adresse publique déclarée), libellés dans `values/strings.xml`.
iPhone : `UIApplicationShortcutItems` dans `Info.plist`, lus par `SceneDelegate.swift` (lancement et application
ouverte), remis comme adresse `fr.cockpitauto.app://raccourci/<écran>`. La page (`ecouterRaccourcis`,
`web/src/natif/raccourcis.ts`) ne suit qu'un écran connu. `targetPackage` des raccourcis Android = `appId` : à
changer avec lui (vérifié par `tests/raccourcis-natifs.test.ts`). Le code Swift n'a jamais été compilé (pas de Mac).
Le service worker laisse passer `/_capacitor_file_/` (fichiers du téléphone servis par l'emballage).

## Tests

- `tests/notifications-natives.test.ts` : le plan (dates, heure, plaque, annulation, plafond).
- `e2e/store.e2e.ts` : le vrai pont JavaScript de Capacitor Android est chargé dans la page, seul le module système
  est simulé. Vérifie : rien à l'ouverture, « Me prévenir », reprogrammation après « C'est fait », refus,
  notification d'essai, l'image de l'original sans service worker (iPhone simulé), le scanner du système (iPhone
  simulé : page lue, scanner refermé, scanner indisponible ; Android : appareil photo direct) et « Partager vers
  Cockpit » (application fermée et ouverte).

## Reste à faire

1. Compiler et essayer sur de vrais téléphones (notification application fermée et après redémarrage, appareil
   photo, vitesse de lecture, clavier, bords d'écran).
2. Fait (par simulation) : sur iPhone, images du coffre et liens `/api/…` sans service worker, voir « iPhone ».
   Sur Android, le service worker fonctionne dans la vue web (à confirmer sur un vrai téléphone).
3. Fait : « Me prévenir » et la carte de l'agenda disent « notification sur ce téléphone » dans l'application installée.
4. Icône et écran de lancement (`@capacitor/assets`) : trois propositions attendent le choix du propriétaire.
   « Partager vers Cockpit » : fait sur Android, « Ouvrir dans Cockpit » sur iPhone (voir plus haut).
   `npm run store:icone -- a` (ou b, c) génère toutes les tailles une fois le choix fait.
5. Politique de sécurité du contenu : les en-têtes de `web/public/_headers` ne s'appliquent pas dans la vue web.
   Volontairement pas encore reportée en `<meta>` : l'emballage Android peut injecter son pont en script intégré à
   la page, qu'une politique `script-src 'self'` bloquerait (application morte). À faire seulement avec un essai sur
   un vrai écran. L'application ne charge de toute façon rien de l'extérieur (vérifié par `store:essai-emballage`).
6. Sauvegarde du système : `allowBackup="false"` côté Android (rien ne part vers le compte Google) ; à décider pour iCloud.

Ce qui dépend du propriétaire du projet (comptes, signature, fiches) et ce que les stores exigent :
voir le document « Cockpit auto : passage sur les stores » du projet.

## Fiche store : brouillon

Textes à valider par le propriétaire du projet. Le nom public n'est pas choisi : « Cockpit auto » est le nom de travail.

| Champ | Limite | Proposition |
| --- | --- | --- |
| Nom | 30 caractères (les deux stores) | Cockpit auto |
| Sous-titre (Apple) | 30 caractères | L'entretien, prévenu à temps |
| Description courte (Google) | 80 caractères | Vidange, contrôle technique, plaquettes, pneus : prévenu à temps. Sans compte. |
| Catégorie | | Google : Auto et véhicules. Apple : Utilitaires (ou Style de vie) |
| Mots-clés (Apple) | 100 caractères | entretien,voiture,vidange,contrôle technique,carnet,pneus,plaquettes,rappel,facture |

Description longue (les deux stores) :

> Votre voiture vous prévient à temps.
>
> Vidange, contrôle technique, plaquettes, pneus : Cockpit auto vous dit quand s'en occuper, et vous le rappelle
> 4 semaines puis 2 semaines avant.
>
> Photographiez une facture ou un contrôle technique : l'application lit le document sur votre téléphone et en tire
> les dates et le kilométrage. Pas de photo ? Répondez à quatre questions simples.
>
> Sans compte, sans publicité, rien à vendre. Vos documents et vos données restent sur votre téléphone :
> rien n'est envoyé, l'application fonctionne sans réseau.
>
> Cockpit auto ne fait pas de diagnostic et ne remplace pas un professionnel : il garde la mémoire de votre voiture.

Captures à produire (mêmes écrans sur les deux stores, issus des tests e2e, sans plaque réelle) : l'essentiel
(quatre réponses), photo d'une facture lue, « C'est fait » en un geste, notification reçue, thème sombre.
Formats : Google, au moins 2 captures téléphone, icône 512 × 512, bannière 1024 × 500 ; Apple, captures iPhone
grand format (6,9 pouces), icône 1024 × 1024 sans transparence.

Réponses aux questionnaires (à confirmer au dépôt) :

- Données collectées : aucune. Données partagées : aucune. Pas de suivi, pas de publicité, pas d'achat intégré.
- Public : tout public, sans contenu sensible. Pas d'application destinée aux enfants.
- Compte : aucun, donc pas d'identifiants de démonstration à fournir à la revue.
- Note pour la revue Apple (règle 4.2) : lecture de documents sur l'appareil, appareil photo, notifications
  locales, fonctionnement hors ligne ; l'application n'affiche aucun site distant.

## Liste de contrôle avant dépôt

Mise à jour le 16/11/2026. ✅ fait et vérifié ici ; 🧪 fait mais jamais vu sur un vrai téléphone ; 👤 attend le
propriétaire du projet ; ⬜ reste à faire. Exigences datées vérifiées en ligne le 16/11/2026 (Google : niveau d'API
36 exigé au 31/08/2026 ; Apple : SDK d'iOS 26 / Xcode 26 exigé depuis le 28/04/2026).

### Les deux stores
- 👤 Nom public et `appId` définitifs (irréversibles après la première publication). Changer aussi `targetPackage`
  des raccourcis Android (vérifié par `tests/raccourcis-natifs.test.ts`).
- 👤 Adresse publique de la politique de confidentialité (texte prêt : `politique-de-confidentialite-brouillon.md`).
- 👤 Adresse de contact affichée sur les fiches ; statut au sens du DSA (professionnel ou non).
- 👤 Icône : choisir A, B ou C, puis `npm run store:icone -- <lettre>` (toutes tailles, écrans de lancement) ✅ prêt.
- ✅ Captures aux formats exigés, barres du système affichées, textes de l'application installée (pont Capacitor
  simulé : « Une notification sur ce téléphone ») et dates en français (`node scripts/store-captures.mjs`) ; refaites
  le 16/11 au soir sur l'assemblage de toutes les branches, premier thème.
- 🧪 Notifications locales programmées, toucher → bonne voiture, reprogrammées au redémarrage (module système).
- 🧪 Raccourcis de l'icône, « Partager vers Cockpit » (Android), « Ouvrir dans Cockpit » (iPhone).
- ✅ Aucune requête vers l'extérieur, données gardées à la réouverture, lecture hors connexion (`store:essai-emballage`).
- ⬜ Essai sur de vrais téléphones : barre d'état, appareil photo, notification application fermée, Retour, partage.
- ✅ Numéros de version : `npm run store:version` (construction + 1, Android et iPhone ensemble) ou
  `npm run store:version -- 1.1` à chaque envoi ; `tests/fichiers-natifs.test.ts` refuse des versions désaccordées.
- ✅ Fichiers natifs gardés par `tests/fichiers-natifs.test.ts` : autorisations, sauvegarde, adresses publiques,
  scanner de Google absent, textes d'autorisation iPhone, manifeste de confidentialité.

### Google Play
- 👤 Compte développeur (25 $ une fois), identité vérifiée ; compte personnel récent : test fermé avec 12 testeurs
  inscrits 14 jours d'affilée avant de pouvoir demander la production.
- 👤 Clé d'envoi créée et gardée par le propriétaire (`android/keystore.properties`), signature par Google Play activée.
- ✅ Paquet `.aab` (`npm run store:aab`, 19,6 Mo), R8 en version publiée, aucune bibliothèque native (pages de 16 Ko).
- ✅ Niveau d'API visé 36 (exigé au 31/08/2026), minimum 24.
- ✅ Autorisations réduites : INTERNET, POST_NOTIFICATIONS (demandée sur un geste), RECEIVE_BOOT_COMPLETED, WAKE_LOCK ;
  pas d'alarme exacte, pas d'appareil photo déclaré (l'appareil du système est appelé), pas de localisation.
- ✅ Scanner de documents de Google non embarqué (choix du propriétaire, 16/11/2026) : « Sécurité des données » =
  aucune donnée collectée ni partagée (`questionnaires-donnees-brouillon.md`).
- 👤 Classification du contenu, public cible (18 ans et plus), catégorie Auto et véhicules, fiche (textes prêts).
- 🧪 `allowBackup="false"` : rien ne part vers la sauvegarde Google ; à confirmer par le propriétaire.

### App Store
- 👤 Compte Apple Developer (99 $ par an) ; Mac avec Xcode 26 ou compilation en ligne ; certificat et profil.
- ⬜ Première compilation réelle : `.github/workflows/iphone-essai.yml` (simulateur, Xcode 26 choisi) jamais exécuté.
  En attendant, `bash scripts/verifier-swift.sh` contrôle la syntaxe du Swift sans Mac (analyseur tree-sitter, sans
  vérifier les types) ; les appels à Capacitor des raccourcis ont été relus contre ses sources 8.6.2
  (`ApplicationDelegateProxy.application(_:open:options:)` et `lastURL`, lu par `getLaunchUrl` au démarrage à froid).
- ✅ iPhone seulement (`TARGETED_DEVICE_FAMILY = 1`) : pas de version iPad, donc pas de captures iPad exigées ;
  l'application reste installable sur iPad en mode iPhone. Paysage permis, comme sur Android (`e2e/tailles.e2e.ts`).
- ✅ Manifeste de confidentialité (`PrivacyInfo.xcprivacy`) ; étiquette « Aucune donnée collectée ».
- ✅ Textes d'usage de l'appareil photo et de la photothèque ; français déclaré ; iOS 16.4 minimum.
- 👤 Question sur le chiffrement : les sauvegardes sont chiffrées (PBKDF2 puis AES-256-GCM, `src/chiffrement.ts`)
  uniquement par le chiffrement du système (WebCrypto de WebKit) ; aucune bibliothèque de chiffrement embarquée.
  Réponse proposée : « chiffrement fourni par le système d'Apple seulement », soit `ITSAppUsesNonExemptEncryption`
  à `NO` dans `Info.plist` (Apple : « only uses forms of encryption that are exempt »), sans document à fournir, ni
  pour la France. À confirmer par le propriétaire (déclaration en son nom) avant d'ajouter la clé.
- 🧪 Images du coffre et pages imprimables sans service worker (`web/src/natif/adresse.ts`) ; copie iPhone essayée
  entière par `store:essai-emballage` (moteur de Chromium, pas WebKit).
- 🧪 Scanner de documents d'Apple (VisionKit), repli sur l'appareil photo.
- ✅ Utilisable notifications refusées (affichage et calendrier restent).
- 🧪 Règle 4.2 (fonctionnalité minimale) : notes de revue prêtes en français et en anglais
  (`/mnt/project-files/store/notes-de-revue-brouillon.md`), à relire par le propriétaire.
