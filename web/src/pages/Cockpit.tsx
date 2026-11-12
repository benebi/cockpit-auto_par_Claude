import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, CalendarPlus, Car, CheckCircle2, Zap, Clock, Fuel, Gauge, Inbox, ListChecks, Lock, Undo2, Wallet } from 'lucide-react';
import { api, APPAREIL, dateFr, euros, kmFr, type Action, type TableauDeBord, type Vehicule } from '../api';
import { BlocCritair } from '../composants/Critair';
import { BlocAssurance } from '../composants/BlocAssurance';
import { useApp } from '../contexte';
import { Courbe } from '../composants/graphiques';
import { BadgeGravite, Delai, LIBELLES_NATURE } from '../composants/communs';
import { CartePenseBetes } from '../composants/CartePenseBetes';
import { CarteContraventions } from '../composants/CarteContraventions';

function CarteAction({ action, principale }: { action: Action; principale?: boolean }) {
  return (
    <div className={`carte ${principale ? `action-principale ${action.gravite}` : 'action-secondaire'}`}>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        {principale && <span className="badge accent">Action prioritaire</span>}
        <BadgeGravite gravite={action.gravite} />
        {action.joursRestants !== undefined && action.echeance && <Delai jours={action.joursRestants} />}
      </div>
      <h2 className="titre-action">{action.titre}</h2>
      <div className="raison">{action.pourquoi}</div>
      <div className="meta-action">
        <span><CheckCircle2 size={13} /> Se ferme avec : {action.fermeture}</span>
        <span>Nature : {LIBELLES_NATURE[action.nature] ?? action.nature}</span>
        {action.source && <span title={action.source}>Source : {action.source}</span>}
      </div>
    </div>
  );
}

export function PageCockpit({ vehiculeId, aller, vehicule }: { vehiculeId: string; aller: (page: string) => void; vehicule?: Vehicule }) {
  const { version, rafraichir, notifier } = useApp();
  const [d, setD] = useState<TableauDeBord | null>(null);
  useEffect(() => {
    api.cockpit(vehiculeId).then(setD).catch(() => setD(null));
  }, [vehiculeId, version]);
  if (!d) return <div className="vide">Chargement…</div>;

  const k = d.kilometrage;
  const releves = k.releves.map((r) => ({ x: Date.parse(r.date), y: r.km, etiquette: `${dateFr(r.date)} : ${kmFr(r.km)}` }));
  const prochaine = d.echeances.find((e) => e.joursRestants >= 0) ?? d.echeances[0];
  const conso = d.energie.consommation[0];

  const nom = vehicule ? [vehicule.marque, vehicule.modele].filter(Boolean).join(' ') || 'Véhicule' : null;
  const aVoir = [...d.suivantes, ...d.autres];
  return (
    <div className="pile">
      {nom && (
        <div className="carte-voiture montre-barre">
          <div className="carte-voiture-haut">
            <span className="carte-voiture-icone">{vehicule?.energie === 'EL' ? <Zap size={22} /> : <Car size={22} />}</span>
            <div style={{ minWidth: 0 }}>
              <div className="carte-voiture-nom">{nom}</div>
              {vehicule?.plaque && <span className="plaque">{vehicule.plaque}</span>}
            </div>
          </div>
          <div className="carte-voiture-chiffres">
            <div><span className="petit">Compteur</span><strong>{k.dernier ? k.dernier.km.toLocaleString('fr-FR') : '—'}</strong>{k.dernier && <span className="petit">km</span>}</div>
            <div><span className="petit">Échéance</span><strong>{prochaine ? new Date(`${prochaine.date}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—'}</strong>{prochaine && <span className="petit deux-lignes">{prochaine.libelle}</span>}</div>
            <div><span className="petit">Dépenses</span><strong>{euros(d.couts.paiementsConfirmesCentimes, 0)}</strong><span className="petit">certaines</span></div>
          </div>
        </div>
      )}
      {!d.confirme && (
        <div className="carte" style={{ borderColor: 'var(--attention)', background: 'var(--attention-doux)' }}>
          <div className="ligne-espacee">
            <div>
              <h2>Ce véhicule est-il bien le vôtre ?</h2>
              <div className="second">{d.resume}. Une seule confirmation suffit : les documents suivants seront rattachés automatiquement.</div>
            </div>
            <button className="bouton primaire" onClick={async () => { await api.confirmerVehicule(vehiculeId); notifier({ type: 'ok', titre: 'Véhicule confirmé' }); rafraichir(); }}>
              Confirmer l'identité
            </button>
          </div>
        </div>
      )}

      {d.alertes.map((a) => (
        <div key={a} className="carte" style={{ borderColor: 'var(--danger)', background: 'var(--danger-doux)' }}>
          <div className="ligne"><AlertTriangle size={18} color="var(--danger)" /><strong>{a}</strong></div>
        </div>
      ))}

      {d.prioritaire ? (
        <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', alignItems: 'start' }}>
          <CarteAction action={d.prioritaire} principale />
          <div className="grille cache-barre" style={{ gap: 12 }}>
            {d.suivantes.map((a) => <CarteAction key={a.id} action={a} />)}
            {d.suivantes.length === 0 && <div className="carte vide">Aucune autre action.</div>}
          </div>
        </div>
      ) : (
        <div className="carte"><div className="ligne"><CheckCircle2 color="var(--ok)" /> <h2>Rien à faire pour l'instant d'après les documents connus.</h2></div></div>
      )}
      {aVoir.length > 0 && (
        <details className="carte montre-barre">
          <summary style={{ cursor: 'pointer' }}><strong>{aVoir.length} autre{aVoir.length > 1 ? 's' : ''} chose{aVoir.length > 1 ? 's' : ''} à voir</strong></summary>
          <div className="grille" style={{ marginTop: 12, gap: 12 }}>{aVoir.map((a) => <CarteAction key={a.id} action={a} />)}</div>
        </details>
      )}
      {d.autres.length > 0 && (
        <details className="carte cache-barre">
          <summary style={{ cursor: 'pointer' }}><strong>{d.autres.length} autre{d.autres.length > 1 ? 's' : ''} action{d.autres.length > 1 ? 's' : ''}</strong> <span className="muet">moins urgentes</span></summary>
          <div className="grille g2" style={{ marginTop: 12 }}>{d.autres.map((a) => <CarteAction key={a.id} action={a} />)}</div>
        </details>
      )}

      <CarteContraventions vehiculeId={vehiculeId} />

      <div className="grille g4 cache-barre">
        <div className="carte kpi">
          <div className="etiquette"><Gauge size={14} /> Kilométrage connu</div>
          <div className="valeur">{k.dernier ? kmFr(k.dernier.km) : '—'}</div>
          <div className="sous">{k.dernier ? <>{dateFr(k.dernier.date)} · il y a {k.dernier.ageJours} j · {k.dernier.nature === 'releve' ? 'relevé' : 'déclaré'}</> : 'Aucun relevé'}</div>
          {k.estimationAujourdhui && k.dernier && k.dernier.ageJours > 7 && <div className="sous muet">Estimation du jour ≈ {kmFr(k.estimationAujourdhui)} (non enregistrée)</div>}
        </div>
        <div className="carte kpi">
          <div className="etiquette"><Wallet size={14} /> Dépenses certaines</div>
          <div className="valeur">{euros(d.couts.paiementsConfirmesCentimes, 0)}</div>
          <div className="sous">sur {euros(d.couts.factureCentimes, 0)} facturés ({d.couts.nbFactures} facture{d.couts.nbFactures > 1 ? 's' : ''})</div>
          {d.couts.mentionsAcquittees > 0 && <div className="sous muet">{d.couts.mentionsAcquittees} « acquittée » non prouvée{d.couts.mentionsAcquittees > 1 ? 's' : ''}</div>}
        </div>
        <div className="carte kpi">
          <div className="etiquette"><CalendarClock size={14} /> Prochaine échéance</div>
          <div className="valeur" style={{ fontSize: 18, marginTop: 4 }}>{prochaine ? prochaine.libelle : '—'}</div>
          <div className="sous">{prochaine ? <>{dateFr(prochaine.date)} <Delai jours={prochaine.joursRestants} /></> : 'Aucune échéance calculable'}</div>
        </div>
        <div className="carte kpi">
          <div className="etiquette"><Fuel size={14} /> Consommation réelle</div>
          <div className="valeur">{conso ? `${conso.parCent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${conso.unite}` : '—'}<span className="muet" style={{ fontSize: 13 }}>{conso ? ' /100 km' : ''}</span></div>
          <div className="sous">{conso ? `${conso.methode === 'plein_a_plein' ? 'plein-à-plein' : 'approximation'} sur ${kmFr(conso.kmMesures)}` : 'Ajoutez des pleins ou recharges'}</div>
          {d.energie.coutParCentKm !== null && <div className="sous muet">{euros(d.energie.coutParCentKm)} d'énergie /100 km</div>}
        </div>
      </div>

      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}>
        <div className="carte">
          <div className="carte-titre"><h2><Gauge size={16} /> Kilométrage</h2><span className="muet petit">{k.releves.length} relevé{k.releves.length > 1 ? 's' : ''}</span></div>
          <Courbe points={releves} format={(v) => `${Math.round(v / 1000)} k`} formatX={(v) => new Date(v).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })}
            pointsEstimes={k.estimationAujourdhui && k.dernier && k.dernier.ageJours > 7 ? [{ x: Date.now(), y: k.estimationAujourdhui, etiquette: `Estimation du jour ≈ ${kmFr(k.estimationAujourdhui)} (non enregistrée)` }] : []} />
          {k.incoherences.length > 0 && <div className="petit" style={{ color: 'var(--danger)' }}>Incohérence : {k.incoherences.join(' ; ')}</div>}
        </div>
        <div className="carte">
          <div className="carte-titre"><h2><CalendarClock size={16} /> Échéances</h2>{d.echeances.length > 0 && <a className="bouton discret petit" href={`/api/vehicules/${vehiculeId}/agenda.ics`} title="Fichier .ics à ouvrir avec votre agenda"><CalendarPlus size={13} /> Ajouter à l'agenda</a>}</div>
          <ul className="liste">
            {d.echeances.map((e) => (
              <li key={e.libelle} className="echeance">
                <span>{e.libelle}</span>
                <Delai jours={e.joursRestants} />
                <span className="muet petit">{dateFr(e.date)}</span>
              </li>
            ))}
            {d.ct && (
              <li>
                <div className="ligne-espacee"><span>Dernier contrôle technique</span><span className={`badge ${d.ct.resultat === 'favorable' ? 'ok' : 'attention'}`}>{d.ct.resultat === 'favorable' ? 'Favorable' : 'Défavorable'}</span></div>
                <div className="muet petit">{dateFr(d.ct.date)}{d.ct.defauts.length ? ` · ${d.ct.defauts.length} défaillance${d.ct.defauts.length > 1 ? 's' : ''} relevée${d.ct.defauts.length > 1 ? 's' : ''}` : ''}</div>
              </li>
            )}
            {!d.echeances.length && !d.ct && <li className="muet">Ajoutez la carte grise et le dernier contrôle technique pour calculer les échéances.</li>}
          </ul>
          {d.usage !== 'etude' && <BlocAssurance a={d.assurance} />}
          {d.critair && <BlocCritair c={d.critair} />}
        </div>
      </div>

      {d.usage !== 'etude' && <CartePenseBetes vehiculeId={vehiculeId} />}

      <div className="grille g2">
        <div className="carte">
          <div className="carte-titre"><h2><Clock size={16} /> Dernières informations ajoutées</h2><button className="bouton discret petit" onClick={() => aller('historique')}>Tout l'historique</button></div>
          <ul className="liste">
            {d.dernieres.map((x) => (
              <li key={x.lotId}>
                <div className="ligne-espacee">
                  <strong>{x.titre} · {dateFr(x.date)}</strong>
                  {x.etat !== 'annule' && (
                    <button className="bouton discret petit" title="Annuler ce document" onClick={async () => {
                      await api.annulerLot(x.lotId);
                      notifier({ type: 'ok', titre: 'Annulé', texte: "Tout ce que ce document avait apporté est retiré." });
                      rafraichir();
                    }}><Undo2 size={13} /> Annuler</button>
                  )}
                </div>
                <div className="muet petit">{x.explication}</div>
              </li>
            ))}
          </ul>
        </div>
        <div className="carte">
          <div className="carte-titre"><h2><ListChecks size={16} /> À compléter ou vérifier</h2>{d.enAttente > 0 && <button className="bouton petit" onClick={() => aller('validation')}><Inbox size={13} /> {d.enAttente} en attente</button>}</div>
          <ul className="liste">
            {d.manques.map((m) => <li key={m}><span className="badge">Manquant</span> {m}</li>)}
            {d.ct?.defauts.filter((x) => !x.clos && x.gravite !== 'mineure').map((x) => (
              <li key={x.code}><span className="badge attention">CT</span> {x.libelle} <span className="muet">({x.gravite})</span></li>
            ))}
            {d.enAttente > 0 && <li><span className="badge attention">À vérifier</span> {d.enAttente} élément{d.enAttente > 1 ? 's' : ''} attend{d.enAttente > 1 ? 'ent' : ''} votre décision</li>}
            {!d.manques.length && !d.enAttente && <li className="muet">Rien à compléter pour l'instant.</li>}
          </ul>
          <div className="muet petit ligne" style={{ marginTop: 12 }}><Lock size={12} /> Tout reste sur {APPAREIL}. L'application ne pose jamais de diagnostic.</div>
        </div>
      </div>
    </div>
  );
}
