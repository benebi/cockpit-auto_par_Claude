import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Emballage de la version téléphone en application Android et iPhone (stores).
 * L'application embarquée est exactement celle de `npm run build:telephone` : même interface, même lecture des
 * documents (PP-OCRv5 et tesseract, modèles dans l'application), mêmes données, toutes sur le téléphone.
 * Aucune adresse de serveur : les fichiers sont lus dans l'application installée, qui fonctionne sans réseau.
 *
 * `appId` est PROVISOIRE : c'est l'identifiant définitif de l'application sur les stores, impossible à changer
 * après la première publication. À fixer avec le nom public (voir docs/stores.md).
 */
const config: CapacitorConfig = {
  appId: 'fr.cockpitauto.app',
  appName: 'Cockpit auto',
  webDir: 'web/dist-telephone',
  android: {
    allowMixedContent: false,
    // Liste fermée : le scanner de documents de Google (@capgo/capacitor-document-scanner, ML Kit) n'est PAS
    // embarqué sur Android, car ML Kit envoie des mesures d'usage à Google (voir docs/stores.md et SCANNER_ANDROID
    // dans web/src/natif/pont.ts). Tout nouveau module Capacitor doit être ajouté ici pour exister sur Android.
    includePlugins: ['@capacitor/app', '@capacitor/filesystem', '@capacitor/local-notifications', '@capacitor/share'],
  },
  // iPhone : la vue web est décalée sous l'encoche et la barre d'état (à vérifier sur un vrai iPhone).
  ios: { contentInset: 'always' },
  plugins: {
    // Icône de la barre d'état (blanche sur transparent, android/app/src/main/res/drawable/ic_stat_cockpit.xml) :
    // sans elle, Android affiche l'icône « i » générique du système.
    LocalNotifications: { smallIcon: 'ic_stat_cockpit', iconColor: '#1f4fd1' },
  },
};

export default config;
