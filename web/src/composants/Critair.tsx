import { useModules } from '../modules';
import { Leaf } from 'lucide-react';
import type { Critair } from '../api';

const COULEURS = ['#1f9d55', '#7b4fb8', '#e3b10a', '#e07b1a', '#8c2d3f', '#4a4f57'];

/** Pastille de la classe Crit'Air probable. Ce n'est pas la vignette officielle. */
export function PastilleCritair({ classe, nonClasse, taille = 28 }: { classe: number | null; nonClasse: boolean; taille?: number }) {
  if (classe === null && !nonClasse) return null;
  const fond = classe === null ? 'var(--neutre-doux)' : COULEURS[classe];
  return (
    <span className="pastille-critair" style={{ width: taille, height: taille, background: fond, color: classe === 2 ? '#3a2e00' : classe === null ? 'var(--texte-2)' : '#fff', fontSize: taille * 0.5 }}
      title={classe === null ? 'Non classé : antérieur aux classes Crit’Air' : `Crit’Air ${classe} probable`} role="img" aria-label={classe === null ? 'Non classé' : `Crit'Air ${classe} probable`}>
      {classe === null ? 'NC' : classe === 0 ? <Leaf size={taille * 0.5} /> : classe}
    </span>
  );
}

export function BlocCritair({ c }: { c: Critair }) {
  const { actif } = useModules();
  if (!actif('critair')) return null;
  return (
    <div className="bloc-critair">
      {c.classe !== null || c.nonClasse ? <PastilleCritair classe={c.classe} nonClasse={c.nonClasse} taille={40} /> : <span className="pastille-critair" style={{ width: 40, height: 40, background: 'var(--neutre-doux)', color: 'var(--texte-3)', fontSize: '1.125rem' }}>?</span>}
      <div style={{ minWidth: 0 }}>
        <strong>{c.classe !== null ? `Crit'Air ${c.classe} probable${c.classe === 0 ? ' (électrique ou hydrogène)' : ''}` : c.nonClasse ? 'Non classé probable' : 'Classe Crit’Air inconnue'}</strong>
        <div className="petit second">{c.raison}</div>
        <div className="petit muet">{c.avertissement}</div>
        {/* Sources officielles relues le 16/11/2026 : certificat-air.gouv.fr (seul site qui délivre la vignette) ;
            mieuxrespirerenville.gouv.fr (« 25 ZFE sont actuellement actives », liste et simulateur de trajet). Les règles
            changent par ville : l'appli ne les recopie pas, elle renvoie aux pages officielles. */}
        <details className="zfe-repli">
          <summary className="petit">Zones à faibles émissions</summary>
          <p className="petit second" style={{ margin: '6px 0' }}>Certaines agglomérations limitent la circulation selon cette classe. Les règles changent selon la ville et la date : vérifiez avant de vous déplacer.</p>
          <ul className="petit" style={{ margin: 0, paddingLeft: '1.2em' }}>
            <li><a href="https://www.mieuxrespirerenville.gouv.fr/fiches-thematique/se-deplacer/zfe-francaises" target="_blank" rel="noopener noreferrer">Les zones en vigueur et leurs règles</a></li>
            <li><a href="https://www.certificat-air.gouv.fr/" target="_blank" rel="noopener noreferrer">Commander la vignette (seul site officiel)</a></li>
          </ul>
        </details>
      </div>
    </div>
  );
}
