import { CheckCircle2, ChevronDown } from 'lucide-react';
import type { Action } from '../api';
import { BadgeGravite, Delai, LIBELLES_NATURE } from './communs';

const minuscule = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

/**
 * Une action à mener : ce qu'il faut faire et ce qui la règle, en clair.
 * La mécanique (nature de l'information, source) reste accessible derrière « Pourquoi ? ».
 */
export function CarteAction({ action, principale }: { action: Action; principale?: boolean }) {
  return (
    <div className={`carte ${principale ? `action-principale ${action.gravite}` : 'action-secondaire'}`}>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        {principale && <span className="badge accent">À faire en premier</span>}
        <BadgeGravite gravite={action.gravite} />
        {action.joursRestants !== undefined && action.echeance && <Delai jours={action.joursRestants} />}
      </div>
      <h2 className="titre-action">{action.titre}</h2>
      <div className="raison">{action.pourquoi}</div>
      <div className="fermeture-action"><CheckCircle2 size={14} aria-hidden="true" /> <span>Pour la régler : {minuscule(action.fermeture)}</span></div>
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
