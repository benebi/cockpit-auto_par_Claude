import { useEffect, useState } from 'react';
import { plateformeNative } from './pont';

/** Vrai dans l'application iPhone : la vue web embarquée n'a pas de service worker pour relayer les adresses /api/…. */
export const sansRelais = (): boolean => plateformeNative() === 'ios';

/**
 * Adresse affichable d'une image /api/… : telle quelle partout où le service worker la relaie ; dans l'application
 * iPhone, l'image est demandée au moteur de la page et rendue par une adresse locale (blob:).
 * Rend undefined le temps de la préparation.
 */
export function useAdresseLocale(src: string): string | undefined {
  const direct = !sansRelais();
  const [adresse, setAdresse] = useState<string | undefined>(direct ? src : undefined);
  useEffect(() => {
    if (direct) { setAdresse(src); return; }
    let actif = true;
    let blob: string | undefined;
    setAdresse(undefined);
    void import('../local/moteur')
      .then(({ reponseLocale }) => reponseLocale(src))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => { if (actif) { blob = URL.createObjectURL(b); setAdresse(blob); } })
      .catch(() => undefined);
    return () => { actif = false; if (blob) URL.revokeObjectURL(blob); };
  }, [src, direct]);
  return adresse;
}
