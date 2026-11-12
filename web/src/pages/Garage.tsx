import { useEffect, useState } from 'react';
import { AlertTriangle, BatteryCharging, CalendarClock, CalendarRange, Car, Fuel, Gauge, Inbox, Plus, Wallet } from 'lucide-react';
import { api, dateFr, euros, kmFr, type VehiculeGarage } from '../api';
import { useApp } from '../contexte';
import { BadgeGravite, Delai } from '../composants/communs';
import { PastilleCritair } from '../composants/Critair';
import { CarteRappels } from '../composants/Rappels';

/** Tous les véhicules d'un coup d'œil, triés par urgence de leur action prioritaire. */
export function PageGarage({ choisir, importer }: { choisir: (id: string) => void; importer: () => void }) {
  const { version } = useApp();
  const [liste, setListe] = useState<VehiculeGarage[] | null>(null);
  useEffect(() => {
    api.garage().then(setListe).catch(() => setListe([]));
  }, [version]);
  if (!liste) return <div className="vide">Chargement…</div>;

  const ordre = { securite: 0, legal: 1, financier: 2, donnees: 3, confort: 4 } as const;
  const tries = [...liste].sort((a, b) => (a.prioritaire ? ordre[a.prioritaire.gravite] : 9) - (b.prioritaire ? ordre[b.prioritaire.gravite] : 9));
  const total = liste.filter((v) => v.usage !== 'etude').reduce((s, v) => s + v.depenses12Mois, 0);

  return (
    <div className="pile">
      <div className="grille g4">
        <div className="carte kpi"><div className="etiquette"><Car size={14} /> Véhicules</div><div className="valeur">{liste.length}</div><div className="sous">{liste.filter((v) => !v.confirme).length ? `${liste.filter((v) => !v.confirme).length} à confirmer` : 'tous confirmés'}</div></div>
        <div className="carte kpi"><div className="etiquette"><Wallet size={14} /> Dépenses sur 12 mois</div><div className="valeur">{euros(total, 0)}</div><div className="sous">vos véhicules, hors véhicules à l'étude</div></div>
        <div className="carte kpi"><div className="etiquette"><CalendarRange size={14} /> Budget des 12 prochains mois</div><div className="valeur">{euros(liste.reduce((s, v) => s + (v.budget12Mois ?? 0), 0), 0)}</div><div className="sous">postes chiffrés par vos documents, détail dans Coûts</div></div>
        <div className="carte kpi"><div className="etiquette"><AlertTriangle size={14} /> Actions ouvertes</div><div className="valeur">{liste.reduce((s, v) => s + v.nbActions, 0)}</div><div className="sous">{liste.reduce((s, v) => s + v.alertes, 0) ? `${liste.reduce((s, v) => s + v.alertes, 0)} alerte(s)` : 'aucune alerte'}</div></div>
      </div>
      <CarteRappels choisir={choisir} />
      <div className="grille-garage">
        {tries.map((v) => (
          <button key={v.id} className="carte carte-vehicule" onClick={() => choisir(v.id)}>
            <div className="ligne-espacee">
              <div className="ligne" style={{ minWidth: 0 }}>
                <div className="icone-vehicule">{v.energie === 'EL' ? <BatteryCharging size={20} /> : <Car size={20} />}</div>
                <div style={{ minWidth: 0, textAlign: 'left' }}>
                  <h2 style={{ margin: 0 }}>{[v.marque, v.modele].filter(Boolean).join(' ') || 'Véhicule'}</h2>
                  <div className="ligne" style={{ gap: 6 }}>
                    <div className="plaque">{v.plaque ?? 'plaque inconnue'}</div>
                    {v.critair && <PastilleCritair classe={v.critair.classe} nonClasse={v.critair.nonClasse} taille={20} />}
                  </div>
                </div>
              </div>
              {v.usage === 'etude' && <span className="badge accent">À l'étude</span>}
              {!v.confirme && <span className="badge attention">À confirmer</span>}
              {v.enAttente > 0 && v.confirme && <span className="badge attention"><Inbox size={12} /> {v.enAttente}</span>}
            </div>
            {v.prioritaire ? (
              <div className="prioritaire-garage">
                <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}><BadgeGravite gravite={v.prioritaire.gravite} />{v.prioritaire.joursRestants !== null && <Delai jours={v.prioritaire.joursRestants} />}</div>
                <strong>{v.prioritaire.titre}</strong>
              </div>
            ) : <div className="prioritaire-garage muet">Rien à faire d'après les documents connus.</div>}
            <div className="faits-garage petit">
              <span><Gauge size={13} /> {v.kilometrage ? kmFr(v.kilometrage.km) : '—'}</span>
              <span><CalendarClock size={13} /> {v.prochaine ? <>{v.prochaine.libelle} · {dateFr(v.prochaine.date)}</> : 'aucune échéance'}</span>
              <span><Wallet size={13} /> {euros(v.depenses12Mois, 0)} sur 12 mois</span>
              <span><Fuel size={13} /> {v.consommation ? `${v.consommation.parCent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${v.consommation.unite}/100 km` : 'consommation inconnue'}</span>
            </div>
          </button>
        ))}
        <button className="carte carte-vehicule ajout" onClick={importer}>
          <Plus size={22} />
          <strong>Ajouter un véhicule</strong>
          <span className="petit muet">Déposez sa carte grise ou une facture : le véhicule est proposé automatiquement.</span>
        </button>
      </div>
    </div>
  );
}
