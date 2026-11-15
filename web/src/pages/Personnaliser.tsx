import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { basculer, choisirProfil, MODULES, useModules, type Module } from '../modules';

const PROFILS = [
  { cle: 'simple', titre: 'Essentiel', texte: 'Vos documents, ce qu’il faut faire et quand, vos notes. Rien d’autre.' },
  { cle: 'complet', titre: 'Avancé', texte: 'Tout en plus : entretien détaillé, coûts, énergie, démarches, achat, comparaison…' },
] as const;

/** Choix des fonctions affichées. Masquer ne supprime rien : les données restent et réapparaissent si on réactive. */
export function PagePersonnaliser() {
  const { profil, actif } = useModules();
  const groupes = [...new Set(MODULES.map((m) => m.groupe))];
  return (
    <div className="pile">
      <div className="carte">
        <h2 className="ligne" style={{ margin: '0 0 4px', gap: 8 }}><SlidersHorizontal size={18} /> Ce que vous voulez voir</h2>
        <p className="petit second" style={{ margin: '0 0 14px' }}>Tout est lu et rangé dans les deux modes. Le mode avancé montre simplement plus de pages.</p>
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

      <details className="carte repli" open={profil === 'perso'}>
        <summary><span>Choisir fonction par fonction<span className="petit muet" style={{ display: 'block', fontWeight: 400 }}>Masquer une fonction ne supprime aucune donnée.</span></span><ChevronDown size={18} aria-hidden="true" /></summary>
      {groupes.map((g) => (
        <div key={g} style={{ paddingTop: 4 }}>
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
      </details>
      <p className="petit muet" style={{ margin: '12px 4px 0' }}>Garage, cockpit, agenda, ajout de documents et sauvegarde sont toujours là.</p>
    </div>
  );
}
