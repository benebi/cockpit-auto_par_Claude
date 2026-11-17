import { useEffect, useState } from 'react';
import { Disc3, FileText } from 'lucide-react';
import { api, dateFr, type Freins } from '../api';
import { useApp } from '../contexte';

const ELEMENTS = { plaquettes: 'Plaquettes', disques: 'Disques', liquide: 'Liquide de frein' } as const;
const ESSIEUX = { avant: 'avant', arriere: 'arrière', tous: '' } as const;
const STATUTS = { ok: { libelle: 'Dans les repères', classe: 'ok' }, a_surveiller: { libelle: 'À faire vérifier', classe: 'attention' }, sous_minimum: { libelle: 'Sous le minimum', classe: 'danger' } } as const;

/** Mesures de freinage connues, avec le repère qui s'y applique. */
export function CarteFreins({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [f, setF] = useState<Freins | null>(null);
  useEffect(() => {
    api.freins(vehiculeId).then(setF).catch(() => setF(null));
  }, [vehiculeId, version]);
  if (!f) return null;

  return (
    <div className="carte">
      <div className="carte-titre"><h2><Disc3 size={16} /> Mesures de freinage</h2></div>
      {f.mesures.length ? (
        <div className="grille-composants">
          {f.mesures.map((m) => {
            const s = STATUTS[m.statut];
            return (
              <div key={`${m.element}-${m.essieu}`} className={`tuile-composant ${m.statut === 'ok' ? 'a_jour' : 'a_verifier'}`}>
                <div className="ligne-espacee"><strong>{ELEMENTS[m.element]} {ESSIEUX[m.essieu]}</strong><span className={`badge ${s.classe}`}>{s.libelle}</span></div>
                <div className="roue-valeur" style={{ marginTop: 6 }}>{m.valeur.toLocaleString('fr-FR')} {m.unite === '%' ? "% d'eau" : 'mm'}</div>
                <div className="petit muet">Mesuré le {dateFr(m.date)}{m.minimum !== null ? ` · minimum gravé ${m.minimum.toLocaleString('fr-FR')} mm` : ''}</div>
                {m.minimum !== null && m.element === 'disques' && (
                  <div className="jauge"><div className={`jauge-remplie ${m.valeur <= m.minimum ? 'depasse' : ''}`} style={{ width: `${Math.min(100, (m.minimum / m.valeur) * 100)}%` }} /></div>
                )}
                <div className="petit second" style={{ marginTop: 6 }}>{m.explication}</div>
                {m.documentId && <button className="bouton discret petit" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => ouvrirDocument(m.documentId!, m.assertionId)}><FileText size={13} /> Voir la saisie</button>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="petit muet">Aucune mesure. Lors d’un contrôle, notez par exemple « plaquettes avant 5 mm, disques avant 24 mm mini 22 mm » ou « liquide de frein 2 % d’eau ».</div>
      )}
      <div className="muet petit" style={{ marginTop: 10 }}>{f.regles.source} Ces repères ne remplacent pas l'avis d'un professionnel.</div>
    </div>
  );
}
