import { useEffect, useState } from 'react';
import { Check, CheckCheck, EyeOff, FileText, Inbox, Link2, ShieldCheck } from 'lucide-react';
import { api, type Attente, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';
import { ChoixTypeDocument } from '../composants/ChoixTypeDocument';

/** Texte du moteur rendu plus lisible : sans préfixe technique, dates ISO en français. */
const lisible = (t: string) => t
  .replace(/^Mis en attente\s*:\s*/u, '')
  .replace(/\s*\(confiance [\d.,]+\)/g, '')
  .replace(/\bni VIN\b/g, 'ni numéro de série')
  .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, a: string, m: string, j: string) => new Date(`${a}-${m}-${j}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));

export function PageValidation({ vehicules }: { vehicules: Vehicule[] }) {
  const { version, rafraichir, notifier, ouvrirDocument } = useApp();
  const [a, setA] = useState<Attente | null>(null);
  useEffect(() => {
    api.attente().then(setA).catch(() => setA(null));
  }, [version]);
  if (!a) return <div className="vide">Chargement…</div>;
  if (!a.total) return <Vide icone={<Inbox size={28} />} titre="Rien à valider" texte="Ce que l’appli lit avec certitude est rangé tout seul. Les lectures incertaines arriveront ici, sans jamais rien bloquer." />;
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

  const ignorer = async (ids: string[]) => {
    try {
      for (const id of ids) await api.ignorer(id);
      notifier({
        type: 'ok', titre: ids.length > 1 ? `${ids.length} informations ignorées` : 'Information ignorée', texte: 'Elle n’est pas prise en compte.',
        action: { libelle: 'Annuler', faire: () => { void Promise.all(ids.map((id) => api.remettreAValider(id))).then(rafraichir); } },
      });
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Action impossible', texte: (e as Error).message });
    }
  };

  return (
    <div className="pile">
      <div className="bandeau-calme"><ShieldCheck size={18} aria-hidden="true" /><span>Rien n’est bloqué : l’appli marche sans que vous validiez. Ces lectures incertaines ne comptent pas tant que vous ne les confirmez pas. Confirmez, ignorez, ou laissez-les là.</span></div>
      {a.lots.map((l) => (
        <div key={l.id} className="carte">
          <div className="ligne-espacee" style={{ alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}>
              <strong>{libelleType(l.type)}</strong>
              {l.nomDocument && <div className="muet petit" style={{ overflowWrap: 'anywhere' }}>{l.nomDocument}</div>}
              <div className="second petit" style={{ marginTop: 4 }}>{lisible(l.explication)}</div>
              {l.contradictions.filter((c) => !l.explication.includes(c)).map((c) => <div key={c} className="petit" style={{ color: 'var(--danger)' }}>{lisible(c)}</div>)}
            </div>
            <button className="bouton discret petit" onClick={() => ouvrirDocument(l.documentId)}><FileText size={14} /> Voir</button>
          </div>
          {l.type === 'inconnu' && (
            <div style={{ marginTop: 12 }}>
              <div className="petit second" style={{ marginBottom: 6 }}>Qu’est-ce que c’est ? Un geste suffit, il sera relu comme tel.</div>
              <ChoixTypeDocument documentId={l.documentId} choisi={(r) => { if (r) notifier({ type: r.etat === 'applique' ? 'ok' : 'info', titre: `Relu comme ${libelleType(r.type).toLowerCase()}`, texte: lisible(r.explication) }); }} />
            </div>
          )}
          {!l.vehiculeAConfirmer && l.type !== 'inconnu' && vehicules.some((v) => v.confirme) && <div className="petit second" style={{ marginTop: 12 }}>C’est pour quel véhicule ?</div>}
          <div className="actions-validation">
            {l.vehiculeAConfirmer && l.vehiculeId && <button className="bouton primaire" onClick={() => faire(() => api.confirmerVehicule(l.vehiculeId!), 'Véhicule confirmé')}><CheckCheck size={15} /> C'est bien mon véhicule</button>}
            {!l.vehiculeAConfirmer && l.type !== 'inconnu' && vehicules.filter((v) => v.confirme).map((v) => (
              <button key={v.id} className="bouton" onClick={() => faire(() => api.rattacherLot(l.id, v.id), 'Document rattaché')}><Link2 size={15} /> {nom(v.id)}</button>
            ))}
            <button className="bouton discret" onClick={() => faire(() => api.annulerLot(l.id), 'Document ignoré')}><EyeOff size={15} /> Ignorer</button>
          </div>
        </div>
      ))}
      {a.assertions.length > 0 && (
        <div className="carte">
          <div className="carte-titre">
            <h2>{a.assertions.length > 1 ? `${a.assertions.length} informations à vérifier` : '1 information à vérifier'}</h2>
            {a.assertions.length > 1 && <button className="bouton discret petit" onClick={() => void ignorer(a.assertions.map((x) => x.id))}><EyeOff size={14} /> Tout ignorer</button>}
          </div>
          <ul className="liste-lignes">
            {a.assertions.map((x) => (
              <li key={x.id} style={{ padding: '12px 0' }}>
                <div className="ligne-liste-sous">{x.libelle} · {nom(x.vehiculeId)}</div>
                <div className="ligne-liste-titre" style={{ marginTop: 2 }}>{x.valeur}</div>
                {x.extrait && <div className="muet petit" style={{ marginTop: 2 }}>Lu : « {x.extrait} »</div>}
                <div className="actions-validation">
                  <button className="bouton primaire" onClick={() => faire(() => api.confirmer(x.id), 'Information confirmée')}><Check size={15} /> Confirmer</button>
                  <button className="bouton" onClick={() => void ignorer([x.id])}><EyeOff size={15} /> Ignorer</button>
                  {x.documentId && <button className="bouton discret" onClick={() => ouvrirDocument(x.documentId!, x.id)}><FileText size={15} /> Preuve</button>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
