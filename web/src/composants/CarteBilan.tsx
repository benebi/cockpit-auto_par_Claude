import { useEffect, useState } from 'react';
import { CalendarCheck2, Fuel, Gauge, Printer, Wallet, Wrench } from 'lucide-react';
import { api, dateFr, euros, kmFr, type Bilan } from '../api';
import { useApp } from '../contexte';
import { couleurCategorie } from './graphiques';

/** Écart en texte : jamais une couleur seule pour dire « plus » ou « moins ». */
function Ecart({ actuel, precedent }: { actuel: number; precedent: number }) {
  if (!precedent && !actuel) return <span className="muet">—</span>;
  if (!precedent) return <span className="muet">nouveau</span>;
  const d = actuel - precedent;
  if (d === 0) return <span className="muet">identique</span>;
  return <span>{d > 0 ? '+' : '−'}{euros(Math.abs(d), 0)}</span>;
}

/** Bilan d'une année civile, comparé à l'année précédente. */
export function CarteBilan({ vehiculeId }: { vehiculeId: string }) {
  const { version } = useApp();
  const [annee, setAnnee] = useState<number | undefined>(undefined);
  const [b, setB] = useState<Bilan | null>(null);
  useEffect(() => { setAnnee(undefined); }, [vehiculeId]);
  useEffect(() => {
    api.bilan(vehiculeId, annee).then(setB).catch(() => setB(null));
  }, [vehiculeId, annee, version]);
  if (!b) return null;

  const max = Math.max(1, ...b.depenses.parCategorie.flatMap((c) => [c.centimes, c.precedenteCentimes]));
  const rien = !b.kilometres && !b.depenses.nbLignes && !b.interventions.length && !b.controles.length && !b.energie.length;

  return (
    <div className="carte">
      <div className="carte-titre" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h2><CalendarCheck2 size={16} /> Bilan de l'année {b.annee}{b.enCours && <span className="badge" style={{ marginLeft: 8 }}>en cours</span>}</h2>
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="choix-annees" role="group" aria-label="Année du bilan">
            {b.anneesDisponibles.slice(0, 6).map((a) => (
              <button key={a} className={`puce-choix ${a === b.annee ? 'actif' : ''}`} aria-pressed={a === b.annee} onClick={() => setAnnee(a)}>{a}</button>
            ))}
          </div>
          <a className="bouton discret petit" href={`/api/vehicules/${vehiculeId}/bilan.html?annee=${b.annee}`} target="_blank" rel="noopener" title="Page imprimable, à enregistrer en PDF depuis le navigateur"><Printer size={13} /> Imprimer</a>
        </div>
      </div>

      {rien ? <p className="muet">Aucun document daté de {b.annee} pour ce véhicule.</p> : (
        <>
          <div className="grille g3 bilan-kpis">
            <div className="kpi">
              <div className="etiquette"><Gauge size={14} /> Kilomètres relevés</div>
              <div className="valeur">{b.kilometres ? kmFr(b.kilometres.km) : '—'}</div>
              <div className="sous">{b.kilometres ? `du ${dateFr(b.kilometres.du)} au ${dateFr(b.kilometres.au)}` : 'moins de deux relevés exploitables'}</div>
            </div>
            <div className="kpi">
              <div className="etiquette"><Wallet size={14} /> Dépenses</div>
              <div className="valeur">{euros(b.depenses.totalCentimes, 0)}</div>
              <div className="sous">{b.annee - 1} : {euros(b.depenses.precedenteCentimes, 0)} · écart <Ecart actuel={b.depenses.totalCentimes} precedent={b.depenses.precedenteCentimes} /></div>
            </div>
            <div className="kpi">
              <div className="etiquette"><Fuel size={14} /> Énergie</div>
              <div className="valeur">{b.energie.length ? b.energie.map((e) => `${e.quantite.toLocaleString('fr-FR')} ${e.unite}`).join(' + ') : '—'}</div>
              <div className="sous">{b.energie.length ? b.energie.map((e) => `${e.nbPleins} ${e.unite === 'kWh' ? 'recharge' : 'plein'}${e.nbPleins > 1 ? 's' : ''} · ${euros(e.centimes, 0)}`).join(' ; ') : 'aucun plein saisi'}{b.coutParKm !== null ? ` · ${b.coutParKm.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} €/km` : ''}</div>
            </div>
          </div>

          {b.depenses.parCategorie.length > 0 && (
            <>
              <p className="petit muet cache-mobile" style={{ margin: '16px 0 6px' }}>Barre colorée : {b.annee} · barre grise : {b.annee - 1}, à la même échelle.</p>
              <table className="tableau bilan-categories">
                <thead><tr><th>Poste</th><th className="cache-mobile" style={{ width: '40%' }}><span className="visuellement-cache">Comparaison en barres</span></th><th className="droite">{b.annee}</th><th className="droite">{b.annee - 1}</th><th className="droite">Écart</th></tr></thead>
                <tbody>
                  {b.depenses.parCategorie.map((c) => (
                    <tr key={c.categorie}>
                      <td><span className="pastille-couleur" style={{ background: couleurCategorie(c.categorie) }} /> {b.libelles[c.categorie] ?? c.categorie}</td>
                      <td className="cache-mobile">
                        <div className="barre-bilan" style={{ width: `${(c.centimes / max) * 100}%`, background: couleurCategorie(c.categorie) }} title={`${b.annee} : ${euros(c.centimes, 0)}`} />
                        <div className="barre-bilan precedente" style={{ width: `${(c.precedenteCentimes / max) * 100}%` }} title={`${b.annee - 1} : ${euros(c.precedenteCentimes, 0)}`} />
                      </td>
                      <td className="droite">{euros(c.centimes, 0)}</td>
                      <td className="droite muet">{euros(c.precedenteCentimes, 0)}</td>
                      <td className="droite"><Ecart actuel={c.centimes} precedent={c.precedenteCentimes} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {(b.interventions.length > 0 || b.controles.length > 0) && (
            <div className="bilan-faits">
              <h3><Wrench size={14} /> Interventions et contrôles de {b.annee}</h3>
              <ul>
                {[...b.interventions.map((i) => ({ date: i.date, texte: `${i.operations.join(' ; ')}${i.atelier ? ` (${i.atelier})` : ''}`, detail: [i.km !== null ? kmFr(i.km) : null, i.montantCentimes !== null ? euros(i.montantCentimes) : null].filter(Boolean).join(' · ') })),
                  ...b.controles.map((c) => ({ date: c.date, texte: `${c.nature} : ${c.resultat ?? 'résultat inconnu'}`, detail: c.nbDefauts ? `${c.nbDefauts} défaillance${c.nbDefauts > 1 ? 's' : ''} relevée${c.nbDefauts > 1 ? 's' : ''}` : '' }))]
                  .sort((x, y) => (x.date ?? '').localeCompare(y.date ?? ''))
                  .map((f, n) => <li key={n}><span className="muet">{dateFr(f.date)}</span> {f.texte}{f.detail && <span className="muet"> · {f.detail}</span>}</li>)}
              </ul>
            </div>
          )}
          <p className="petit muet" style={{ marginTop: 12 }}>{b.avertissement}</p>
        </>
      )}
    </div>
  );
}
