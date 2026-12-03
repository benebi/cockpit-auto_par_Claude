import { useEffect, useState } from 'react';
import { AlertTriangle, Archive, ChevronDown, CheckCircle2, Download, EyeOff, FileImage, FileSearch, FileText, FolderLock, Info, ShieldCheck, Trash2, Upload, FolderOpen } from 'lucide-react';
import { api, APPAREIL, dateFr, enDemo, LOCAL, type ControleDossier, type DocumentResume } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';
import { CartePartage } from '../composants/CartePartage';
import { FeuilleSuppression } from '../composants/Feuilles';

export function PageDossier({ vehiculeId, importer, importerDossier }: { vehiculeId: string; importer: () => void; importerDossier: () => void }) {
  const { version, ouvrirDocument } = useApp();
  const [docs, setDocs] = useState<DocumentResume[] | null>(null);
  const [controle, setControle] = useState<ControleDossier | null>(null);
  useEffect(() => {
    api.dossier(vehiculeId).then(setDocs).catch(() => setDocs([]));
    api.controle(vehiculeId).then(setControle).catch(() => setControle(null));
  }, [vehiculeId, version]);
  if (!docs) return <div className="vide chargement" role="status">Chargement…</div>;
  // Les déclarations tapées (« vidange faite en mai ») ne sont pas des documents : datées au jour de la saisie ici, elles tromperaient.
  // Elles vivent dans l'historique, à la date dite.
  const tous = docs;
  const declarations = tous.filter((d) => d.type === 'texte_libre').length;
  const fichiers = tous.filter((d) => d.type !== 'texte_libre');
  const tactile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const groupes = [...new Set(fichiers.map((d) => d.type))];

  return (
    <div className="pile">
      <div className="carte" style={{ paddingTop: 8, paddingBottom: 8 }}>
        <ul className="liste-lignes">
          <li>
            <a className="ligne-liste lien-ligne" href={`/api/vehicules/${vehiculeId}/export?mode=vendeur`}>
              <span className="ligne-liste-icone" aria-hidden="true"><EyeOff size={17} /></span>
              <span className="ligne-liste-corps">
                <span className="ligne-liste-titre" style={{ display: 'block' }}>Dossier pour un acheteur</span>
                <span className="ligne-liste-sous" style={{ display: 'block' }}>Historique technique sans vos données personnelles (nom, adresse, VIN complet, paiements)</span>
              </span>
              <Download size={17} aria-hidden="true" />
            </a>
          </li>
          <li>
            <a className="ligne-liste lien-ligne" href={`/api/vehicules/${vehiculeId}/export?mode=complet`}>
              <span className="ligne-liste-icone" aria-hidden="true"><Archive size={17} /></span>
              <span className="ligne-liste-corps">
                <span className="ligne-liste-titre" style={{ display: 'block' }}>Copie complète</span>
                <span className="ligne-liste-sous" style={{ display: 'block' }}>Tous les originaux et les données, dans un fichier ZIP</span>
              </span>
              <Download size={17} aria-hidden="true" />
            </a>
          </li>
        </ul>
      </div>

      {!LOCAL && <CartePartage vehiculeId={vehiculeId} />}

      {controle && <CarteControle controle={controle} />}

      {!fichiers.length && <Vide titre="Aucun document pour l’instant" texte={`Photographiez la carte grise, une facture ou un contrôle technique avec le bouton +.${declarations ? ' Ce que vous avez déclaré est dans l’historique, à sa date.' : ''}`} />}
      {fichiers.length > 0 && (
        <div className="carte" style={{ paddingTop: 10 }}>
          <div className="carte-titre"><h2><FolderLock size={16} /> {fichiers.length} document{fichiers.length > 1 ? 's' : ''}</h2>
            {!tactile && <button className="bouton discret petit" onClick={importerDossier} title="Tous les PDF, photos et CSV d’un dossier et de ses sous-dossiers"><FolderOpen size={14} /> Importer un dossier</button>}
          </div>
          {groupes.map((g) => (
            <section key={g}>
              <h3 className="titre-mois">{libelleType(g)} · {fichiers.filter((d) => d.type === g).length}</h3>
              {g === 'inconnu' && <p className="petit second" style={{ margin: '0 0 6px' }}>Touchez un document pour dire ce que c’est : il sera relu comme tel.</p>}
              <ul className="liste-lignes">
                {fichiers.filter((d) => d.type === g).map((d) => (
                  <li key={d.id}>
                    <button className="ligne-liste" onClick={() => ouvrirDocument(d.id)}>
                      <span className="ligne-liste-icone" aria-hidden="true">{d.typeMime.startsWith('image') || d.ocr !== null ? <FileImage size={17} /> : <FileText size={17} />}</span>
                      <span className="ligne-liste-corps">
                        <span className="ligne-liste-titre" style={{ display: 'block' }}>{d.nom}</span>
                        <span className="ligne-liste-sous" style={{ display: 'block' }}>
                          {dateFr(d.recuLe)} · {d.nbInformations} information{d.nbInformations > 1 ? 's' : ''}
                          {d.etat === 'en_attente' ? ' · à valider' : d.etat === 'annule' ? ' · ignoré' : ''}{d.sensible ? ' · exclu du dossier acheteur' : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="muet petit" style={{ margin: '10px 0 0' }}>Les originaux ne sont jamais modifiés et restent sur {APPAREIL}.</p>
        </div>
      )}

      <CarteSuppression vehiculeId={vehiculeId} nbDocuments={tous.length} />
    </div>
  );
}

function CarteSuppression({ vehiculeId, nbDocuments }: { vehiculeId: string; nbDocuments: number }) {
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState('ce véhicule');
  useEffect(() => {
    api.vehicules().then(({ vehicules }) => {
      const v = vehicules.find((x) => x.id === vehiculeId);
      if (v) setNom([v.marque, v.modele].filter(Boolean).join(' ') || v.plaque || 'ce véhicule');
    }).catch(() => undefined);
  }, [vehiculeId]);
  return (
    <details className="carte repli zone-danger">
      <summary><span className="ligne" style={{ gap: 8 }}><Trash2 size={16} /> Supprimer ce véhicule</span><ChevronDown size={18} aria-hidden="true" /></summary>
      <p className="second" style={{ marginTop: 0 }}>
        Ses {nbDocuments} document{nbDocuments > 1 ? 's' : ''} sont effacés définitivement de {APPAREIL} : originaux, texte lu, informations extraites et notes. Une vérification confirme que l’appli n’en garde plus rien ; le navigateur peut conserver des fragments techniques jusqu’à son nettoyage interne.
      </p>
      <button className="bouton danger-plein" onClick={() => setOuvert(true)}><Trash2 size={14} /> Supprimer ce véhicule…</button>
      {ouvert && <FeuilleSuppression vehicule={{ id: vehiculeId, nom, demo: enDemo() }} fermer={() => setOuvert(false)} apres={() => { window.location.hash = '/garage'; }} />}
    </details>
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
        <details className="repli" open={attention > 0}>
          <summary><span className="petit">{attention ? 'Voir les points' : `Voir les ${controle.points.length} vérifications`}</span><ChevronDown size={16} aria-hidden="true" /></summary>
          {[...controle.points].sort((a, b) => ordre[a.niveau] - ordre[b.niveau]).map((p) => (
            <div key={p.id} className="point-controle">
              {ICONES[p.niveau]}
              <div><strong>{p.titre}</strong><div className="petit second">{p.detail}</div></div>
            </div>
          ))}
        </details>
        <div>
          {c && (
            <>
              <div className="etiquette petit muet">Années couvertes par au moins un document</div>
              <div style={{ fontSize: '1.625rem', fontWeight: 650, marginTop: 4 }}>{c.couvertes} / {c.annees}</div>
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
