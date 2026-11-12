import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../contexte';
import { CarteSauvegarde } from '../composants/Sauvegarde';

export function PageJournal() {
  const { version } = useApp();
  const [j, setJ] = useState<Awaited<ReturnType<typeof api.journal>> | null>(null);
  useEffect(() => {
    api.journal().then(setJ).catch(() => setJ([]));
  }, [version]);
  if (!j) return <div className="vide">Chargement…</div>;
  return (
    <div className="pile">
    <CarteSauvegarde />
    <div className="carte">
      <div className="carte-titre"><h2>Journal des écritures</h2><span className="muet petit">append-only · 200 dernières entrées</span></div>
      <p className="second" style={{ marginTop: 0 }}>Chaque modification, automatique ou manuelle, est ajoutée ici. Une annulation est elle-même une entrée. Seul un effacement définitif demandé par vous réécrit le contenu concerné, et il laisse une trace.</p>
      <table className="tableau">
        <thead><tr><th>#</th><th>Quand</th><th>Écriture</th></tr></thead>
        <tbody>
          {j.map((e) => (
            <tr key={e.seq}>
              <td className="muet chiffre">{e.seq}</td>
              <td className="muet petit" style={{ whiteSpace: 'nowrap' }}>{new Date(e.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td>{e.resume}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </div>
  );
}
