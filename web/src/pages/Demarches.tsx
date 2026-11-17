import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, CircleDashed, ExternalLink, FileText, Hand, Paperclip, Play, ShieldCheck, Undo2 } from 'lucide-react';
import { api, dateFr, type Demarche, type DocumentResume, type EtapeDemarche } from '../api';
import { useApp } from '../contexte';
import { importerFichiers } from '../importation';
import { Delai } from '../composants/communs';

const STATUTS: Record<EtapeDemarche['statut'], { libelle: string; classe: string }> = {
  a_faire: { libelle: 'À faire', classe: '' },
  declaree: { libelle: 'Déclarée, non prouvée', classe: 'attention' },
  prouvee: { libelle: 'Prouvée', classe: 'ok' },
  verifiee: { libelle: 'Vérifiée dans le dossier', classe: 'ok' },
};

function Etape({ vehiculeId, demarche, e, n, documents }: { vehiculeId: string; demarche: Demarche; e: EtapeDemarche; n: number; documents: DocumentResume[] }) {
  const { rafraichir, notifier, ouvrirDocument } = useApp();
  const fichier = useRef<HTMLInputElement>(null);
  const [choix, setChoix] = useState(false);
  const s = STATUTS[e.statut];
  const faite = e.statut === 'prouvee' || e.statut === 'verifiee';

  const prouver = async (documentId: string) => {
    try {
      await api.agirDemarche(vehiculeId, demarche.id, 'prouver', e.id, documentId);
      notifier({ type: 'ok', titre: 'Étape prouvée', texte: e.titre });
      setChoix(false);
      rafraichir();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Preuve refusée', texte: (err as Error).message });
    }
  };
  const televerser = async (f: FileList | null) => {
    if (!f?.length) return;
    const [r] = await importerFichiers([f[0]!], vehiculeId, () => {});
    if (r?.documentId) await prouver(r.documentId);
  };
  const annuler = async () => {
    for (const l of e.lots) await api.annulerLot(l);
    notifier({ type: 'ok', titre: 'Étape remise à faire', texte: 'Le journal garde la trace de la déclaration annulée.' });
    rafraichir();
  };

  return (
    <li className={`etape ${e.statut}`}>
      <div className="etape-pastille">{faite ? <BadgeCheck size={16} /> : e.statut === 'declaree' ? <Hand size={14} /> : n}</div>
      <div style={{ minWidth: 0 }}>
        <div className="ligne-espacee" style={{ flexWrap: 'wrap', gap: 6 }}>
          <strong>{e.titre}</strong>
          <span className="ligne" style={{ gap: 6 }}>
            {e.echeance && e.joursRestants !== null && !faite && <Delai jours={e.joursRestants} />}
            <span className={`badge ${s.classe}`}>{s.libelle}</span>
          </span>
        </div>
        <div className="petit second">{e.detail}</div>
        <div className="petit muet" style={{ marginTop: 2 }}>Preuve attendue : {e.preuve}{e.echeance ? ` · avant le ${dateFr(e.echeance)}` : ''}</div>
        {e.explication && <div className="petit" style={{ marginTop: 4, color: e.statut === 'declaree' ? 'var(--attention)' : faite ? 'var(--ok)' : 'var(--texte-2)' }}>{e.explication}</div>}
        {demarche.ouverte && (
          <div className="ligne" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
            {e.preuveDocument && (
              <button className="bouton discret petit" onClick={() => ouvrirDocument(e.preuveDocument!.id)}><FileText size={13} /> Voir la preuve</button>
            )}
            {e.statut !== 'prouvee' && (
              <>
                <button className="bouton petit" onClick={() => fichier.current?.click()}><Paperclip size={13} /> Ajouter la preuve</button>
                <input ref={fichier} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" onChange={(ev) => televerser(ev.target.files)} />
                {documents.length > 0 && <button className="bouton discret petit" onClick={() => setChoix(!choix)}>Choisir dans le coffre</button>}
              </>
            )}
            {e.statut === 'a_faire' && (
              <button className="bouton discret petit" aria-describedby={`aide-fait-${e.id}`} onClick={async () => { await api.agirDemarche(vehiculeId, demarche.id, 'declarer', e.id); rafraichir(); }}>
                Je l'ai fait
              </button>
            )}
            {e.statut === 'a_faire' && (
              <span id={`aide-fait-${e.id}`} className="petit muet" style={{ flexBasis: '100%' }}>« Je l’ai fait » sans document : l’étape reste « non prouvée ».</span>
            )}
            {e.lots.length > 0 && <button className="bouton discret petit" onClick={annuler}><Undo2 size={13} /> Annuler</button>}
          </div>
        )}
        {choix && (
          <div className="choix-document">
            {documents.map((d) => (
              <button key={d.id} className="bouton discret petit" onClick={() => prouver(d.id)}><FileText size={13} /> {d.nom} <span className="muet">· {dateFr(d.recuLe)}</span></button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export function PageDemarches({ vehiculeId }: { vehiculeId: string }) {
  const { version, rafraichir, notifier } = useApp();
  const [liste, setListe] = useState<Demarche[] | null>(null);
  const [documents, setDocuments] = useState<DocumentResume[]>([]);
  const [arret, setArret] = useState<string | null>(null);
  useEffect(() => {
    api.demarches(vehiculeId).then(setListe).catch(() => setListe([]));
    api.dossier(vehiculeId).then((d) => setDocuments(d.filter((x) => x.etat !== 'annule' && x.type !== 'texte_libre'))).catch(() => setDocuments([]));
  }, [vehiculeId, version]);
  if (!liste) return <div className="vide chargement" role="status">Chargement…</div>;

  const ouvertes = liste.filter((d) => d.ouverte);
  const autres = liste.filter((d) => !d.ouverte);

  return (
    <div className="pile">
      <div className="carte" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
        <div className="ligne"><ShieldCheck size={18} color="var(--accent)" /><strong>L’application ne fait aucune démarche à votre place.</strong></div>
        <div className="petit second" style={{ marginTop: 4 }}>Elle vous guide étape par étape. Une étape n’est marquée « prouvée » qu’avec un document : accusé d’enregistrement, certificat, attestation. Les références officielles sont à vérifier sur la fiche liée.</div>
      </div>

      {ouvertes.map((d) => {
        const pct = Math.round((d.avancement.prouvees / d.avancement.total) * 100);
        return (
          <div key={d.id} className="carte">
            <div className="carte-titre">
              <div>
                <h2>{d.titre}</h2>
                <div className="muet petit">Commencée le {dateFr(d.ouverte!.date)} · {d.avancement.prouvees} / {d.avancement.total} étapes prouvées{d.avancement.declarees ? ` · ${d.avancement.declarees} déclarée${d.avancement.declarees > 1 ? 's' : ''} sans preuve` : ''}</div>
              </div>
              <div className="ligne">
                {d.close && <span className="badge ok"><BadgeCheck size={12} /> Close, preuves à l’appui</span>}
                <a className="bouton discret petit" href={d.lien} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Fiche officielle</a>
                {arret !== d.id && <button className="bouton discret petit" onClick={() => setArret(d.id)}><Undo2 size={13} aria-hidden="true" /> Arrêter la démarche</button>}
              </div>
            </div>
            {arret === d.id && (
              <div className="ligne" role="group" aria-label="Confirmer l'arrêt de la démarche" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <span className="petit second" style={{ flexBasis: '100%' }}>La démarche et ses étapes déclarées sont retirées du suivi. Le journal garde la trace.</span>
                <button className="bouton petit danger" autoFocus onClick={async () => { await api.annulerLot(d.ouverte!.lotId); setArret(null); notifier({ type: 'ok', titre: 'Démarche arrêtée' }); rafraichir(); }}>Oui, arrêter</button>
                <button className="bouton petit" onClick={() => setArret(null)}>Continuer la démarche</button>
              </div>
            )}
            <div className="jauge" style={{ marginTop: 0, marginBottom: 12 }}><div className="jauge-remplie" style={{ width: `${pct}%` }} /></div>
            <ol className="etapes">
              {d.etapes.map((e, i) => <Etape key={e.id} vehiculeId={vehiculeId} demarche={d} e={e} n={i + 1} documents={documents} />)}
            </ol>
            <div className="muet petit" style={{ marginTop: 8 }}>Source : {d.source}{d.verifieLe ? ` · références relues le ${dateFr(d.verifieLe)}` : ' · références à relire'}</div>
          </div>
        );
      })}

      <div className="grille g3">
        {autres.map((d) => (
          <div key={d.id} className="carte">
            <h2 style={{ marginTop: 0, fontSize: '0.9375rem' }}>{d.titre}</h2>
            <p className="second petit">{d.resume}</p>
            <ul className="petit muet" style={{ paddingLeft: 18, margin: '0 0 12px' }}>
              {d.etapes.map((e) => <li key={e.id}>{e.titre}{e.statut === 'verifiee' ? ' ✓' : ''}</li>)}
            </ul>
            <button className="bouton primaire petit" onClick={async () => { await api.agirDemarche(vehiculeId, d.id, 'ouvrir'); rafraichir(); }}><Play size={13} /> Commencer</button>
          </div>
        ))}
        {!autres.length && !ouvertes.length && <div className="vide"><CircleDashed /> Aucune démarche disponible.</div>}
      </div>
    </div>
  );
}
