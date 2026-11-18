import { useEffect, useState } from 'react';
import { etatNotifications, type EtatNotifications } from '../notifications';
import { plateformeNative } from '../natif/pont';

/**
 * L'état des notifications de ce téléphone, relu quand il change (activées, refusées) et au retour dans l'application
 * (l'utilisateur revient des réglages du téléphone, ou vient de restaurer sa sauvegarde sur un nouveau téléphone).
 */
export function useEtatNotifications(): EtatNotifications | null {
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  useEffect(() => {
    let vivant = true;
    const relire = () => { void etatNotifications().then((e) => { if (vivant) setEtat(e); }).catch(() => undefined); };
    relire();
    const auRetour = () => { if (document.visibilityState === 'visible') relire(); };
    window.addEventListener('cockpit:notifications', relire);
    document.addEventListener('visibilitychange', auRetour);
    return () => { vivant = false; window.removeEventListener('cockpit:notifications', relire); document.removeEventListener('visibilitychange', auRetour); };
  }, []);
  return etat;
}

/** Où autoriser les notifications quand le téléphone les bloque : l'application ne peut plus les redemander elle-même. */
export const cheminReglagesTelephone = () => (plateformeNative() === 'ios'
  ? 'Réglages du téléphone › Cockpit auto › Notifications'
  : 'Paramètres du téléphone › Applications › Cockpit auto › Notifications');
