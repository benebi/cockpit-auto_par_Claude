import { useEffect, useState, type FormEvent } from 'react';
import { Check, NotebookPen, Plus, Undo2 } from 'lucide-react';
import { api, dateFr, type PenseBete } from '../api';
import { dateLongue } from './dates';
import { useApp } from '../contexte';
import { useModules } from '../modules';

const km = (n: number) => `${n.toLocaleString('fr-FR')} km`;

function echeance(p: PenseBete) {
  const parts: string[] = [];
  if (p.date) parts.push(p.joursRestants! < 0 ? `prévu le ${dateFr(p.date)}, dépassé de ${-p.joursRestants!} j` : p.joursRestants === 0 ? "prévu aujourd'hui" : `le ${dateFr(p.date)}, dans ${p.joursRestants} j`);
  if (p.km !== null) parts.push(p.kmRestants === null ? `à ${km(p.km)}` : p.kmRestants <= 0 ? `à ${km(p.km)}, atteint` : `à ${km(p.km)}, encore ${km(p.kmRestants)}`);
  return parts.join(' ou ') || 'sans échéance';
}

/** Pense-bêtes du véhicule : noter, marquer fait, annuler. Rien n'est fermé automatiquement. */
export function CartePenseBetes({ vehiculeId }: { vehiculeId: string }) {
  const { version, rafraichir, notifier } = useApp();
  const [liste, setListe] = useState<PenseBete[] | null>(null);
  const [texte, setTexte] = useState('');
  const [date, setDate] = useState('');
  const [kmCible, setKmCible] = useState('');
  const [faits, setFaits] = useState(false);
  const [saisie, setSaisie] = useState(false);
  const { actif } = useModules();
  useEffect(() => { api.penseBetes(vehiculeId).then(setListe).catch(() => setListe([])); }, [vehiculeId, version]);
  if (!liste || !actif('pensebetes')) return null;

  const ajouter = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.noterPenseBete(vehiculeId, texte, date, kmCible);
      setTexte(''); setDate(''); setKmCible('');
      setSaisie(false);
      notifier({ type: 'ok', titre: 'Pense-bête noté', ...(date ? { texte: `Il apparaîtra aussi dans l’agenda le ${dateFr(date)}.` } : {}) });
      rafraichir();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Pense-bête non noté', texte: (err as Error).message });
    }
  };
  const agir = async (promesse: Promise<unknown>, titre: string) => {
    await promesse;
    notifier({ type: 'ok', titre, texte: 'Annulable depuis le journal ou ici même.' });
    rafraichir();
  };

  const ouverts = liste.filter((p) => p.etat !== 'fait');
  const termines = liste.filter((p) => p.etat === 'fait');
  return (
    <div className="carte">
      <div className="carte-titre"><h2><NotebookPen size={16} /> Pense-bêtes</h2>{ouverts.some((p) => p.etat === 'du') && <span className="badge attention">{ouverts.filter((p) => p.etat === 'du').length} à faire maintenant</span>}</div>
      {saisie ? (
        <form className="form-pense-bete" onSubmit={ajouter}>
          <label className="champ-etiquete" style={{ flex: '2 1 220px' }}>À ne pas oublier
            <input className="champ" autoFocus value={texte} maxLength={140} required placeholder="Ex. regonfler les pneus, racheter du lave-glace" onChange={(e) => setTexte(e.target.value)} />
          </label>
          <label className="champ-etiquete" style={{ flex: '1 1 140px' }}>Le (facultatif)
            <input className="champ" type="date" lang="fr" value={date} onChange={(e) => setDate(e.target.value)} />
            {date && <span className="date-lisible">{dateLongue(date)}</span>}
          </label>
          <label className="champ-etiquete" style={{ flex: '1 1 120px' }}>Ou à (km, facultatif)
            <input className="champ" inputMode="numeric" value={kmCible} placeholder="Ex. 100 000" onChange={(e) => setKmCible(e.target.value)} />
          </label>
          <div className="ligne" style={{ gap: 8, flex: '1 1 100%' }}>
            <button className="bouton primaire" type="submit" disabled={!texte.trim()}><Check size={15} /> Enregistrer</button>
            <button className="bouton discret" type="button" onClick={() => setSaisie(false)}>Annuler</button>
          </div>
        </form>
      ) : (
        <button className="bouton bouton-ajout" onClick={() => setSaisie(true)}><Plus size={16} /> Ajouter un pense-bête</button>
      )}
      {ouverts.length === 0 && <p className="muet petit" style={{ margin: '10px 0 0' }}>Rien en cours. Un pense-bête daté rejoint aussi l’agenda.</p>}
      {ouverts.length > 0 && (
        <ul className="liste-pense-betes">
          {ouverts.map((p) => (
            <li key={p.id} className={p.etat === 'du' ? 'du' : ''}>
              <div style={{ minWidth: 0 }}>
                <div>{p.texte}</div>
                <div className="petit muet">{p.etat === 'du' && <span className="badge attention" style={{ marginRight: 6 }}>Échéance atteinte</span>}{echeance(p)}</div>
              </div>
              <div className="ligne" style={{ gap: 4 }}>
                <button className="bouton petit" onClick={() => agir(api.penseBeteFait(vehiculeId, p.id), 'Pense-bête fait')}><Check size={13} /> Fait</button>
                <button className="bouton discret petit" title="Retirer ce pense-bête" aria-label={`Retirer « ${p.texte} »`} onClick={() => agir(api.annulerLot(p.lotId), 'Pense-bête retiré')}><Undo2 size={13} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {termines.length > 0 && (
        <>
          <button className="bouton discret petit" style={{ marginTop: 8 }} aria-expanded={faits} onClick={() => setFaits((f) => !f)}>
            {faits ? 'Masquer les pense-bêtes faits' : termines.length > 1 ? `Voir les ${termines.length} pense-bêtes faits` : 'Voir le pense-bête fait'}
          </button>
          {faits && (
            <ul className="liste-pense-betes faits">
              {termines.map((p) => (
                <li key={p.id}>
                  <div style={{ minWidth: 0 }}><s>{p.texte}</s><div className="petit muet">Fait le {dateFr(p.fait!.le)}</div></div>
                  <button className="bouton discret petit" onClick={() => agir(api.annulerLot(p.fait!.lotId), 'Remis à faire')}><Undo2 size={13} /> Remettre à faire</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
