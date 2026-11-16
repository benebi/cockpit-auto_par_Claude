import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript sans déclarations de types
import { lireVersions } from '../scripts/store-version.mjs';

/**
 * Fichiers natifs de l'application installée (stores) : ce que les revues de Google et d'Apple regardent, et ce que
 * le propriétaire du projet a décidé (rien n'est envoyé, autorisations au strict nécessaire). Un changement de ces
 * fichiers qui contredit l'une de ces règles doit être voulu : ce test le rend visible.
 */
const lire = (f: string) => readFileSync(f, 'utf8');
const manifeste = lire('android/app/src/main/AndroidManifest.xml');
const infoPlist = lire('ios/App/App/Info.plist');

describe('application installée : fichiers natifs', () => {
  it('Android : autorisations au strict nécessaire', () => {
    const declarees = [...manifeste.matchAll(/<uses-permission android:name="([^"]+)"\s*\/>/g)].map((m) => m[1]).sort();
    expect(declarees).toEqual(['android.permission.INTERNET']);
    // Retirée explicitement du module de notifications : un rappel à quatre semaines n'a pas besoin d'alarme exacte.
    expect(manifeste).toMatch(/SCHEDULE_EXACT_ALARM" tools:node="remove"/);
    expect(manifeste).not.toMatch(/CAMERA|LOCATION|READ_CONTACTS|READ_MEDIA|RECORD_AUDIO/);
  });

  it('Android : rien ne part vers la sauvegarde du compte Google, aucun trafic en clair', () => {
    expect(manifeste).toMatch(/android:allowBackup="false"/);
    expect(manifeste).not.toMatch(/usesCleartextTraffic="true"/);
  });

  it('Android : aucune adresse publique ne peut piloter l’application (raccourcis par intention explicite)', () => {
    expect(manifeste).not.toMatch(/android:scheme=/);
    expect(manifeste).not.toMatch(/android.intent.action.VIEW/);
  });

  it('Android : le scanner de documents de Google n’est pas embarqué (choix du 16/11/2026)', () => {
    const config = lire('capacitor.config.ts');
    const inclus = /includePlugins: \[([^\]]+)\]/.exec(config)![1]!;
    expect(inclus).not.toMatch(/document-scanner/);
    expect(lire('web/src/natif/pont.ts')).toMatch(/const SCANNER_ANDROID = false;/);
  });

  it('iPhone : textes d’autorisation, documents reçus en copie, confidentialité sans suivi', () => {
    for (const cle of ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription']) expect(infoPlist).toMatch(new RegExp(`<key>${cle}</key>\\s*<string>[^<]{20,}</string>`));
    expect(infoPlist).toMatch(/<key>LSSupportsOpeningDocumentsInPlace<\/key>\s*<false\/>/);
    expect(infoPlist).not.toMatch(/NSLocation|NSContacts|NSMicrophone|UIBackgroundModes|NSAppTransportSecurity/);
    const confidentialite = lire('ios/App/App/PrivacyInfo.xcprivacy');
    expect(confidentialite).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    expect(confidentialite).toMatch(/<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  });

  it('iPhone seulement (pas d’iPad, qui exigerait ses propres captures et sa mise en page), paysage permis', () => {
    const projet = lire('ios/App/App.xcodeproj/project.pbxproj');
    const familles = [...projet.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)].map((m) => m[1]);
    expect(familles.length).toBeGreaterThan(0);
    for (const f of familles) expect(f).toBe('1');
    expect(infoPlist).not.toMatch(/~ipad/);
    // Le paysage est vérifié par e2e/tailles.e2e.ts : il reste permis, comme sur Android.
    expect(infoPlist).toMatch(/UIInterfaceOrientationLandscapeLeft/);
  });

  it('versions Android et iPhone identiques (scripts/store-version.mjs)', () => {
    const v = lireVersions();
    expect(v.ios.constructions.length).toBeGreaterThan(0);
    for (const c of v.ios.constructions) expect(c).toBe(v.android.code);
    for (const m of v.ios.marketing) expect(m).toBe(v.android.nom);
  });
});
