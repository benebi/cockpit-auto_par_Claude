import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, CircleDot, ClipboardCheck, Disc3, FileText, Fuel, Gauge, HandCoins, IdCard, MessageSquareText, Receipt, ScrollText, ShieldCheck, Stamp, Wallet, Wrench } from 'lucide-react';
import { api, type EvenementHistorique } from '../api';
import { useApp } from '../contexte';
import { libelleType } from '../importation';
import { Vide } from '../composants/communs';
import { resumeEvenement, titreEvenement } from '../resume-evenement';
import { insecable } from '../delai';

const jourFr = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');

const ICONES: Record<string, ReactNode> = {
  carte_grise: <IdCard size={17} />, facture: <Wrench size={17} />, devis: <ScrollText size={17} />, pv_ct: <ClipboardCheck size={17} />, attestation_assurance: <ShieldCheck size={17} />, avis_contravention: <Stamp size={17} />,
  ticket_energie: <Fuel size={17} />, releve_csv: <Fuel size={17} />, texte_libre: <MessageSquareText size={17} />, inconnu: <FileText size={17} />,
};

const faitsVisibles = (e: EvenementHistorique) => e.assertions.filter((a) => !a.predicat.startsWith('vehicule.') && !['document.date', 'ct.date', 'titulaire.nom'].includes(a.predicat));
/** Une note rangée par l'appli (pneus, freins, dépense…) porte l'icône de son sujet, pas celle d'une note quelconque. */
const ICONES_TITRE: Record<string, ReactNode> = {
  Pneus: <CircleDot size={17} />, Freins: <Disc3 size={17} />, 'Dépense': <Wallet size={17} />, 'Plein ou recharge': <Fuel size={17} />, 'Kilométrage': <Gauge size={17} />,
  'Paiement confirmé': <HandCoins size={17} />, 'Achat du véhicule': <HandCoins size={17} />, 'Valeur estimée': <HandCoins size={17} />,
};

// Ce qui a été dit à la main (une vidange déclarée, un contrôle « fait le ») compte aussi, pas seulement les documents.
const FILTRES: { cle: string; libelle: string; types: string[]; titres?: RegExp }[] = [
  { cle: 'tout', libelle: 'Tout', types: [] },
  { cle: 'entretien', libelle: 'Entretien et réparations', types: ['facture', 'devis'], titres: /vidange|plaquettes|pneus|freins|entretien|courroie|révision/i },
  { cle: 'ct', libelle: 'Contrôles techniques', types: ['pv_ct'], titres: /contrôle technique|contre-visite/i },
  { cle: 'energie', libelle: 'Énergie', types: ['ticket_energie', 'releve_csv'] },
  { cle: 'compteur', libelle: 'Compteur', types: [], titres: /^Kilométrage/ },
  { cle: 'notes', libelle: 'Notes et observations', types: ['texte_libre'] },
  { cle: 'admin', libelle: 'Administratif', types: ['carte_grise', 'attestation_assurance', 'avis_contravention'] },
];

export function PageHistorique({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [evts, setEvts] = useState<EvenementHistorique[] | null>(null);
  const [filtre, setFiltre] = useState('tout');
  const [recherche, setRecherche] = useState('');
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  useEffect(() => {
    api.historique(vehiculeId).then(setEvts).catch(() => setEvts([]));
  }, [vehiculeId, version]);

  const visibles = useMemo(() => {
    const f = FILTRES.find((x) => x.cle === filtre)!;
    const q = recherche.trim().toLowerCase();
    return (evts ?? []).filter((e) => ((!f.types.length && !f.titres) || f.types.includes(e.type) || !!f.titres?.test(e.titre)) && (f.cle === 'compteur' || f.cle === 'tout' || !/^Kilométrage/.test(e.titre)) && (!q || JSON.stringify(e.assertions.map((a) => a.valeur)).toLowerCase().includes(q) || titreEvenement(e.titre, faitsVisibles(e)).toLowerCase().includes(q)));
  }, [evts, filtre, recherche]);

  if (!evts) return <div className="vide chargement" role="status">Chargement…</div>;
  let anneeCourante = '';
  return (
    <div className="pile">
      <input className="champ champ-recherche" type="search" placeholder="Rechercher" aria-label="Rechercher dans l’historique" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      <div className="puces" role="group" aria-label="Filtrer l’historique">
        {FILTRES.map((f) => <button key={f.cle} aria-pressed={filtre === f.cle} onClick={() => setFiltre(f.cle)}>{f.libelle}</button>)}
      </div>
      {!visibles.length && <Vide titre={evts.length ? 'Rien ne correspond' : 'L’historique est vide'} texte={evts.length ? 'Essayez un autre mot ou le filtre « Tout ».' : 'Photographiez une facture ou notez un plein : chaque ajout apparaît ici, avec sa preuve.'} />}
      {visibles.length > 0 && (
        <div className="carte" style={{ paddingTop: 6, paddingBottom: 6 }}>
          {visibles.map((e) => {
            const annee = (e.date ?? '').slice(0, 4) || 'Sans date';
            const entete = annee !== anneeCourante ? <h2 className="titre-mois">{annee}</h2> : null;
            anneeCourante = annee;
            // « D’origine » et « Je ne sais pas » sont des réponses : pas de « Remplacement… 0 km » déplié dessous.
            const visiblesFaits = /^(D’origine|Je ne sais pas)/.test(e.titre) || /vignette au mois/.test(e.details[0] ?? '') ? [] : faitsVisibles(e);
            const titre = titreEvenement(e.titre, visiblesFaits);
            const resume = resumeEvenement(e.type, visiblesFaits, titre) || (e.type === 'carte_grise' ? 'Identité du véhicule' : '');
            const limite = ouverts.has(e.lotId) ? visiblesFaits.length : 12;
            return (
              <div key={e.lotId}>
                {entete}
                <details className="repli ligne-composant evenement">
                  <summary>
                    <span className="ligne-liste-icone" aria-hidden="true">{ICONES_TITRE[titre] ?? ICONES_TITRE[e.titre] ?? ICONES[e.type] ?? <Receipt size={17} />}</span>
                    <span className="ligne-liste-corps">
                      <span className="ligne-liste-titre" style={{ display: 'block' }}>{titre}</span>
                      <span className="ligne-liste-sous" style={{ display: 'block' }}>
                        {e.date ? (e.auMois ? `vers ${new Date(`${e.date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long' })}` : jourFr(e.date)) : 'Date inconnue'}{resume ? ` · ${insecable(resume)}` : ''}
                      </span>
                      {e.etat === 'en_attente' && <span className="badge attention" style={{ marginTop: 4 }}>À valider</span>}
                      {e.contradictions.length > 0 && <span className="badge danger" style={{ marginTop: 4 }}>Information contradictoire</span>}
                    </span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </summary>
                  <div className="detail-composant">
                    {e.contradictions.map((c) => <div key={c} className="petit" style={{ color: 'var(--danger)', marginBottom: 6 }}>{c}</div>)}
                    {visiblesFaits.length > 0 && (
                      <dl className="faits-evenement">
                        {visiblesFaits.slice(0, limite).map((a) => (
                          <div key={a.id} className={a.active ? '' : 'propose'}>
                            <dt>{a.libelle}</dt>
                            <dd>{a.documentId ? <button className="lien" onClick={() => ouvrirDocument(a.documentId!, a.id)} aria-label={`${a.libelle} : ${a.valeur}, voir la preuve`}>{a.valeur}</button> : a.valeur}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {visiblesFaits.length > limite && <button className="bouton discret petit" onClick={() => setOuverts((o) => new Set(o).add(e.lotId))}>Afficher les {visiblesFaits.length} lignes</button>}
                    {e.documentId && <button className="bouton petit" style={{ marginTop: 8 }} onClick={() => ouvrirDocument(e.documentId!)}><FileText size={14} /> {e.type === 'texte_libre' ? 'Voir la note' : 'Voir le document'}</button>}
                  </div>
                </details>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
