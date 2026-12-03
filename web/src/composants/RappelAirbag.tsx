import { useState } from 'react';
import { ChevronRight, Copy, ExternalLink } from 'lucide-react';

/**
 * Rappel des airbags Takata, à vérifier avant le contrôle technique.
 * Source officielle relue le 16/11/2026 : https://www.ecologie.gouv.fr/rappel-airbag-takata (mise à jour du 27/10/2026)
 * et https://www.ecologie.gouv.fr/actualites/controle-technique-ce-qui-change-mieux-proteger-automobilistes (08/12/2025) :
 * depuis le 1er janvier 2026, un véhicule « stop drive » non réparé est mis en contre-visite et n'a plus le droit de circuler ;
 * la réparation est gratuite. L'appli ne dit jamais « concernée » ou non : seul le constructeur le sait, pour un numéro donné.
 */
export const PAGE_TAKATA = 'https://www.ecologie.gouv.fr/rappel-airbag-takata';

/** Les airbags en cause ont équipé des voitures construites jusqu'à la fin des années 2010 : au-delà, le bloc ne s'affiche pas. */
export const concerneParAge = (miseEnCirculation: string | null | undefined) => !miseEnCirculation || miseEnCirculation < '2020-01-01';

export function RappelAirbag({ vin, anneeInconnue }: { vin?: string | undefined; anneeInconnue?: boolean }) {
  const [copie, setCopie] = useState(false);
  const copier = async () => {
    try { await navigator.clipboard.writeText(vin!); setCopie(true); window.setTimeout(() => setCopie(false), 2500); } catch { /* le numéro reste affiché, à recopier */ }
  };
  return (
    <details className="repli rappel-airbag">
      <summary><span>Rappel des airbags Takata<span className="petit muet" style={{ display: 'block', fontWeight: 400 }}>{anneeInconnue ? 'Seulement pour une voiture d’avant 2020. Touchez pour savoir comment vérifier.' : 'À vérifier avant le contrôle. Touchez pour savoir comment.'}</span></span><ChevronRight size={18} aria-hidden="true" /></summary>
      <div className="feuille-formulaire" style={{ marginTop: 10 }}>
      <p className="petit" style={{ margin: 0 }}>Depuis le 1er janvier 2026, une voiture dont l’airbag Takata est rappelé en « stop drive » et n’a pas été réparé passe en contre-visite et ne peut plus rouler. La réparation est gratuite.</p>
      <p className="petit" style={{ margin: 0 }}>Seul le constructeur sait si votre voiture est concernée. Sur son site, il demande le numéro d’identification (case E de la carte grise).</p>
      {vin && (
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <code className="chiffre">{vin}</code>
          <button type="button" className="bouton petit" onClick={() => void copier()}><Copy size={14} aria-hidden="true" /> {copie ? 'Copié' : 'Copier le numéro'}</button>
        </div>
      )}
      <a className="bouton feuille-bouton" href={PAGE_TAKATA} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Vérifier sur la page officielle</a>
      </div>
    </details>
  );
}
