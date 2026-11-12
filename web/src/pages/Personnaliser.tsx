import { Check, SlidersHorizontal } from 'lucide-react';
import { basculer, choisirProfil, MODULES, useModules, type Module } from '../modules';

const PROFILS = [
  { cle: 'simple', titre: 'Simple', texte: 'L’essentiel : échéances, entretien, coûts, historique.' },
  { cle: 'complet', titre: 'Complet', texte: 'Toutes les fonctions : énergie, démarches, achat, comparaison…' },
] as const;

/** Choix des fonctions affichées. Masquer ne supprime rien : les données restent et réapparaissent si on réactive. */
export function PagePersonnaliser() {
  const { profil, actif } = useModules();
  const groupes = [...new Set(MODULES.map((m) => m.groupe))];
  return (
    <div className="pile">
      <div className="carte">
        <h2 className="ligne" style={{ margin: '0 0 4px', gap: 8 }}><SlidersHorizontal size={18} /> Ce que vous voulez voir</h2>
        <p className="petit second" style={{ margin: '0 0 14px' }}>Masquer une fonction ne supprime aucune donnée : elle revient telle quelle si vous la réactivez.</p>
        <div className="choix-profils" role="radiogroup" aria-label="Affichage">
          {PROFILS.map((p) => (
            <button key={p.cle} role="radio" aria-checked={profil === p.cle} className="choix-profil" onClick={() => choisirProfil(p.cle)}>
              <span className="choix-profil-titre">{p.titre}{profil === p.cle && <Check size={16} aria-hidden="true" />}</span>
              <span className="choix-profil-texte">{p.texte}</span>
            </button>
          ))}
        </div>
        {profil === 'perso' && <p className="petit second" style={{ margin: '10px 0 0' }}>Affichage personnalisé.</p>}
      </div>

      {groupes.map((g) => (
        <div key={g} className="carte" style={{ paddingTop: 10, paddingBottom: 6 }}>
          <h3 className="titre-mois" style={{ marginTop: 6 }}>{g}</h3>
          <ul className="liste-lignes">
            {MODULES.filter((m) => m.groupe === g).map((m: Module) => (
              <li key={m.cle}>
                <label className="ligne-liste ligne-interrupteur">
                  <span className="ligne-liste-corps">
                    <span className="ligne-liste-titre" style={{ display: 'block' }}>{m.libelle}</span>
                    <span className="ligne-liste-sous" style={{ display: 'block' }}>{m.description}</span>
                  </span>
                  <input type="checkbox" role="switch" className="interrupteur" checked={actif(m.cle)} onChange={() => basculer(m.cle)} />
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="petit muet" style={{ margin: 0 }}>Garage, cockpit, agenda, ajout de documents et sauvegarde sont toujours là.</p>
    </div>
  );
}
