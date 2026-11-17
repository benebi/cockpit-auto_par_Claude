import { Fragment, useEffect, useState } from 'react';
import { CarFront, Check, CheckCheck, EyeOff, FileText, Inbox, Link2, ShieldCheck } from 'lucide-react';
import { api, type Attente, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';
import { ChoixTypeDocument } from '../composants/ChoixTypeDocument';
import { lisible } from '../composants/dates';

/** Plaque lue quand le document a été rapproché d'une voiture connue à un caractère près (sinon null). */
const plaqueVoisine = (contradictions: string[]) => contradictions.map((c) => /plaque lue sur le document \(([^)]+)\) diffère d'un caractère/u.exec(c)?.[1]).find(Boolean) ?? null;

export function PageValidation({ vehicules }: { vehicules: Vehicule[] }) {
  const { version, rafraichir, notifier, ouvrirDocument } = useApp();
  const [a, setA] = useState<Attente | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    api.attente().then(setA).catch(() => setA(null));
  }, [version]);
  if (!a) return <div className="vide chargement" role="status">Chargement…</div>;
  if (!a.total) return <Vide icone={<Inbox size={28} />} titre="Rien à valider" texte="Ce qui est lu avec certitude se range seul. Seuls les doutes arrivent ici." />;
  const groupes = new Set(a.assertions.map((x) => x.lotId)).size;
  const nom = (id: string | null) => {
    const v = vehicules.find((x) => x.id === id);
    return v ? [v.marque, v.modele, v.plaque].filter(Boolean).join(' ') : 'véhicule inconnu';
  };
  // Plaque à un caractère d'une voiture connue : si c'est vraiment un autre véhicule, il est proposé avec la plaque lue. Annulable.
  const autreVoiture = async (lotId: string, plaque: string) => {
    if (occupe) return;
    setOccupe(true);
    try {
      const r = await api.autreVoiture(lotId);
      // Rétablir : jamais si la nouvelle voiture a été confirmée entre-temps (elle ne doit pas disparaître d'un geste), et toute erreur est dite.
      const retablir = async () => {
        try {
          if (r.vehiculeId && (await api.garage()).some((v) => v.id === r.vehiculeId && v.confirme)) {
            notifier({ type: 'attention', titre: 'Véhicule déjà confirmé', texte: 'Il reste dans votre garage. Vous pouvez le supprimer depuis « Mon garage ».' });
            return;
          }
          if (r.lotId) await api.annulerLot(r.lotId);
          for (const id of r.lotsAnnules) await api.retablirLot(id);
        } catch (e) {
          notifier({ type: 'danger', titre: 'Rétablissement incomplet', texte: (e as Error).message });
        }
        rafraichir();
      };
      notifier({
        type: 'ok', titre: `Nouveau véhicule proposé : ${plaque}`, texte: 'Confirmez-le une fois, ses documents seront rangés avec lui.',
        action: { libelle: 'Rétablir', faire: () => { void retablir(); } },
      });
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Action impossible', texte: (e as Error).message });
    } finally {
      setOccupe(false);
    }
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

  // Un véhicule à confirmer = une seule carte et un seul geste, quel que soit le nombre de documents qui en parlent.
  const parVehicule = new Map<string, Attente['lots']>();
  for (const l of a.lots) if (l.vehiculeAConfirmer && l.vehiculeId) parVehicule.set(l.vehiculeId, [...(parVehicule.get(l.vehiculeId) ?? []), l]);
  const aConfirmer = [...parVehicule.entries()];
  const autresLots = a.lots.filter((l) => !(l.vehiculeAConfirmer && l.vehiculeId));

  return (
    <div className="pile">
      <div className="bandeau-calme"><ShieldCheck size={18} aria-hidden="true" /><span>Rien n’est bloqué : ici, seulement les lectures où l’appli doute.</span></div>
      {aConfirmer.map(([vehiculeId, lots]) => (
        <div key={vehiculeId} className="carte">
          <strong>{nom(vehiculeId)}</strong>
          <div className="second petit" style={{ marginTop: 4 }}>{lots.length > 1 ? `${lots.length} documents parlent de ce véhicule` : `Lu sur : ${libelleType(lots[0]!.type).toLowerCase()}`}. Est-ce le vôtre ?</div>
          {lots.length > 1 && <div className="muet petit" style={{ marginTop: 4 }}>{lots.map((l) => libelleType(l.type)).join(' · ')}</div>}
          <div className="actions-validation">
            <button className="bouton primaire" onClick={() => faire(() => api.confirmerVehicule(vehiculeId), 'Véhicule ajouté, ses documents sont rangés')}><CheckCheck size={15} /> Oui, c’est le mien</button>
            <button className="bouton discret" onClick={() => faire(async () => { for (const l of lots) await api.annulerLot(l.id); }, lots.length > 1 ? 'Documents mis de côté' : 'Document mis de côté')}><EyeOff size={15} /> Non, ignorer</button>
            <button className="bouton discret" onClick={() => ouvrirDocument(lots[0]!.documentId)}><FileText size={15} /> Voir</button>
          </div>
        </div>
      ))}
      {autresLots.map((l) => (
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
          {!l.vehiculeAConfirmer && l.type !== 'inconnu' && vehicules.some((v) => v.confirme) && <div className="petit second" style={{ marginTop: 12 }}>{l.contradictions.length ? 'Le ranger quand même avec :' : 'C’est pour quel véhicule ?'}</div>}
          <div className="actions-validation">
            {l.vehiculeAConfirmer && l.vehiculeId && <button className="bouton primaire" onClick={() => faire(() => api.confirmerVehicule(l.vehiculeId!), 'Véhicule confirmé')}><CheckCheck size={15} /> C’est bien mon véhicule</button>}
            {!l.vehiculeAConfirmer && l.type !== 'inconnu' && vehicules.filter((v) => v.confirme).map((v) => (
              <button key={v.id} className="bouton" onClick={() => faire(() => api.rattacherLot(l.id, v.id), 'Document rattaché')}><Link2 size={15} /> {nom(v.id)}</button>
            ))}
            {plaqueVoisine(l.contradictions) && (
              <button className="bouton" disabled={occupe} onClick={() => void autreVoiture(l.id, plaqueVoisine(l.contradictions)!)}><CarFront size={15} /> C’est une autre voiture ({plaqueVoisine(l.contradictions)})</button>
            )}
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
            {a.assertions.map((x, i) => {
              // Plusieurs documents : chacun a son en-tête et se confirme d'un geste, au lieu de treize « Confirmer » à la suite.
              const groupe = a.assertions.filter((y) => y.lotId === x.lotId);
              const debut = groupes > 1 && a.assertions.findIndex((y) => y.lotId === x.lotId) === i;
              const atelier = groupe.find((y) => y.predicat === 'atelier.nom')?.valeur;
              const date = groupe.find((y) => y.predicat === 'document.date')?.valeur;
              return (<Fragment key={x.id}>
              {debut && (
                <li className="validation-groupe">
                  <h3 className="petit">{atelier ?? 'Document'}{date ? ` · ${date}` : ''}</h3>
                  {groupe.length > 1 && <button className="bouton petit" onClick={() => faire(async () => { for (const y of groupe) await api.confirmer(y.id); }, `${groupe.length} informations confirmées`)}><CheckCheck size={14} /> Tout confirmer ({groupe.length})</button>}
                </li>
              )}
              <li style={{ padding: '12px 0' }}>
                <div className="ligne-liste-sous">{x.libelle}{vehicules.length > 1 ? ` · ${nom(x.vehiculeId)}` : ''}</div>
                <div className="ligne-liste-titre" style={{ marginTop: 2 }}>{x.valeur}</div>
                {x.extrait && <div className="muet petit" style={{ marginTop: 2 }}>{x.nature === 'calcul' ? 'Calculé, pas lu, d’après' : 'Lu :'} « {x.extrait} »</div>}
                <div className="actions-validation">
                  <button className="bouton primaire" onClick={() => faire(() => api.confirmer(x.id), 'Information confirmée')}><Check size={15} /> Confirmer</button>
                  <button className="bouton" onClick={() => void ignorer([x.id])}><EyeOff size={15} /> Ignorer</button>
                  {x.documentId && <button className="bouton discret" onClick={() => ouvrirDocument(x.documentId!, x.id)}><FileText size={15} /> Preuve</button>}
                </div>
              </li>
              </Fragment>);
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
