import { useEffect, useState } from 'react';
import { ChevronDown, ScrollText } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../contexte';
import { CarteSauvegarde, Instantanes, QuestionsSauvegarde } from '../composants/Sauvegarde';
import { CarteSauvegarde, Instantanes } from '../composants/Sauvegarde';
import { useModules } from '../modules';

/** Page « Sauvegarde » : un gros bouton d'abord ; les copies automatiques et le journal technique sont repliés. */
export function PageJournal() {
  const { version } = useApp();
  const [j, setJ] = useState<Awaited<ReturnType<typeof api.journal>> | null>(null);
  const [ouvert, setOuvert] = useState(false);
  // Le journal technique n'intéresse que le mode Avancé : en Essentiel, la page ne parle que de sauvegarde.
  const { profil } = useModules();
  useEffect(() => {
    if (ouvert) api.journal().then(setJ).catch(() => setJ([]));
  }, [version, ouvert]);
  return (
    <div className="pile">
      <CarteSauvegarde />
      <QuestionsSauvegarde />
      <Instantanes />
      {profil !== 'simple' && <details className="carte repli" onToggle={(e) => setOuvert((e.target as HTMLDetailsElement).open)}>
        <summary>
          <span className="ligne" style={{ gap: 8 }}><ScrollText size={17} /> Journal des modifications</span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <p className="petit second" style={{ marginTop: 0 }}>Chaque ajout, correction ou annulation est inscrit ici, sans jamais rien réécrire. Seul un effacement définitif demandé par vous retire un contenu, et il laisse une trace. Les 200 dernières entrées :</p>
        {!j ? <p className="muet petit">Chargement…</p> : (
          <ul className="liste-lignes">
            {j.map((e) => (
              <li key={e.seq} className="ligne-journal">
                <span className="ligne-liste-sous">{new Date(e.le).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · n° {e.seq}</span>
                <span>{e.resume}</span>
              </li>
            ))}
          </ul>
        )}
      </details>}
    </div>
  );
}
