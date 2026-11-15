import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCopy, HandCoins, Info, KeyRound, Search, Upload } from 'lucide-react';
import { api, euros, kmFr, type Achat, type Candidat } from '../api';
import { useApp } from '../contexte';

const THEMES: Record<string, string> = {
  kilometrage: 'Kilométrage',
  documents: 'Documents',
  controle_technique: 'Contrôle technique',
  entretien: 'Entretien',
  administratif: 'Administratif',
};
const ICONES = { ok: <CheckCircle2 size={18} color="var(--ok)" />, attention: <AlertTriangle size={18} color="var(--attention)" />, info: <Info size={18} color="var(--texte-3)" /> };

function Comparaison({ candidats, actif, choisir }: { candidats: Candidat[]; actif: string; choisir: (id: string) => void }) {
  return (
    <div className="carte">
      <div className="carte-titre"><h2><Search size={16} /> Véhicules à l'étude</h2><span className="muet petit">{candidats.length} annonce{candidats.length > 1 ? 's' : ''}</span></div>
      <div className="tableau-defilant" tabIndex={0} role="region" aria-label="Véhicules à l’étude (le tableau défile horizontalement)">
        <table className="tableau">
          <thead>
            <tr><th>Véhicule</th><th>Prix demandé</th><th>Km annoncé / documenté</th><th>Travaux chiffrés</th><th>Coût total</th><th>À éclaircir</th><th>Questions</th><th>Années couvertes</th></tr>
          </thead>
          <tbody>
            {candidats.map((c) => {
              const ecart = c.annonce?.km != null && c.kmDocumente !== null && c.annonce.km < c.kmDocumente;
              return (
                <tr key={c.id} className={c.id === actif ? 'ligne-active' : ''} onClick={() => choisir(c.id)} style={{ cursor: 'pointer' }}>
                  <td><strong>{[c.marque, c.modele].filter(Boolean).join(' ') || 'Véhicule'}</strong><div className="muet petit">{c.plaque}{c.premiereImmatriculation ? ` · ${c.premiereImmatriculation.slice(0, 4)}` : ''}</div></td>
                  <td className="chiffre">{c.annonce?.centimes != null ? euros(c.annonce.centimes, 0) : '—'}</td>
                  <td className="chiffre">{c.annonce?.km != null ? kmFr(c.annonce.km) : '—'} / {c.kmDocumente !== null ? kmFr(c.kmDocumente) : '—'}{ecart && <div><span className="badge danger">incohérent</span></div>}</td>
                  <td className="chiffre">{c.travauxCentimes ? euros(c.travauxCentimes, 0) : '—'}</td>
                  <td className="chiffre"><strong>{c.coutTotal !== null ? euros(c.coutTotal, 0) : '—'}</strong></td>
                  <td>{c.pointsAttention + c.alertes ? <span className="badge attention">{c.pointsAttention + c.alertes}</span> : <span className="badge ok">0</span>}</td>
                  <td>{c.questions}</td>
                  <td className="chiffre">{c.couverture ? `${c.couverture.couvertes} / ${c.couverture.annees}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="muet petit" style={{ marginTop: 8 }}>Le coût total ajoute au prix demandé les travaux chiffrés par devis et non réalisés. Il ne prédit aucune panne.</div>
    </div>
  );
}

function FormulaireAnnonce({ vehiculeId, a }: { vehiculeId: string; a: Achat }) {
  const { rafraichir, notifier } = useApp();
  const [prix, setPrix] = useState(a.annonce?.centimes != null ? String(a.annonce.centimes / 100) : '');
  const [km, setKm] = useState(a.annonce?.km != null ? String(a.annonce.km) : '');
  const [source, setSource] = useState('');
  return (
    <form className="ligne" style={{ flexWrap: 'wrap', gap: 8 }} onSubmit={async (e) => {
      e.preventDefault();
      try {
        await api.annonce(vehiculeId, prix, km, source);
        notifier({ type: 'ok', titre: 'Annonce enregistrée', texte: 'Le kilométrage annoncé reste une déclaration du vendeur.' });
        rafraichir();
      } catch (err) {
        notifier({ type: 'danger', titre: 'Annonce refusée', texte: (err as Error).message });
      }
    }}>
      <input className="champ" style={{ width: 130 }} inputMode="decimal" placeholder="Prix (€)" value={prix} onChange={(e) => setPrix(e.target.value)} aria-label="Prix demandé" />
      <input className="champ" style={{ width: 140 }} inputMode="numeric" placeholder="Km annoncé" value={km} onChange={(e) => setKm(e.target.value)} aria-label="Kilométrage annoncé" />
      <input className="champ" style={{ flex: 1, minWidth: 160 }} placeholder="Source (site, vendeur…)" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source de l'annonce" />
      <button className="bouton petit" type="submit">Enregistrer l'annonce</button>
    </form>
  );
}

export function PageAchat({ vehiculeId, choisir, importer }: { vehiculeId: string; choisir: (id: string) => void; importer: () => void }) {
  const { version, rafraichir, notifier } = useApp();
  const [a, setA] = useState<Achat | null>(null);
  const [candidats, setCandidats] = useState<Candidat[]>([]);
  useEffect(() => {
    api.achat(vehiculeId).then(setA).catch(() => setA(null));
    api.achats().then(setCandidats).catch(() => setCandidats([]));
  }, [vehiculeId, version]);
  if (!a) return <div className="vide chargement" role="status">Chargement…</div>;

  const themes = [...new Set(a.questions.map((q) => q.theme))];
  const copier = async () => {
    const texte = a.questions.map((q, i) => `${i + 1}. ${q.question}`).join('\n');
    try {
      await navigator.clipboard.writeText(texte);
      notifier({ type: 'ok', titre: 'Questions copiées', texte: 'Collez-les dans votre message au vendeur.' });
    } catch {
      notifier({ type: 'danger', titre: 'Copie impossible', texte: 'Sélectionnez le texte à la main.' });
    }
  };

  return (
    <div className="pile">
      {candidats.length > 0 && <Comparaison candidats={candidats} actif={vehiculeId} choisir={choisir} />}

      {a.usage !== 'etude' ? (
        <div className="carte">
          <div className="carte-titre"><h2><HandCoins size={16} /> Étudier une voiture avant de l'acheter</h2></div>
          <ol className="second" style={{ margin: '0 0 12px', paddingLeft: 20 }}>
            <li>Déposez les documents transmis par le vendeur : carte grise, factures, contrôles techniques.</li>
            <li>Le véhicule proposé apparaît : confirmez-le, puis marquez-le « à l'étude ».</li>
            <li>Vous obtenez les incohérences, les questions à poser et le coût des travaux déjà chiffrés.</li>
          </ol>
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="bouton primaire" onClick={importer}><Upload size={14} /> Déposer les documents du vendeur</button>
            <button className="bouton" onClick={async () => { await api.definirUsage(vehiculeId, 'etude'); rafraichir(); }}>Mettre le véhicule affiché à l'étude</button>
          </div>
        </div>
      ) : (
        <>
          {a.alertes.map((x) => (
            <div key={x} className="carte" style={{ borderColor: 'var(--danger)', background: 'var(--danger-doux)' }}><div className="ligne"><AlertTriangle size={18} color="var(--danger)" /><strong>{x}</strong></div></div>
          ))}
          <div className="carte">
            <div className="carte-titre">
              <h2><HandCoins size={16} /> Annonce</h2>
              <button className="bouton primaire petit" onClick={async () => {
                await api.definirUsage(vehiculeId, 'possede');
                await api.agirDemarche(vehiculeId, 'achat', 'ouvrir');
                notifier({ type: 'ok', titre: 'Bienvenue dans votre garage', texte: "La démarche d'achat est ouverte : assurance, cession et immatriculation." });
                rafraichir();
              }}><KeyRound size={14} /> Je l'ai acheté</button>
            </div>
            <div className="grille g3" style={{ marginBottom: 12 }}>
              <div className="kpi"><div className="etiquette">Prix demandé</div><div className="valeur">{a.annonce?.centimes != null ? euros(a.annonce.centimes, 0) : '—'}</div></div>
              <div className="kpi"><div className="etiquette">Travaux chiffrés non réalisés</div><div className="valeur">{euros(a.travaux.reduce((s, t) => s + t.centimes, 0), 0)}</div><div className="sous">{a.travaux.map((t) => t.libelle).join(' ; ') || 'aucun devis en attente'}</div></div>
              <div className="kpi"><div className="etiquette">Coût total</div><div className="valeur">{a.coutTotal !== null ? euros(a.coutTotal, 0) : '—'}</div><div className="sous">prix + travaux chiffrés</div></div>
            </div>
            <FormulaireAnnonce key={`${a.annonce?.centimes}-${a.annonce?.km}`} vehiculeId={vehiculeId} a={a} />
          </div>

          <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', alignItems: 'start' }}>
            <div className="carte">
              <div className="carte-titre"><h2>Questions à poser au vendeur</h2><button className="bouton petit" onClick={copier}><ClipboardCopy size={13} /> Copier</button></div>
              {themes.map((t) => (
                <div key={t} style={{ marginBottom: 10 }}>
                  <div className="etiquette petit muet" style={{ margin: '6px 0' }}>{THEMES[t] ?? t}</div>
                  <ol className="questions">
                    {a.questions.filter((q) => q.theme === t).map((q) => (
                      <li key={q.question}><strong>{q.question}</strong><div className="petit second">{q.raison}</div></li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <div className="carte">
              <div className="carte-titre"><h2>Ce que disent les documents</h2></div>
              {[...a.points].sort((x, y) => ({ attention: 0, info: 1, ok: 2 })[x.niveau] - ({ attention: 0, info: 1, ok: 2 })[y.niveau]).map((p) => (
                <div key={p.id} className="point-controle">{ICONES[p.niveau]}<div><strong>{p.titre}</strong><div className="petit second">{p.detail}</div></div></div>
              ))}
              <p className="muet petit" style={{ marginBottom: 0 }}>{a.avertissement}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
