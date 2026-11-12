import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Link2Off, Share2 } from 'lucide-react';
import { api, dateFr, LOCAL, type Partage } from '../api';
import { useApp } from '../contexte';

const PAR_DEFAUT = ['entretien', 'controles', 'kilometrage'];
const ETATS: Record<Partage['etat'], { texte: string; classe: string }> = {
  actif: { texte: 'Actif', classe: 'ok' },
  expire: { texte: 'Expiré', classe: '' },
  revoque: { texte: 'Accès coupé', classe: '' },
};

/** Partage minimal et révocable : sections choisies, durée limitée, accès coupé d'un clic. */
export function CartePartage({ vehiculeId }: { vehiculeId: string }) {
  if (LOCAL) return <PartageIndisponible />;
  return <CartePartageServeur vehiculeId={vehiculeId} />;
}

/** Sur le téléphone, rien n'est hébergé : un lien de consultation n'aurait personne pour y répondre. */
function PartageIndisponible() {
  return (
    <div className="carte">
      <div className="carte-titre"><h2 className="ligne"><Share2 size={16} /> Partage en lecture seule</h2></div>
      <p className="second" style={{ margin: 0 }}>
        Sur le téléphone, vos données ne quittent pas l'appareil : il n'y a donc pas de lien à envoyer. Pour transmettre l'historique, utilisez l'export du dossier vendeur ci-dessus, ou le partage par lien depuis l'application sur ordinateur.
      </p>
    </div>
  );
}

function CartePartageServeur({ vehiculeId }: { vehiculeId: string }) {
  const { version, notifier } = useApp();
  const [donnees, setDonnees] = useState<{ partages: Partage[]; sections: Record<string, string>; durees: number[] } | null>(null);
  const [sections, setSections] = useState<string[]>(PAR_DEFAUT);
  const [jours, setJours] = useState(30);
  const [libelle, setLibelle] = useState('');
  const [copie, setCopie] = useState<string | null>(null);
  const [tout, setTout] = useState(false);

  const charger = () => api.partages(vehiculeId).then(setDonnees).catch(() => setDonnees(null));
  useEffect(() => { charger(); }, [vehiculeId, version]);
  if (!donnees) return null;

  const basculer = (s: string) => setSections((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]));
  const url = (p: Partage) => `${location.origin}${p.lien}`;
  const copier = async (p: Partage) => {
    try {
      await navigator.clipboard.writeText(url(p));
      setCopie(p.id);
      setTimeout(() => setCopie(null), 2000);
    } catch {
      notifier({ type: 'attention', titre: 'Copie impossible', texte: url(p) });
    }
  };
  const creer = async () => {
    try {
      const p = await api.creerPartage(vehiculeId, sections, jours, libelle);
      setLibelle('');
      await charger();
      copier(p);
      notifier({ type: 'ok', titre: 'Lien créé', texte: `Valable jusqu'au ${dateFr(p.expireLe)}. Vous pouvez couper l'accès à tout moment.` });
    } catch (e) {
      notifier({ type: 'danger', titre: 'Partage impossible', texte: (e as Error).message });
    }
  };
  const couper = async (p: Partage) => {
    await api.revoquerPartage(p.id);
    await charger();
    notifier({ type: 'ok', titre: 'Accès coupé', texte: 'Le lien affiche désormais « Ce lien n’est plus valable ».' });
  };

  const actifs = donnees.partages.filter((p) => p.etat === 'actif');
  const anciens = donnees.partages.filter((p) => p.etat !== 'actif');
  const visibles = [...actifs, ...(tout ? anciens : [])];

  return (
    <div className="carte">
      <div className="carte-titre"><h2><Share2 size={16} /> Partager une consultation</h2>{actifs.length > 0 && <span className="badge ok">{actifs.length} lien{actifs.length > 1 ? 's' : ''} actif{actifs.length > 1 ? 's' : ''}</span>}</div>
      <p className="second" style={{ marginTop: 0 }}>
        Un lien en lecture seule, pour un acheteur ou un garage : il ne montre que ce que vous cochez, expire de lui-même et peut être coupé à tout moment.
        Jamais de VIN, de nom, d'adresse ni de document original.
      </p>
      <div className="grille-partage">
        <fieldset className="choix-sections">
          <legend className="petit second">Sections montrées</legend>
          <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(donnees.sections).map(([cle, texte]) => {
              const actif = sections.includes(cle);
              return (
                <button key={cle} type="button" className={`puce-choix ${actif ? 'actif' : ''}`} aria-pressed={actif} onClick={() => basculer(cle)}>
                  {actif && <Check size={13} />} {texte}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="ligne" style={{ flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <label className="champ-etiquete">Valable
            <select className="champ" value={jours} onChange={(e) => setJours(Number(e.target.value))}>
              {donnees.durees.map((d) => <option key={d} value={d}>{d === 1 ? '24 heures' : `${d} jours`}</option>)}
            </select>
          </label>
          <label className="champ-etiquete" style={{ flex: '1 1 180px' }}>Pour vous y retrouver (facultatif, non montré)
            <input className="champ" value={libelle} maxLength={60} placeholder="Ex. acheteur annonce, garage Dupont" onChange={(e) => setLibelle(e.target.value)} />
          </label>
          <button className="bouton primaire" onClick={creer} disabled={!sections.length}><Link2 size={14} /> Créer le lien</button>
        </div>
      </div>
      <p className="petit muet" style={{ margin: '10px 0 0' }}>
        Dans ce prototype local, le lien ne s'ouvre que depuis cet ordinateur : rien n'est publié sur Internet. Seuls le nombre de consultations et la date de la dernière sont notés.
      </p>

      {visibles.length > 0 && (
        <ul className="liste-partages">
          {visibles.map((p) => (
            <li key={p.id} className={p.etat !== 'actif' ? 'inactif' : ''}>
              <div className="partage-info">
                <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <strong>{p.libelle || `Lien du ${dateFr(p.creeLe)}`}</strong>
                  <span className={`badge ${ETATS[p.etat].classe}`}>{ETATS[p.etat].texte}</span>
                </div>
                <div className="petit second">{p.sections.map((s) => donnees.sections[s] ?? s).join(' · ')}</div>
                <div className="petit muet">
                  {p.etat === 'actif' ? `Expire le ${dateFr(p.expireLe)}` : p.etat === 'revoque' ? `Coupé le ${dateFr(p.revoqueLe)}` : `Expiré le ${dateFr(p.expireLe)}`}
                  {' · '}{p.consultations ? `${p.consultations} consultation${p.consultations > 1 ? 's' : ''}, la dernière le ${dateFr(p.derniereConsultation)}` : 'jamais consulté'}
                </div>
              </div>
              {p.etat === 'actif' && (
                <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <button className="bouton" onClick={() => copier(p)}>{copie === p.id ? <><Check size={14} /> Copié</> : <><Copy size={14} /> Copier le lien</>}</button>
                  <a className="bouton" href={p.lien} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Aperçu</a>
                  <button className="bouton danger" onClick={() => couper(p)}><Link2Off size={14} /> Couper l'accès</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {anciens.length > 0 && (
        <button className="bouton discret petit" style={{ marginTop: 8 }} onClick={() => setTout((t) => !t)} aria-expanded={tout}>
          {tout ? 'Masquer les liens expirés ou coupés' : anciens.length > 1 ? `Voir les ${anciens.length} liens expirés ou coupés` : 'Voir le lien expiré ou coupé'}
        </button>
      )}
    </div>
  );
}
