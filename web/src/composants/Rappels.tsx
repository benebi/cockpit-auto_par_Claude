import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, CalendarPlus } from 'lucide-react';
import { api, dateFr, type Rappel } from '../api';
import { useApp } from '../contexte';
import { Delai } from './communs';
const nomMois = (cle: string) => new Date(`${cle}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

const CLE_ACTIF = 'cockpit.rappels.actifs';
const CLE_DERNIER = 'cockpit.rappels.dernier';
const HORIZON_NOTIFICATION = 14;

const lire = (cle: string) => { try { return localStorage.getItem(cle); } catch { return null; } };
const ecrire = (cle: string, v: string | null) => { try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, v); } catch { /* stockage indisponible */ } };
const notificationsPossibles = () => typeof window !== 'undefined' && 'Notification' in window;

/**
 * Affiche, une fois par jour au plus, une notification locale du navigateur pour les échéances proches.
 * Rien ne quitte l'ordinateur : le navigateur interroge seulement le serveur local.
 */
export function useNotificationsRappels() {
  const { version } = useApp();
  useEffect(() => {
    if (!notificationsPossibles() || Notification.permission !== 'granted' || lire(CLE_ACTIF) !== '1') return;
    const jour = new Date().toISOString().slice(0, 10);
    if (lire(CLE_DERNIER) === jour) return;
    api.rappels().then((r) => {
      const proches = r.filter((x) => x.joursRestants <= HORIZON_NOTIFICATION);
      if (!proches.length) return;
      ecrire(CLE_DERNIER, jour);
      const corps = proches.slice(0, 4).map((x) => `${x.libelle} · ${x.vehicule} : ${x.desQuePossible ? 'dès que possible' : x.joursRestants < 0 ? `dépassée de ${-x.joursRestants} j` : x.joursRestants === 0 ? "aujourd'hui" : `dans ${x.joursRestants} j`}`).join('\n');
      // Chrome Android refuse « new Notification() » : on passe par le service worker quand il existe.
      void (async () => {
        const sw = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
        const [titre, options] = [proches.length > 1 ? `${proches.length} échéances proches` : 'Une échéance proche', { body: corps, tag: 'cockpit-rappels' }];
        if (sw) await sw.showNotification(titre, { ...options, icon: '/icone-192.png', data: { url: '/#/agenda' } });
        else new Notification(titre, options);
      })().catch(() => undefined);
    }).catch(() => undefined);
  }, [version]);
}

export function CarteRappels({ choisir }: { choisir: (id: string) => void }) {
  const { version, notifier } = useApp();
  const [rappels, setRappels] = useState<Rappel[] | null>(null);
  const [tout, setTout] = useState(false);
  const [actif, setActif] = useState(() => notificationsPossibles() && Notification.permission === 'granted' && lire(CLE_ACTIF) === '1');
  useEffect(() => {
    api.rappels().then(setRappels).catch(() => setRappels([]));
  }, [version]);

  const basculer = async () => {
    if (actif) {
      ecrire(CLE_ACTIF, null);
      setActif(false);
      return;
    }
    if (!notificationsPossibles()) {
      notifier({ type: 'danger', titre: 'Notifications indisponibles', texte: 'Ce navigateur ne les prend pas en charge. Utilisez le fichier agenda.' });
      return;
    }
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p !== 'granted') {
      notifier({ type: 'danger', titre: 'Notifications refusées', texte: 'Autorisez-les dans les réglages du navigateur, ou utilisez le fichier agenda.' });
      return;
    }
    ecrire(CLE_ACTIF, '1');
    ecrire(CLE_DERNIER, null);
    setActif(true);
    notifier({ type: 'ok', titre: 'Rappels activés', texte: `Une notification locale à l'ouverture, au plus une fois par jour, pour les échéances à moins de ${HORIZON_NOTIFICATION} jours.` });
  };

  if (!rappels) return null;
  return (
    <div className="carte">
      <div className="carte-titre">
        <h2><BellRing size={16} /> Échéances à venir</h2>
        <div className="ligne" style={{ gap: 6 }}>
          <button className="bouton discret petit" onClick={basculer} title="Notification locale du navigateur, rien n'est envoyé">{actif ? <><BellOff size={13} /> Désactiver les notifications</> : <><Bell size={13} /> Me prévenir</>}</button>
          <a className="bouton discret petit" href="/api/agenda.ics" title="Toutes les échéances du garage, au format .ics"><CalendarPlus size={13} /> Agenda</a>
        </div>
      </div>
      {rappels.length ? (
        <ul className="liste">
          {(tout ? rappels : rappels.slice(0, 4)).map((r) => (
            <li key={`${r.vehiculeId}-${r.libelle}-${r.date}`}>
              <button className="rappel bouton-nu" onClick={() => choisir(r.vehiculeId)}>
                <span style={{ minWidth: 0, textAlign: 'left' }}>{r.libelle}<div className="vehicule-rappel">{r.vehicule}</div></span>
                {/* Repère passé, sans date : « dès que possible », pas « aujourd’hui » chaque jour pendant des semaines. */}
                {r.desQuePossible ? <span className="badge attention">dès que possible</span> : <Delai jours={r.joursRestants} retardKm={r.retardKm} environ={r.retardKmEnviron} />}
                {!r.desQuePossible && <span className="muet petit">{r.auMois ? nomMois(r.date.slice(0, 7)) : dateFr(r.date)}</span>}
              </button>
            </li>
          ))}
          {rappels.length > 4 && <li><button className="bouton discret petit" aria-expanded={tout} onClick={() => setTout((x) => !x)}>{tout ? 'Réduire' : `Voir les ${rappels.length} échéances`}</button></li>}
        </ul>
      ) : <div className="muet petit">Aucune date d’entretien connue dans les 6 prochains mois.</div>}
    </div>
  );
}
