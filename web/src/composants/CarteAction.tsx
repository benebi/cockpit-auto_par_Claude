import { useState } from 'react';
import { useModules } from '../modules';
import { ChevronDown } from 'lucide-react';
import type { Action } from '../api';
import { joursEnClair } from '../delai';
import { BadgeGravite, Delai, LIBELLES_NATURE } from './communs';


/**
 * Une action à mener : ce qu'il faut faire et ce qui la règle, en clair.
 * La mécanique (nature de l'information, source) reste accessible derrière « Pourquoi ? ».
 */
/** Début d'un texte long, coupé à la fin d'un mot : pas de ligne rognée, quelle que soit la taille du texte à l'écran. */
const debut = (t: string, max = 150) => `${t.slice(0, t.lastIndexOf(' ', max)).replace(/[\s,;:(]+$/u, '')}…`;

export function CarteAction({ action, principale }: { action: Action; principale?: boolean }) {
  const pourquoi = joursEnClair(action.pourquoi);
  const long = pourquoi.length > 170;
  const [deplie, setDeplie] = useState(false);
  // Mode simple : le badge de gravité redit souvent le titre (« À examiner » / « … à examiner ») ; seul « Sécurité » reste.
  const simple = useModules().profil === 'simple';
  return (
    <div className={`carte ${principale ? `action-principale ${action.gravite}` : 'action-secondaire'}`}>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        {principale && <span className="badge accent">À faire en premier</span>}
        {(!simple || action.gravite === 'securite') && <BadgeGravite gravite={action.gravite} />}
        {action.joursRestants !== undefined && action.echeance && <Delai jours={action.joursRestants} retardKm={action.retardKm} environ={action.retardKmEnviron} />}
      </div>
      <h2 className="titre-action">{action.titre}</h2>
      <div className="raison">{long && !deplie ? debut(pourquoi) : pourquoi}</div>
      {long && <button className="lien-suite" onClick={() => setDeplie((x) => !x)} aria-expanded={deplie}>{deplie ? 'Réduire' : 'Lire la suite'}</button>}
      <details className="pourquoi-action">
        <summary>Pourquoi ? <ChevronDown size={14} aria-hidden="true" /></summary>
        <dl>
          <div><dt>Ce qui la fait disparaître</dt><dd>{action.fermeture}</dd></div>
          <div><dt>Type d’information</dt><dd>{LIBELLES_NATURE[action.nature] ?? action.nature}</dd></div>
          {action.source && <div><dt>D’où ça vient</dt><dd>{action.source}</dd></div>}
          <div><dt>Ce que l’appli ne fait pas</dt><dd>Elle ne pose aucun diagnostic : elle relève ce que disent vos documents et les règles connues.</dd></div>
        </dl>
      </details>
    </div>
  );
}
