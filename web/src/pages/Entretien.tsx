import { useEffect, useState } from 'react';
import { BatteryCharging, BellRing, BookOpen, Cog, Disc3, ExternalLink, FileText, Info, Sofa, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { api, dateFr, kmFr, type Composant, type Entretien } from '../api';
import { useApp } from '../contexte';
import { CartePneus } from '../composants/CartePneus';
import { CarteFreins } from '../composants/CarteFreins';

const FAMILLES: Record<Composant['famille'], { libelle: string; icone: ReactNode }> = {
  moteur: { libelle: 'Moteur', icone: <Cog size={16} /> },
  freinage: { libelle: 'Freinage', icone: <Disc3 size={16} /> },
  liaison_sol: { libelle: 'Pneus et liaison au sol', icone: <Wrench size={16} /> },
  electrique: { libelle: 'Électricité', icone: <BatteryCharging size={16} /> },
  confort: { libelle: 'Confort et visibilité', icone: <Sofa size={16} /> },
};

const STATUTS: Record<Composant['statut'], { libelle: string; classe: string }> = {
  a_verifier: { libelle: 'À vérifier', classe: 'attention' },
  a_jour: { libelle: 'Intervention prouvée', classe: 'ok' },
  inconnu: { libelle: 'Aucune preuve', classe: '' },
};

const duree = (jours: number) => (jours < 60 ? `${jours} j` : jours < 730 ? `${Math.round(jours / 30.4)} mois` : `${(jours / 365.25).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ans`);

/** Part du repère général consommée (0 à 1+), sur le critère le plus avancé. */
function avancement(c: Composant): number | null {
  if (!c.repere || !c.derniere) return null;
  const parts: number[] = [];
  if (c.repere.mois && c.depuis.jours !== null) parts.push(c.depuis.jours / (c.repere.mois * 30.4));
  if (c.repere.km && c.depuis.km !== null) parts.push(c.depuis.km / c.repere.km);
  return parts.length ? Math.max(...parts) : null;
}

const texteRepere = (r: { mois?: number; km?: number }) => [r.mois ? `${r.mois} mois` : '', r.km ? kmFr(r.km) : ''].filter(Boolean).join(' ou ');

/** Rappel d'entretien de l'organe : repère général ou réglage personnel, modifiable sur place. */
function RappelComposant({ c, vehiculeId }: { c: Composant; vehiculeId: string }) {
  const { rafraichir, notifier } = useApp();
  const [ouvert, setOuvert] = useState(false);
  const [mois, setMois] = useState('');
  const [km, setKm] = useState('');
  const ouvrir = () => { setMois(c.repere?.mois ? String(c.repere.mois) : ''); setKm(c.repere?.km ? String(c.repere.km) : ''); setOuvert(true); };
  const envoyer = async (m: string, k: string, titre: string) => {
    try {
      await api.definirIntervalle(vehiculeId, c.id, m, k);
      notifier({ type: 'ok', titre, texte: `${c.libelle} · annulable depuis l’historique.` });
      setOuvert(false);
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Rappel non enregistré', texte: (e as Error).message });
    }
  };
  const prochaine = c.prochaine && [c.prochaine.date ? dateFr(c.prochaine.date) : '', c.prochaine.km !== null ? kmFr(c.prochaine.km) : ''].filter(Boolean).join(' ou ');

  if (ouvert) {
    return (
      <form className="rappel-form" onSubmit={(e) => { e.preventDefault(); void envoyer(mois, km, 'Rappel enregistré'); }}>
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="champ-etiquete">Tous les (mois)<input className="champ" style={{ width: 80 }} inputMode="numeric" value={mois} onChange={(e) => setMois(e.target.value)} /></label>
          <label className="champ-etiquete">ou (km)<input className="champ" style={{ width: 100 }} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} /></label>
        </div>
        <div className="ligne" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          <button className="bouton petit primaire" type="submit" disabled={!mois.trim() && !km.trim()}>Enregistrer</button>
          {c.repere?.personnel && <button className="bouton petit" type="button" onClick={() => void envoyer('', '', 'Repère général rétabli')}>Revenir au repère général</button>}
          <button className="bouton discret petit" type="button" onClick={() => setOuvert(false)}>Annuler</button>
        </div>
        <div className="petit muet" style={{ marginTop: 6 }}>Reprenez l'intervalle de votre carnet constructeur : c'est lui qui fait foi.</div>
      </form>
    );
  }
  return (
    <div className="rappel-ligne petit">
      <BellRing size={13} />
      <span className="second">
        {c.repere ? <>{c.repere.personnel ? 'Votre rappel' : 'Repère général'} : tous les {texteRepere(c.repere)}{prochaine ? <> · prochaine : {prochaine}</> : ''}</> : 'Aucun rappel'}
      </span>
      <button className="bouton discret petit" onClick={ouvrir}>{c.repere?.personnel ? 'Modifier' : 'Régler'}</button>
    </div>
  );
}

function TuileComposant({ c, vehiculeId }: { c: Composant; vehiculeId: string }) {
  const { ouvrirDocument } = useApp();
  const s = STATUTS[c.statut];
  const av = avancement(c);
  return (
    <div className={`tuile-composant ${c.statut}`}>
      <div className="ligne-espacee">
        <strong>{c.libelle}</strong>
        <span className={`badge ${s.classe}`}>{s.libelle}</span>
      </div>
      {c.derniere ? (
        <div className="petit second" style={{ marginTop: 6 }}>
          Dernière intervention le {dateFr(c.derniere.date)}{c.derniere.km !== null ? ` à ${kmFr(c.derniere.km)}` : ''}
          {(c.depuis.jours !== null || c.depuis.km !== null) && (
            <div className="muet">Depuis : {[c.depuis.jours !== null ? duree(c.depuis.jours) : '', c.depuis.km !== null ? kmFr(c.depuis.km) : ''].filter(Boolean).join(' · ')}{c.nbInterventions > 1 ? ` · ${c.nbInterventions} interventions connues` : ''}</div>
          )}
        </div>
      ) : (
        <div className="petit muet" style={{ marginTop: 6 }}>Aucune facture ne mentionne cet organe.</div>
      )}
      {av !== null && (
        <div className="jauge" title={`${c.repere?.personnel ? 'Votre rappel' : 'Repère général'} : ${[c.repere?.mois ? `${c.repere.mois} mois` : '', c.repere?.km ? kmFr(c.repere.km) : ''].filter(Boolean).join(' ou ')}. ${c.repere?.source ?? ''}`}>
          <div className={`jauge-remplie ${av > 1 ? 'depasse' : av > 0.8 ? 'proche' : ''}`} style={{ width: `${Math.min(100, av * 100)}%` }} />
        </div>
      )}
      {c.statut === 'a_verifier' && <div className="petit" style={{ marginTop: 8, color: 'var(--attention)' }}>{c.raison}</div>}
      <RappelComposant c={c} vehiculeId={vehiculeId} />
      {c.statut !== 'a_verifier' && c.defautsCt.length > 0 && <div className="petit muet" style={{ marginTop: 8 }}>CT : {c.defautsCt.map((d) => `${d.libelle} (${d.gravite})`).join(' ; ')}</div>}
      {c.derniere?.documentId && (
        <button className="bouton discret petit" style={{ marginTop: 8, paddingLeft: 0 }} onClick={() => ouvrirDocument(c.derniere!.documentId!, c.derniere!.assertionId)}>
          <FileText size={13} /> Voir la preuve
        </button>
      )}
    </div>
  );
}

export function PageEntretien({ vehiculeId }: { vehiculeId: string }) {
  const { version } = useApp();
  const [e, setE] = useState<Entretien | null>(null);
  useEffect(() => {
    api.entretien(vehiculeId).then(setE).catch(() => setE(null));
  }, [vehiculeId, version]);
  if (!e) return <div className="vide">Chargement…</div>;

  const compte = (s: Composant['statut']) => e.composants.filter((c) => c.statut === s).length;
  const familles = (Object.keys(FAMILLES) as Composant['famille'][]).filter((f) => e.composants.some((c) => c.famille === f));

  return (
    <div className="pile">
      <div className="grille g3">
        <div className="carte kpi"><div className="etiquette">À vérifier</div><div className="valeur" style={{ color: compte('a_verifier') ? 'var(--attention)' : undefined }}>{compte('a_verifier')}</div><div className="sous">recommandation, défaillance ou repère dépassé</div></div>
        <div className="carte kpi"><div className="etiquette">Interventions prouvées</div><div className="valeur">{compte('a_jour')}</div><div className="sous">organes avec au moins une facture</div></div>
        <div className="carte kpi"><div className="etiquette">Sans preuve</div><div className="valeur">{compte('inconnu')}</div><div className="sous">ajoutez les factures anciennes pour compléter</div></div>
      </div>

      <div className="carte ligne-espacee" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="ligne" style={{ minWidth: 0 }}>
          <BookOpen size={18} />
          <div>
            <strong>Carnet d'entretien imprimable</strong>
            <div className="petit muet">Interventions, contrôles techniques et échéances sur une page, à imprimer ou enregistrer en PDF. Des lignes vierges permettent de le compléter au garage.</div>
          </div>
        </div>
        <a className="bouton" href={`/api/vehicules/${vehiculeId}/carnet.html`} target="_blank" rel="noopener"><ExternalLink size={14} /> Ouvrir le carnet</a>
      </div>

      <CartePneus vehiculeId={vehiculeId} />
      <CarteFreins vehiculeId={vehiculeId} />

      {familles.map((f) => (
        <div key={f} className="carte">
          <div className="carte-titre"><h2>{FAMILLES[f].icone} {FAMILLES[f].libelle}</h2></div>
          <div className="grille-composants">
            {e.composants.filter((c) => c.famille === f).map((c) => <TuileComposant key={c.id} c={c} vehiculeId={vehiculeId} />)}
          </div>
        </div>
      ))}

      {e.autres.length > 0 && (
        <div className="carte">
          <div className="carte-titre"><h2><Wrench size={16} /> Autres interventions</h2></div>
          <ul className="liste">{e.autres.map((o) => <li key={o.assertionId}>{o.libelle} <span className="muet petit">· {dateFr(o.date)}</span></li>)}</ul>
        </div>
      )}

      <div className="muet petit ligne"><Info size={13} /> Le suivi repose uniquement sur les interventions prouvées par facture. Il ne suppose aucune usure : seules vos mesures de pneus sont comparées aux seuils{e.electrique ? '' : ' ; les repères généraux sont volontairement larges et le carnet du constructeur fait foi'}.</div>
    </div>
  );
}
