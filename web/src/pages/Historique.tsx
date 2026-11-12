import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ClipboardCheck, FileText, Fuel, IdCard, MessageSquareText, Receipt, ScrollText, ShieldCheck, Stamp, Wrench } from 'lucide-react';
import { api, dateFr, type EvenementHistorique } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';

const ICONES: Record<string, ReactNode> = {
  carte_grise: <IdCard size={13} />, facture: <Wrench size={13} />, devis: <ScrollText size={13} />, pv_ct: <ClipboardCheck size={13} />, attestation_assurance: <ShieldCheck size={13} />, avis_contravention: <Stamp size={13} />,
  ticket_energie: <Fuel size={13} />, releve_csv: <Fuel size={13} />, texte_libre: <MessageSquareText size={13} />, inconnu: <FileText size={13} />,
};

const FILTRES: { cle: string; libelle: string; types: string[] }[] = [
  { cle: 'tout', libelle: 'Tout', types: [] },
  { cle: 'entretien', libelle: 'Entretien et réparations', types: ['facture', 'devis'] },
  { cle: 'ct', libelle: 'Contrôles techniques', types: ['pv_ct'] },
  { cle: 'energie', libelle: 'Énergie', types: ['ticket_energie', 'releve_csv'] },
  { cle: 'notes', libelle: 'Notes et observations', types: ['texte_libre'] },
  { cle: 'admin', libelle: 'Administratif', types: ['carte_grise', 'attestation_assurance', 'avis_contravention'] },
];

export function PageHistorique({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [evts, setEvts] = useState<EvenementHistorique[] | null>(null);
  const [filtre, setFiltre] = useState('tout');
  const [recherche, setRecherche] = useState('');
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  useEffect(() => {
    api.historique(vehiculeId).then(setEvts).catch(() => setEvts([]));
  }, [vehiculeId, version]);

  const visibles = useMemo(() => {
    const f = FILTRES.find((x) => x.cle === filtre)!;
    const q = recherche.trim().toLowerCase();
    return (evts ?? []).filter((e) => (!f.types.length || f.types.includes(e.type)) && (!q || JSON.stringify(e.assertions.map((a) => a.valeur)).toLowerCase().includes(q) || e.titre.toLowerCase().includes(q)));
  }, [evts, filtre, recherche]);

  if (!evts) return <div className="vide">Chargement…</div>;
  let anneeCourante = '';
  return (
    <div className="pile">
      <div className="ligne-espacee" style={{ flexWrap: 'wrap' }}>
        <div className="onglets" style={{ marginBottom: 0, borderBottom: 0, flexWrap: 'wrap' }}>
          {FILTRES.map((f) => <button key={f.cle} className={`onglet ${filtre === f.cle ? 'actif' : ''}`} onClick={() => setFiltre(f.cle)}>{f.libelle}</button>)}
        </div>
        <input className="champ" placeholder="Rechercher (pneus, vidange, 2025…)" value={recherche} onChange={(e) => setRecherche(e.target.value)} style={{ width: 260 }} />
      </div>
      {!visibles.length && <Vide titre="Aucun événement" texte="Ajoutez des documents ou une note pour construire l'historique." />}
      <div className="chrono">
        {visibles.map((e) => {
          const annee = (e.date ?? '').slice(0, 4) || 'Sans date';
          const entete = annee !== anneeCourante ? <div className="chrono-annee">{annee}</div> : null;
          anneeCourante = annee;
          const visiblesFaits = e.assertions.filter((a) => !a.predicat.startsWith('vehicule.') && !['document.date', 'ct.date', 'titulaire.nom'].includes(a.predicat));
          return (
            <div key={e.lotId}>
              {entete}
              <div className="chrono-item">
                <div className="chrono-point">{ICONES[e.type] ?? <Receipt size={13} />}</div>
                <div className="carte">
                  <div className="ligne-espacee">
                    <div>
                      <strong>{e.titre}</strong> <span className="muet">· {dateFr(e.date)}</span>
                      {e.etat === 'en_attente' && <span className="badge attention" style={{ marginLeft: 8 }}>En attente</span>}
                    </div>
                    {e.documentId && e.type !== 'texte_libre' && <button className="bouton discret petit" onClick={() => ouvrirDocument(e.documentId!)}><FileText size={13} /> Document</button>}
                  </div>
                  {e.contradictions.map((c) => <div key={c} className="petit" style={{ color: 'var(--danger)' }}>{c}</div>)}
                  {visiblesFaits.length > 12 && (
                    <div className="second petit" style={{ marginTop: 6 }}>
                      {visiblesFaits.filter((a) => a.predicat === 'energie.plein').length} pleins ou recharges, {visiblesFaits.filter((a) => a.predicat === 'odometre.releve').length} kilométrages
                    </div>
                  )}
                  <div className="faits" style={visiblesFaits.length > 12 && !ouverts.has(e.lotId) ? { maxHeight: 64, overflow: 'hidden' } : undefined}>
                    {visiblesFaits.map((a) => (
                      <button key={a.id} className={`fait ${a.active ? '' : 'propose'}`} title={`${a.libelle} — cliquez pour voir la preuve`} onClick={() => a.documentId && ouvrirDocument(a.documentId, a.id)}>
                        <span className="muet petit">{a.libelle}</span> {a.valeur}
                      </button>
                    ))}
                    {!visiblesFaits.length && e.type === 'carte_grise' && <span className="muet petit">Identité du véhicule</span>}
                  </div>
                  {visiblesFaits.length > 12 && (
                    <button className="bouton discret petit" style={{ marginTop: 6 }} onClick={() => setOuverts((o) => new Set(o).add(e.lotId))} hidden={ouverts.has(e.lotId)}>Afficher les {visiblesFaits.length} lignes</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
