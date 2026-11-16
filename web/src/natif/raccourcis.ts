// Raccourcis de l'icône de l'application installée (appui long) : module pur, testé dans tests/raccourcis-natifs.test.ts.

/** Écrans qu'un raccourci de l'icône peut ouvrir (Android : res/xml/raccourcis.xml ; iPhone : Info.plist). */
export const RACCOURCIS = ['compteur', 'cockpit', 'garage', 'journal'] as const;
/** « fr.cockpitauto.app://raccourci/compteur » → « #/compteur » ; null pour toute autre adresse. */
export function ecranDuRaccourci(adresse: string | undefined): string | null {
  const m = /^fr\.cockpitauto\.app:\/\/raccourci\/([a-z]+)\/?$/.exec(adresse ?? '');
  return m && (RACCOURCIS as readonly string[]).includes(m[1]!) ? `#/${m[1]}` : null;
}
