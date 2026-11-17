import { useEffect, useState } from 'react';
import { dateEcheance, delaiFr, nomEcheance } from '../delai';
import { AlertTriangle, BatteryCharging, ChevronDown, CalendarClock, CalendarRange, Camera, Car, Fuel, Gauge, Inbox, Plus, Trash2, Wallet } from 'lucide-react';
import { api, dateFr, enDemo, euros, kmFr, LOCAL, type VehiculeGarage } from '../api';
import { useModules } from '../modules';
import { FeuilleAjout, FeuilleSuppression } from '../composants/Feuilles';
import { useApp } from '../contexte';
import { BadgeGravite, Delai } from '../composants/communs';
import { PastilleCritair } from '../composants/Critair';
import { CarteRappels } from '../composants/Rappels';

/** Tous les véhicules d'un coup d'œil, triés par urgence de leur action prioritaire. */
export function PageGarage({ choisir, importer, photographier }: { choisir: (id: string) => void; importer: () => void; photographier: () => void }) {
  const { version } = useApp();
  const { profil, actif } = useModules();
  // Mode simple : un papier qui manque n'est pas « la » chose à faire sur une voiture ; la ligne d'échéance suffit.
  const discret = (v: VehiculeGarage) => profil === 'simple' && LOCAL && v.prioritaire?.gravite === 'donnees' && /^Ajouter /.test(v.prioritaire.titre);
  // Mode Essentiel : une carte dit la voiture, son compteur et la prochaine chose à faire. L'argent et la consommation sont en Avancé.
  const [liste, setListe] = useState<VehiculeGarage[] | null>(null);
  const [ajout, setAjout] = useState(false);
  const [aSupprimer, setASupprimer] = useState<{ id: string; nom: string } | null>(null);
  const nom = (v: VehiculeGarage) => [v.marque, v.modele].filter(Boolean).join(' ') || v.plaque || 'ce véhicule';
  useEffect(() => {
    api.garage().then(setListe).catch(() => setListe([]));
  }, [version]);
  if (!liste) return <div className="vide chargement" role="status">Chargement…</div>;
  // La prochaine échéance n'est pas répétée quand c'est déjà la chose à faire affichée au-dessus (même jour).
  const plat = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // La prochaine échéance datée ne répète pas une ligne de « L'essentiel » déjà dite en retard.
  const dejaEnRetard = (v: VehiculeGarage) => !!v.prochaine && (v.enRetard ?? []).some((l) => plat(nomEcheance(v.prochaine!.libelle)).startsWith(plat(l.libelle)));
  // Retards de « L'essentiel » qui ne redisent pas la chose à faire affichée au-dessus.
  const retards = (v: VehiculeGarage) => (v.enRetard ?? []).filter((l) => !(v.prioritaire && plat(v.prioritaire.titre).includes(plat(l.libelle))));
  const memeJour = (v: VehiculeGarage) => !!v.prochaine && !!v.prioritaire && v.prioritaire.joursRestants !== null
    && v.prochaine.joursRestants === v.prioritaire.joursRestants;

  const ordre = { securite: 0, legal: 1, financier: 2, donnees: 3, confort: 4 } as const;
  // Les voitures vendues en dernier : leur historique reste, elles n'ont plus rien d'urgent.
  const tries = [...liste].sort((a, b) => Number(a.usage === 'vendue') - Number(b.usage === 'vendue') || (a.urgence ?? 9e9) - (b.urgence ?? 9e9) || (a.prioritaire ? ordre[a.prioritaire.gravite] : 9) - (b.prioritaire ? ordre[b.prioritaire.gravite] : 9));
  const total = liste.filter((v) => v.usage !== 'etude').reduce((s, v) => s + v.depenses12Mois, 0);

  return (
    <div className="pile">
      <div className="grille-garage">
        {tries.map((v) => (
          <div key={v.id} className="vehicule-garage">
          <button className="carte carte-vehicule" onClick={() => choisir(v.id)}>
            <div className="ligne-espacee">
              <div className="ligne" style={{ minWidth: 0 }}>
                <div className="icone-vehicule">{v.energie === 'EL' ? <BatteryCharging size={20} /> : <Car size={20} />}</div>
                <div style={{ minWidth: 0, textAlign: 'left' }}>
                  <h2 style={{ margin: 0 }}>{[v.marque, v.modele].filter(Boolean).join(' ') || 'Ma voiture'}</h2>
                  <div className="ligne" style={{ gap: 6 }}>
                    <div className="plaque">{v.plaque ?? 'plaque inconnue'}</div>
                    {v.critair && actif('critair') && <PastilleCritair classe={v.critair.classe} nonClasse={v.critair.nonClasse} taille={20} />}
                  </div>
                </div>
              </div>
              {v.usage === 'etude' && <span className="badge accent">À l’étude</span>}
              {v.usage === 'vendue' && <span className="badge">Vendue</span>}
              {!v.confirme && <span className="badge attention">À confirmer</span>}
              {v.enAttente > 0 && v.confirme && <span className="badge" title="À valider, quand vous voulez"><Inbox size={12} aria-hidden="true" /> {v.enAttente} à valider</span>}
            </div>
            {discret(v) ? null : v.prioritaire ? (
              <div className="prioritaire-garage">
                <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>{(profil !== 'simple' || v.prioritaire.gravite === 'securite') && <BadgeGravite gravite={v.prioritaire.gravite} />}{v.prioritaire.joursRestants !== null && <Delai jours={v.prioritaire.joursRestants} retardKm={v.prioritaire.retardKm} environ={v.prioritaire.retardKmEnviron} />}</div>
                <strong>{v.prioritaire.titre}</strong>
              </div>
            ) : <div className="prioritaire-garage muet">Rien à faire d’après les documents connus.</div>}
            <div className="faits-garage petit">
              {/* Ce qui est en retard vient d'abord, dans l'ordre du cockpit ; la prochaine date attend qu'il soit fait. */}
              {retards(v).slice(0, 2).map((l) => <span key={l.libelle} className="retard-garage"><AlertTriangle size={13} aria-hidden="true" /> {l.libelle} · {l.restant ?? 'à faire maintenant'}</span>)}
              {v.kilometrage && <span><Gauge size={13} /> {kmFr(v.kilometrage.km)}</span>}
              {v.prochaine && !(memeJour(v) && !discret(v)) && !dejaEnRetard(v) && !retards(v).length && <span><CalendarClock size={13} /> {nomEcheance(v.prochaine.libelle)} · {v.prochaine.joursRestants < 0 ? delaiFr(v.prochaine) : dateEcheance(v.prochaine).replace(/^le /, '')}</span>}
              {actif('couts') && v.depenses12Mois > 0 && <span><Wallet size={13} /> {euros(v.depenses12Mois, 0)} sur 12 mois</span>}
              {actif('energie') && v.consommation && <span><Fuel size={13} /> {v.consommation.parCent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} {v.consommation.unite}/100 km</span>}
            </div>
          </button>
          <button className="bouton discret supprimer-vehicule" onClick={() => setASupprimer({ id: v.id, nom: nom(v) })} aria-label={`Supprimer ${nom(v)}`} title="Supprimer ce véhicule"><Trash2 size={17} /></button>
          </div>
        ))}
        <button className="carte carte-vehicule ajout" onClick={() => setAjout(true)}>
          <span className="ajout-rond"><Plus size={24} /></span>
          <strong>Ajouter un véhicule</strong>
          <span className="petit muet"><Camera size={13} style={{ verticalAlign: '-2px' }} /> Scannez sa carte grise, ou décrivez-la en deux touches.</span>
        </button>
      </div>
      <CarteRappels choisir={choisir} />
      {liste.length > 1 && actif('couts') && (
        <details className="repli">
          <summary><span>Chiffres du garage</span><ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="grille g4" style={{ marginTop: 4 }}>
          <div className="carte kpi"><div className="etiquette"><Car size={14} /> Véhicules</div><div className="valeur">{liste.length}</div><div className="sous">{liste.filter((v) => !v.confirme).length ? `${liste.filter((v) => !v.confirme).length} à confirmer` : 'tous confirmés'}</div></div>
          <div className="carte kpi"><div className="etiquette"><Wallet size={14} /> Dépenses sur 12 mois</div><div className="valeur">{euros(total, 0)}</div><div className="sous">vos véhicules, hors véhicules à l’étude</div></div>
          <div className="carte kpi"><div className="etiquette"><CalendarRange size={14} /> Budget des 12 prochains mois</div><div className="valeur">{euros(liste.reduce((s, v) => s + (v.budget12Mois ?? 0), 0), 0)}</div><div className="sous">postes chiffrés par vos documents, détail dans Coûts</div></div>
          <div className="carte kpi"><div className="etiquette"><AlertTriangle size={14} /> Actions ouvertes</div><div className="valeur">{liste.reduce((s, v) => s + v.nbActions, 0)}</div><div className="sous">{liste.reduce((s, v) => s + v.alertes, 0) ? `${liste.reduce((s, v) => s + v.alertes, 0)} alerte(s)` : 'aucune alerte de sécurité'}</div></div>
        </div>
        </details>
      )}
      {ajout && <FeuilleAjout titre="Ajouter un véhicule" aide="Scannez sa carte grise (ou une facture) : la voiture est proposée automatiquement, vous la confirmez ensuite." photographier={photographier} choisir={importer} decrire={() => window.dispatchEvent(new Event('cockpit:decrire-voiture'))} fermer={() => setAjout(false)} />}
      {aSupprimer && <FeuilleSuppression vehicule={{ ...aSupprimer, demo: enDemo() }} fermer={() => setASupprimer(null)} />}
    </div>
  );
}
