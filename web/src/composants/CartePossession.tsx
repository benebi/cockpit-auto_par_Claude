import { useEffect, useState } from 'react';
import { PencilLine, Scale } from 'lucide-react';
import { dateLongue } from './dates';
import { api, dateFr, euros, kmFr, type Possession } from '../api';
import { useApp } from '../contexte';
import { couleurCategorie, Repartition } from './graphiques';

const LIBELLES: Record<string, string> = { entretien: 'Entretien', energie: 'Énergie', assurance: 'Assurance', taxes: 'Taxes', peage_stationnement: 'Péage et stationnement', accessoires: 'Accessoires', lavage: 'Lavage', amende: 'Amendes', autre: 'Autre' };

function FormulaireAchat({ vehiculeId, p, fermer }: { vehiculeId: string; p: Possession; fermer: () => void }) {
  const { rafraichir, notifier } = useApp();
  const [prix, setPrix] = useState(p.achat ? String(p.achat.centimes / 100) : '');
  const [date, setDate] = useState(p.achat?.date ?? '');
  const [km, setKm] = useState(p.achat?.km != null ? String(p.achat.km) : '');
  const [revente, setRevente] = useState(p.revente ? String(p.revente.centimes / 100) : '');
  const envoyer = async (action: () => Promise<unknown>, titre: string) => {
    try {
      await action();
      notifier({ type: 'ok', titre, texte: 'Annulable depuis l’historique, comme toute déclaration.' });
      fermer();
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Déclaration refusée', texte: (e as Error).message });
    }
  };
  return (
    <div className="colonne" style={{ gap: 10 }}>
      <form className="ligne" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); void envoyer(() => api.declarerAchat(vehiculeId, prix, date, km), 'Achat enregistré'); }}>
        <label className="champ-etiquete">Prix d’achat (€)<input className="champ" style={{ width: 120 }} inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} /></label>
        <label className="champ-etiquete">Date d’achat<input className="champ" style={{ width: 150 }} type="date" lang="fr" value={date} onChange={(e) => setDate(e.target.value)} />{date && <span className="date-lisible">{dateLongue(date)}</span>}</label>
        <label className="champ-etiquete">Km à l’achat (facultatif)<input className="champ" style={{ width: 130 }} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} /></label>
        <button className="bouton petit" type="submit" disabled={!prix.trim() || !date}>Enregistrer l’achat</button>
      </form>
      <form className="ligne" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); void envoyer(() => api.declarerRevente(vehiculeId, revente), 'Estimation enregistrée'); }}>
        <label className="champ-etiquete">Revente estimée par vous (€)<input className="champ" style={{ width: 120 }} inputMode="decimal" value={revente} onChange={(e) => setRevente(e.target.value)} /></label>
        <button className="bouton petit" type="submit" disabled={!revente.trim()}>Enregistrer l’estimation</button>
      </form>
      <button className="bouton discret" type="button" style={{ alignSelf: 'flex-start' }} onClick={fermer}>Fermer</button>
    </div>
  );
}

/** Coût total de possession, poste par poste, avec ce qu'il manque pour le compléter. */
export function CartePossession({ vehiculeId }: { vehiculeId: string }) {
  const { version } = useApp();
  const [p, setP] = useState<Possession | null>(null);
  const [saisie, setSaisie] = useState(false);
  useEffect(() => {
    api.possession(vehiculeId).then(setP).catch(() => setP(null));
  }, [vehiculeId, version]);
  if (!p) return null;
  const elements = [
    ...(p.achat && p.revente ? [{ libelle: 'Perte de valeur estimée', valeur: Math.max(0, p.achat.centimes - p.revente.centimes), couleur: couleurCategorie('achat') }] : p.achat ? [{ libelle: 'Achat', valeur: p.achat.centimes, couleur: couleurCategorie('achat') }] : []),
    ...p.parCategorie.map((c) => ({ libelle: LIBELLES[c.categorie] ?? c.categorie, valeur: c.centimes, couleur: couleurCategorie(c.categorie) })),
  ];
  return (
    <div className="carte">
      <div className="carte-titre"><h2><Scale size={16} /> Coût total de possession</h2>{p.achat?.date && <span className="muet petit">depuis l'achat du {dateFr(p.achat.date)}</span>}</div>
      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)', alignItems: 'start' }}>
        <div>
          {p.coutNetCentimes !== null ? (
            <>
              <div className="etiquette petit muet">Coût net{p.revente ? ', revente estimée déduite' : ', sans revente'}</div>
              <div style={{ fontSize: '1.875rem', fontWeight: 650, margin: '4px 0 2px' }}>{euros(p.coutNetCentimes, 0)}</div>
              <div className="petit second">
                {[p.coutMensuelCentimes !== null && `${euros(p.coutMensuelCentimes, 0)} par mois sur ${p.mois} mois`, p.coutParKm !== null && `${p.coutParKm.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} € par km sur ${kmFr(p.kmParcourus!)}`].filter(Boolean).join(' · ')}
              </div>
              <table className="tableau" style={{ marginTop: 12 }}>
                <tbody>
                  <tr><td>Prix d'achat{p.achat!.source === 'depense' ? ' (dépense « achat »)' : ''}</td><td className="chiffre" style={{ textAlign: 'right' }}>{euros(p.achat!.centimes, 0)}</td></tr>
                  <tr><td>Dépenses connues depuis</td><td className="chiffre" style={{ textAlign: 'right' }}>+ {euros(p.depensesCentimes, 0)}</td></tr>
                  {p.revente && <tr><td>Revente estimée par vous</td><td className="chiffre" style={{ textAlign: 'right' }}>− {euros(p.revente.centimes, 0)}</td></tr>}
                </tbody>
              </table>
            </>
          ) : (
            <>
              <div className="etiquette petit muet">Dépenses connues</div>
              <div style={{ fontSize: '1.875rem', fontWeight: 650, margin: '4px 0 2px' }}>{euros(p.depensesCentimes, 0)}</div>
              <div className="petit second">Le coût total demande le prix d’achat.</div>
            </>
          )}
          {p.manque.length > 0 && <div className="petit" style={{ marginTop: 10, color: 'var(--attention)' }}>Pour compléter : {p.manque.join(', ')}.</div>}
        </div>
        <div className="colonne" style={{ gap: 14 }}>
          {elements.length > 0 && <Repartition elements={elements} format={(v) => euros(v, 0)} />}
          {saisie
            ? <FormulaireAchat key={`${p.achat?.centimes}-${p.achat?.date}-${p.revente?.centimes}`} vehiculeId={vehiculeId} p={p} fermer={() => setSaisie(false)} />
            : <button className="bouton bouton-ajout" onClick={() => setSaisie(true)}><PencilLine size={15} /> {p.achat ? 'Modifier le prix d’achat ou la revente' : 'Indiquer le prix d’achat'}</button>}
        </div>
      </div>
      <p className="muet petit" style={{ marginBottom: 0 }}>{p.avertissement}</p>
    </div>
  );
}
