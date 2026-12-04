import { insecable } from './delai';
import { choisirTailleTexte, lireTailleTexte, type TailleTexte } from './tailleTexte';
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { noterAvecRetour } from './noter';
import { conseilsDeLaPhoto, qualiteDeLaPhoto, TEXTE_CONSEIL } from './photo';
import { Lock, SlidersHorizontal, BookOpenText, DatabaseBackup, Camera, Car, Menu, CalendarDays, Columns3, House, Settings, Wrench, FolderOpen, MonitorDown, ClipboardCheck, FileStack, Fuel, Gauge, HandCoins, History, Inbox, Loader2, LogOut, Mic, Monitor, Moon, PenLine, Plus, Search, Send, Sparkles, Stamp, Sun, Upload, Wallet, Warehouse, X } from 'lucide-react';
import { api, APPAREIL, ErreurApi, LOCAL, type EtatDemo, type ResultatImport, type ResumeVehicule, type Vehicule } from './api';
import { EcranSecours } from './composants/Secours';
import { SuitePremierDocument } from './composants/SuitePremierDocument';
import { ChoixTypeDocument } from './composants/ChoixTypeDocument';
import { useDialogue } from './composants/communs';
import { useAccessibiliteApp } from './composants/accessibilite';
import { useApp } from './contexte';
import { moteurLecturePret } from './plateforme';
import { formatDe, fichiersDepuisDepot, fichiersPartages, importerFichiers, libelleType, nomFichier, type SuiviImport } from './importation';
import { PanneauDocument } from './composants/PanneauDocument';
import { BilanImport } from './composants/BilanImport';
import { FeuilleNouvelleVoiture } from './composants/FeuilleNouvelleVoiture';
import { RepriseHistorique } from './composants/RepriseHistorique';
import { demanderQuestionsEssentiel } from './essentielSuite';
import { PageCockpit } from './pages/Cockpit';
/**
 * L'accueil ne se redessine pas quand une feuille s'ouvre par-dessus (Ajouter, Relever, Noter) : sur un téléphone
 * lent, tout redessiner figeait l'écran le temps d'une image ou deux au toucher (mesuré par e2e/rapidite.e2e.ts).
 */
const AccueilVoiture = memo(PageCockpit);
import { HoteReleveCompteur } from './composants/FeuilleCompteur';
import { demanderReleveCompteur } from './releveCompteur';
import { PageHistorique } from './pages/Historique';
import { PageGarage } from './pages/Garage';
import { useNotificationsRappels } from './composants/Rappels';
import { BoutonRestaurer, demanderRestauration, estFichierSauvegarde, Restauration } from './composants/Sauvegarde';
import { PaletteRecherche, useRaccourciRecherche } from './composants/Recherche';
import { PageValidation } from './pages/Validation';
import { PageAgenda } from './pages/Agenda';
import { PagePersonnaliser } from './pages/Personnaliser';
import { PageReglages } from './pages/Reglages';
// Pages du mode avancé : chargées à la demande (précachées pour le hors-ligne), le démarrage n'en paie pas le prix.
const PageCouts = lazy(() => import('./pages/Couts').then((m) => ({ default: m.PageCouts })));
const PageEntretien = lazy(() => import('./pages/Entretien').then((m) => ({ default: m.PageEntretien })));
const PageEnergie = lazy(() => import('./pages/Energie').then((m) => ({ default: m.PageEnergie })));
const PageDossier = lazy(() => import('./pages/Dossier').then((m) => ({ default: m.PageDossier })));
const PageDemarches = lazy(() => import('./pages/Demarches').then((m) => ({ default: m.PageDemarches })));
const PageAchat = lazy(() => import('./pages/Achat').then((m) => ({ default: m.PageAchat })));
const PageJournal = lazy(() => import('./pages/Journal').then((m) => ({ default: m.PageJournal })));
const PageDecouvrir = lazy(() => import('./pages/Decouvrir').then((m) => ({ default: m.PageDecouvrir })));
const PageComparer = lazy(() => import('./pages/Comparer').then((m) => ({ default: m.PageComparer })));
const PageAteliers = lazy(() => import('./pages/Ateliers').then((m) => ({ default: m.PageAteliers })));
import { useModules } from './modules';
import { surveillerEcheances, verifierEcheances } from './notifications';
import { ecouterPartagesNatifs, scannerDisponible, scannerDocument } from './natif/pont';
import { Feuille, FeuilleAjout, FeuilleQuitterDemo } from './composants/Feuilles';
import { calquesDansHistorique } from './calques';

const PAGES = [
  { cle: 'garage', libelle: 'Mon garage', icone: Warehouse },
  { cle: 'cockpit', libelle: 'Cockpit', icone: Gauge },
  { cle: 'historique', libelle: 'Historique', icone: History },
  { cle: 'entretien', libelle: 'Entretien', icone: ClipboardCheck },
  { cle: 'couts', libelle: 'Coûts', icone: Wallet },
  { cle: 'energie', libelle: 'Énergie', icone: Fuel },
  { cle: 'demarches', libelle: 'Démarches', icone: Stamp },
  { cle: 'achat', libelle: "Achat d’occasion", icone: HandCoins },
  { cle: 'dossier', libelle: 'Dossier', icone: FileStack },
] as const;

/** Menu regroupé : la voiture d'abord, puis les démarches, puis les données. */
const ENTREES_MENU: Record<string, { libelle: string; icone: typeof Gauge }> = {
  ...Object.fromEntries(PAGES.map((p) => [p.cle, { libelle: p.libelle, icone: p.icone }])),
  validation: { libelle: 'À valider', icone: Inbox },
  journal: { libelle: 'Sauvegarde', icone: DatabaseBackup },
  comparer: { libelle: 'Comparer', icone: Columns3 },
  ateliers: { libelle: 'Ateliers', icone: Wrench },
  agenda: { libelle: 'Agenda', icone: CalendarDays },
  decouvrir: { libelle: 'Découvrir', icone: Sparkles },
  personnaliser: { libelle: 'Personnaliser', icone: SlidersHorizontal },
};
const GROUPES_MENU = [
  { titre: '', cles: ['garage', 'cockpit', 'agenda'] },
  { titre: 'Ma voiture', cles: ['historique', 'entretien', 'couts', 'energie', 'dossier'] },
  { titre: 'Démarches', cles: ['demarches', 'achat', 'comparer', 'ateliers'] },
  { titre: 'Données', cles: ['validation', 'journal', 'personnaliser', 'decouvrir'] },
];

const TITRES: Record<string, string> = { garage: 'Mon garage', cockpit: 'Cockpit', historique: 'Historique', entretien: 'Entretien', couts: 'Coûts', energie: 'Énergie', demarches: 'Démarches', achat: "Achat d’occasion", dossier: 'Dossier', validation: 'À valider', journal: 'Sauvegarde', comparer: 'Comparer des véhicules', ateliers: 'Mes ateliers', agenda: 'Agenda du garage', decouvrir: 'Découvrir l’application', personnaliser: 'Personnaliser', reglages: 'Réglages' };
const nomVehicule = (v: Vehicule) => [v.marque, v.modele].filter(Boolean).join(' ') || 'Ma voiture';
const lireHash = () => (window.location.hash.replace(/^#\/?/, '') || 'cockpit').split('/');

const CLE_DECOUVRIR = 'cockpit.decouvrir.ferme';

/** Invitation discrète à parcourir le guide, jusqu'à ce qu'on la ferme (mémorisé dans ce navigateur). */
function BandeauDecouvrir({ aller }: { aller: (p: string) => void }) {
  const [ferme, setFerme] = useState(() => {
    try { return localStorage.getItem(CLE_DECOUVRIR) === '1'; } catch { return false; }
  });
  if (ferme) return null;
  const fermer = () => {
    try { localStorage.setItem(CLE_DECOUVRIR, '1'); } catch { /* stockage indisponible */ }
    setFerme(true);
  };
  return (
    <div className="bandeau-decouvrir">
      <Sparkles size={18} color="var(--accent)" />
      <span>Nouveau ? Faites le tour de l’appli en une minute.</span>
      <button className="bouton petit primaire" onClick={() => { fermer(); aller('decouvrir'); }}>Découvrir</button>
      <button className="bouton discret petit" onClick={fermer} aria-label="Fermer"><X size={15} /></button>
    </div>
  );
}

/** Saisie en langage naturel, avec dictée si le navigateur la propose. */
// Un brouillon par voiture, gardé un jour au plus : une note commencée survit à un retour arrière, une fermeture par mégarde
// ou un passage par une autre appli, même si le téléphone recharge la page.
const cleBrouillon = (vehiculeId?: string) => `cockpit:brouillon-note:${vehiculeId ?? ''}`;
const lireBrouillon = (vehiculeId?: string) => { try { const b = JSON.parse(localStorage.getItem(cleBrouillon(vehiculeId)) ?? 'null') as { t: string; quand: number } | null; return b && Date.now() - b.quand < 86_400_000 ? b.t : ''; } catch { return ''; } };
const ecrireBrouillon = (vehiculeId: string | undefined, t: string) => { try { if (t.trim()) localStorage.setItem(cleBrouillon(vehiculeId), JSON.stringify({ t, quand: Date.now() })); else localStorage.removeItem(cleBrouillon(vehiculeId)); } catch { /* stockage indisponible : le brouillon ne vaut que pour l'écran ouvert */ } };

function SaisieRapide({ vehiculeId, autoFocus, apres, className = '', initial = '' }: { vehiculeId?: string; autoFocus?: boolean; apres?: () => void; className?: string; initial?: string }) {
  const { notifier, rafraichir } = useApp();
  const [texte, setTexteBrut] = useState(() => initial || lireBrouillon(vehiculeId));
  const courant = useRef(texte);
  const setTexte = (v: string | ((t: string) => string)) => { const n = typeof v === 'function' ? v(courant.current) : v; courant.current = n; ecrireBrouillon(vehiculeId, n); setTexteBrut(n); };
  // Un double toucher sur « Noter » n'enregistre qu'une fois.
  const envoi = useRef(false);
  const [enCours, setEnCours] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  // Brouillon repris d'une fois précédente : il se dit, et s'efface d'un toucher. Sinon la note suivante se collait derrière, sans qu'on le voie dans un champ étroit.
  const [repris] = useState(() => !initial && !!texte);
  useEffect(() => {
    const remplir = (e: Event) => {
      setTexte((e as CustomEvent<string>).detail);
      champ.current?.focus();
    };
    window.addEventListener('cockpit:saisie', remplir);
    return () => window.removeEventListener('cockpit:saisie', remplir);
  }, []);
  const Reco = (window as unknown as { SpeechRecognition?: new () => SpeechReco; webkitSpeechRecognition?: new () => SpeechReco }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechReco }).webkitSpeechRecognition;
  const envoyer = async () => {
    if (!texte.trim()) {
      // Jamais un bouton qui « ne fait rien » : on explique quoi écrire.
      champ.current?.focus();
      notifier({ type: 'attention', titre: 'Écrivez d’abord ce que vous voulez noter', texte: 'Par exemple « plein 42 L 76,50 € à 88 500 km », « 91 200 km » ou « bruit à l’avant en freinant ». L’application le range au bon endroit.' });
      return;
    }
    if (envoi.current) return;
    envoi.current = true;
    setEnCours(true);
    try {
      await noterAvecRetour(texte, vehiculeId, { notifier, rafraichir });
      // Le brouillon s'efface ici, pas seulement dans setTexte : la fiche peut déjà être fermée (composant démonté),
      // et le texte enregistré reviendrait alors dans le champ la fois suivante, collé devant la note suivante.
      try { localStorage.removeItem(cleBrouillon(vehiculeId)); } catch { /* stockage indisponible */ }
      setTexte('');
      rafraichir();
      apres?.();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Non enregistré', texte: (e as Error).message });
    } finally {
      envoi.current = false;
      setEnCours(false);
    }
  };
  const dicter = () => {
    if (!Reco) return;
    const r = new Reco();
    r.lang = 'fr-FR';
    r.onresult = (e) => setTexte((t) => `${t} ${e.results[0]?.[0]?.transcript ?? ''}`.trim());
    r.onend = () => setEcoute(false);
    setEcoute(true);
    r.start();
  };
  return (
    <form className={`saisie-rapide ${className}`} onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
      <input ref={champ} className="champ" data-focus-initial={autoFocus ? '' : undefined} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={LOCAL ? "Écrivez ici…" : "Une remarque, des km, un plein…"} title="Exemples : « plein 42 L 76,50 € à 88 500 km », « 91 200 km », « bruit à l'avant en freinant »" aria-label="Noter un plein, un kilométrage ou une remarque" enterKeyHint="send" autoFocus={autoFocus} />
      {Reco && <button type="button" className={`bouton ${ecoute ? 'primaire' : ''}`} onClick={dicter} title="Dicter (utilise la reconnaissance vocale du navigateur)"><Mic size={15} /></button>}
      <button type="submit" className="bouton" aria-disabled={enCours || undefined}><Send size={15} /> Noter</button>
      {repris && texte && <button type="button" className="lien petit brouillon-repris" onClick={() => { setTexte(''); champ.current?.focus(); }}>Brouillon repris : l’effacer</button>}
    </form>
  );
}
interface SpeechReco { lang: string; start(): void; onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void; onend: () => void }

function SuiviImports({ suivis, enCours, arreter, fermer, aller, ajouter, nomDe }: { suivis: SuiviImport[]; enCours: boolean; arreter: () => void; fermer: () => void; aller: (p: string) => void; ajouter: () => void; nomDe: (id: string | null) => string | null }) {
  const { ouvrirDocument, rafraichir, notifier } = useApp();
  const traites = suivis.filter((s) => s.etape === 'fini' || s.etape === 'erreur').length;
  const aImporter = suivis.filter((s) => s.etape !== 'ignore').length;
  const fini = !enCours;
  const res = suivis.flatMap((s) => (s.resultat ? [s.resultat] : []));
  const appliques = res.filter((r) => !r.doublon && r.etat === 'applique').length;
  const enAttente = res.filter((r) => !r.doublon && r.etat !== 'applique').length;
  const doublons = res.filter((r) => r.doublon).length;
  const erreurs = suivis.filter((s) => s.etape === 'erreur').length;
  const ignores = suivis.filter((s) => s.etape === 'ignore').length;
  const nonTraites = suivis.filter((s) => s.etape === 'attente').length;
  const infos = res.filter((r) => !r.doublon).reduce((t, r) => t + r.nbAppliques + r.nbProposes, 0);
  const grand = suivis.length > 6;
  const boite = useRef<HTMLDivElement>(null);
  useDialogue(boite, true, fini ? fermer : undefined);

  // « Retirer » : le document est abandonné pour de bon (lecture ratée, mauvais fichier), sans rien laisser derrière lui.
  const [retires, setRetires] = useState<Set<string>>(new Set());
  // Double toucher : le second appui ne relance pas un retrait déjà en cours (sinon « Retrait impossible »).
  const enRetrait = useRef(new Set<string>());
  // Documents non reconnus dont l'utilisateur a donné le type (ou choisi de le laisser tel quel).
  const [reclasses, setReclasses] = useState<Record<string, ResultatImport | 'laisse'>>({});
  const retirer = async (documentIds: string[]) => {
    const faits: string[] = [];
    try {
      for (const id of documentIds) {
        if (retires.has(id) || enRetrait.current.has(id)) continue;
        enRetrait.current.add(id);
        await api.abandonnerImport(id);
        faits.push(id);
      }
    } catch (e) {
      notifier({ type: 'danger', titre: 'Retrait impossible', texte: (e as Error).message });
    }
    if (!faits.length) return;
    const tous = new Set([...retires, ...faits]);
    setRetires(tous);
    notifier({ type: 'info', titre: faits.length > 1 ? `${faits.length} documents retirés` : 'Document retiré', texte: 'Rien n’a été gardé : vous pouvez reprendre la photo.' });
    rafraichir();
    if (documentsImportes.every((id) => tous.has(id))) fermer();
  };
  const documentsImportes = res.filter((r) => !r.doublon).map((r) => r.documentId);
  // Un document de cet import annulé ailleurs (panneau « Voir ce qui a été lu », cockpit) : la fenêtre le compte comme retiré.
  useEffect(() => {
    const surAnnule = (e: Event) => {
      const doc = res.find((r) => r.lotId === (e as CustomEvent<string>).detail)?.documentId;
      if (!doc) return;
      setRetires((avant) => {
        const tous = new Set(avant).add(doc);
        if (documentsImportes.every((id) => tous.has(id))) setTimeout(fermer, 0);
        return tous;
      });
    };
    window.addEventListener('cockpit:lot-annule', surAnnule);
    return () => window.removeEventListener('cockpit:lot-annule', surAnnule);
  });
  const annule = documentsImportes.length > 0 && documentsImportes.every((id) => retires.has(id));
  const toutAnnuler = () => retirer(documentsImportes);

  // Un véhicule nouveau est apparu (premier document, ou plaque inconnue) : on le propose tout de suite, prérempli.
  const [detail, setDetail] = useState(false);
  const nouveau = fini && !annule ? res.find((r): r is ResultatImport & { vehicule: ResumeVehicule } => !r.doublon && !retires.has(r.documentId) && !!r.vehicule?.nouveau && !r.vehicule.confirme) : undefined;
  if (nouveau && !detail) {
    return (
      // Voile plein : rien de la voiture proposée (sélecteur « à confirmer », accueil) n'apparaît derrière avant « Oui, enregistrer ».
      <div className="voile modale-centre voile-plein">
        <div ref={boite} className="modale" role="dialog" aria-modal="true" aria-labelledby="titre-import" tabIndex={-1}>
          <SuitePremierDocument resultat={nouveau} ajouter={ajouter} accueil={() => aller('cockpit')} fermer={fermer} retirer={() => retirer([nouveau.documentId])} />
          {suivis.length > 1 && <div className="suite-doc"><button className="lien petit" onClick={() => setDetail(true)}>Détail des {aImporter} documents importés</button></div>}
        </div>
      </div>
    );
  }

  // Lecture terminée : un seul écran, un seul geste. Le détail de chaque document est derrière sa ligne.
  if (fini) {
    return (
      <div className="voile modale-centre">
        <div ref={boite} className="modale" role="dialog" aria-modal="true" aria-labelledby="titre-import" tabIndex={-1}>
          <BilanImport suivis={suivis} retires={retires} reclasses={reclasses} reclasser={(id, r) => setReclasses((x) => ({ ...x, [id]: r ?? 'laisse' }))} retirer={retirer} fermer={fermer} aller={aller} nomVehicule={nomDe} />
        </div>
      </div>
    );
  }

  return (
    <div className="voile modale-centre">
      <div ref={boite} className="modale" role="dialog" aria-modal="true" aria-labelledby="titre-import" tabIndex={-1}>
        <div className="ligne-espacee">
          <h2 id="titre-import">Import de {aImporter} document{aImporter > 1 ? 's' : ''}</h2>
          {fini ? <button className="bouton primaire" onClick={fermer}>Terminé</button> : <button className="bouton" onClick={arreter} title="Le document en cours se termine, les suivants ne sont pas importés">Arrêter</button>}
        </div>
        {(grand || fini) && aImporter > 0 && (
          <div className="progression-import" role="progressbar" aria-valuemin={0} aria-valuemax={aImporter} aria-valuenow={traites} aria-label="Documents traités">
            <div className="jauge"><div className="jauge-remplie" style={{ width: `${(traites / aImporter) * 100}%` }} /></div>
            <span className="petit second">{traites} sur {aImporter} traité{traites > 1 ? 's' : ''}{fini ? '' : ` · lecture sur ${APPAREIL}, un document après l’autre`}</span>
          </div>
        )}
        {fini && suivis.length > 1 && (
          <div className="recap-import">
            <div><strong>{appliques}</strong><span>appliqué{appliques > 1 ? 's' : ''}</span></div>
            <div><strong>{enAttente}</strong><span>à valider</span></div>
            <div><strong>{doublons}</strong><span>déjà connu{doublons > 1 ? 's' : ''}</span></div>
            <div><strong>{erreurs + nonTraites}</strong><span>non importé{erreurs + nonTraites > 1 ? 's' : ''}</span></div>
            <p className="petit second" style={{ gridColumn: '1 / -1', margin: 0 }}>
              {infos} information{infos > 1 ? 's' : ''} extraite{infos > 1 ? 's' : ''}{ignores ? ` · ${ignores} fichier${ignores > 1 ? 's' : ''} ignoré${ignores > 1 ? 's' : ''} (format non lu)` : ''}{nonTraites ? ` · ${nonTraites} non traité${nonTraites > 1 ? 's' : ''} après l’arrêt` : ''}.
            </p>
            <div className="actions-recap">
              {enAttente > 0 && <button className="bouton petit primaire" onClick={() => { fermer(); aller('validation'); }}>Valider les {enAttente} document{enAttente > 1 ? 's' : ''} en attente</button>}
              {documentsImportes.length > 1 && !annule && <button className="bouton petit" onClick={() => void toutAnnuler()}>Retirer tout cet import</button>}
              {annule && <span className="badge">Import retiré</span>}
            </div>
          </div>
        )}
        <ul className={`liste ${grand ? 'liste-import-longue' : ''}`} style={{ marginTop: 14 }}>
          {suivis.map((s) => (
            <li key={s.id}>
              <div className="ligne-espacee">
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }} title={s.nom}>{s.nom}</strong>
                {s.etape === 'attente' && <span className="badge">{fini ? 'Non traité' : 'En file'}</span>}
                {s.etape === 'ignore' && <span className="badge">Non lu</span>}
                {s.etape === 'envoi' && <span className="badge"><Loader2 size={12} className="tourne" /> Lecture…</span>}
                {s.etape === 'ocr' && <span className="badge accent"><Loader2 size={12} className="tourne" /> Lecture optique locale…</span>}
                {s.etape === 'erreur' && <span className="badge danger">Non importé</span>}
                {s.etape === 'fini' && s.resultat && (
                  <span className={`badge ${s.resultat.doublon ? '' : s.resultat.etat === 'applique' ? 'ok' : 'attention'}`}>
                    {s.resultat.doublon ? 'Déjà connu' : s.resultat.etat === 'applique' ? 'Appliqué' : 'En attente'}
                  </span>
                )}
              </div>
              {s.etape === 'ignore' && <div className="petit second">Ce fichier n’a pas été ajouté : seuls les photos, PDF, CSV et TXT sont lus.</div>}
              {s.erreur && <div className="petit" style={{ color: 'var(--danger)' }}>{s.erreur}</div>}
              {s.resultat && (() => {
                const choix = reclasses[s.resultat.documentId];
                const r = choix && choix !== 'laisse' ? choix : s.resultat;
                return (
                <div className="petit second">
                  {libelleType(r.type)} · {r.explication}
                  {!s.resultat.doublon && <> · {s.resultat.nbAppliques} appliquée{s.resultat.nbAppliques > 1 ? 's' : ''}, {s.resultat.nbProposes} à vérifier</>}
                  <div className="ligne" style={{ marginTop: 6 }}>
                    <button className="bouton petit" onClick={() => ouvrirDocument(s.resultat!.documentId)}>Voir les preuves</button>
                    {!s.resultat.doublon && (retires.has(s.resultat.documentId) ? <span className="badge">Retiré</span> : <button className="bouton discret petit" onClick={() => void retirer([s.resultat!.documentId])} title="Lecture ratée ou mauvais fichier : le document est retiré sans rien laisser">Retirer</button>)}
                  </div>
                  {!s.resultat.doublon && r.type === 'inconnu' && !choix && !retires.has(s.resultat.documentId) && (
                    <ChoixTypeDocument documentId={s.resultat.documentId} choisi={(nouveau) => setReclasses((x) => ({ ...x, [s.resultat!.documentId]: nouveau ?? 'laisse' }))} />
                  )}
                </div>
                );
              })()}
            </li>
          ))}
        </ul>
        {LOCAL && suivis.some((x) => x.etape === 'ocr') && <AttenteMoteurLecture />}
      </div>
    </div>
  );
}

interface EvenementInstallation extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** Proposé seulement quand le navigateur sait installer l'application (Chrome, Edge…) et qu'elle ne l'est pas déjà. */
function BoutonInstaller() {
  const [evt, setEvt] = useState<EvenementInstallation | null>(null);
  useEffect(() => {
    const surInvite = (e: Event) => { e.preventDefault(); setEvt(e as EvenementInstallation); };
    const surInstalle = () => setEvt(null);
    window.addEventListener('beforeinstallprompt', surInvite);
    window.addEventListener('appinstalled', surInstalle);
    return () => { window.removeEventListener('beforeinstallprompt', surInvite); window.removeEventListener('appinstalled', surInstalle); };
  }, []);
  if (!evt) return null;
  return (
    <button className="nav-lien" onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null); }} title="Ouvrir Cockpit automobile dans sa propre fenêtre, depuis le bureau ou le menu Démarrer">
      <MonitorDown size={17} /> Installer l'application
    </button>
  );
}

type Theme = 'auto' | 'light' | 'dark';
const lireTheme = (): Theme => {
  try {
    const t = localStorage.getItem('cockpit-theme');
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
};
const appliquerTheme = (t: Theme) => {
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
};
appliquerTheme(lireTheme());

/** Choix du thème, mémorisé dans ce navigateur seulement. */
function BasculeTheme() {
  const [theme, setTheme] = useState<Theme>(lireTheme);
  const choisir = (t: Theme) => {
    setTheme(t);
    appliquerTheme(t);
    try { localStorage.setItem('cockpit-theme', t); } catch { /* stockage indisponible : le choix vaut pour la session */ }
  };
  const options: [Theme, typeof Sun, string, string][] = [['light', Sun, 'Clair', 'Clair'], ['auto', Monitor, 'Auto, comme le système', 'Auto'], ['dark', Moon, 'Sombre', 'Sombre']];
  return (
    <div className="bascule-theme" role="radiogroup" aria-label="Thème">
      {options.map(([t, Icone, libelle, courtLibelle]) => (
        <button key={t} role="radio" aria-checked={theme === t} title={libelle} aria-label={libelle} className={theme === t ? 'actif' : ''} onClick={() => choisir(t)}><Icone size={14} aria-hidden="true" /><span className="bascule-libelle">{courtLibelle}</span></button>
      ))}
    </div>
  );
}

/** Taille du texte : comme le téléphone, ou plus grande. Écrite en toutes lettres, comme le thème. */
function BasculeTexte() {
  const [taille, setTaille] = useState<TailleTexte>(lireTailleTexte);
  const options: [TailleTexte, string, string][] = [['normal', 'Texte normal, comme le téléphone', 'Normal'], ['grand', 'Texte grand', 'Grand'], ['tres-grand', 'Texte très grand', 'Très grand']];
  return (
    <div className="bascule-theme bascule-texte" role="radiogroup" aria-label="Taille du texte">
      {options.map(([t, libelle, court], i) => (
        <button key={t} role="radio" aria-checked={taille === t} title={libelle} aria-label={libelle} className={taille === t ? 'actif' : ''} onClick={() => { setTaille(t); choisirTailleTexte(t); }}>
          <span aria-hidden="true" className={`bascule-texte-a a${i}`}>A</span><span className="bascule-libelle">{court}</span>
        </button>
      ))}
    </div>
  );
}

function Accueil({ photographier, importer, importerDossier, appareilPhoto }: { photographier: () => void; importer: () => void; importerDossier: () => void; appareilPhoto: boolean }) {
  const { rafraichir, notifier } = useApp();
  const [demo, setDemo] = useState(false);
  const essayer = async () => {
    setDemo(true);
    try {
      await api.demo();
      notifier({ type: 'ok', titre: 'Bienvenue dans la démo', texte: 'Trois voitures fictives pour tout essayer. Rien n’est envoyé.' });
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Démo non chargée', texte: (e as Error).message });
    } finally { setDemo(false); }
  };
  return (
    <main className="accueil">
      <div className="accueil-illustration" aria-hidden="true">
        <div className="accueil-carte">
          <span className="accueil-carte-ligne l1" /><span className="accueil-carte-ligne l2" /><span className="accueil-carte-ligne l3" />
          <span className="accueil-faisceau" />
        </div>
        <span className="accueil-voiture"><Car size={34} /></span>
      </div>
      <h1>Votre voiture,<br />sans la paperasse</h1>
      <p className="accueil-accroche">L’appli vous prévient à temps : vidange, contrôle technique, plaquettes, pneus.</p>
      {/* L'indépendance est l'argument principal : dite en tête, en une phrase, à la place de la ligne du bas. */}
      <p className="accueil-confiance"><Lock size={15} aria-hidden="true" /> Sans compte, sans publicité, rien à vendre. Tout reste sur {APPAREIL}.</p>
      <div className="accueil-tuiles">
        {appareilPhoto ? (
          <button className="accueil-tuile" onClick={photographier}>
            <span className="accueil-tuile-icone"><Camera size={28} /></span>
            <strong>Photographier un document</strong>
            <span className="petit">avec l’appareil photo</span>
          </button>
        ) : (
          <button className="accueil-tuile" onClick={importerDossier}>
            <span className="accueil-tuile-icone"><FolderOpen size={28} /></span>
            <strong>Choisir un dossier</strong>
            <span className="petit">tous ses documents d’un coup</span>
          </button>
        )}
        <button className="accueil-tuile" onClick={importer}>
          <span className="accueil-tuile-icone"><Upload size={28} /></span>
          <strong>Charger un document</strong>
          <span className="petit">depuis la galerie ou les fichiers</span>
        </button>
      </div>
      {/* Les déçus de Drivvo, Fuelio ou Simply Auto arrivent avec leur fichier (veille du 30/11) : « Charger un document » le reconnaît aussi. */}
      <p className="accueil-indice">Carte grise, facture, contrôle technique, ou l’export de Drivvo, Fuelio et Simply Auto : l’appli reconnaît le document toute seule.</p>
      <div className="accueil-liens">
        <button className="lien" onClick={() => window.dispatchEvent(new Event('cockpit:decrire-voiture'))}>
          <PenLine size={15} /> Pas de papier sous la main ? Décrire ma voiture
        </button>
        <button className="lien" onClick={() => void essayer()} disabled={demo}>
          {demo ? <Loader2 size={15} className="tourne" /> : <Car size={15} />} Essayer avec une voiture de démo
        </button>
        <BoutonRestaurer libelle={LOCAL ? 'Nouveau téléphone ? Restaurer ma sauvegarde' : 'Restaurer une sauvegarde'} />
      </div>
    </main>
  );
}

/**
 * Première photo sur un réseau lent : le moteur de lecture (24 Mo) n'est pas encore sur le téléphone. On le dit,
 * pour que l'attente ne ressemble pas à une panne ; sans réseau, on dit quoi faire.
 */
function AttenteMoteurLecture() {
  const [etat, setEtat] = useState<'pret' | 'telecharge' | 'sans-reseau'>('pret');
  useEffect(() => {
    let vivant = true;
    const verifier = async () => {
      const pret = await moteurLecturePret();
      if (vivant) setEtat(pret ? 'pret' : navigator.onLine ? 'telecharge' : 'sans-reseau');
    };
    // Laisse le temps d'une lecture ordinaire : le message ne paraît que si l'attente se prolonge.
    const t = setTimeout(() => void verifier(), 3000);
    const i = setInterval(() => void verifier(), 5000);
    return () => { vivant = false; clearTimeout(t); clearInterval(i); };
  }, []);
  if (etat === 'pret') return null;
  return (
    <p className="petit second attente-moteur" role="status">
      {etat === 'telecharge'
        ? 'Première lecture : l’outil de lecture se télécharge sur ce téléphone (24 Mo, une seule fois). Ensuite, tout se lit sans réseau.'
        : 'Pas de réseau, et l’outil de lecture n’est pas encore sur ce téléphone. Reconnectez-vous une fois, puis reprenez la photo.'}
    </p>
  );
}

/** Vrai si l'application n'a encore rien enregistré sur ce téléphone (repères posés à la première écriture). */
function jamaisServi(): boolean {
  if (!LOCAL) return false;
  try {
    return ['cockpit.donnees', 'cockpit.debut', 'vehicule', 'derniere-sauvegarde'].every((c) => localStorage.getItem(c) === null) && !/[?&]recu=/.test(location.search);
  } catch { return false; }
}

export function App() {
  const { version, rafraichir, notifier, oublierAnnuler } = useApp();
  const { actif, profil } = useModules();
  // Toute première ouverture sur ce téléphone : rien n'y a jamais été enregistré, l'accueil s'affiche sans attendre
  // le moteur de données (encore en téléchargement sur un réseau lent). Sinon, on attend de savoir quelles voitures montrer.
  const [vehicules, setVehicules] = useState<Vehicule[] | null>(() => (jamaisServi() ? [] : null));
  const [vehiculeId, setVehiculeId] = useState<string | undefined>(() => {
    try { return localStorage.getItem('vehicule') ?? undefined; } catch { return undefined; }
  });
  // Changer de voiture retire les « Annuler » restés à l'écran : ils déferaient la saisie de la voiture d'avant.
  const voiturePrecedente = useRef(vehiculeId);
  useEffect(() => {
    if (voiturePrecedente.current && vehiculeId !== voiturePrecedente.current) oublierAnnuler();
    voiturePrecedente.current = vehiculeId;
  }, [vehiculeId, oublierAnnuler]);
  const [page, setPage] = useState(lireHash()[0] ?? 'cockpit');
  const [attente, setAttente] = useState(0);
  const [suivis, setSuivis] = useState<SuiviImport[] | null>(null);
  const [glisse, setGlisse] = useState(false);
  // Voiture décrite à la main, sans document (accueil vide, garage).
  const [nouvelleVoiture, setNouvelleVoiture] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  const entreeDossier = useRef<HTMLInputElement>(null);
  const entreePhoto = useRef<HTMLInputElement>(null);
  // Appareil photo : le scanner du système dans l'application installée, sinon le champ fichier (renseigné plus bas).
  const photographierRef = useRef<() => void>(() => entreePhoto.current?.click());
  // Téléphone : galerie (photos seules) et documents (sans type image) séparés, sinon Android propose aussi l'appareil photo.
  const entreeGalerie = useRef<HTMLInputElement>(null);
  const entreeDocuments = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const ouvrir = (e: Event) => ((e as CustomEvent<string>).detail === 'galerie' ? entreeGalerie : entreeDocuments).current?.click();
    // Une carte peut demander l'appareil photo (« photographier le procès-verbal ») sans connaître les champs fichier.
    const photo = () => photographierRef.current();
    const decrire = () => setNouvelleVoiture(true);
    const choisirVehicule = (e: Event) => setVehiculeId((e as CustomEvent<string>).detail);
    window.addEventListener('cockpit:choisir-vehicule', choisirVehicule);
    window.addEventListener('cockpit:choisir', ouvrir);
    window.addEventListener('cockpit:photographier', photo);
    window.addEventListener('cockpit:decrire-voiture', decrire);
    return () => { window.removeEventListener('cockpit:choisir', ouvrir); window.removeEventListener('cockpit:photographier', photo); window.removeEventListener('cockpit:decrire-voiture', decrire); window.removeEventListener('cockpit:choisir-vehicule', choisirVehicule); };
  }, []);
  // Bouton appareil photo : version téléphone, ou écran tactile.
  const appareilPhoto = LOCAL || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const tactile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // Notifications locales des échéances proches, seulement si l'utilisateur les a activées.
  useEffect(() => surveillerEcheances(), []);
  useEffect(() => { if (version) void verifierEcheances().catch(() => undefined); }, [version]);
  const arretDemande = useRef(false);
  const [importEnCours, setImportEnCours] = useState(false);
  // Sélection d'un dossier entier : attribut non standard, posé hors de React.
  useEffect(() => { entreeDossier.current?.setAttribute('webkitdirectory', ''); }, []);
  const [recherche, setRecherche] = useState(false);
  useNotificationsRappels();
  useRaccourciRecherche(useCallback(() => setRecherche(true), []));

  useEffect(() => {
    const surHash = () => setPage(lireHash()[0] ?? 'cockpit');
    window.addEventListener('hashchange', surHash);
    return () => window.removeEventListener('hashchange', surHash);
  }, []);
  // Démo : déduite des données par le moteur (jamais d'un drapeau gardé à part). Secours : base illisible sur le téléphone.
  const [demo, setDemo] = useState<EtatDemo | null>(null);
  const [secours, setSecours] = useState<{ raison: string | null } | null>(null);
  useEffect(() => {
    api.vehicules().then((r) => {
      setVehicules(r.vehicules);
      setDemo(r.demo ?? null);
      if (r.vehicules.length && !r.vehicules.some((v) => v.id === vehiculeId)) setVehiculeId((r.vehicules.find((v) => v.usage !== 'vendue') ?? r.vehicules[0]!).id);
    }).catch((e) => {
      if (e instanceof ErreurApi && e.code === 'corrompu') {
        void api.sante().then((s) => setSecours({ raison: s.raison ?? null })).catch(() => setSecours({ raison: null }));
        return;
      }
      setVehicules([]);
    });
    api.attente().then((a) => setAttente(a.total)).catch(() => {});
  }, [version]);
  useEffect(() => {
    if (vehiculeId) try { localStorage.setItem('vehicule', vehiculeId); } catch { /* stockage indisponible */ }
  }, [vehiculeId]);

  // Depuis un calque (menu, recherche, feuille), la page remplace l'entrée du calque dans l'historique :
  // Retour ramène alors à la page d'avant, pas à un menu déjà fermé.
  const aller = useCallback((p: string) => {
    if (calquesDansHistorique() > 0) window.location.replace(`#/${p}`);
    else window.location.hash = `/${p}`;
  }, []);
  // Téléphone : la navigation complète s'ouvre en panneau depuis la barre du bas, et se referme au changement de page.
  const [menuOuvert, setMenuOuvert] = useState(false);
  const [feuilleAjout, setFeuilleAjout] = useState(false);
  const [feuilleCharger, setFeuilleCharger] = useState(false);
  const [feuilleNoter, setFeuilleNoter] = useState(false);
  // Téléphone : la barre de saisie est dans la feuille « Noter » ; un exemple touché ailleurs (Découvrir) l'ouvre déjà remplie.
  const [texteNoter, setTexteNoter] = useState('');
  const noterOuvert = useRef(false);
  noterOuvert.current = feuilleNoter;
  useEffect(() => {
    if (!tactile) return;
    const ouvrir = (e: Event) => { if (!noterOuvert.current) { setTexteNoter((e as CustomEvent<string>).detail); setFeuilleNoter(true); } };
    window.addEventListener('cockpit:saisie', ouvrir);
    return () => window.removeEventListener('cockpit:saisie', ouvrir);
  }, [tactile]);
  const [quitterDemo, setQuitterDemo] = useState(false);
  useEffect(() => setMenuOuvert(false), [page]);
  // Une feuille ouverte ne survit pas à un changement de page (sinon elle masque la nouvelle page).
  useEffect(() => { setFeuilleAjout(false); setFeuilleCharger(false); setFeuilleNoter(false); }, [page]);
  const navigation = useRef<HTMLElement>(null);
  useDialogue(navigation, menuOuvert, () => setMenuOuvert(false));
  useAccessibiliteApp(menuOuvert, setMenuOuvert);

  // Photo prise à l'instant et mesurée floue : la question est posée avant la lecture.
  const [photoFloue, setPhotoFloue] = useState<{ repondre: (lire: boolean) => void; floue: boolean; conseils: ReturnType<typeof conseilsDeLaPhoto> } | null>(null);
  const lancerImport = useCallback(async (recus: File[], depuisAppareil = false) => {
    // Un fichier de sauvegarde choisi ou partagé comme un document : c'est une restauration qui est voulue.
    // Elle ne se mélange à rien : les autres fichiers du même envoi attendent (on le dit), pour ne pas écrire pendant qu'elle s'installe.
    const sauvegarde = LOCAL ? recus.find((f) => !formatDe(f) && estFichierSauvegarde(f)) : undefined;
    if (sauvegarde) {
      demanderRestauration(sauvegarde);
      if (recus.length > 1) notifier({ type: 'attention', titre: 'Sauvegarde reçue', texte: 'Les autres fichiers envoyés avec elle n’ont pas été lus : ajoutez-les ensuite.' });
      return;
    }
    // L'export CSV d'une autre appli (Drivvo, Fuelio, Simply Auto), chargé comme un document : la reprise de l'historique le montre avant d'enregistrer.
    const seul = recus.length === 1 ? recus[0]! : null;
    if (seul && /\.csv$/i.test(seul.name)) {
      try {
        await api.apercuReprise(await seul.text(), vehiculeId || undefined);
        window.dispatchEvent(new CustomEvent('cockpit:reprendre-historique', { detail: seul }));
        return;
      } catch { /* pas un export d'une autre appli : lu comme un document */ }
    }
    const tous = recus;
    if (!tous.length) return;
    // La carte grise d'abord quand son nom la trahit : le véhicule est proposé avant que les factures n'arrivent.
    const carteGrise = (f: File) => (/carte|grise|certificat|immatriculation|\bcg\b/i.test(f.name) ? 0 : 1);
    // Le format se lit au nom ou, à défaut, au type du fichier (noms sans extension sur Android, HEIC sur iPhone).
    const lisibles = tous.filter((f) => formatDe(f)).sort((a, b) => carteGrise(a) - carteGrise(b));
    const etats = new Map<number, SuiviImport>();
    lisibles.forEach((f, id) => etats.set(id, { id, nom: nomFichier(f), etape: 'attente' }));
    tous.filter((f) => !formatDe(f)).forEach((f, i) => etats.set(lisibles.length + i, { id: lisibles.length + i, nom: nomFichier(f), etape: 'ignore' }));
    arretDemande.current = false;
    setImportEnCours(true);
    setSuivis([...etats.values()]);
    const resultats = await importerFichiers(lisibles, vehiculeId, (s) => {
      etats.set(s.id, s);
      setSuivis([...etats.values()]);
    }, () => arretDemande.current, depuisAppareil ? (prete) => {
      // Photo floue, prise de trop loin ou trop sombre : on le dit avant de lire, sans jamais bloquer.
      const floue = qualiteDeLaPhoto(prete) === 'floue';
      const conseils = conseilsDeLaPhoto(prete);
      return floue || conseils.length ? new Promise<boolean>((repondre) => setPhotoFloue({ repondre, floue, conseils })) : Promise.resolve(true);
    } : undefined);
    setImportEnCours(false);
    // Photo floue reprise : rien n'a été lu, l'écran de suivi n'a rien à montrer.
    if (depuisAppareil && lisibles.length && !resultats.length && [...etats.values()].every((e) => e.etape === 'ignore')) setSuivis(null);
    const nouveau = resultats.find((r) => r.vehiculeId && r.vehiculeId !== vehiculeId && !r.doublon);
    if (nouveau?.vehiculeId) setVehiculeId(nouveau.vehiculeId);
    rafraichir();
  }, [vehiculeId, rafraichir, notifier]);

  // « Partager vers Cockpit » depuis une autre application : les documents reçus sont lus dès l'ouverture, et au retour sur l'application.
  const dernierImport = useRef(lancerImport);
  dernierImport.current = lancerImport;
  const importActif = useRef(false);
  importActif.current = importEnCours;
  useEffect(() => {
    if (vehicules === null) return;
    let occupe = false;
    const reprendre = async () => {
      // Jamais pendant un import lancé à la main : les deux suivis s'écraseraient. Le partage attend le retour suivant.
      if (occupe || importActif.current || document.visibilityState !== 'visible') return;
      occupe = true;
      try {
        const adresse = new URLSearchParams(location.search);
        const annonce = adresse.has('recu');
        const ecartes = Number(adresse.get('ecartes') ?? 0);
        if (annonce) history.replaceState(null, '', `/${location.hash}`);
        const { fichiers, oublier } = await fichiersPartages();
        // Un partage annoncé dont rien n'est arrivé (fichier trop lourd, place manquante) se dit, au lieu d'ouvrir l'appli comme si de rien n'était.
        if (annonce && !fichiers.length) notifier({ type: 'attention', titre: 'Document partagé non reçu', texte: 'Il n’a pas pu être transmis à l’application. Ajoutez-le avec le bouton « Ajouter ».' });
        else if (ecartes > 0) notifier({ type: 'attention', titre: `${ecartes} document${ecartes > 1 ? 's' : ''} non reçu${ecartes > 1 ? 's' : ''}`, texte: 'Un partage contient 20 documents au plus, et chacun doit tenir sur l’appareil. Ajoutez les autres ensuite.' });
        if (fichiers.length) await dernierImport.current(fichiers);
        // Retirés de la file seulement une fois lus : un rechargement en cours de route les retrouve.
        await oublier();
      } finally { occupe = false; }
    };
    void reprendre();
    document.addEventListener('visibilitychange', reprendre);
    // Application Android : un partage peut arriver sans que la page change de visibilité.
    ecouterPartagesNatifs(() => void reprendre());
    return () => document.removeEventListener('visibilitychange', reprendre);
  }, [vehicules === null, notifier]);

  useEffect(() => {
    let compteur = 0;
    const entrer = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { compteur++; setGlisse(true); e.preventDefault(); } };
    const sortir = () => { compteur = Math.max(0, compteur - 1); if (!compteur) setGlisse(false); };
    const survol = (e: DragEvent) => e.preventDefault();
    const deposer = (e: DragEvent) => { e.preventDefault(); compteur = 0; setGlisse(false); if (e.dataTransfer) void fichiersDepuisDepot(e.dataTransfer).then(lancerImport); };
    window.addEventListener('dragenter', entrer);
    window.addEventListener('dragleave', sortir);
    window.addEventListener('dragover', survol);
    window.addEventListener('drop', deposer);
    return () => { window.removeEventListener('dragenter', entrer); window.removeEventListener('dragleave', sortir); window.removeEventListener('dragover', survol); window.removeEventListener('drop', deposer); };
  }, [lancerImport]);

  // Écran tactile : « choisir » passe par la feuille d'ajout (galerie ou fichiers), jamais par un sélecteur qui mêle l'appareil photo.
  const choisirFichiers = () => (tactile ? setFeuilleAjout(true) : entree.current?.click());
  // Application installée : scanner de documents du système (bords trouvés, page redressée). S'il ne peut pas servir
  // sur ce téléphone, ou s'il échoue, l'appareil photo ordinaire prend le relais, sans message.
  const photographier = () => {
    if (!scannerDisponible()) { entreePhoto.current?.click(); return; }
    void scannerDocument().then((pages) => {
      if (pages === null) entreePhoto.current?.click();
      else if (pages.length) void dernierImport.current(pages, true);
    }).catch(() => entreePhoto.current?.click());
  };
  photographierRef.current = photographier;
  const choisirDossier = () => entreeDossier.current?.click();
  const vehicule = vehicules?.find((v) => v.id === vehiculeId);
  const uneVoitureAccueil = page === 'cockpit' && vehicules?.length === 1;
  const titrePage = page === 'personnaliser' && profil === 'simple' ? 'Plus de fonctions' : page === 'cockpit' && vehicule ? `Cockpit · ${nomVehicule(vehicule)}` : TITRES[page] ?? 'Cockpit';
  // Changement de page annoncé : titre de l'onglet à jour, et le focus passe au titre (la navigation par hash ne le déplace pas).
  const premierePage = useRef(true);
  useEffect(() => {
    document.title = `${titrePage} · Cockpit automobile`;
  }, [titrePage]);
  useEffect(() => {
    if (premierePage.current) { premierePage.current = false; return; }
    document.getElementById('titre-page')?.focus({ preventScroll: true });
  }, [page]);

  const contenu = () => {
    if (page === 'validation') return <PageValidation vehicules={vehicules ?? []} />;
    if (page === 'journal') return <PageJournal />;
    if (page === 'personnaliser') return <PagePersonnaliser />;
    if (page === 'reglages') return <PageReglages vehiculeId={vehiculeId || undefined} voitures={(vehicules ?? []).length} attente={actif('validation') ? attente : 0} aller={aller} plusDeFonctions={() => setMenuOuvert(true)} />;
    if (page === 'decouvrir') return <PageDecouvrir aller={aller} importer={choisirFichiers} rechercher={() => setRecherche(true)} />;
    if (page === 'comparer') return <PageComparer vehicules={vehicules ?? []} choisir={(id) => { setVehiculeId(id); aller('cockpit'); }} />;
    if (page === 'agenda') return <PageAgenda vehicules={vehicules ?? []} choisir={(id, p) => { setVehiculeId(id); aller(p); }} />;
    if (page === 'ateliers') return <PageAteliers importer={choisirFichiers} />;
    if (page === 'garage') return <PageGarage choisir={(id) => { setVehiculeId(id); aller('cockpit'); }} importer={choisirFichiers} photographier={photographier} />;
    if (!vehiculeId) return null;
    switch (page) {
      case 'historique': return <PageHistorique vehiculeId={vehiculeId} />;
      case 'entretien': return <PageEntretien vehiculeId={vehiculeId} />;
      case 'couts': return <PageCouts vehiculeId={vehiculeId} />;
      case 'energie': return <PageEnergie vehiculeId={vehiculeId} />;
      case 'achat': return <PageAchat vehiculeId={vehiculeId} choisir={setVehiculeId} importer={choisirFichiers} />;
      case 'demarches': return <PageDemarches vehiculeId={vehiculeId} />;
      case 'dossier': return <PageDossier vehiculeId={vehiculeId} importer={choisirFichiers} importerDossier={choisirDossier} />;
      default: return <AccueilVoiture vehiculeId={vehiculeId} aller={aller} vehicule={vehicule} plusieurs={(vehicules ?? []).filter((v) => v.usage === 'possede').length > 1} />;
    }
  };

  return (
    <>
      <input ref={entree} type="file" multiple className="visuellement-cache" tabIndex={-1} aria-hidden="true" accept={`.pdf,.jpg,.jpeg,.png,.webp,.txt,.csv,image/*${LOCAL ? ',.zip,.cockpit' : ''}`} onChange={(e) => { void lancerImport([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <input ref={entreeGalerie} type="file" multiple className="visuellement-cache" tabIndex={-1} aria-hidden="true" accept="image/jpeg,image/png,image/webp" onChange={(e) => { void lancerImport([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <input ref={entreeDocuments} type="file" multiple className="visuellement-cache" tabIndex={-1} aria-hidden="true" accept={`application/pdf,.pdf,text/plain,.txt,text/csv,.csv${LOCAL ? ',application/zip,.zip,.cockpit' : ''}`} onChange={(e) => { void lancerImport([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <input ref={entreePhoto} type="file" className="visuellement-cache" tabIndex={-1} aria-hidden="true" accept="image/*" capture="environment" onChange={(e) => { void lancerImport([...(e.target.files ?? [])], true); e.target.value = ''; }} />
      <input ref={entreeDossier} type="file" multiple className="visuellement-cache" tabIndex={-1} aria-hidden="true" onChange={(e) => { void lancerImport([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {secours ? <EcranSecours raison={secours.raison} /> : vehicules === null ? <div className="vide chargement" role="status">Chargement…</div> : !vehicules.length && page !== 'journal' && page !== 'validation' ? (
        <>
          <Accueil photographier={photographier} importer={() => (tactile ? setFeuilleCharger(true) : entree.current?.click())} importerDossier={choisirDossier} appareilPhoto={appareilPhoto} />
          {attente > 0 && <div style={{ textAlign: 'center' }}><button className="bouton" onClick={() => aller('validation')}><Inbox size={14} /> {attente} document{attente > 1 ? 's' : ''} en attente</button></div>}
        </>
      ) : (
        <div className="app">
          {/* Lien d'évitement : la navigation par hash ne doit pas changer de page, on déplace seulement le focus. */}
          <a className="lien-evitement" href="#contenu-principal" onClick={(e) => { e.preventDefault(); document.getElementById('contenu-principal')?.focus(); }}>Aller au contenu</a>
          <nav ref={navigation} className={`barre-laterale ${menuOuvert ? 'ouverte' : ''}`} aria-label="Navigation principale" id="navigation-principale">
            <button className="bouton discret petit fermer-menu" onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"><X size={18} /></button>
            <div className="marque"><img src="/icone.svg" alt="" /> Cockpit automobile</div>
            {GROUPES_MENU.map((g) => ({ ...g, cles: g.cles.filter((c) => actif(c) && (c !== 'validation' || profil !== 'simple' || attente > 0)) })).filter((g) => g.cles.length).map((g) => (
              <div key={g.titre} className="nav-groupe" role="group" aria-label={g.titre}>
                {g.titre && profil !== 'simple' && <div className="nav-titre">{g.titre}</div>}
                {g.cles.map((cle) => {
                  const e = cle === 'personnaliser' && profil === 'simple' ? { libelle: 'Plus de fonctions', icone: SlidersHorizontal } : ENTREES_MENU[cle]!;
                  return (
                    <button key={cle} className={`nav-lien ${page === cle ? 'actif' : ''}`} aria-current={page === cle ? 'page' : undefined} onClick={() => aller(cle)}>
                      <e.icone size={17} /> {e.libelle} {cle === 'validation' && attente > 0 && actif('compteur-validation') && <span className="pastille">{attente}</span>}
                    </button>
                  );
                })}
                {/* Un geste, pas une page : la feuille « Relever le compteur » s'ouvre sur la voiture affichée. */}
                {!g.titre && vehicules && vehicules.length > 0 && (
                  <button className="nav-lien" onClick={() => { setMenuOuvert(false); demanderReleveCompteur(); }}>
                    <Gauge size={17} /> Relever le compteur
                  </button>
                )}
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <BoutonInstaller />
            <BasculeTheme />
            <BasculeTexte />
            <div className="muet petit" style={{ padding: '8px 10px' }}>{LOCAL ? 'Données sur cet appareil, nulle part ailleurs' : 'Prototype local · données sur cet ordinateur'}</div>
          </nav>
          <main className="principal" id="contenu-principal" tabIndex={-1}>
            <header className={`entete${uneVoitureAccueil ? ' entete-une-voiture' : ''}`}>
              {/* Une seule voiture, sur l'accueil : le sélecteur répétait la carte de la voiture juste dessous ; il reste lu par un lecteur d'écran. */}
              <div className={uneVoitureAccueil ? 'ligne visuellement-cache' : 'ligne'} style={{ minWidth: 0 }}>
                <Car size={18} />
                <select className="champ" value={vehiculeId} onChange={(e) => setVehiculeId(e.target.value)} aria-label="Véhicule" tabIndex={uneVoitureAccueil ? -1 : undefined} style={{ fontWeight: 600, maxWidth: 260 }}>
                  {vehicules.map((v) => <option key={v.id} value={v.id}>{nomVehicule(v)}{v.plaque ? ` · ${v.plaque}` : ''}{v.confirme ? '' : ' (à confirmer)'}{v.usage === 'etude' ? ' · à l’étude' : ''}</option>)}
                </select>
              </div>
              <button className="bouton bouton-recherche" onClick={() => setRecherche(true)} aria-label="Rechercher (Ctrl+K)" title="Rechercher (Ctrl+K)"><Search size={15} /> <kbd>Ctrl K</kbd></button>
              <SaisieRapide vehiculeId={vehiculeId} className="cache-barre" />
              <button className="bouton primaire cache-mobile" onClick={choisirFichiers}><Plus size={15} /> Ajouter des documents</button>
              {appareilPhoto && <button className="bouton cache-mobile" onClick={photographier}><Camera size={15} /> Photographier</button>}
            </header>
            <div className="contenu">
              <div className={`ligne-espacee titre-page ${page === 'cockpit' ? 'titre-cache-barre' : ''}`} style={{ marginBottom: 18 }}>
                <div>
                  <h1 tabIndex={-1} id="titre-page">{titrePage}</h1>
                  {vehicule && page !== 'journal' && page !== 'validation' && page !== 'personnaliser' && page !== 'reglages' && page !== 'garage' && page !== 'decouvrir' && page !== 'comparer' && page !== 'ateliers' && page !== 'agenda' && (
                    <div className="muet cache-barre">{nomVehicule(vehicule)}{vehicule.plaque ? ` · ${vehicule.plaque}` : ''}{vehicule.vin ? ` · n° de série ${vehicule.vin}` : ''}{vehicule.premiereImmatriculation ? ` · 1re immatriculation ${new Date(vehicule.premiereImmatriculation).getFullYear()}` : ''}</div>
                  )}
                </div>
              </div>
              {demo?.presente && (
                <div className="bandeau-demo" role="status">
                  <span><strong>Démo</strong><span className="demo-precision"> · données fictives</span></span>
                  {/* Essai du 4/12 : sans rien à vous, un seul appui (tout est fictif, rien à perdre). Sinon, une feuille dit ce qui part et ce qui reste. */}
                  <button className="lien-demo" onClick={() => { if (!demo.seule) { setQuitterDemo(true); return; } void api.quitterDemo().then(() => { window.location.hash = ''; window.location.reload(); }).catch(() => setQuitterDemo(true)); }}><LogOut size={15} /> Quitter la démo</button>
                </div>
              )}
              {page === 'cockpit' && !demo?.seule && actif('decouvrir') && <BandeauDecouvrir aller={aller} />}
              <Suspense fallback={<div className="vide chargement" role="status">Chargement…</div>}>{contenu()}</Suspense>
            </div>
          </main>
          <nav className="barre-mobile" aria-label="Navigation rapide">
            {/* Parcours simplifié (planche validée par Ben le 17/11/2026) : trois gestes. Le reste est sous Réglages, « Plus de fonctions ». */}
            <button className={page === 'cockpit' ? 'actif' : ''} aria-current={page === 'cockpit' ? 'page' : undefined} onClick={() => aller('cockpit')}><House size={20} /><span>Accueil</span></button>
            <button className="ajouter" onClick={() => setFeuilleAjout(true)}><span className="rond"><Camera size={24} /></span><span>Scanner</span></button>
            <button className={page === 'reglages' ? 'actif' : ''} aria-current={page === 'reglages' ? 'page' : undefined} onClick={() => aller('reglages')}><Settings size={20} /><span>Réglages{attente > 0 && actif('compteur-validation') && actif('validation') ? ` (${attente})` : ''}</span></button>
          </nav>
        </div>
      )}
      {feuilleNoter && (
        <Feuille titre="Écrire une note" fermer={() => { setFeuilleNoter(false); setTexteNoter(""); }}>
          <p className="second feuille-aide">Une phrase suffit{vehicule ? `, pour ${nomVehicule(vehicule)}` : ''} : tout se range seul.</p>
          <SaisieRapide key={texteNoter} initial={texteNoter} vehiculeId={vehiculeId} autoFocus apres={() => { setFeuilleNoter(false); setTexteNoter(''); }} className="saisie-feuille" />
          <div className="exemples-saisie">
            {/* Une électrique n'a ni vidange ni plein : ses exemples parlent de ce qu'elle a. */}
            {(vehicule?.energie === 'EL' ? ['pneus avant changés hier', 'bruit à l’avant en freinant', '91 200 km', 'recharge 30 kWh 6,20 € maison'] : ['vidange faite hier', '91 200 km', 'plein 42 L 76,50 € à 88 500 km', vehicule?.energie === 'GO' ? 'AdBlue 10 L 15 €' : 'bruit à l’avant en freinant']).filter((x) => x !== texteNoter).map((x) => (
              <button key={x} className="puce-exemple" onClick={() => window.dispatchEvent(new CustomEvent('cockpit:saisie', { detail: x }))}>{x}</button>
            ))}
          </div>
        </Feuille>
      )}
      {photoFloue && (
        <Feuille titre={photoFloue.floue ? 'Photo floue' : 'Photo à reprendre ?'} fermer={() => { photoFloue.repondre(true); setPhotoFloue(null); }}>
          {photoFloue.floue && <p className="second feuille-aide">Reprenez-la en tenant le téléphone immobile, bien à plat au-dessus de la feuille, avec de la lumière. Une photo nette se lit toute seule.</p>}
          {photoFloue.conseils.map((c) => <p key={c} className="second feuille-aide">{TEXTE_CONSEIL[c]}</p>)}
          <div className="feuille-formulaire">
            <button className="bouton primaire feuille-bouton" autoFocus onClick={() => { photoFloue.repondre(false); setPhotoFloue(null); photographier(); }}><Camera size={18} /> Reprendre la photo</button>
            <button className="bouton feuille-bouton" onClick={() => { photoFloue.repondre(true); setPhotoFloue(null); }}>Lire quand même</button>
          </div>
        </Feuille>
      )}
      {feuilleCharger && <FeuilleAjout titre="Charger un document" sansPhoto photographier={photographier} choisir={() => entree.current?.click()} fermer={() => setFeuilleCharger(false)} />}
      {feuilleAjout && <FeuilleAjout titre="Scanner" noter={vehicules?.length ? () => setFeuilleNoter(true) : undefined} releve={vehicules?.length ? () => demanderReleveCompteur() : undefined} aide={vehicule ? `Rangé avec ${nomVehicule(vehicule)}, ou avec la voiture que le document nomme.` : undefined} photographier={photographier} choisir={() => entree.current?.click()} fermer={() => setFeuilleAjout(false)} />}
      <Restauration />
      <RepriseHistorique vehiculeId={vehiculeId ?? null} repris={(id) => { setVehiculeId(id); aller('cockpit'); }} />
      {nouvelleVoiture && <FeuilleNouvelleVoiture fermer={() => setNouvelleVoiture(false)} creee={(id) => { setNouvelleVoiture(false); setVehiculeId(id); aller('cockpit'); rafraichir(); demanderQuestionsEssentiel(); }} />}
      {quitterDemo && <FeuilleQuitterDemo demo={demo} fermer={() => setQuitterDemo(false)} />}
      {glisse && <div className="depot-global">Déposez pour ajouter au dossier{vehicule ? ` de ${nomVehicule(vehicule)}` : ''}</div>}
      {suivis && <SuiviImports suivis={suivis} enCours={importEnCours} arreter={() => { arretDemande.current = true; }} fermer={() => setSuivis(null)} aller={aller} ajouter={() => setFeuilleAjout(true)} nomDe={(id) => { const v = vehicules?.find((x) => x.id === id); return v ? nomVehicule(v) : null; }} />}
      {/* « Relever le compteur » : une seule feuille, ouverte depuis la tuile du cockpit, le menu ou le raccourci de l’icône. */}
      <HoteReleveCompteur vehiculeId={vehiculeId ?? null} voitures={vehicules} />
      {recherche && vehicules && vehicules.length > 0 && (
        <PaletteRecherche
          pages={[...PAGES.map((p) => ({ cle: p.cle, libelle: p.libelle })), { cle: 'validation', libelle: 'À valider' }, { cle: 'personnaliser', libelle: 'Personnaliser l’affichage' }, { cle: 'journal', libelle: 'Sauvegarde et journal' }, { cle: 'comparer', libelle: 'Comparer des véhicules' }, { cle: 'ateliers', libelle: 'Mes ateliers' }, { cle: 'agenda', libelle: 'Agenda du garage' }, { cle: 'decouvrir', libelle: 'Découvrir l’application' }].filter((p) => actif(p.cle)).map((p) => (profil === 'simple' && p.cle === 'personnaliser' ? { ...p, libelle: 'Plus de fonctions' } : profil === 'simple' && p.cle === 'journal' ? { ...p, libelle: 'Sauvegarde' } : p))}
          fermer={() => setRecherche(false)} allerPage={aller} choisirVehicule={setVehiculeId} />
      )}
      <PanneauDocument />
    </>
  );
}
