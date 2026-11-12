import { useEffect, useState } from 'react';
import { BadgeCheck, CircleHelp, Plus, Receipt, Wallet } from 'lucide-react';
import { api, dateFr, euros, type Depenses, type Possession } from '../api';
import { useApp } from '../contexte';
import { BarresEmpilees, couleurCategorie, ORDRE_CATEGORIES, Repartition } from '../composants/graphiques';
import { CarteBudget } from '../composants/CarteBudget';
import { CartePossession } from '../composants/CartePossession';
import { CarteBilan } from '../composants/CarteBilan';
import { Vide } from '../composants/communs';
import { BoutonRapprochement } from '../composants/Rapprochement';

const ORDRE = ORDRE_CATEGORIES;
const couleur = couleurCategorie;

function BadgePaiement({ p }: { p: string }) {
  if (p === 'confirme') return <span className="badge ok"><BadgeCheck size={12} />Payé (prouvé)</span>;
  if (p === 'acquittee_declaree') return <span className="badge attention" title="La mention « acquittée » est une déclaration du garage, pas une preuve de paiement."><CircleHelp size={12} />« Acquittée », non prouvé</span>;
  if (p === 'inconnu') return <span className="badge"><CircleHelp size={12} />Règlement inconnu</span>;
  return <span className="muet petit">Déclaré</span>;
}

function FormulairePaiement({ vehiculeId, montantInitial, fermer }: { vehiculeId: string; montantInitial: string; fermer: () => void }) {
  const { notifier, rafraichir } = useApp();
  const [montant, setMontant] = useState(montantInitial);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [justificatif, setJustificatif] = useState('');
  return (
    <div className="voile modale-centre" onClick={fermer}>
      <div className="modale" onClick={(e) => e.stopPropagation()}>
        <h2>Confirmer un paiement</h2>
        <p className="second">Un paiement devient une « dépense certaine » seulement avec un justificatif : relevé bancaire, reçu de carte, virement.</p>
        <div className="colonne">
          <label>Montant (€)<input className="champ" style={{ width: '100%' }} value={montant} onChange={(e) => setMontant(e.target.value)} /></label>
          <label>Date du paiement<input className="champ" type="date" style={{ width: '100%' }} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Justificatif<input className="champ" style={{ width: '100%' }} placeholder="Ex. relevé bancaire d'avril, ligne CB GARAGE…" value={justificatif} onChange={(e) => setJustificatif(e.target.value)} /></label>
        </div>
        <div className="ligne" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="bouton discret" onClick={fermer}>Annuler</button>
          <button className="bouton primaire" disabled={!justificatif.trim()} onClick={async () => {
            try {
              await api.paiement(vehiculeId, montant, date, justificatif);
              notifier({ type: 'ok', titre: 'Paiement confirmé' });
              rafraichir();
              fermer();
            } catch (e) {
              notifier({ type: 'danger', titre: 'Paiement non enregistré', texte: (e as Error).message });
            }
          }}>Confirmer le paiement</button>
        </div>
      </div>
    </div>
  );
}

function KpiPossession({ vehiculeId }: { vehiculeId: string }) {
  const { version } = useApp();
  const [p, setP] = useState<Possession | null>(null);
  useEffect(() => {
    api.possession(vehiculeId).then(setP).catch(() => setP(null));
  }, [vehiculeId, version]);
  return (
    <div className="carte kpi">
      <div className="etiquette">Coût total au kilomètre</div>
      {p?.coutParKm != null ? (
        <><div className="valeur">{p.coutParKm.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</div><div className="sous">achat, dépenses{p.revente ? ' et revente estimée' : ''}, depuis l'achat</div></>
      ) : (
        <><div className="valeur" style={{ fontSize: 16, marginTop: 6 }}>Incomplet</div><div className="sous">{p?.manque.length ? `Il manque ${p.manque[0]}.` : 'Kilométrage insuffisant depuis l’achat.'}</div></>
      )}
    </div>
  );
}

export function PageCouts({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [d, setD] = useState<Depenses | null>(null);
  const [paiement, setPaiement] = useState<string | null>(null);
  const [docs, setDocs] = useState<Record<string, string>>({});
  useEffect(() => {
    api.depenses(vehiculeId).then(setD).catch(() => setD(null));
    api.historique(vehiculeId).then((h) => setDocs(Object.fromEntries(h.filter((e) => e.documentId).map((e) => [e.lotId, e.documentId!])))).catch(() => {});
  }, [vehiculeId, version]);
  if (!d) return <div className="vide">Chargement…</div>;
  if (!d.lignes.length) return <Vide icone={<Wallet size={28} />} titre="Aucune dépense connue" texte="Ajoutez une facture, un ticket de carburant, ou tapez « assurance 540 € » dans la barre de saisie." />;

  const annees = [...new Set(d.parAnCategorie.map((x) => x.annee))];
  const categories = ORDRE.filter((c) => d.parCategorie.some((x) => x.categorie === c));
  const factures = d.lignes.filter((l) => l.statut === 'facture');
  const confirmees = factures.filter((l) => l.paiement === 'confirme').reduce((s, l) => s + l.centimes, 0);
  const totalFactures = factures.reduce((s, l) => s + l.centimes, 0);

  return (
    <div className="pile">
      <div className="grille g4">
        <div className="carte kpi"><div className="etiquette">Total connu</div><div className="valeur">{euros(d.totalCentimes, 0)}</div><div className="sous">factures, énergie et dépenses déclarées</div></div>
        <div className="carte kpi"><div className="etiquette">Factures payées (prouvé)</div><div className="valeur">{euros(confirmees, 0)}</div><div className="sous">sur {euros(totalFactures, 0)} facturés</div></div>
        <div className="carte kpi"><div className="etiquette">Coût au kilomètre (12 mois)</div><div className="valeur">{d.coutParKm !== null ? `${d.coutParKm.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}</div><div className="sous">{d.distance ? `dépenses connues sur ${d.distance.toLocaleString('fr-FR')} km parcourus` : 'Kilométrage insuffisant'}</div></div>
        <KpiPossession vehiculeId={vehiculeId} />
      </div>

      <CarteBudget vehiculeId={vehiculeId} />
      <CartePossession vehiculeId={vehiculeId} />
      <CarteBilan vehiculeId={vehiculeId} />

      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}>
        <div className="carte">
          <div className="carte-titre"><h2>Dépenses par année</h2></div>
          <BarresEmpilees periodes={annees} series={categories.map((c) => ({ cle: c, libelle: d.libelles[c] ?? c, couleur: couleur(c) }))}
            valeurs={(p, s) => d.parAnCategorie.find((x) => x.annee === p && x.categorie === s)?.centimes ?? 0} format={(v) => euros(v, 0)} />
          <div className="legende">{categories.map((c) => <span key={c}><i style={{ background: couleur(c) }} />{d.libelles[c]}</span>)}</div>
        </div>
        <div className="carte">
          <div className="carte-titre"><h2>Répartition</h2></div>
          <Repartition elements={d.parCategorie.map((c) => ({ libelle: d.libelles[c.categorie] ?? c.categorie, valeur: c.centimes, couleur: couleur(c.categorie) }))} format={(v) => euros(v, 0)} />
        </div>
      </div>

      <div className="carte">
        <div className="carte-titre">
          <h2><Receipt size={16} /> Toutes les dépenses</h2>
          <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
            <BoutonRapprochement />
            <button className="bouton petit" onClick={() => setPaiement('')}><Plus size={13} /> Confirmer un paiement</button>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tableau">
            <thead><tr><th>Date</th><th>Catégorie</th><th>Détail</th><th className="droite">Montant</th><th>Paiement</th><th><span className="visuellement-cache">Preuve</span></th></tr></thead>
            <tbody>
              {d.lignes.map((l) => (
                <tr key={l.assertionId} className={docs[l.lotId] ? 'cliquable' : ''} tabIndex={docs[l.lotId] ? 0 : undefined} onClick={() => docs[l.lotId] && ouvrirDocument(docs[l.lotId]!, l.assertionId)} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && docs[l.lotId]) { e.preventDefault(); ouvrirDocument(docs[l.lotId]!, l.assertionId); } }}>
                  <td>{dateFr(l.date)}</td>
                  <td><span className="ligne"><i style={{ width: 8, height: 8, borderRadius: 2, background: couleur(l.categorie), display: 'inline-block' }} />{d.libelles[l.categorie]}</span></td>
                  <td>{l.libelle}</td>
                  <td className="droite chiffre">{euros(l.centimes)}</td>
                  <td><BadgePaiement p={l.paiement} /></td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {l.statut === 'facture' && l.paiement !== 'confirme' && <button className="bouton discret petit" onClick={() => setPaiement((l.centimes / 100).toFixed(2).replace('.', ','))}>Prouver le paiement</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {paiement !== null && <FormulairePaiement vehiculeId={vehiculeId} montantInitial={paiement} fermer={() => setPaiement(null)} />}
    </div>
  );
}
