import { useEffect, useState } from 'react';
import { CalendarRange, FileText } from 'lucide-react';
import { api, euros, type Budget } from '../api';
import { useApp } from '../contexte';
import { couleurCategorie, Repartition } from './graphiques';

const CATEGORIES: Record<string, string> = { entretien: 'Entretien et contrôle', energie: 'Énergie', assurance: 'Assurance' };
const BASES: Record<Budget['lignes'][number]['base'], { libelle: string; classe: string }> = {
  document: { libelle: 'Document', classe: 'ok' },
  historique: { libelle: 'Votre historique', classe: '' },
  non_chiffre: { libelle: 'Non chiffré', classe: 'attention' },
};
const moisFr = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Budget des 12 prochains mois : chaque ligne dit sur quoi elle repose. */
export function CarteBudget({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [b, setB] = useState<Budget | null>(null);
  useEffect(() => {
    api.budget(vehiculeId).then(setB).catch(() => setB(null));
  }, [vehiculeId, version]);
  if (!b || b.usage === 'etude' || !b.lignes.length) return null;
  return (
    <div className="carte">
      <div className="carte-titre"><h2><CalendarRange size={16} /> Budget des 12 prochains mois</h2><span className="muet petit">jusqu'au {b.fin.split('-').reverse().join('/')}</span></div>
      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', alignItems: 'start' }}>
        <div>
          <div className="etiquette petit muet">Total prévu, postes chiffrés</div>
          <div style={{ fontSize: '1.875rem', fontWeight: 650, margin: '4px 0 2px' }}>{euros(b.totalCentimes, 0)}</div>
          <div className="petit second" style={{ marginBottom: 14 }}>
            soit {euros(Math.round(b.totalCentimes / 12), 0)} par mois{b.nbNonChiffres ? `, plus ${b.nbNonChiffres} poste${b.nbNonChiffres > 1 ? 's' : ''} non chiffré${b.nbNonChiffres > 1 ? 's' : ''}` : ''}
          </div>
          {b.parCategorie.length > 0 && <Repartition elements={b.parCategorie.map((c) => ({ libelle: CATEGORIES[c.categorie] ?? c.categorie, valeur: c.centimes, couleur: couleurCategorie(c.categorie) }))} format={(v) => euros(v, 0)} />}
        </div>
        <div className="tableau-defilant">
          <table className="tableau">
            <thead><tr><th>Poste</th><th>Quand</th><th style={{ textAlign: 'right' }}>Montant</th></tr></thead>
            <tbody>
              {b.lignes.map((l) => (
                <tr key={l.id}>
                  <td>
                    <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}><strong>{l.libelle}</strong><span className={`badge ${BASES[l.base].classe}`}>{BASES[l.base].libelle}</span></div>
                    <div className="petit muet">{l.explication}</div>
                    {l.documentId && <button className="bouton discret petit" style={{ paddingLeft: 0 }} onClick={() => ouvrirDocument(l.documentId!)}><FileText size={12} /> Voir le document</button>}
                  </td>
                  <td className="petit" style={{ whiteSpace: 'nowrap' }}>{l.mois ? moisFr(l.mois) : l.categorie === 'energie' ? 'au fil des mois' : 'à planifier'}</td>
                  <td className="chiffre" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{l.centimes !== null ? euros(l.centimes, 0) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="muet petit" style={{ marginBottom: 0 }}>{b.avertissement}</p>
    </div>
  );
}
