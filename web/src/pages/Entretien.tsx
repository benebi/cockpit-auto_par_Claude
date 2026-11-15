import { useEffect, useState } from 'react';
import { BatteryCharging, BellRing, BookOpen, ChevronDown, Cog, Disc3, ExternalLink, FileText, Info, Sofa, Wrench } from 'lucide-react';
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

function TuileComposant({ c, vehiculeId, sansEntete }: { c: Composant; vehiculeId: string; sansEntete?: boolean }) {
  const { ouvrirDocument } = useApp();
  const s = STATUTS[c.statut];
  const av = avancement(c);
  return (
    <div className={sansEntete ? 'detail-composant' : `tuile-composant ${c.statut}`}>
      {!sansEntete && (
        <div className="ligne-espacee">
          <strong>{c.libelle}</strong>
          <span className={`badge ${s.classe}`}>{s.libelle}</span>
        </div>
      )}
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

/** Un organe en une ligne ; le détail (rappel, preuve) s'ouvre au toucher. */
function LigneComposant({ c, vehiculeId }: { c: Composant; vehiculeId: string }) {
  const av = avancement(c);
  const sous = c.derniere
    ? `${dateFr(c.derniere.date)}${c.derniere.km !== null ? ` · ${kmFr(c.derniere.km)}` : ''}`
    : c.repere ? `Rappel tous les ${texteRepere(c.repere)}` : 'Aucune facture';
  return (
    <li>
      <details className="repli ligne-composant">
        <summary>
          <span className="ligne-liste-icone" aria-hidden="true">{FAMILLES[c.famille].icone}</span>
          <span className="ligne-liste-corps">
            <span className="ligne-liste-titre" style={{ display: 'block' }}>{c.libelle}</span>
            <span className="ligne-liste-sous" style={{ display: 'block' }}>{sous}</span>
            {av !== null && <span className="jauge" style={{ display: 'block', marginTop: 6 }}><span className={`jauge-remplie ${av > 1 ? 'depasse' : av > 0.8 ? 'proche' : ''}`} style={{ display: 'block', width: `${Math.min(100, av * 100)}%` }} /></span>}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <TuileComposant c={c} vehiculeId={vehiculeId} sansEntete />
      </details>
    </li>
  );
}

export function PageEntretien({ vehiculeId }: { vehiculeId: string }) {
  const { version } = useApp();
  const [e, setE] = useState<Entretien | null>(null);
  useEffect(() => {
    api.entretien(vehiculeId).then(setE).catch(() => setE(null));
  }, [vehiculeId, version]);
  if (!e) return <div className="vide chargement" role="status">Chargement…</div>;

  const ordreFamille = Object.keys(FAMILLES);
  const trier = (l: Composant[]) => [...l].sort((a, b) => ordreFamille.indexOf(a.famille) - ordreFamille.indexOf(b.famille));
  const aVerifier = e.composants.filter((c) => c.statut === 'a_verifier');
  const prouves = trier(e.composants.filter((c) => c.statut === 'a_jour'));
  const sansPreuve = trier(e.composants.filter((c) => c.statut === 'inconnu'));

  return (
    <div className="pile">
      <div className="carte">
        {aVerifier.length > 0 ? (
          <>
            <h2 style={{ margin: 0 }}>{aVerifier.length === 1 ? '1 point à regarder' : `${aVerifier.length} points à regarder`}</h2>
            <div className="petit second" style={{ marginTop: 4 }}>{prouves.length} organe{prouves.length > 1 ? 's' : ''} suivi{prouves.length > 1 ? 's' : ''} par facture, {sansPreuve.length} sans facture.</div>
          </>
        ) : (
          <>
            <h2 style={{ margin: 0 }}>Rien à regarder d’après vos factures</h2>
            <div className="petit second" style={{ marginTop: 4 }}>{prouves.length} organe{prouves.length > 1 ? 's' : ''} suivi{prouves.length > 1 ? 's' : ''} par facture, {sansPreuve.length} sans facture. L’appli ne pose aucun diagnostic.</div>
          </>
        )}
        {aVerifier.length > 0 && (
          <div className="grille-composants" style={{ marginTop: 14 }}>
            {aVerifier.map((c) => <TuileComposant key={c.id} c={c} vehiculeId={vehiculeId} />)}
          </div>
        )}
      </div>

      <CartePneus vehiculeId={vehiculeId} />
      <CarteFreins vehiculeId={vehiculeId} />

      {prouves.length > 0 && (
        <div className="carte">
          <div className="carte-titre"><h2><FileText size={16} /> Suivis par facture</h2></div>
          <ul className="liste-lignes">{prouves.map((c) => <LigneComposant key={c.id} c={c} vehiculeId={vehiculeId} />)}</ul>
        </div>
      )}

      {sansPreuve.length > 0 && (
        <details className="carte repli">
          <summary>
            <span>{sansPreuve.length === 1 ? '1 organe sans facture' : `${sansPreuve.length} organes sans facture`}<span className="petit muet" style={{ display: 'block', fontWeight: 400 }}>Ajoutez vos anciennes factures pour les suivre.</span></span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <ul className="liste-lignes">{sansPreuve.map((c) => <LigneComposant key={c.id} c={c} vehiculeId={vehiculeId} />)}</ul>
        </details>
      )}

      {e.autres.length > 0 && (
        <div className="carte">
          <div className="carte-titre"><h2><Wrench size={16} /> Autres interventions</h2></div>
          <ul className="liste">{e.autres.map((o) => <li key={o.assertionId}>{o.libelle} <span className="muet petit">· {dateFr(o.date)}</span></li>)}</ul>
        </div>
      )}

      <a className="carte ligne-liste lien-carte" href={`/api/vehicules/${vehiculeId}/carnet.html`} target="_blank" rel="noopener">
        <span className="ligne-liste-icone" aria-hidden="true"><BookOpen size={17} /></span>
        <span className="ligne-liste-corps">
          <span className="ligne-liste-titre" style={{ display: 'block' }}>Carnet d’entretien à imprimer</span>
          <span className="ligne-liste-sous" style={{ display: 'block' }}>Tout sur une page, avec des lignes vierges pour le garage</span>
        </span>
        <ExternalLink size={16} aria-hidden="true" />
      </a>

      <div className="muet petit ligne"><Info size={13} /> Le suivi repose uniquement sur les interventions prouvées par facture. Il ne suppose aucune usure : seules vos mesures de pneus sont comparées aux seuils{e.electrique ? '' : ' ; les repères généraux sont volontairement larges et le carnet du constructeur fait foi'}.</div>
    </div>
  );
}
