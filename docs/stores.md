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
npx cap open ios           # ouvre le projet dans Xcode (Mac)
```

Le workflow « Application Android d'essai » (`.github/workflows/apk-essai.yml`, lancement manuel) fabrique le même APK.

## Tests

- `tests/notifications-natives.test.ts` : le plan (dates, heure, plaque, annulation, plafond).
- `e2e/store.e2e.ts` : le vrai pont JavaScript de Capacitor Android est chargé dans la page, seul le module système
  est simulé. Vérifie : rien à l'ouverture, « Me prévenir », reprogrammation après « C'est fait », refus.

## Reste à faire

1. Compiler et essayer sur de vrais téléphones (notification application fermée et après redémarrage, appareil
   photo, vitesse de lecture, clavier, bords d'écran).
2. iPhone : pas de service worker dans la vue web embarquée. Les images du coffre (`/api/coffre/…`) et les pages
   ouvertes dans un nouvel onglet (original, carnet, bilan) passent aujourd'hui par lui : leur donner un chemin direct
   (adresse `blob:`). Sur Android, le service worker fonctionne dans la vue web.
3. Sous-titre de « Me prévenir » (parle de calendrier) à adapter dans l'application installée.
4. Icône et écran de lancement (`@capacitor/assets`), réception « Partager vers Cockpit » (intention Android, extension
   de partage iOS), ne plus recopier le moteur de lecture dans le cache du service worker.
5. Politique de sécurité du contenu : les en-têtes de `web/public/_headers` ne s'appliquent pas dans la vue web ;
   la reporter dans une balise `<meta>` de la version installée.
6. Sauvegarde du système : `allowBackup="false"` côté Android (rien ne part vers le compte Google) ; à décider pour iCloud.

Ce qui dépend du propriétaire du projet (comptes, signature, fiches) et ce que les stores exigent :
voir le document « Cockpit auto : passage sur les stores » du projet.
