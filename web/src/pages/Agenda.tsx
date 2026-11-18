import { useEffect, useMemo, useState } from 'react';
import { jourLocal } from '../jour';
import { Bell, BellOff, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { essayerNotification, estNatif } from '../natif/pont';
import { activerNotifications, desactiverNotifications, notificationsActives, permission } from '../notifications';
import { api, APPAREIL, dateFr, type Rappel, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { Vide } from '../composants/communs';
import { dateEcheance, delaiFr, nomEcheance } from '../delai';

const JOURS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const PALETTE = 7;
const cleMois = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const nomMois = (cle: string) => new Date(`${cle}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** Toutes les échéances des véhicules possédés, mois par mois. Chaque véhicule garde sa couleur, toujours doublée de sa plaque. */

export function PageAgenda({ vehicules, choisir }: { vehicules: Vehicule[]; choisir: (id: string, page: string) => void }) {
  const { version } = useApp();
  const [rappels, setRappels] = useState<Rappel[] | null>(null);
  const [aujourdhui, setAujourdhui] = useState<string>(jourLocal());
  const [mois, setMois] = useState<string | null>(null);
  useEffect(() => {
    api.rappels(730).then(setRappels).catch(() => setRappels([]));
    api.vehicules().then((r) => setAujourdhui(r.aujourdhui)).catch(() => {});
  }, [version]);

  // Une échéance dite au mois (réponse « il y a environ 1 an ») n'a pas de jour : « en novembre 2026 », jamais « le 1 nov. ».
  const possedes = useMemo(() => vehicules.filter((v) => v.usage === 'possede'), [vehicules]);
  // Couleur attachée au véhicule (ordre stable du garage), jamais à son rang dans le mois affiché.
  const couleur = (id: string) => {
    const i = possedes.findIndex((v) => v.id === id);
    return i >= 0 && i < PALETTE ? `var(--serie-${i + 1})` : 'var(--texte-3)';
  };
  const plaque = (id: string) => {
    const v = possedes.find((x) => x.id === id);
    return v?.plaque ?? [v?.marque, v?.modele].filter(Boolean).join(' ') ?? '';
  };

  if (!rappels) return <div className="vide chargement" role="status">Chargement…</div>;
  if (!rappels.length) return <Vide icone={<CalendarDays size={28} />} titre="Aucune échéance connue" texte="Photographiez la carte grise, le contrôle technique ou l’attestation d’assurance : les dates viendront ici." />;

  const courant = mois ?? aujourdhui.slice(0, 7);
  const [a, m] = courant.split('-').map(Number) as [number, number];
  const premier = new Date(Date.UTC(a, m - 1, 1));
  const decalage = (premier.getUTCDay() + 6) % 7;
  const nbJours = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const cases = Array.from({ length: Math.ceil((decalage + nbJours) / 7) * 7 }, (_, i) => {
    const jour = i - decalage + 1;
    return jour >= 1 && jour <= nbJours ? `${courant}-${String(jour).padStart(2, '0')}` : null;
  });
  // Le mois en cours montre aussi les retards des mois passés, en tête : « 2 échéances dépassées » se retrouvent dans la liste.
  const duMois = [...(courant === aujourdhui.slice(0, 7) ? rappels.filter((r) => r.joursRestants < 0 && r.date.slice(0, 7) < courant) : []), ...rappels.filter((r) => r.date.startsWith(courant))];
  const deplacer = (n: number) => setMois(cleMois(new Date(Date.UTC(a, m - 1 + n, 1))));
  const enRetard = rappels.filter((r) => r.joursRestants < 0);
  const prochain = rappels.find((r) => r.joursRestants >= 0);

  return (
    <div className="pile">
      <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <p className="second" style={{ margin: 0 }}>
          {enRetard.length > 0 && <><strong>{enRetard.length} échéance{enRetard.length > 1 ? 's' : ''} dépassée{enRetard.length > 1 ? 's' : ''}</strong> · </>}
          {prochain ? <>À venir : {nomEcheance(prochain.libelle)}, {dateEcheance(prochain)} (<span className="sans-coupure">{plaque(prochain.vehiculeId)}</span>)</> : 'Aucune échéance à venir.'}
        </p>
        <a className="bouton petit" href="/api/agenda.ics" title="Fichier .ics à ouvrir avec votre agenda"><CalendarPlus size={13} /> Ajouter à mon agenda</a>
      </div>

      <div className="carte">
        <div className="carte-titre">
          <h2 style={{ textTransform: 'capitalize' }} aria-live="polite">{nomMois(courant)}</h2>
          <div className="ligne" style={{ gap: 4 }}>
            <button className="bouton discret petit fleche-mois" onClick={() => deplacer(-1)} aria-label="Mois précédent"><ChevronLeft size={16} /></button>
            <button className="bouton petit" onClick={() => setMois(null)} disabled={courant === aujourdhui.slice(0, 7)}>Aujourd’hui</button>
            <button className="bouton discret petit fleche-mois" onClick={() => deplacer(1)} aria-label="Mois suivant"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="calendrier" aria-hidden="true">
          {JOURS.map((j) => <div key={j} className="cal-entete"><span className="long">{j}</span><span className="court">{j[0]}</span></div>)}
          {cases.map((d, i) => {
            const evts = d ? rappels.filter((r) => r.date === d) : [];
            return (
              <div key={i} className={`cal-jour ${!d ? 'hors' : ''} ${d === aujourdhui ? 'aujourdhui' : ''}`}>
                {d && <span className="cal-num">{Number(d.slice(8))}</span>}
                {evts.slice(0, 3).map((r) => (
                  <span key={r.vehiculeId + r.libelle} className={`cal-evt ${r.joursRestants < 0 ? 'depasse' : ''}`} style={{ ['--c' as string]: couleur(r.vehiculeId) }} title={`${nomEcheance(r.libelle)} · ${plaque(r.vehiculeId)}`}>
                    {nomEcheance(r.libelle)}
                  </span>
                ))}
                {evts.length > 3 && <span className="cal-plus">+{evts.length - 3}</span>}
              </div>
            );
          })}
        </div>
        {possedes.length > 1 && (
          <div className="legende" style={{ marginTop: 10 }}>
            {possedes.map((v) => <span key={v.id}><i style={{ background: couleur(v.id) }} />{v.plaque ?? [v.marque, v.modele].filter(Boolean).join(' ')}</span>)}
          </div>
        )}
      </div>

      <CarteNotifications />

      <div className="carte">
        <div className="carte-titre"><h2>Échéances {/^[aeiouyàâéèêîôû]/i.test(nomMois(courant)) ? 'd’' : 'de '}{nomMois(courant)}</h2></div>
        {!duMois.length && <p className="muet" style={{ margin: 0 }}>Rien ce mois-ci.</p>}
        <ul className="liste">
          {duMois.map((r) => (
            <li key={r.vehiculeId + r.libelle + r.date}>
              <button type="button" className="ligne-agenda" onClick={() => choisir(r.vehiculeId, 'cockpit')}>
                <span className="chiffre" style={{ minWidth: 92 }}>{r.desQuePossible ? 'Maintenant' : r.auMois ? nomMois(r.date.slice(0, 7)) : dateFr(r.date)}</span>
                <span style={{ flex: '1 1 180px', minWidth: 0 }}>{nomEcheance(r.libelle)}</span>
                <span className="badge ligne" style={{ gap: 5 }}><i className="pastille-vehicule" style={{ background: couleur(r.vehiculeId) }} />{plaque(r.vehiculeId)}</span>
                <span className={`badge ${r.joursRestants < 0 ? 'attention' : ''}`}>{r.desQuePossible ? 'dès que possible' : r.auMois && r.date.slice(0, 7) === aujourdhui.slice(0, 7) ? 'ce mois-ci' : r.auMois && r.joursRestants < 0 ? `en retard depuis ${nomMois(r.date.slice(0, 7))}` : r.joursRestants < 0 ? (r.retardKm ? `en retard ${r.retardKmEnviron ? 'd’environ' : 'de'} ${r.retardKm.toLocaleString('fr-FR')} km` : (-r.joursRestants < 60 ? `dépassée de ${-r.joursRestants} j` : `en retard de ${-r.joursRestants < 730 ? `${Math.floor(-r.joursRestants / 30.4)} mois` : `${Math.floor(-r.joursRestants / 365)} ans`}`)) : r.joursRestants === 0 ? "aujourd'hui" : `dans ${r.joursRestants} j`}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Activation des notifications sur cet ordinateur : opt-in explicite, réversible, sans service externe. */
function CarteNotifications() {
  const { notifier } = useApp();
  const [actives, setActives] = useState(notificationsActives());
  const p = permission();
  if (p === 'indisponible') return null;
  return (
    <div className="carte ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <div style={{ flex: '1 1 320px' }}>
        <h2 className="ligne" style={{ margin: 0, fontSize: '0.9375rem' }}>{actives ? <Bell size={16} /> : <BellOff size={16} />} Notifications sur {APPAREIL}</h2>
        <p className="second petit" style={{ margin: '4px 0 0' }}>
          {estNatif()
            ? (p === 'denied'
              ? "Bloquées : autorisez-les dans les réglages du téléphone, puis revenez ici."
              : "Un mois puis une semaine avant chaque échéance, même appli fermée. Rien ne passe par Internet.")
            : p === 'denied'
            ? "Bloquées par le navigateur : autorisez-les dans ses réglages, puis revenez ici."
            : "Une semaine avant chaque échéance, puis une fois dépassée, à l’ouverture de l’appli. Rien ne passe par Internet."}
        </p>
      </div>
      {actives ? (
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {estNatif() && (
            <button className="bouton discret" onClick={async () => {
              const ok = await essayerNotification().catch(() => false);
              notifier(ok ? { type: 'ok', titre: 'Notification d’essai dans 10 secondes', texte: 'Vous pouvez quitter l’application : elle arrivera quand même.' } : { type: 'attention', titre: 'Notification d’essai impossible', texte: 'Le téléphone a refusé ; vérifiez les réglages de notification.' });
            }}><Bell size={14} /> Essayer</button>
          )}
          <button className="bouton" onClick={() => { desactiverNotifications(); setActives(false); }}><BellOff size={14} /> Désactiver</button>
        </div>
      ) : (
        <button className="bouton primaire" disabled={p === 'denied'} onClick={async () => {
          const ok = await activerNotifications();
          setActives(ok);
          notifier(ok ? { type: 'ok', titre: 'Notifications activées', texte: estNatif() ? 'Ce téléphone vous préviendra un mois puis une semaine avant chaque échéance.' : `Les échéances proches s’afficheront sur ${APPAREIL}.` } : { type: 'attention', titre: 'Notifications non autorisées', texte: estNatif() ? 'Le téléphone a refusé ; rien ne change.' : 'Le navigateur a refusé ; rien ne change.' });
        }}><Bell size={14} /> Activer</button>
      )}
    </div>
  );
}
