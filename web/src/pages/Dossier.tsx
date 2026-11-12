import { useEffect, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, Download, EyeOff, FileImage, FileSearch, FileText, FolderLock, Info, ShieldCheck, Upload } from 'lucide-react';
import { api, dateFr, type ControleDossier, type DocumentResume } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';

export function PageDossier({ vehiculeId, importer }: { vehiculeId: string; importer: () => void }) {
  const { version, ouvrirDocument } = useApp();
  const [docs, setDocs] = useState<DocumentResume[] | null>(null);
  const [controle, setControle] = useState<ControleDossier | null>(null);
  useEffect(() => {
    api.dossier(vehiculeId).then(setDocs).catch(() => setDocs([]));
    api.controle(vehiculeId).then(setControle).catch(() => setControle(null));
  }, [vehiculeId, version]);
  if (!docs) return <div className="vide">Chargement…</div>;
  const groupes = [...new Set(docs.map((d) => d.type))];

  return (
    <div className="pile">
      <div className="grille g3">
        <div className="carte">
          <div className="carte-titre"><h2><Archive size={16} /> Export complet</h2></div>
          <p className="second" style={{ marginTop: 0 }}>Tout le dossier : originaux, faits prouvés (JSON), kilométrages et dépenses (CSV), rapport imprimable et manifest d'empreintes SHA-256.</p>
          <a className="bouton primaire" href={`/api/vehicules/${vehiculeId}/export?mode=complet`}><Download size={14} /> Télécharger (ZIP)</a>
        </div>
        <div className="carte">
          <div className="carte-titre"><h2><ShieldCheck size={16} /> Dossier vendeur</h2></div>
          <p className="second" style={{ marginTop: 0 }}>Historique technique pour un acheteur, sans vos données personnelles.</p>
          <ul className="petit second" style={{ margin: '0 0 12px', paddingLeft: 18 }}>
            <li>Nom du titulaire et carte grise exclus</li>
            <li>VIN partiel, mention « acquittée » et paiements exclus</li>
            <li>Originaux caviardés : nom, adresse, VIN et coordonnées masqués</li>
          </ul>
          <a className="bouton" href={`/api/vehicules/${vehiculeId}/export?mode=vendeur`}><EyeOff size={14} /> Télécharger le dossier vendeur</a>
        </div>
        <div className="carte">
          <div className="carte-titre"><h2><FolderLock size={16} /> Coffre local</h2></div>
          <p className="second" style={{ marginTop: 0 }}>{docs.length} document{docs.length > 1 ? 's' : ''}. Les originaux ne sont jamais modifiés ; ils restent sur cet ordinateur, nommés par leur empreinte.</p>
          <button className="bouton" onClick={importer}><Upload size={14} /> Ajouter des documents</button>
        </div>
      </div>

      {controle && <CarteControle controle={controle} />}

      {!docs.length && <Vide titre="Le coffre est vide" texte="Glissez une carte grise, une facture ou un procès-verbal de contrôle technique n'importe où dans la fenêtre." />}
      {groupes.map((g) => (
        <div key={g} className="carte">
          <div className="carte-titre"><h2>{libelleType(g)}</h2><span className="muet petit">{docs.filter((d) => d.type === g).length}</span></div>
          <div className="grille g3" style={{ gap: 10 }}>
            {docs.filter((d) => d.type === g).map((d) => (
              <button key={d.id} className="carte" style={{ textAlign: 'left', cursor: 'pointer', padding: 14, boxShadow: 'none' }} onClick={() => ouvrirDocument(d.id)}>
                <div className="ligne">{d.typeMime.startsWith('image') || d.ocr !== null ? <FileImage size={18} /> : <FileText size={18} />}<strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.nom}</strong></div>
                <div className="muet petit" style={{ marginTop: 6 }}>Ajouté le {dateFr(d.recuLe)} · {d.nbInformations} information{d.nbInformations > 1 ? 's' : ''}</div>
                <div className="ligne" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                  {d.etat === 'en_attente' && <span className="badge attention">En attente</span>}
                  {d.etat === 'annule' && <span className="badge">Annulé</span>}
                  {d.ocr !== null && <span className="badge">Lecture optique {Math.round(d.ocr * 100)} %</span>}
                  {d.sensible && <span className="badge danger">Sensible : exclu du dossier vendeur</span>}
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const ICONES = {
  ok: <CheckCircle2 size={18} color="var(--ok)" />,
  attention: <AlertTriangle size={18} color="var(--attention)" />,
  info: <Info size={18} color="var(--texte-3)" />,
};

/** Contrôle de cohérence du dossier : ce qu'un acheteur vérifierait, appliqué aux documents. */
function CarteControle({ controle }: { controle: ControleDossier }) {
  const attention = controle.points.filter((p) => p.niveau === 'attention').length;
  const ordre = { attention: 0, info: 1, ok: 2 } as const;
  const c = controle.couverture;
  return (
    <div className="carte">
      <div className="carte-titre">
        <h2><FileSearch size={16} /> Contrôle du dossier</h2>
        <span className={`badge ${attention ? 'attention' : 'ok'}`}>{attention ? `${attention} point${attention > 1 ? 's' : ''} à éclaircir` : 'Aucune incohérence détectée'}</span>
      </div>
      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <div>
          {[...controle.points].sort((a, b) => ordre[a.niveau] - ordre[b.niveau]).map((p) => (
            <div key={p.id} className="point-controle">
              {ICONES[p.niveau]}
              <div><strong>{p.titre}</strong><div className="petit second">{p.detail}</div></div>
            </div>
          ))}
        </div>
        <div>
          {c && (
            <>
              <div className="etiquette petit muet">Années couvertes par au moins un document</div>
              <div style={{ fontSize: 26, fontWeight: 650, marginTop: 4 }}>{c.couvertes} / {c.annees}</div>
              <div className="annees">
                {Array.from({ length: c.annees }, (_, i) => String(c.premiereAnnee + i)).map((a) => (
                  <span key={a} className={`annee ${c.manquantes.includes(a) ? 'manquante' : ''}`}>{a}</span>
                ))}
              </div>
            </>
          )}
          <p className="muet petit" style={{ marginTop: 16 }}>{controle.avertissement}</p>
        </div>
      </div>
    </div>
  );
}
