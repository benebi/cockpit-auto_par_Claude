import { useEffect, useState } from 'react';
import { jourLocal } from '../jour';
import { BellRing, CalendarPlus } from 'lucide-react';
import { api, type Rappel } from '../api';
import { useApp } from '../contexte';
import { Delai } from './communs';
import { dateEcheance, delaiFr, nomEcheance } from '../delai';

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
    const jour = jourLocal();
    if (lire(CLE_DERNIER) === jour) return;
    api.rappels().then((r) => {
      const proches = r.filter((x) => x.joursRestants <= HORIZON_NOTIFICATION);
      if (!proches.length) return;
      ecrire(CLE_DERNIER, jour);
      const corps = proches.slice(0, 4).map((x) => `${nomEcheance(x.libelle)} · ${x.vehicule} : ${delaiFr(x)}`).join('\n');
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

/** Les notifications se règlent sur la page Agenda (une seule commande, natif compris) ; ici, la liste et le fichier agenda. */
export function CarteRappels({ choisir }: { choisir: (id: string) => void }) {
  const { version } = useApp();
  const [rappels, setRappels] = useState<Rappel[] | null>(null);
  const [tout, setTout] = useState(false);
  useEffect(() => {
    // Un avis de contravention a plusieurs paliers (minorée, forfaitaire, majorée) : seul le prochain compte ici, le détail est sur le cockpit.
    const premierPalier = (r: Rappel[]) => r.filter((x, i) => !/^Amende /.test(x.libelle) || r.findIndex((y) => y.vehiculeId === x.vehiculeId && /^Amende /.test(y.libelle)) === i);
    api.rappels().then((r) => setRappels(premierPalier(r))).catch(() => setRappels([]));
  }, [version]);

  if (!rappels) return null;
  return (
    <div className="carte">
      <div className="carte-titre">
        <h2><BellRing size={16} /> Échéances à venir</h2>
        <div className="ligne" style={{ gap: 6 }}>
          <a className="bouton discret petit" href="/api/agenda.ics" title="Toutes les échéances du garage, au format .ics"><CalendarPlus size={13} /> Ajouter à mon agenda</a>
        </div>
      </div>
      {rappels.length ? (
        <ul className="liste">
          {(tout ? rappels : rappels.slice(0, 4)).map((r) => (
            <li key={`${r.vehiculeId}-${r.libelle}-${r.date}`}>
              <button className="rappel bouton-nu" onClick={() => choisir(r.vehiculeId)}>
                <span style={{ minWidth: 0, textAlign: 'left' }}>{nomEcheance(r.libelle)}<div className="vehicule-rappel">{r.vehicule}</div></span>
                {/* Repère passé, sans date : « dès que possible », pas « aujourd’hui » chaque jour pendant des semaines. */}
                {r.desQuePossible ? <span className="badge attention">dès que possible</span> : <Delai jours={r.joursRestants} estimee={r.estimee} auMois={r.auMois} retardKm={r.retardKm} environ={r.retardKmEnviron} />}
                {!r.desQuePossible && <span className="muet petit">{dateEcheance(r)}</span>}
              </button>
            </li>
          ))}
          {rappels.length > 4 && <li><button className="bouton discret petit" aria-expanded={tout} onClick={() => setTout((x) => !x)}>{tout ? 'Réduire' : `Voir les ${rappels.length} échéances`}</button></li>}
        </ul>
      ) : <div className="muet petit">Aucune date à retenir dans les 6 prochains mois. Ce qui se compte en kilomètres est sur la page de chaque voiture.</div>}
    </div>
  );
}
