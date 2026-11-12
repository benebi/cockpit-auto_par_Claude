import { useEffect, useState } from 'react';
import { Mountain, Snowflake, Sun, CircleDot } from 'lucide-react';
import { api, dateFr, type Pneus, type Roue } from '../api';
import { useApp } from '../contexte';

const NOMS: Record<Roue, string> = { avant_gauche: 'Avant gauche', avant_droit: 'Avant droit', arriere_gauche: 'Arrière gauche', arriere_droit: 'Arrière droit' };
const SAISONS = { ete: { libelle: 'Pneus été', icone: <Sun size={14} /> }, hiver: { libelle: 'Pneus hiver', icone: <Snowflake size={14} /> }, toutes_saisons: { libelle: 'Pneus toutes saisons', icone: <CircleDot size={14} /> } };

/** Vue de dessus du véhicule : profondeur mesurée et pression de chaque pneu. */
export function CartePneus({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [p, setP] = useState<Pneus | null>(null);
  useEffect(() => {
    api.pneus(vehiculeId).then(setP).catch(() => setP(null));
  }, [vehiculeId, version]);
  if (!p) return null;

  const roue = (r: Roue) => {
    const x = p.roues.find((y) => y.roue === r)!;
    return (
      <button className={`roue ${x.statut} ${r.replace('_', '-')}`} disabled={!x.profondeur?.documentId} onClick={() => x.profondeur?.documentId && ouvrirDocument(x.profondeur.documentId, x.profondeur.assertionId)} title={x.profondeur ? `Mesuré le ${dateFr(x.profondeur.date)}` : 'Aucune mesure'}>
        <span className="roue-nom">{NOMS[r]}</span>
        <span className="roue-valeur">{x.profondeur ? `${x.profondeur.mm.toLocaleString('fr-FR')} mm` : '—'}</span>
        <span className="roue-sous">{x.pression ? `${x.pression.bar.toLocaleString('fr-FR')} bar` : 'pression ?'}</span>
      </button>
    );
  };
  const date = p.roues.map((r) => r.profondeur?.date).filter(Boolean).sort().at(-1);

  return (
    <div className="carte">
      <div className="carte-titre">
        <h2><CircleDot size={16} /> Pneus</h2>
        {p.saison && <span className="badge accent">{SAISONS[p.saison.saison].icone} {SAISONS[p.saison.saison].libelle} depuis le {dateFr(p.saison.date)}</span>}
      </div>
      <div className="grille deux" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr)', alignItems: 'center' }}>
        <div className="vue-dessus">
          {roue('avant_gauche')}{roue('avant_droit')}
          <div className="caisse"><span>avant ↑</span></div>
          {roue('arriere_gauche')}{roue('arriere_droit')}
        </div>
        <div className="pile" style={{ gap: 10 }}>
          <div className="petit second">{date ? `Dernière mesure le ${dateFr(date)}.` : 'Aucune mesure de profondeur.'} Saisissez par exemple « profondeur pneus AVG 3 mm ARD 2,5 mm » ou « pression avant 2,4 arrière 2,2 bar » dans la barre du haut.</div>
          <div className="legende-pneus petit">
            <span><i className="pastille-pneu ok" /> {p.regles.conseilMm} mm et plus</span>
            <span><i className="pastille-pneu a_surveiller" /> sous {p.regles.conseilMm} mm : à faire vérifier</span>
            <span><i className="pastille-pneu sous_minimum" /> sous {p.regles.minimumLegalMm.toLocaleString('fr-FR')} mm : minimum légal</span>
          </div>
          <div className="muet petit">{p.regles.sourceMinimum}. {p.regles.sourceConseil}</div>
          {p.loiMontagne.periode && (
            <div className="petit ligne" style={{ alignItems: 'flex-start' }}><Mountain size={14} style={{ flexShrink: 0, marginTop: 2 }} /> <span>{p.loiMontagne.texte} <span className="muet">({p.loiMontagne.source})</span></span></div>
          )}
          {p.remplacements.length > 0 && <div className="muet petit">Dernier changement facturé : {p.remplacements[0]!.libelle} ({dateFr(p.remplacements[0]!.date)}).</div>}
        </div>
      </div>
    </div>
  );
}
