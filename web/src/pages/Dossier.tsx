import { useEffect, useState } from 'react';
import { Archive, Download, EyeOff, FileImage, FileText, FolderLock, ShieldCheck, Upload } from 'lucide-react';
import { api, dateFr, type DocumentResume } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';

export function PageDossier({ vehiculeId, importer }: { vehiculeId: string; importer: () => void }) {
  const { version, ouvrirDocument } = useApp();
  const [docs, setDocs] = useState<DocumentResume[] | null>(null);
  useEffect(() => {
    api.dossier(vehiculeId).then(setDocs).catch(() => setDocs([]));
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
            <li>Originaux non inclus tant que le caviardage n'existe pas</li>
          </ul>
          <a className="bouton" href={`/api/vehicules/${vehiculeId}/export?mode=vendeur`}><EyeOff size={14} /> Télécharger le dossier vendeur</a>
        </div>
        <div className="carte">
          <div className="carte-titre"><h2><FolderLock size={16} /> Coffre local</h2></div>
          <p className="second" style={{ marginTop: 0 }}>{docs.length} document{docs.length > 1 ? 's' : ''}. Les originaux ne sont jamais modifiés ; ils restent sur cet ordinateur, nommés par leur empreinte.</p>
          <button className="bouton" onClick={importer}><Upload size={14} /> Ajouter des documents</button>
        </div>
      </div>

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
