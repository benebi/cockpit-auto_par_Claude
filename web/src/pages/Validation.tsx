import { useEffect, useState } from 'react';
import { Check, CheckCheck, FileText, Inbox, Link2, Undo2 } from 'lucide-react';
import { api, type Attente, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { BadgeStatut, Vide } from '../composants/communs';

export function PageValidation({ vehicules }: { vehicules: Vehicule[] }) {
  const { version, rafraichir, notifier, ouvrirDocument } = useApp();
  const [a, setA] = useState<Attente | null>(null);
  useEffect(() => {
    api.attente().then(setA).catch(() => setA(null));
  }, [version]);
  if (!a) return <div className="vide">Chargement…</div>;
  if (!a.total) return <Vide icone={<Inbox size={28} />} titre="Rien à valider" texte="Les documents reconnus avec certitude sont appliqués automatiquement ; le reste arrive ici." />;
  const nom = (id: string | null) => {
    const v = vehicules.find((x) => x.id === id);
    return v ? [v.marque, v.modele, v.plaque].filter(Boolean).join(' ') : 'véhicule inconnu';
  };
  const faire = async (f: () => Promise<unknown>, titre: string) => {
    try {
      await f();
      notifier({ type: 'ok', titre });
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Action impossible', texte: (e as Error).message });
    }
  };

  return (
    <div className="pile">
      <p className="second" style={{ margin: 0 }}>Ces éléments n'ont pas été appliqués automatiquement : confiance insuffisante, contradiction, ou preuve qui demande votre contrôle. Rien n'est pris en compte tant que vous n'avez pas décidé.</p>
      {a.lots.map((l) => (
        <div key={l.id} className="carte">
          <div className="ligne-espacee">
            <div>
              <strong>{libelleType(l.type)}</strong> <span className="muet">· {l.nomDocument}</span>
              <div className="second">{l.explication}</div>
              {l.contradictions.map((c) => <div key={c} style={{ color: 'var(--danger)' }}>{c}</div>)}
            </div>
            <button className="bouton discret petit" onClick={() => ouvrirDocument(l.documentId)}><FileText size={14} /> Voir</button>
          </div>
          {l.assertions.length > 0 && (
            <div className="faits">
              {l.assertions.slice(0, 12).map((x) => <button key={x.id} className="fait propose" onClick={() => ouvrirDocument(l.documentId, x.id)}><span className="muet petit">{x.libelle}</span> {x.valeur}</button>)}
            </div>
          )}
          <div className="ligne" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            {l.vehiculeAConfirmer && l.vehiculeId && <button className="bouton primaire petit" onClick={() => faire(() => api.confirmerVehicule(l.vehiculeId!), 'Véhicule confirmé')}><CheckCheck size={14} /> C'est bien mon véhicule</button>}
            {!l.vehiculeAConfirmer && l.type !== 'inconnu' && vehicules.filter((v) => v.confirme).map((v) => (
              <button key={v.id} className="bouton petit" onClick={() => faire(() => api.rattacherLot(l.id, v.id), 'Document rattaché')}><Link2 size={14} /> Rattacher à {nom(v.id)}</button>
            ))}
            <button className="bouton discret petit danger" onClick={() => faire(() => api.annulerLot(l.id), 'Document écarté')}><Undo2 size={14} /> Écarter</button>
          </div>
        </div>
      ))}
      {a.assertions.length > 0 && (
        <div className="carte">
          <div className="carte-titre"><h2>Informations à vérifier ({a.assertions.length})</h2></div>
          <table className="tableau">
            <thead><tr><th>Information</th><th>Valeur proposée</th><th>Véhicule</th><th>Statut</th><th><span className="visuellement-cache">Actions</span></th></tr></thead>
            <tbody>
              {a.assertions.map((x) => (
                <tr key={x.id}>
                  <td>{x.libelle}<div className="muet petit">confiance {Math.round(x.confiance * 100)} %</div></td>
                  <td><strong>{x.valeur}</strong>{x.extrait && <div className="muet petit">« {x.extrait} »</div>}</td>
                  <td className="petit">{nom(x.vehiculeId)}</td>
                  <td><BadgeStatut statut={x.statut} active={x.active} /></td>
                  <td>
                    <div className="ligne">
                      {x.documentId && <button className="bouton discret petit" onClick={() => ouvrirDocument(x.documentId!, x.id)}>Preuve</button>}
                      <button className="bouton petit" onClick={() => faire(() => api.confirmer(x.id), 'Information confirmée')}><Check size={14} /> Confirmer</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
