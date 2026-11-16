import { useState } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import type { Action } from '../api';
import { BadgeGravite, Delai, LIBELLES_NATURE } from './communs';

const minuscule = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

/**
 * Une action à mener : ce qu'il faut faire et ce qui la règle, en clair.
 * La mécanique (nature de l'information, source) reste accessible derrière « Pourquoi ? ».
 */
/** Début d'un texte long, coupé à la fin d'un mot : pas de ligne rognée, quelle que soit la taille du texte à l'écran. */
const debut = (t: string, max = 150) => `${t.slice(0, t.lastIndexOf(' ', max)).replace(/[\s,;:(]+$/u, '')}…`;

export function CarteAction({ action, principale }: { action: Action; principale?: boolean }) {
  const long = action.pourquoi.length > 170;
  const [deplie, setDeplie] = useState(false);
  return (
    <div className={`carte ${principale ? `action-principale ${action.gravite}` : 'action-secondaire'}`}>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        {principale && <span className="badge accent">À faire en premier</span>}
        <BadgeGravite gravite={action.gravite} />
        {action.joursRestants !== undefined && action.echeance && <Delai jours={action.joursRestants} retardKm={action.retardKm} environ={action.retardKmEnviron} />}
      </div>
      <h2 className="titre-action">{action.titre}</h2>
      <div className="raison">{long && !deplie ? debut(action.pourquoi) : action.pourquoi}</div>
      {long && <button className="lien-suite" onClick={() => setDeplie((x) => !x)} aria-expanded={deplie}>{deplie ? 'Réduire' : 'Lire la suite'}</button>}
      <div className="fermeture-action"><CheckCircle2 size={14} aria-hidden="true" /> <span>Ce qui la fait disparaître : {minuscule(action.fermeture)}</span></div>
      <details className="pourquoi-action">
        <summary>Pourquoi ? <ChevronDown size={14} aria-hidden="true" /></summary>
        <dl>
          <div><dt>Type d’information</dt><dd>{LIBELLES_NATURE[action.nature] ?? action.nature}</dd></div>
          {action.source && <div><dt>D’où ça vient</dt><dd>{action.source}</dd></div>}
          <div><dt>Ce que l’appli ne fait pas</dt><dd>Elle ne pose aucun diagnostic : elle relève ce que disent vos documents et les règles connues.</dd></div>
        </dl>
      </details>
    </div>
  );
}
