import { useEffect, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import { api, type LigneGarage } from '../api';
import { Feuille } from './Feuilles';

type ADire = Awaited<ReturnType<typeof api.aDireAuGarage>>;
const jourFr = (d: string | null) => (d ? d.split('-').reverse().join('/') : '');

/**
 * « À dire au garage » : à montrer au comptoir, écran tourné vers le garagiste, ou à envoyer en texte.
 * Seulement ce qui est écrit dans vos documents et vos notes, avec sa date : aucun diagnostic.
 */
export function FeuilleGarage({ vehiculeId, fermer }: { vehiculeId: string; fermer: () => void }) {
  const [d, setD] = useState<ADire | null>(null);
  const [copie, setCopie] = useState(false);
  useEffect(() => { api.aDireAuGarage(vehiculeId).then(setD).catch(() => setD(null)); }, [vehiculeId]);
  const partager = async () => {
    if (!d) return;
    try {
      if (navigator.share) { await navigator.share({ title: 'À dire au garage', text: d.texte }); return; }
      await navigator.clipboard.writeText(d.texte);
      setCopie(true);
      window.setTimeout(() => setCopie(false), 2500);
    } catch { /* partage annulé : rien à dire */ }
  };
  const bloc = (titre: string, lignes: LigneGarage[]) => lignes.length > 0 && (
    <section className="a-dire-bloc">
      <h3>{titre}</h3>
      <ul>{lignes.map((l, i) => <li key={i}>{l.texte}{l.date && <span className="muet"> · {jourFr(l.date)}</span>}</li>)}</ul>
    </section>
  );
  return (
    <Feuille titre="À dire au garage" fermer={fermer}>
      {!d ? <p className="muet">Chargement…</p> : d.vide ? (
        <p className="second">Rien à signaler pour l’instant. Vos remarques (un bruit, un voyant) et les conseils écrits sur vos factures apparaîtront ici.</p>
      ) : (
        <div className="a-dire">
          <p className="second" style={{ margin: 0 }}>{d.voiture}{d.km !== null ? `, ${d.km.toLocaleString('fr-FR')} km` : ''}</p>
          {bloc('Conseillé lors d’un précédent passage', d.atelier)}
          {bloc('Ce que j’ai remarqué', d.remarques)}
          {bloc('À voir aussi', d.autres)}
          <button type="button" className="bouton primaire feuille-bouton" onClick={() => void partager()}>
            {typeof navigator.share === 'function' ? <><Share2 size={18} aria-hidden="true" /> Envoyer au garage</> : <><Copy size={18} aria-hidden="true" /> {copie ? 'Copié' : 'Copier le texte'}</>}
          </button>
          <p className="petit muet" style={{ margin: 0 }}>Seulement ce qui est écrit dans vos documents et vos notes. Le garagiste juge sur place.</p>
        </div>
      )}
    </Feuille>
  );
}
