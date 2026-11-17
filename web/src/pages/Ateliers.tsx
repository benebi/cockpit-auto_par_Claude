import { useEffect, useState } from 'react';
import { ClipboardCheck, FileText, Wrench } from 'lucide-react';
import { api, dateFr, euros, type Atelier } from '../api';
import { useApp } from '../contexte';
import { Vide } from '../composants/communs';

const NATURES: Record<Atelier['visites'][number]['nature'], string> = { intervention: 'Facture', devis: 'Devis', controle: 'Procès-verbal' };

/** Les ateliers et centres de contrôle cités par vos documents : visites, montants facturés, travaux. Sans avis ni classement. */
export function PageAteliers({ importer }: { importer: () => void }) {
  const { version, ouvrirDocument } = useApp();
  const [ateliers, setAteliers] = useState<Atelier[] | null>(null);
  const [filtre, setFiltre] = useState<string>('');
  useEffect(() => { api.ateliers().then(setAteliers).catch(() => setAteliers([])); }, [version]);
  if (!ateliers) return <div className="vide chargement" role="status">Chargement…</div>;
  if (!ateliers.length) {
    return (
      <Vide icone={<Wrench size={28} />} titre="Aucun atelier pour l’instant" texte="Les garages et centres de contrôle apparaissent ici dès qu’une facture, un devis ou un procès-verbal les nomme.">
        <button className="bouton primaire" onClick={importer}>Ajouter des documents</button>
      </Vide>
    );
  }

  const vehicules = [...new Map(ateliers.flatMap((a) => a.vehicules).map((v) => [v.id, v])).values()];
  const visibles = filtre ? ateliers.filter((a) => a.vehicules.some((v) => v.id === filtre)) : ateliers;
  const plaque = (id: string) => vehicules.find((v) => v.id === id)?.plaque ?? vehicules.find((v) => v.id === id)?.titre ?? '';
  const groupes: [Atelier['genre'], string][] = [['atelier', 'Ateliers'], ['controle', 'Centres de contrôle technique']];

  return (
    <div className="pile">
      <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <p className="second" style={{ margin: 0, maxWidth: 640 }}>
          Ce que vos factures, devis et procès-verbaux disent de chaque atelier. Aucun avis, aucun classement : seulement les visites, les travaux et les montants facturés.
        </p>
        {vehicules.length > 1 && (
          <label className="champ-etiquete">Véhicule
            <select className="champ" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
              <option value="">Tous les véhicules</option>
              {vehicules.map((v) => <option key={v.id} value={v.id}>{v.titre}{v.plaque ? ` · ${v.plaque}` : ''}</option>)}
            </select>
          </label>
        )}
      </div>

      {groupes.map(([genre, titre]) => {
        const liste = visibles.filter((a) => a.genre === genre);
        if (!liste.length) return null;
        return (
          <section key={genre} className="pile" aria-labelledby={`titre-${genre}`}>
            <h2 id={`titre-${genre}`} className="titre-section">{genre === 'atelier' ? <Wrench size={16} /> : <ClipboardCheck size={16} />} {titre} <span className="muet petit">{liste.length}</span></h2>
            <div className="grille g2" style={{ alignItems: 'start' }}>
              {liste.map((a) => {
                const visites = filtre ? a.visites.filter((v) => v.vehiculeId === filtre) : a.visites;
                return (
                  <article key={a.cle} className="carte carte-atelier">
                    <div className="carte-titre" style={{ alignItems: 'flex-start' }}>
                      <h3>{a.nom}</h3>
                      <div className="ligne" style={{ gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {a.vehicules.map((v) => <span key={v.id} className="badge" title={v.titre}>{v.plaque ?? v.titre}{v.etude ? ' · à l’étude' : ''}</span>)}
                      </div>
                    </div>
                    {a.variantes.length > 0 && <p className="petit muet" style={{ margin: '-4px 0 8px' }}>Regroupe : {a.variantes.join(' · ')}</p>}
                    <dl className="chiffres-atelier">
                      <div><dt>{genre === 'atelier' ? 'Visites facturées' : 'Contrôles'}</dt><dd>{a.nbVisites}{a.nbDevis > 0 && <span className="muet petit"> + {a.nbDevis} devis</span>}</dd></div>
                      <div><dt>Dernière visite</dt><dd>{a.derniere ? dateFr(a.derniere) : '—'}</dd></div>
                      {genre === 'atelier' && <div><dt>Total facturé</dt><dd>{a.totalCentimes ? euros(a.totalCentimes) : '—'}</dd></div>}
                    </dl>
                    <ul className="visites-atelier">
                      {visites.map((v) => (
                        <li key={v.lotId}>
                          <button type="button" className="ligne-visite" onClick={() => ouvrirDocument(v.documentId)}>
                            <span className="visite-date">{dateFr(v.date)}</span>
                            <span className="visite-texte">
                              <span>{v.resume.join(' ; ')}</span>
                              <span className="muet petit">
                                <FileText size={12} aria-hidden="true" /> {NATURES[v.nature]}{vehicules.length > 1 ? ` · ${plaque(v.vehiculeId)}` : ''}{v.km !== null ? ` · ${v.km.toLocaleString('fr-FR')} km` : ''}
                              </span>
                            </span>
                            <span className="visite-montant">{v.montantCentimes !== null ? <>{euros(v.montantCentimes)}{v.nature === 'devis' && <span className="muet petit"> devis</span>}</> : ''}</span>
                            <span className="visuellement-cache"> : voir le document</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="petit muet" style={{ margin: '4px 0 0' }}>Un montant facturé n’indique pas que la facture a été payée. Un devis n’est pas compté dans le total.</p>
    </div>
  );
}
