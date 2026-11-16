import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ecranDuRaccourci, RACCOURCIS } from '../web/src/natif/raccourcis.js';

describe('raccourcis de l’icône (application installée)', () => {
  it('un raccourci connu ouvre son écran', () => {
    expect(ecranDuRaccourci('fr.cockpitauto.app://raccourci/compteur')).toBe('#/compteur');
    expect(ecranDuRaccourci('fr.cockpitauto.app://raccourci/garage/')).toBe('#/garage');
  });

  it('toute autre adresse est ignorée', () => {
    for (const a of [undefined, '', 'file:///Inbox/pv.jpg', 'fr.cockpitauto.app://raccourci/inconnu', 'https://exemple.fr/raccourci/compteur', 'fr.cockpitauto.app://raccourci/compteur?x=1', 'autre.app://raccourci/compteur']) expect(ecranDuRaccourci(a)).toBeNull();
  });

  it('Android, iPhone et la version web proposent les mêmes raccourcis', () => {
    const android = [...readFileSync('android/app/src/main/res/xml/raccourcis.xml', 'utf8').matchAll(/raccourci\/([a-z]+)"/g)].map((m) => m[1]);
    const ios = [...readFileSync('ios/App/App/Info.plist', 'utf8').matchAll(/fr\.cockpitauto\.app\.raccourci\.([a-z]+)</g)].map((m) => m[1]);
    expect(android).toEqual([...RACCOURCIS]);
    expect(ios).toEqual([...RACCOURCIS]);
  });

  it('les raccourcis Android visent l’identifiant de l’application (à changer avec lui)', () => {
    const appId = /appId: '([^']+)'/.exec(readFileSync('capacitor.config.ts', 'utf8'))![1]!;
    const xml = readFileSync('android/app/src/main/res/xml/raccourcis.xml', 'utf8');
    for (const m of xml.matchAll(/android:targetPackage="([^"]+)"/g)) expect(m[1]).toBe(appId);
    for (const m of xml.matchAll(/android:targetClass="([^"]+)\.MainActivity"/g)) expect(m[1]).toBe(appId);
  });
});
