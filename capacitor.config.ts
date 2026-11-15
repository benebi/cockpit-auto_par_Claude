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
  android: { allowMixedContent: false },
  plugins: {
    LocalNotifications: { iconColor: '#1f4fd1' },
  },
};

export default config;
