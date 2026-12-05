import { estNatif } from '../natif/pont';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarPlus, Camera, Check, ChevronRight, CircleDashed, ClipboardCheck, Disc3, Droplets, ExternalLink, Loader2, LifeBuoy, Phone, Search } from 'lucide-react';
import { api, LOCAL, type Essentiel, type LigneEssentiel } from '../api';
import { IOS } from '../protection';
import { EVENEMENT_FICHIER_PRODUIT } from '../telechargement';
import { useApp } from '../contexte';
import { dateLongue } from './dates';
import { Feuille } from './Feuilles';
import { ecouterQuestionsEssentiel } from '../essentielSuite';
import { concerneParAge, RappelAirbag } from './RappelAirbag';
import { cheminReglagesTelephone, useEtatNotifications } from './EtatNotifications';
import '../essentiel.css';

/**
 * L’essentiel de l’entretien, tout en haut du cockpit : quand faire la vidange, le contrôle technique,
 * les plaquettes et les pneus. Une ligne par sujet ; au toucher, une feuille pour dire « c’est fait »
 * en deux champs (date, kilométrage proposé).
 */

const ICONES: Record<LigneEssentiel['cle'], ReactNode> = {
  vidange: <Droplets size={20} />, ct: <ClipboardCheck size={20} />, plaquettes: <Disc3 size={20} />, pneus: <LifeBuoy size={20} />,
};
const ETATS: Record<LigneEssentiel['statut'], string> = { ok: 'Rien à prévoir', bientot: 'À prévoir', depasse: 'À faire', inconnu: 'À renseigner' };
const jourLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const kmFr = (n: number) => n.toLocaleString('fr-FR');

type Echeances = { libelle: string; date: string; joursRestants: number }[];
/** Ce que le fichier de calendrier contient vraiment pour les lignes de l’essentiel : seules les échéances datées y sont. */
function dansLeCalendrier(echeances: Echeances, essentiel?: Essentiel): { cle: 'vidange' | 'ct' | 'plaquettes' | 'pneus'; nom: string }[] {
  // Un entretien en retard reste au calendrier (dès le lendemain, « en retard ») : il ne disparaît pas avec sa date.
  // Plaquettes ou pneus « à faire contrôler » sans date : le fichier les met aussi (dès demain), le message doit les nommer.
  // « Je ne sais pas » aussi : le fichier porte un rappel « faire vérifier au garage » deux semaines après la réponse.
  const aControler = (cle: string) => (essentiel?.lignes ?? []).some((l) => l.cle === cle && (l.quand === 'À faire contrôler' || l.sansReponse));
  const a = (re: RegExp) => echeances.some((e) => re.test(e.libelle)) || (/contrôle technique/.test(re.source) && (essentiel?.lignes ?? []).some((l) => l.cle === 'ct' && l.statut === 'depasse')) || (/plaquettes/.test(re.source) && aControler('plaquettes')) || (/pneus/.test(re.source) && aControler('pneus')) || (/vidange/.test(re.source) && aControler('vidange'));
  return [
    ...(a(/contrôle technique|contre-visite/i) ? [{ cle: 'ct' as const, nom: 'contrôle technique' }] : []),
    ...(a(/^vidange/i) ? [{ cle: 'vidange' as const, nom: 'vidange' }] : []),
    ...(a(/contrôler les plaquettes|changer les plaquettes/i) ? [{ cle: 'plaquettes' as const, nom: 'plaquettes' }] : []),
    ...(a(/contrôler les pneus|changer les pneus/i) ? [{ cle: 'pneus' as const, nom: 'pneus' }] : []),
  ];
}
/** Le téléchargement est silencieux : on dit ce qui vient de se passer, ce que le fichier contient et quoi en faire. */
function direRappels(echeances: Echeances, notifier: ReturnType<typeof useApp>['notifier'], essentiel?: Essentiel) {
  const noms = dansLeCalendrier(echeances, essentiel).map((x) => x.nom);
  // Ce qui est déjà en retard sonne dès demain matin : on le dit, pour que ce rappel ne surprenne pas.
  const retard = (essentiel?.lignes ?? []).filter((l) => l.statut === 'depasse' && noms.some((n) => n === l.libelle.toLowerCase() || (l.cle === 'ct' && n === 'contrôle technique'))).map((l) => l.libelle.toLowerCase());
  const enRetard = retard.length ? ` Déjà en retard : ${retard.join(', ')}, rappel dès demain matin.` : '';
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0];
  // Sur iPhone le fichier passe par la feuille de partage : rien n'arrive dans les téléchargements.
  const dire = () => notifier(IOS
    ? { type: 'ok', titre: 'Fichier de rappels prêt', texte: `Ouvrez-le avec Calendrier pour ajouter ${liste}.${enRetard}` }
    : { type: 'ok', titre: 'Fichier de rappels téléchargé', texte: `Dans vos téléchargements. Ouvrez-le pour ajouter ${liste} à votre calendrier.${enRetard}` });
  if (!LOCAL) return dire();
  // Sur le téléphone, le fichier est préparé dans la page : on n'annonce rien avant qu'il existe vraiment.
  const surFichier = (e: Event) => {
    if (!(e as CustomEvent<{ chemin: string }>).detail.chemin.endsWith('/agenda.ics')) return;
    window.removeEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier);
    dire();
  };
  window.addEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier);
  window.setTimeout(() => window.removeEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier), 60_000);
}

/** Application installée depuis un store (emballage Capacitor) : les rappels sont des notifications du téléphone, pas un fichier calendrier. */
const estInstallee = () => (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;

/**
 * « Me prévenir », sur la carte comme sur la feuille d'une échéance : la même règle partout.
 * Dans l'application installée, un toucher active les notifications du téléphone ; dans un navigateur, il donne le fichier calendrier.
 */
function Prevenir({ vehiculeId, echeances, essentiel, feuille }: { vehiculeId: string; echeances: Echeances; essentiel: Essentiel; feuille?: boolean }) {
  const { notifier } = useApp();
  const etat = useEtatNotifications();
  const href = `/api/vehicules/${vehiculeId}/agenda.ics`;
  // Application installée : le même lien, que l'application intercepte pour programmer les notifications (et dire « Rappels activés »).
  // Seul le libellé change ; le message du calendrier n'est pas donné, il ne s'applique pas.
  if (estInstallee()) {
    // Notifications déjà actives : rien à proposer, l'accueil reste aux rendez-vous. Bloquées par le téléphone : on dit où les autoriser.
    if (etat === 'actives' || etat === null) return null;
    if (etat === 'bloquees') {
      return feuille
        ? <a className="bouton feuille-bouton" href={href}><CalendarPlus size={18} /> Réessayer les notifications</a>
        : <a className="essentiel-prevenir" href={href}><CalendarPlus size={16} aria-hidden="true" /><span><strong>Notifications bloquées</strong><span className="petit muet"> Autorisez-les ({cheminReglagesTelephone()}), puis touchez ici.</span></span></a>;
    }
    return feuille
      ? <a className="bouton feuille-bouton" href={href}><CalendarPlus size={18} /> Me prévenir sur ce téléphone</a>
      : <a className="essentiel-prevenir" href={href}><CalendarPlus size={16} aria-hidden="true" /><span><strong>Me prévenir</strong><span className="petit muet"> Une notification sur ce téléphone, un mois puis une semaine avant.</span></span></a>;
  }
  return feuille
    ? <a className="bouton feuille-bouton" href={href} onClick={() => direRappels(echeances, notifier, essentiel)}><CalendarPlus size={18} /> Me prévenir dans mon calendrier</a>
    : <a className="essentiel-prevenir" href={href} onClick={() => direRappels(echeances, notifier, essentiel)}><CalendarPlus size={16} aria-hidden="true" /><span><strong>Me prévenir</strong><span className="petit muet"> Dans mon calendrier, un mois puis une semaine avant.</span></span></a>;
}

export function CarteEssentiel({ vehiculeId, essentiel, echeances = [], voiture }: { vehiculeId: string; essentiel: Essentiel; echeances?: Echeances; /** Nommée dans le titre des feuilles quand le foyer a plusieurs voitures. */ voiture?: string }) {
  const { notifier } = useApp();
  const [ouverte, setOuverte] = useState<LigneEssentiel['cle'] | null>(null);
  const ligne = essentiel.lignes.find((l) => l.cle === ouverte);
  // Première utilisation : les questions sans réponse s’enchaînent, sans rouvrir chaque ligne.
  const [file, setFile] = useState<LigneEssentiel['cle'][] | null>(null);
  const inconnues = essentiel.lignes.filter((l) => l.statut === 'inconnu').map((l) => l.cle);
  /** « Question 2 sur 4 » : savoir où l’on en est pendant les questions du départ. */
  const [serie, setSerie] = useState<{ n: number; total: number } | null>(null);
  const serieRef = useRef(serie);
  serieRef.current = serie;
  const ouverteRef0 = useRef(ouverte);
  ouverteRef0.current = ouverte;
  // Une série déjà en cours n'est pas relancée (second signal « C’est prêt », double toucher) : le compte « 2 sur 4 » ne recule pas.
  const commencer = () => { if (!inconnues.length || (serieRef.current && ouverteRef0.current)) return; setFile(inconnues.slice(1)); setSerie({ n: 1, total: inconnues.length }); setOuverte(inconnues[0] ?? null); };
  const fermer = () => { setFile(null); setSerie(null); setOuverte(null); };
  // Juste après la création du véhicule, l’écran « C’est prêt » peut demander la série de questions.
  const lancer = useRef(commencer);
  lancer.current = commencer;
  useEffect(() => ecouterQuestionsEssentiel(() => lancer.current()), []);
  // « Annuler » sur une réponse : on revient à cette question (la suivante, si elle était ouverte, attend son tour).
  const ouverteRef = useRef(ouverte);
  ouverteRef.current = ouverte;
  const rouvrir = (cle: LigneEssentiel['cle']) => {
    const courante = ouverteRef.current;
    if (courante && courante !== cle) { setFile((f) => [courante, ...(f ?? [])]); setSerie((x) => x && { ...x, n: Math.max(1, x.n - 1) }); }
    setOuverte(cle);
  };
  const suivante = file ? () => { setSerie((x) => x && { ...x, n: x.n + 1 }); setOuverte(file[0] ?? null); setFile(file.length > 1 ? file.slice(1) : null); } : undefined;
  const enRetard = essentiel.lignes.filter((l) => l.statut === 'depasse').length;
  // Un même garage pour deux lignes qui approchent : ses coordonnées ne sont dites qu'une fois, sous la première.
  const lieuxDits = (l: LigneEssentiel) => essentiel.lignes.slice(0, essentiel.lignes.indexOf(l)).some((x) => x.lieu?.nom === l.lieu?.nom && (x.statut === 'bientot' || x.statut === 'depasse'));
  const aFaire = essentiel.lignes.filter((l) => l.statut === 'depasse' || l.statut === 'bientot').length;
  return (
    <section className="carte carte-essentiel" aria-labelledby="titre-essentiel">
      <div className="carte-titre">
        <h2 id="titre-essentiel">Vos prochains rendez-vous</h2>
        <span className="petit muet">{aFaire ? [enRetard ? `${enRetard} en retard` : '', aFaire - enRetard ? `${aFaire - enRetard} à prévoir` : ''].filter(Boolean).join(', ') : // Sans relevé récent, « à jour » ne vaut que pour les dates : chez qui roule beaucoup, les kilomètres peuvent dire autre chose.
          essentiel.lignes.every((l) => l.statut === 'ok') ? (essentiel.kmSur || essentiel.kmRecent ? 'Tout est à jour' : 'À jour d’après les dates : indiquez le compteur') : essentiel.lignes.every((l) => l.statut === 'inconnu') ? 'Une minute pour tout savoir' : ''}</span>
      </div>
      {essentiel.prochain && <p className="essentiel-prochain">Prochain entretien : <strong>{essentiel.prochain.libelle.toLowerCase()}</strong>, {essentiel.prochain.restant}.</p>}
      {inconnues.length >= 2 && (
        <button type="button" className="bouton primaire essentiel-commencer" onClick={commencer}>Répondre aux {inconnues.length} questions</button>
      )}
      <ul className="essentiel-lignes">
        {essentiel.lignes.map((l) => (
          <li key={l.cle}>
            <button className={`essentiel-ligne ${l.statut}`} onClick={() => setOuverte(l.cle)}>
              <span className="essentiel-icone" aria-hidden="true">{l.statut === 'inconnu' ? <CircleDashed size={20} /> : ICONES[l.cle]}</span>
              <span className="essentiel-texte">
                {/* La seule obligation des quatre est dite comme telle, dès le premier regard, pas seulement une fois dépassée. */}
                <span className="essentiel-titre"><span className="essentiel-nom">{l.libelle}</span>{l.cle === 'ct' && <span className="essentiel-obligatoire"> · obligatoire</span>}</span>
                <span className="essentiel-quand">{l.affiche ?? l.quand}</span>
                {l.precision && <span className="essentiel-precision">{l.precision}</span>}
              </span>
              {/* Premier contrôle dont la date limite est passée, sans savoir s'il a été fait : une obligation à vérifier, en orange, pas en gris. */}
              {l.restant && <span className={`badge ${l.statut === 'depasse' ? 'danger' : l.statut === 'bientot' || (l.cle === 'ct' && /^Dû au plus tard/.test(l.quand)) ? 'attention' : ''}`}>{l.restant}</span>}
              {/* Réponse « Je ne sais pas » : son texte (« À faire contrôler », « Date à vérifier ») dit déjà quoi faire, sans pastille « À prévoir » répétée sous l'en-tête. */}
              {!l.restant && l.statut !== 'ok' && l.statut !== 'inconnu' && !(l.sansReponse && l.statut === 'bientot') && <span className={`badge ${l.statut === 'depasse' ? 'danger' : 'attention'}`}>{ETATS[l.statut]}</span>}
              {/* Planche du 17/11 : « Fait » d'un geste ; la feuille s'ouvre sur la date et le kilométrage. */}
              {l.statut === 'inconnu' ? <ChevronRight size={18} className="essentiel-fleche" aria-hidden="true" /> : <span className="essentiel-fait" aria-hidden="true">Fait</span>}
            </button>
            {/* Essai du 5/12 : quand l'échéance approche, où reprendre rendez-vous, d'après le dernier procès-verbal ou la dernière facture. */}
            {l.lieu && (l.statut === 'bientot' || l.statut === 'depasse') && <LieuRendezVous lieu={l.lieu} dejaDit={lieuxDits(l)} />}
          </li>
        ))}
      </ul>
      {/* Électrique : pas de vidange, mais quatre points restent (veille du 23/11). Une phrase chacun, sans échéance inventée. */}
      {essentiel.electrique && essentiel.electrique.length > 0 && (
        <div className="essentiel-electrique">
          <h3>Sur une électrique, il reste aussi</h3>
          <ul>
            {essentiel.electrique.map((e) => <li key={e.id}><strong>{e.libelle}</strong> : {e.texte}</li>)}
          </ul>
          <p className="petit muet">Pas de vidange. Le carnet du constructeur fait foi.</p>
        </div>
      )}
      {dansLeCalendrier(echeances, essentiel).length > 0 && (
        <Prevenir vehiculeId={vehiculeId} echeances={echeances} essentiel={essentiel} />
      )}
      {ligne && <FeuilleEssentiel key={ligne.cle} vehiculeId={vehiculeId} ligne={ligne} essentiel={essentiel} echeances={echeances} fermer={fermer} suivante={suivante} reste={file ? file.length : 0} etape={serie && serie.total > 1 ? serie : null} rouvrir={rouvrir} {...(voiture ? { voiture } : {})} />}
    </section>
  );
}

/** Date d’il y a n mois, au jour près : pour répondre « il y a environ un an » sans chercher dans un calendrier. */
const ilYA = (mois: number) => { const d = new Date(); const j = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - mois); d.setDate(Math.min(j, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hier = () => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const QUAND: [number, string][] = [[0, 'Aujourd’hui'], [1, 'Il y a 1 mois'], [3, 'Il y a 3 mois'], [6, 'Il y a 6 mois'], [9, 'Il y a 9 mois'], [12, 'Il y a 1 an'], [24, 'Il y a 2 ans']];

const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 2027-03-01 » → « 31 mars 2027 » : le dernier jour du mois, celui jusqu’où une vignette au mois reste valable. */
const finDuMois = (iso: string) => { const a = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)); return `${new Date(Date.UTC(a, m, 0)).getUTCDate()} ${MOIS_LONGS[m - 1]} ${a}`; };
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const KM_VIDANGE = [10_000, 15_000, 20_000, 30_000];
const MOIS_VIDANGE = [12, 24];

function Segments<T extends string>({ nom, valeur, choix, changer }: { nom: string; valeur: T; choix: [T, string][]; changer: (v: T) => void }) {
  return (
    <div className="choix-segments" role="radiogroup" aria-label={nom}>
      {choix.map(([v, libelle]) => (
        <button key={v} type="button" role="radio" aria-checked={valeur === v} onClick={() => changer(v)}>{libelle}</button>
      ))}
    </div>
  );
}

/** Ce qui fixe la date du contrôle technique et que l’on a pu oublier ou mal taper en décrivant la voiture : rectifiable sur place. */
function MaVoiture({ vehiculeId, voiture, ouvrir = 0 }: { vehiculeId: string; voiture: NonNullable<Essentiel['voiture']>; ouvrir?: number }) {
  const bloc = useRef<HTMLDetailsElement>(null);
  // « Jamais passé : voiture de moins de 4 ans » : la seule chose à dire est la mise en circulation, on y mène.
  useEffect(() => {
    if (!ouvrir || !bloc.current) return;
    bloc.current.open = true;
    setOuvert(true);
    bloc.current.scrollIntoView({ block: 'center' });
  }, [ouvrir]);
  const { rafraichir, notifier } = useApp();
  const [date, setDate] = useState(voiture.miseEnCirculation ?? '');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  // Replié, le bloc n’ajoute aucun champ à la fiche : une seule date à l’écran tant qu’on ne l’a pas ouvert.
  const [ouvert, setOuvert] = useState(false);
  const envoyer = async (corps: { type: string; date?: string; oui?: boolean; energie?: string }, dit: string) => {
    if (enCours) return;
    setEnCours(true);
    setErreur('');
    try {
      await api.entretienFait(vehiculeId, corps);
      notifier({ type: 'ok', serie: 'essentiel', titre: dit });
      rafraichir();
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  };
  return (
    <details ref={bloc} className="repli essentiel-rappel" onToggle={(e) => setOuvert((e.currentTarget as HTMLDetailsElement).open)}>
      <summary><span>{voiture.miseEnCirculation ? `Mise en circulation : ${dateLongue(voiture.miseEnCirculation)}` : 'Mise en circulation : non indiquée'}<span className="petit muet" style={{ display: 'block', fontWeight: 400 }}>{voiture.utilitaire ? 'Utilitaire. ' : ''}Touchez pour {voiture.miseEnCirculation ? 'corriger' : 'l’indiquer'}.</span></span><ChevronRight size={18} aria-hidden="true" /></summary>
      {ouvert && <form className="feuille-formulaire" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (date) void envoyer({ type: 'mise-en-circulation', date }, 'Mise en circulation enregistrée'); }}>
        <label className="champ-etiquete">Date de 1re mise en circulation
          <input className="champ" type="date" lang="fr" max={jourLocal()} value={date} onChange={(e) => { setDate(e.target.value); setErreur(''); }} onInvalid={(e) => { e.preventDefault(); setErreur('La date de mise en circulation ne peut pas être dans le futur.'); }} />
          <span className="petit second">Case B de la carte grise. Le premier contrôle technique se passe avant ses 4 ans.</span>
        </label>
        <button className="bouton" type="submit" disabled={enCours || !date || date === voiture.miseEnCirculation}>Enregistrer cette date</button>
        <div className="champ-etiquete" role="group" aria-label="Énergie">Énergie
          <div className="puces-choix">
            {([['ES', 'Essence'], ['GO', 'Diesel'], ['EH', 'Hybride'], ['EL', 'Électrique']] as const).map(([code, nom]) => (
              <button key={code} type="button" className="puce-choix" aria-pressed={voiture.energie === code} disabled={enCours || voiture.energie === code} onClick={() => void envoyer({ type: 'energie', energie: code }, `Énergie : ${nom.toLowerCase()}`)}>{nom}</button>
            ))}
          </div>
        </div>
        {(voiture.utilitaireModifiable || voiture.genreModifiable) && (
          <div className="puces-choix" role="group" aria-label="Genre du véhicule">
            {voiture.utilitaireModifiable && <button type="button" className="puce-choix" aria-pressed={voiture.utilitaire} disabled={enCours} onClick={() => void envoyer({ type: 'utilitaire', oui: !voiture.utilitaire }, voiture.utilitaire ? 'Voiture particulière' : 'Utilitaire')}>Utilitaire (case J.1 : CTTE)</button>}
            {voiture.genreModifiable && !voiture.utilitaire && <button type="button" className="puce-choix" aria-pressed={!!voiture.deuxRoues} disabled={enCours} onClick={() => void envoyer({ type: 'deux-roues', oui: !voiture.deuxRoues }, voiture.deuxRoues ? 'Voiture' : 'Moto ou scooter')}>Moto ou scooter</button>}
          </div>
        )}
        {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
      </form>}
    </details>
  );
}

/**
 * Le centre ou l'atelier de la dernière fois : nom, adresse, téléphone et site tels qu'imprimés sur le document.
 * Sans site imprimé, un lien lance la recherche « nom + ville » dans le navigateur ; l'appli elle-même n'appelle aucun service.
 */
function LieuRendezVous({ lieu, dejaDit }: { lieu: NonNullable<LigneEssentiel['lieu']>; dejaDit: boolean }) {
  if (dejaDit) return <div className="essentiel-lieu"><p><span className="muet">{lieu.chez} : </span><strong>{lieu.nom}</strong>, ci-dessus.</p></div>;
  const site = lieu.site ? `https://${lieu.site.replace(/^https?:\/\//, '')}` : null;
  const recherche = `https://www.google.com/search?q=${encodeURIComponent([lieu.nom, lieu.ville].filter(Boolean).join(' '))}`;
  return (
    <div className="essentiel-lieu">
      <p><span className="muet">{lieu.chez} : </span><strong>{lieu.nom}</strong>{lieu.adresse && <span className="essentiel-lieu-adresse">{lieu.adresse}</span>}</p>
      <div className="essentiel-lieu-actions">
        {lieu.telephone && <a className="bouton petit" href={`tel:${lieu.telephone.replace(/\s/g, '')}`}><Phone size={14} aria-hidden="true" /> {lieu.telephone}</a>}
        {site
          ? <a className="bouton petit" href={site} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> {lieu.site!.replace(/^www\./, '')}</a>
          : <a className="bouton petit" href={recherche} target="_blank" rel="noopener noreferrer"><Search size={14} aria-hidden="true" /> Site web</a>}
      </div>
    </div>
  );
}

function FeuilleEssentiel({ vehiculeId, ligne, essentiel, echeances, fermer, suivante, reste, etape, rouvrir, voiture }: { vehiculeId: string; ligne: LigneEssentiel; essentiel: Essentiel; echeances: Echeances; fermer: () => void; suivante?: (() => void) | undefined; reste: number; etape?: { n: number; total: number } | null; rouvrir?: (cle: LigneEssentiel['cle']) => void; voiture?: string }) {
  /** Après une réponse : la question suivante s’il y en a une en attente, sinon la feuille se ferme. */
  // La question suivante s'ouvre sans garder le focus du bouton touché : sinon une année (« 2028 ») paraît déjà choisie, cerclée.
  const apres = () => { (document.activeElement as HTMLElement | null)?.blur?.(); (suivante ?? fermer)(); };
  const { rafraichir, notifier } = useApp();
  const aujourdhui = jourLocal();
  const usure = ligne.cle === 'plaquettes' || ligne.cle === 'pneus';
  const [mode, setModeBrut] = useState<'fait' | 'mesure' | 'ok'>('fait');
  /** Rien n’est jamais présélectionné : ouvrir une ligne pour la lire, puis toucher le gros bouton, n’enregistre pas un entretien du jour jamais fait. */
  const question = ligne.cle !== 'ct';
  // Une ligne sans réponse se règle d’un toucher. Une ligne déjà renseignée se consulte : un toucher égaré sur une puce ne doit rien réécrire, il choisit la date et « Enregistrer » confirme.
  const unToucher = ligne.statut === 'inconnu' || !!ligne.sansReponse;
  // Moins de deux ans : l'huile peut encore être celle de l'usine, la réponse « jamais faite » est proposée.
  const voitureNeuve = !!essentiel.voiture?.miseEnCirculation && Date.parse(aujourdhui) - Date.parse(essentiel.voiture.miseEnCirculation) < 731 * 86_400_000;
  // Questions en série : la feuille suivante arrive sous le doigt. Un double toucher sur la réponse précédente ne doit pas répondre à celle-ci.
  useEffect(() => {
    if (!etape || etape.n < 2) return;
    document.body.style.pointerEvents = 'none';
    const t = window.setTimeout(() => { document.body.style.pointerEvents = ''; }, 450);
    return () => { window.clearTimeout(t); document.body.style.pointerEvents = ''; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Un seul essieu connu (« arrière inconnu ») : c'est lui qui est coché à l'ouverture, pas « Les 4 ».
  const [ou, setOu] = useState<'avant' | 'arriere' | 'tous'>(/arrière inconnu/.test(ligne.detail ?? '') ? 'avant' : /avant inconnu/.test(ligne.detail ?? '') ? 'arriere' : ligne.cle === 'plaquettes' ? 'avant' : 'tous');
  // Première réponse (« il y a 2 ans ») : demander « avant ou arrière » ne change pas le rappel. Rien n’est supposé, l’essieu reste inconnu.
  // Première question : l'essieu est proposé sans être imposé. Non touché, la réponse reste « essieu non précisé ».
  const [ouTouche, setOuTouche] = useState(false);
  const sansOu = usure && unToucher && mode === 'fait' && !ouTouche;
  // Pneus déjà mesurés différemment à l'avant et à l'arrière : « Les 4 » n'est pas coché d'office, une mesure d'un seul essieu ne s'applique pas aux quatre par mégarde.
  const ouADire = ligne.cle === 'pneus' && mode === 'mesure' && !ouTouche && /à l’avant/.test(ligne.detail ?? '') && /à l’arrière/.test(ligne.detail ?? '');
  const kmAvant = unToucher && mode === 'fait' && ligne.cle !== 'ct';
  // Contrôle technique sans date connue : une seule question, la date limite écrite sur le timbre de la carte grise.
  const ctModeInitial = (): 'limite' | 'passe' => ligne.cle === 'ct' && (unToucher || ligne.restant === 'déjà passé ?' || /À renseigner|Date à vérifier/.test(`${ligne.quand} ${ligne.affiche ?? ''}`)) ? 'limite' : 'passe';
  const [ctMode, setCtMode] = useState<'limite' | 'passe'>(ctModeInitial);
  const limite = ligne.cle === 'ct' && ctMode === 'limite';
  const [anVignette, setAnVignette] = useState<number | null>(null);
  const [moisVignette, setMoisVignette] = useState<number | null>(null);
  const [dateSaisie, setDate] = useState('');
  const date = dateSaisie;
  // Une mesure n’est pas forcément du jour (« le garagiste m’a dit 4 mm » la semaine dernière) : rien n’est prérempli, « Aujourd’hui » se touche.
  // « Vues, bonnes » : les deux essieux d'office (on les regarde ensemble), un seul si on le choisit.
  const setMode = (m: 'fait' | 'mesure' | 'ok') => { setModeBrut(m); setErreur(''); if (question) setDate(''); if (m === 'ok' && !ouTouche) setOu('tous'); };
  // Le kilométrage du jour est proposé ; pour une date passée, on ne devine pas : le champ se vide tant qu’il n’a pas été touché.
  const propose = essentiel.kmPropose !== null && essentiel.kmSur ? kmFr(essentiel.kmPropose) : '';
  const environ = essentiel.kmPropose !== null && !essentiel.kmSur ? `Environ ${kmFr(Math.round(essentiel.kmPropose / 100) * 100)} ?` : 'Facultatif';
  const [km, setKm] = useState(question ? '' : propose);
  const [kmTouche, setKmTouche] = useState(false);
  /** Essai du 4/12 : « Plus précis » (question) ou « Autre date » (feuille « Fait ») déplie position, mesure, date exacte et compteur. */
  const [plus, setPlus] = useState(false);
  const [mm, setMm] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const [passeConfirmee, setPasseConfirmee] = useState('');
  const feminin = ligne.cle === 'plaquettes';

  // Date choisie par une puce « Il y a … » : elle reste une réponse à peu près tant que le champ de date n’est pas retouché.
  const [datePuce, setDatePuce] = useState('');
  const [versVoiture, setVersVoiture] = useState(0);
  const changerDate = (d: string, puce = false) => {
    setDatePuce(puce ? d : '');
    setDate(d);
    setErreur('');
    if (!kmTouche) setKm(d === aujourdhui ? propose : '');
  };

  const choisirVignette = (anChoisi: number | null, mois: number | null) => {
    // Le mois touché sans l'année : l'année la plus probable est prise (la prochaine pour une date limite, la dernière pour un contrôle passé),
    // et se voit cochée. Sinon « Indiquez la date limite » s'affichait, sans dire qu'il fallait d'abord toucher l'année.
    const anCourant = Number(aujourdhui.slice(0, 4)), moisCourant = Number(aujourdhui.slice(5, 7));
    const an = anChoisi ?? (mois ? (limite ? (mois >= moisCourant ? anCourant : anCourant + 1) : (mois <= moisCourant ? anCourant : anCourant - 1)) : null);
    setAnVignette(an); setMoisVignette(mois);
    if (an && mois) changerDate(`${an}-${String(mois).padStart(2, '0')}-01`);
  };
  // Contrôle donné au mois (année puis mois) : redit au mois, pas comme un « vendredi 1er janvier » jamais dit.
  const auMoisCt = ligne.cle === 'ct' && !!anVignette && !!moisVignette && date === `${anVignette}-${String(moisVignette).padStart(2, '0')}-01`;
  // Question suivante ouverte sous le doigt (la réponse précédente s'enregistre d'un toucher) : un second toucher arrivé
  // dans la foulée sur « Enregistrer » ne compte pas, sinon il affiche une erreur avant même que la question soit lue.
  const ouverteLe = useRef(Date.now());
  // La même fiche passe d'une question à la suivante sans être recréée : l'heure d'ouverture repart à chaque question.
  useEffect(() => { ouverteLe.current = Date.now(); setPlus(false); setCtMode(ctModeInitial()); }, [ligne.cle, etape?.n, ligne.quand]); // eslint-disable-line react-hooks/exhaustive-deps
  // Un toucher qui arrive avec l'ouverture de la question (celui de la réponse précédente) n'est pas une saisie oubliée : pas d'erreur rouge.
  const [questionCv, setQuestionCv] = useState('');
  const [questionCvPassee, setQuestionCvPassee] = useState('');
  /** « Vidange à 135 000 km » lu sur le carnet, sans date : le kilométrage suffit, la date s’estime d’après les relevés. */
  const parKm = question && mode === 'fait' && !dateSaisie && kmTouche && /\d{3}/.test(km);
  /** Contrôle « Fait le » avec une contre-visite demandée : défavorable, la contre-visite est à passer dans les deux mois. */
  const [cvDemandee, setCvDemandee] = useState(false);
  // Une date touchée sur une ligne déjà renseignée attend « Enregistrer » : fermer ne la perd pas sans le dire.
  // Le premier « Fermer » prévient, le second abandonne.
  const [prevenuFermeture, setPrevenuFermeture] = useState(false);
  const fermerSansPerdre = () => {
    if (!unToucher && dateSaisie && !prevenuFermeture && !enCours && !erreur) {
      setPrevenuFermeture(true);
      setErreur('Votre réponse n’est pas encore enregistrée : touchez « Enregistrer », ou fermez de nouveau pour l’abandonner.');
      return;
    }
    fermer();
  };
  const enregistrer = async (e: FormEvent | null, vite?: { date: string; dit: string; approx?: boolean; origine?: boolean }, perime = false, nature?: 'contre-visite' | 'nouveau' | 'correction' | 'cv-passee' | 'cv-attente' | 'cv-inconnue') => {
    e?.preventDefault();
    // Une mesure sans date est une mesure du jour : on ne la refuse pas pour un champ laissé vide.
    const date = vite?.date ?? (dateSaisie || (usure && mode !== 'fait' ? aujourdhui : ''));
    // « 032027 » tapé dans la date donne l'an 27 : une année impossible se dit telle quelle, avant toute autre question.
    if (date && date < '1950-01-01') {
      setErreur(`Année ${Number(date.slice(0, 4))} impossible : vérifiez l’année (quatre chiffres, par exemple ${aujourdhui.slice(0, 4)}).`);
      return;
    }
    // Une date limite déjà passée est souvent la date du contrôle lui-même : un toucher de plus pour confirmer, rien n’est affirmé à tort.
    // Jamais confirmée par le même bouton : un double toucher sur « Enregistrer » déclarerait le contrôle périmé.
    // Une date « Fait le » peu après le dernier contrôle connu : c'est peut-être sa contre-visite, qui ne repousse pas la validité.
    if (ligne.cle === 'ct' && !limite && !cvDemandee && !vite && !nature && ligne.dernierControle && date > ligne.dernierControle && Date.parse(date) - Date.parse(ligne.dernierControle) <= 62 * 86_400_000) {
      setErreur(`Vous aviez noté un contrôle ${ligne.dernierAuMois ? `vers ${new Date(`${ligne.dernierControle}T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : `le ${dateLongue(ligne.dernierControle).toLowerCase()}`}. Est-ce sa contre-visite ?`);
      setQuestionCv(date);
      return;
    }
    // Contre-visite demandée il y a plus de deux mois : elle a sans doute été passée depuis. On le demande, plutôt que d'annoncer un contrôle à refaire.
    if (ligne.cle === 'ct' && !limite && cvDemandee && !nature && date && Date.parse(date) + 62 * 86_400_000 < Date.parse(aujourdhui)) {
      setErreur('Ce contrôle date de plus de deux mois. La contre-visite a-t-elle été passée depuis ?');
      setQuestionCvPassee(date);
      return;
    }
    // Rien n'est choisi d'avance : « Enregistrer » sans date n'enregistre rien (un doigt pressé n'invente pas un entretien du jour).
    if (!date && !limite && !parKm) {
      if (etape && etape.n > 1 && Date.now() - ouverteLe.current < 1000) return;
      setErreur('Indiquez la date, ou touchez une réponse ci-dessus.');
      return;
    }
    if (limite && !date) {
      setErreur('Touchez l’année puis le mois de la vignette.');
      return;
    }
    if (limite && date && date < aujourdhui && !perime) {
      setPasseConfirmee(date);
      setErreur('Cette date est déjà passée. Est-ce le jour où le contrôle a été fait ?');
      return;
    }
    if (ouADire) {
      setErreur('Où avez-vous mesuré : avant, arrière ou les 4 ?');
      return;
    }
    setEnCours(true);
    setErreur('');
    try {
      const type = nature === 'contre-visite' ? 'ct-contre-visite' : limite ? 'ct-validite' : ligne.cle === 'ct' && cvDemandee && nature !== 'cv-passee' ? 'ct-defavorable' : usure && mode === 'mesure' ? `${ligne.cle}-mesure` : (ligne.cle === 'plaquettes' || ligne.cle === 'pneus') && mode === 'ok' ? `${ligne.cle}-ok` : ligne.cle;
      const r = await api.entretienFait(vehiculeId, { type, date, remplace: true, ...(parKm && !vite && !date ? { dateParKm: true } : {}), ...(nature === 'nouveau' ? { nouveau: true } : {}), ...(nature === 'cv-passee' ? { cvPassee: true } : {}), ...(nature === 'cv-inconnue' ? { cvInconnue: true } : {}), km: ligne.cle === 'ct' ? '' : vite && !kmTouche ? (date === aujourdhui ? propose : '') : km, ...(usure ? { ou: sansOu ? 'inconnu' : vite?.origine && !ouTouche ? 'tous' : vite && !unToucher && !ouTouche ? ouDeLaLigne : ou } : {}), ...(mode === 'mesure' ? { mm } : {}), ...((mode === 'fait' && (vite ? vite.approx : (datePuce === date || (auMoisCt && !limite)) && date !== aujourdhui)) || (limite && auMoisCt && !vite) ? { approx: true } : {}), ...(vite?.origine ? { origine: true } : {}) });
      // La réponse utile tout de suite : la nouvelle échéance, telle que la carte l’affichera.
      const suite = (await api.cockpit(vehiculeId).catch(() => null))?.essentiel?.lignes.find((l) => l.cle === ligne.cle);
      notifier({
        type: 'ok', serie: 'essentiel', titre: `${ligne.libelle} : c’est noté`,
        // Réponse donnée d’un toucher : on redit ce qui a été compris, pour qu’une erreur se voie et s’annule.
        ...(suite || vite ? { texte: [vite ? `Noté : ${vite.dit}.` : '', suite ? `${suite.quand}${suite.restant ? ` (${suite.restant})` : ''}` : ''].filter(Boolean).join(' ') } : {}),
        action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId); rafraichir(); if (unToucher) rouvrir?.(ligne.cle); } },
      });
      apres();
      rafraichir();
    } catch (err) {
      setErreur((err as Error).message);
      setEnCours(false);
    }
  };

  // « Je ne sais pas » est une vraie réponse : la ligne cesse de réclamer, sans inventer d’échéance.
  // Vidange connue : le rappel « à faire vérifier » des pneus et plaquettes tombe le jour de la vidange (comme au calendrier), pas dans deux semaines.
  const aLaVidange = essentiel.lignes.some((l) => l.cle === 'vidange' && l.statut !== 'inconnu' && !l.sansReponse);
  const neSaitPas = async (type = `${ligne.cle}-inconnu`) => {
    // Le kilométrage du carnet est tapé, seule la date manque : il n'est pas jeté, la date s'estime d'après les relevés.
    if (parKm && type === `${ligne.cle}-inconnu`) return enregistrer(null);
    setEnCours(true);
    setErreur('');
    try {
      const r = await api.entretienFait(vehiculeId, { type, ...(ligne.approx || ligne.origine ? { remplace: true } : {}), ...(usure && ou !== 'tous' && (ligne.approx || ligne.origine) && type === `${ligne.cle}-inconnu` ? { ou } : {}) });
      // Pendant les questions du départ, la suivante s'enchaîne : un simple « Noté », sans texte ni « Annuler » à lire.
      if (etape && type !== 'ct-jamais') notifier({ type: 'ok', serie: 'essentiel', titre: `${ligne.libelle} : noté` });
      else notifier({
        type: 'ok', serie: 'essentiel', titre: `${ligne.libelle} : c’est noté`, texte: type === 'ct-jamais' ? 'Il est en retard : prenez rendez-vous dans un centre de contrôle.' : ligne.cle === 'vidange' ? 'Aucune date d’entretien inventée, seulement un rappel dans deux semaines. Par prudence, faites-la faire à votre prochain passage au garage.' : ligne.cle === 'ct' ? `Aucune date d’entretien inventée, seulement un rappel dans deux semaines. ${essentiel.voiture?.deuxRoues ? 'Elle est sur la carte grise ou le dernier procès-verbal' : 'Elle est sur la vignette du pare-brise'} : indiquez-la quand vous l’aurez sous les yeux.` : ligne.cle === 'pneus' ? `Aucune date d’entretien inventée, seulement un rappel ${aLaVidange ? 'à votre prochaine vidange' : 'dans deux semaines'}. Faites-les mesurer au garage ou dans un centre de pneus.` : `Aucune date d’entretien inventée, seulement un rappel ${aLaVidange ? 'à votre prochaine vidange' : 'dans deux semaines'}. Faites-les contrôler à votre prochain passage au garage.`,
        action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId); rafraichir(); } },
      });
      apres();
      rafraichir();
    } catch (err) {
      setErreur((err as Error).message);
      setEnCours(false);
    }
  };

  // « Fait » d'un toucher sur plaquettes ou pneus : l'essieu est celui que la ligne disait à changer ; sans lui, rien n'est supposé.
  const essieuDit = `${ligne.aChangerDit ?? ''} ${ligne.precision ?? ''}`.toLowerCase();
  const ouDeLaLigne: 'avant' | 'arriere' | 'tous' | 'inconnu' = /arri[èe]re/.test(essieuDit) && !/avant/.test(essieuDit) ? 'arriere' : /avant/.test(essieuDit) && !/arri[èe]re/.test(essieuDit) ? 'avant' : ligne.cle === 'pneus' ? 'tous' : 'inconnu';
  type Rapide = { cle: string; libelle: string; faire: () => void };
  const parMois = (mois: number, libelle: string): Rapide => ({ cle: `m${mois}`, libelle, faire: () => void enregistrer(null, { date: ilYA(mois), dit: mois === 0 ? 'aujourd’hui' : libelle.toLowerCase().replace(/^il y a /, 'il y a environ '), approx: mois > 0 }) });
  const apresMec = (mois: number) => mois <= 0 || !essentiel.voiture?.miseEnCirculation || ilYA(mois) >= essentiel.voiture.miseEnCirculation;
  const libelleMois = (mois: number) => [...QUAND, [36, 'Il y a 3 ans'], [60, 'Il y a 5 ans']].find(([m]) => m === mois)?.[1] as string;
  const nsp: Rapide | null = ligne.statut === 'inconnu' || ligne.approx || ligne.origine ? { cle: 'nsp', libelle: ligne.approx || ligne.origine ? 'Finalement, je ne sais pas' : 'Je ne sais pas', faire: () => void neSaitPas() } : null;
  const neuve: Rapide | null = ligne.cle === 'vidange' && unToucher && voitureNeuve ? { cle: 'neuve', libelle: 'Jamais faite : voiture neuve', faire: () => void enregistrer(null, { date: essentiel.voiture!.miseEnCirculation!, dit: 'jamais faite, voiture neuve', origine: true }) } : null;
  const origine: Rapide | null = usure && essentiel.voiture?.miseEnCirculation ? { cle: 'origine', libelle: 'D’origine', faire: () => void enregistrer(null, { date: essentiel.voiture!.miseEnCirculation!, dit: 'd’origine, jamais changé' + (feminin ? 'es' : 's'), origine: true }) } : null;
  const electrique: Rapide | null = ligne.cle === 'vidange' && ligne.statut === 'inconnu' && !essentiel.voiture?.energie && !essentiel.voiture?.deuxRoues ? { cle: 'el', libelle: 'Électrique : pas de vidange', faire: () => void (async () => {
    setEnCours(true);
    try { await api.entretienFait(vehiculeId, { type: 'energie', energie: 'EL' }); notifier({ type: 'ok', serie: 'essentiel', titre: 'Voiture électrique : pas de vidange' }); apres(); rafraichir(); } catch (err) { setErreur((err as Error).message); setEnCours(false); }
  })() } : null;
  const tousMois = (usure ? [0, 1, 3, 6, 9, 12, 24, 36, 60] : [0, 1, 3, 6, 9, 12, 24]).filter(apresMec);
  // Question : trois délais probables et « Je ne sais pas ». Feuille « Fait » : aujourd'hui, hier, il y a un mois.
  const visiblesMois = unToucher ? (ligne.cle === 'vidange' ? (neuve ? [6, 12] : [6, 12, 24]) : ligne.cle === 'pneus' ? [6, 12, 36] : (origine ? [12, 36] : [12, 36, 60])).filter(apresMec) : [];
  const rapides: Rapide[] = (unToucher
    ? [...(neuve ? [neuve] : []), ...visiblesMois.map((m) => parMois(m, libelleMois(m))), ...(ligne.cle === 'plaquettes' && origine ? [origine] : []), ...(nsp ? [nsp] : [])]
    : [parMois(0, 'Aujourd’hui'), { cle: 'hier', libelle: 'Hier', faire: () => void enregistrer(null, { date: hier(), dit: 'hier' }) }, parMois(1, 'Il y a 1 mois')]).slice(0, 4);
  const autres: Rapide[] = [
    ...tousMois.filter((m) => !rapides.some((r) => r.cle === `m${m}`)).map((m) => parMois(m, libelleMois(m))),
    ...(unToucher && ligne.cle === 'pneus' && origine ? [origine] : []),
    ...(!unToucher && nsp ? [nsp] : []),
    ...(electrique ? [electrique] : []),
  ];
  const titreAction = ligne.cle === 'vidange' ? (ligne.statut === 'inconnu' || ligne.sansReponse ? 'À quand remonte la dernière vidange ?' : 'La vidange est faite ? Dites quand.') : ligne.cle === 'ct' ? (limite ? 'Jusqu’à quand est-il valable ?' : 'Quand a-t-il été fait ?') : null;
  return (
    <Feuille titre={voiture ? `${ligne.libelle} · ${voiture}` : ligne.libelle} fermer={fermerSansPerdre}>
      {etape && <p className="petit muet etape-question">Question {etape.n} sur {etape.total}</p>}
      {/* Questions du départ : l'encadré « À renseigner » redirait la question ; seule l'explication reste. */}
      {etape && ligne.statut === 'inconnu' ? <p className="petit muet" style={{ margin: 0 }}>{ligne.detail}</p> : (
        <div className={`essentiel-resume ${ligne.statut}`}>
          <strong>{ligne.quand}</strong>{ligne.restant && <span> · {ligne.restant}</span>}{ligne.aCeRythme && <span> (à votre rythme, {ligne.aCeRythme})</span>}
          <p className="petit">{ligne.detail}</p>
        </div>
      )}

      {ligne.cle === 'ct' && (
        <button type="button" className="bouton feuille-bouton" onClick={() => { fermer(); window.dispatchEvent(new Event('cockpit:photographier')); }}>
          <Camera size={18} /> Photographier le procès-verbal
        </button>
      )}

      <form className="feuille-formulaire essentiel-saisie" onSubmit={enregistrer}>
        {titreAction && <h3>{titreAction}</h3>}
        {/* Essai du 4/12 : quatre choix visibles au plus ; le reste (position, mesure, date exacte, compteur) derrière « Plus précis » ou « Autre date ». */}
        {mode === 'fait' && ligne.cle !== 'ct' && (
          <div className="essentiel-quand-vite" role="group" aria-label={unToucher ? 'C’était quand, à peu près' : 'C’était quand'}>
            {rapides.map((r) => (
              <button key={r.cle} type="button" className="puce-choix" disabled={enCours} onClick={r.faire}>{r.libelle}</button>
            ))}
          </div>
        )}
        {limite && (
          // Comme sur la vignette du pare-brise : l’année puis le mois. Les mois sont toujours là et la ligne d’aide a sa place d’avance :
          // rien ne bouge entre deux appuis (essai du 4/12 : un appui visant « mars » tombait sur « sept. »).
          <div className="essentiel-vignette" role="group" aria-label="Mois et année de la vignette">
            <div className="essentiel-quand-vite" role="group" aria-label="Année">
              {[0, 1, 2].map((n) => { const an = Number(aujourdhui.slice(0, 4)) + n; return <button key={an} type="button" className="puce-choix" disabled={enCours} aria-pressed={anVignette === an} onClick={() => choisirVignette(an, moisVignette)}>{an}</button>; })}
            </div>
            <div className="essentiel-mois" role="group" aria-label="Mois">
              {MOIS_COURTS.map((m, i) => <button key={m} type="button" className="puce-choix" disabled={enCours} aria-pressed={moisVignette === i + 1} onClick={() => choisirVignette(anVignette, i + 1)}>{m}</button>)}
            </div>
            <p className="date-lisible essentiel-vignette-dit" aria-live="polite">{auMoisCt ? `Valable jusqu’au ${finDuMois(date)}. Rappel dès le 1er ${MOIS_LONGS[Number(date.slice(5, 7)) - 1]}.` : 'Touchez l’année puis le mois.'}</p>
          </div>
        )}
        {ligne.cle === 'ct' && !limite && (
          // Contrôle passé : la date fixe une échéance légale, donc seulement des réponses exactes, d’un toucher.
          <div className="essentiel-quand-vite" role="group" aria-label="C’était quand">
            {([[aujourdhui, 'Aujourd’hui'], [hier(), 'Hier']] as const).map(([jour, libelle]) => (
              <button key={libelle} type="button" className="puce-choix" disabled={enCours} aria-pressed={plus && date === jour} onClick={() => (plus ? changerDate(jour) : void enregistrer(null, { date: jour, dit: libelle.toLowerCase() }))}>{libelle}</button>
            ))}
          </div>
        )}
        {!plus && (
          <button type="button" className="bouton discret petit essentiel-plus-precis" aria-expanded={false} disabled={enCours} onClick={() => setPlus(true)}>{unToucher ? 'Plus précis' : 'Autre date'}</button>
        )}
        {plus && (
          <div className="essentiel-plus">
            {usure && (
              <>
                <Segments nom="Ce que vous indiquez" valeur={mode} changer={setMode} choix={[['fait', feminin ? 'Changées' : 'Changés'], ['mesure', feminin ? 'Mesurées' : 'Mesurés'], ['ok', feminin ? 'Vues, bonnes' : 'Vus, bons']]} />
                <Segments nom="Où" valeur={sansOu || ouADire ? ('' as typeof ou) : ou} changer={(v) => { setOu(v); setOuTouche(true); }} choix={[['avant', 'Avant'], ['arriere', 'Arrière'], ['tous', ligne.cle === 'pneus' ? (essentiel.voiture?.deuxRoues ? 'Les 2' : 'Les 4') : 'Avant et arrière']]} />
              </>
            )}
            {usure && mode === 'mesure' && (
              <label className="champ-etiquete">{ligne.cle === 'pneus' ? 'Profondeur des rainures, au plus bas (mm)' : 'Épaisseur restante des plaquettes, au plus bas (mm)'}
                <input className="champ" inputMode="decimal" required value={mm} placeholder={ligne.cle === 'pneus' ? 'Ex. 4,5' : 'Ex. 6'} onChange={(e) => setMm(e.target.value)} />
              </label>
            )}
            {usure && mode !== 'fait' && (
              <div className="essentiel-quand-vite" role="group" aria-label={mode === 'ok' ? (feminin ? 'Vues quand' : 'Vus quand') : 'Mesuré quand'}>
                {([[aujourdhui, 'Aujourd’hui'], [hier(), 'Hier']] as const).map(([jour, libelle]) => (
                  <button key={libelle} type="button" className="puce-choix" disabled={enCours} aria-pressed={date === jour} onClick={() => changerDate(jour)}>{libelle}</button>
                ))}
              </div>
            )}
            {ligne.cle === 'ct' && (
              <Segments nom="Ce que vous indiquez" valeur={ctMode} changer={(v) => { setCtMode(v); setErreur(''); setDate(''); setAnVignette(null); setMoisVignette(null); }} choix={[['limite', 'Valable jusqu’au'], ['passe', 'Fait le']]} />
            )}
            {kmAvant && (
              <label className="champ-etiquete">Compteur ce jour-là (km)
                <input className="champ" inputMode="numeric" value={km} placeholder="Facultatif" onFocus={(e) => { if (!kmTouche) e.currentTarget.select(); }} onChange={(e) => { setKm(e.target.value); setKmTouche(true); }} />
                <span className="date-lisible">{parKm ? 'Touchez une réponse, ou « Enregistrer » : la date sera estimée d’après vos relevés.' : 'Puis touchez une réponse.'}</span>
              </label>
            )}
            {mode === 'fait' && ligne.cle !== 'ct' && autres.length > 0 && (
              <div className="essentiel-quand-vite" role="group" aria-label="Autres réponses">
                {autres.map((r) => (
                  <button key={r.cle} type="button" className="puce-choix" disabled={enCours} onClick={r.faire}>{r.libelle}</button>
                ))}
              </div>
            )}
            {ligne.cle === 'ct' && !limite && (
              <label className="essentiel-case">
                <input type="checkbox" checked={cvDemandee} disabled={enCours} onChange={(e) => { setCvDemandee(e.target.checked); setErreur(''); setQuestionCv(''); setQuestionCvPassee(''); }} />
                <span>Une contre-visite a été demandée <span className="muet">(le centre vous a demandé de revenir après réparation ; « favorable avec défaillances mineures » n’en est pas une : ne cochez pas)</span></span>
              </label>
            )}
            {ligne.cle === 'ct' && !limite && (
              // Seulement le mois en tête : l’année puis le mois. Le 1er est retenu (la validité part un peu plus tôt, jamais trop tard).
              // Les mois sont toujours affichés : rien ne bouge entre deux appuis.
              <div className="essentiel-vignette" role="group" aria-label="Mois et année du contrôle">
                <div className="essentiel-quand-vite" role="group" aria-label="Année du contrôle">
                  {[2, 1, 0].map((n) => { const an = Number(aujourdhui.slice(0, 4)) - n; return <button key={an} type="button" className="puce-choix" disabled={enCours} aria-pressed={anVignette === an} onClick={() => choisirVignette(an, moisVignette && `${an}-${String(moisVignette).padStart(2, '0')}-01` <= aujourdhui ? moisVignette : null)}>{an}</button>; })}
                </div>
                <div className="essentiel-mois" role="group" aria-label="Mois du contrôle">
                  {MOIS_COURTS.map((m, k) => <button key={m} type="button" className="puce-choix" disabled={enCours || !anVignette || `${anVignette}-${String(k + 1).padStart(2, '0')}-01` > aujourdhui} aria-pressed={moisVignette === k + 1} onClick={() => choisirVignette(anVignette, k + 1)}>{m}</button>)}
                </div>
              </div>
            )}
            <div className="essentiel-champs">
              <label className="champ-etiquete">{ligne.cle === 'ct' && !limite ? 'Date exacte' : 'Date exacte'}
                {/* Au mois (vignette) : la date se dit au-dessus, au mois ; le champ ne montre pas un « 1er » que personne n’a dit. */}
                <input className="champ" type="date" lang="fr" {...(limite ? {} : { max: aujourdhui })} value={limite && auMoisCt ? '' : date} onChange={(e) => changerDate(e.target.value)}
                  onInvalid={(e) => { e.preventDefault(); setErreur('Cette date est dans le futur : indiquez le jour où cela a été fait.'); }} />
                {date && date !== aujourdhui && !(limite && auMoisCt) && <span className="date-lisible">{datePuce === date ? `À peu près : ${new Date(`${date}T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}` : auMoisCt ? `En ${new Date(`${date}T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })} (compté du 1er, par prudence)` : dateLongue(date)}</span>}
                {date === aujourdhui && <span className="date-lisible">Aujourd’hui</span>}
              </label>
              {ligne.cle !== 'ct' && !kmAvant && (
                <label className="champ-etiquete">Compteur (km)
                  <input className="champ" inputMode="numeric" value={km} placeholder={date === aujourdhui ? environ : 'Facultatif'} onFocus={(e) => { if (!kmTouche) e.currentTarget.select(); }} onChange={(e) => { setKm(e.target.value); setKmTouche(true); }} />
                  <span className="date-lisible">{!kmTouche && km && date === aujourdhui ? 'Dernier relevé connu' : km ? '' : 'Pour un rappel plus juste'}</span>
                </label>
              )}
            </div>
            {ligne.cle === 'ct' && essentiel.voiture?.utilitaire && <p className="petit" style={{ margin: 0 }}>Utilitaire : contrôle technique tous les 2 ans, comme une voiture, et un contrôle pollution complémentaire un an après chaque contrôle (sauf électrique, hydrogène ou gaz). Les rappels en tiennent compte.</p>}
            {ligne.cle === 'ct' && !limite && <p className="petit muet" style={{ margin: 0 }}>{cvDemandee ? 'Indiquez la date du contrôle : la contre-visite est à passer dans les deux mois. Une fois faite, indiquez-la ici avec sa date.' : 'Il y a eu une contre-visite ? Indiquez la date du premier contrôle et cochez la case : la validité part de ce contrôle-là.'}</p>}
            {ligne.cle === 'ct' && (ligne.statut === 'inconnu' || ligne.restant === 'déjà passé ?') && essentiel.voiture && !essentiel.voiture.miseEnCirculation && <button className="bouton feuille-bouton" type="button" disabled={enCours} onClick={() => setVersVoiture((n) => n + 1)}>Jamais passé : voiture de moins de 4 ans</button>}
          </div>
        )}
        {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
        {!limite && questionCv !== '' && questionCv === date && erreur && (
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="bouton" disabled={enCours} onClick={() => { setQuestionCv(''); void enregistrer(null, undefined, false, 'contre-visite'); }}>Oui, c’est la contre-visite</button>
            <button type="button" className="bouton discret" disabled={enCours} onClick={() => { setQuestionCv(''); void enregistrer(null, undefined, false, 'nouveau'); }}>Non, un nouveau contrôle</button>
            {/* Une faute de frappe sur la date (10 avril pour 12 avril) : ni contre-visite ni nouveau contrôle, une correction. */}
            <button type="button" className="bouton discret" disabled={enCours} onClick={() => { setQuestionCv(''); void enregistrer(null, undefined, false, 'correction'); }}>Je corrige la date</button>
          </div>
        )}
        {!limite && cvDemandee && questionCvPassee !== '' && questionCvPassee === date && erreur && (
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="bouton" disabled={enCours} onClick={() => { setQuestionCvPassee(''); void enregistrer(null, undefined, false, 'cv-passee'); }}>Oui, elle est passée</button>
            <button type="button" className="bouton discret" disabled={enCours} onClick={() => { setQuestionCvPassee(''); void enregistrer(null, undefined, false, 'cv-attente'); }}>Non, pas encore</button>
            {/* Sans savoir, le contrôle reste noté : par prudence il est compté comme sans contre-visite (un contrôle complet à repasser), plutôt que perdu. */}
            <button type="button" className="bouton discret" disabled={enCours} onClick={() => { setQuestionCvPassee(''); void enregistrer(null, undefined, false, 'cv-inconnue'); }}>Je ne sais pas</button>
          </div>
        )}
        {limite && passeConfirmee !== '' && passeConfirmee === date && erreur && (
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="bouton" disabled={enCours} onClick={() => { setCtMode('passe'); setErreur(''); setPasseConfirmee(''); }}>Oui, fait ce jour-là</button>
            <button type="button" className="bouton discret" disabled={enCours} onClick={() => void enregistrer(null, undefined, true)}>Non, il est périmé depuis</button>
          </div>
        )}
        {(plus || limite) && (
          <button className="bouton primaire feuille-bouton" type="submit" disabled={enCours} onClick={(e) => { if (etape && etape.n > 1 && Date.now() - ouverteLe.current < 500) e.preventDefault(); }}>
            {enCours ? <Loader2 size={18} className="tourne" /> : <Check size={18} />} {usure && mode === 'mesure' ? 'Enregistrer la mesure' : 'Enregistrer'}
          </button>
        )}
        {/* Premier contrôle dont la date est passée (« déjà passé ? ») : la ligne est orange, mais la question reste ouverte. */}
        {(ligne.statut === 'inconnu' || ligne.restant === 'déjà passé ?') && ligne.cle === 'ct' && (
          <>
            {/^Dû au plus tard/.test(ligne.quand) && <button className="bouton feuille-bouton" type="button" disabled={enCours} onClick={() => void neSaitPas('ct-jamais')}>Pas encore passé</button>}
            {!(questionCvPassee !== '' && erreur) && <button className="bouton feuille-bouton" type="button" disabled={enCours} onClick={() => void neSaitPas()}>Je ne sais pas</button>}
          </>
        )}
        {suivante && (
          <button className="bouton discret feuille-bouton" type="button" disabled={enCours} onClick={suivante}>{reste > 0 ? `Passer (encore ${reste} question${reste > 1 ? 's' : ''})` : 'Passer'}</button>
        )}
      </form>

      {ligne.cle === 'ct' && essentiel.voiture && <MaVoiture vehiculeId={vehiculeId} voiture={essentiel.voiture} ouvrir={versVoiture} />}
      {ligne.cle === 'ct' && !etape && concerneParAge(essentiel.voiture?.miseEnCirculation) && <RappelAirbag vin={essentiel.voiture?.vin} anneeInconnue={!essentiel.voiture?.miseEnCirculation} />}

      {/* Essai du 4/12 : le rythme du rappel se règle dans Réglages, et « Me prévenir » est sur l’accueil ; la feuille « Fait » ne porte que la date. */}
      {usure && <p className="petit muet essentiel-source">{essentiel.source}</p>}
    </Feuille>
  );
}

/**
 * Le rythme du rappel de vidange, réglable hors de la feuille (page Réglages) :
 * mêmes choix que dans la feuille de la vidange, enregistrés pour la voiture donnée.
 */
export function ReglageVidange({ vehiculeId }: { vehiculeId: string }) {
  const { rafraichir } = useApp();
  const [repere, setRepere] = useState<{ mois: number | null; km: number | null; personnel: boolean } | null | undefined>(undefined);
  const [kmAutre, setKmAutre] = useState('');
  const [erreur, setErreur] = useState('');
  const charger = () => api.cockpit(vehiculeId).then((d) => setRepere(d.essentiel?.lignes.find((l) => l.cle === 'vidange')?.repere ?? null)).catch(() => setRepere(null));
  useEffect(() => { void charger(); }, [vehiculeId]);
  const regler = async (mois: number | null, km: number | null) => {
    try {
      await api.definirIntervalle(vehiculeId, 'vidange', mois ? String(mois) : '', km ? String(km) : '');
      setErreur('');
      await charger();
      rafraichir();
    } catch (err) { setErreur((err as Error).message); }
  };
  if (repere === undefined) return null;
  // Voiture électrique ou vidange sans rythme connu : rien à régler.
  if (!repere) return <p className="petit muet">Pas de rappel de vidange pour cette voiture.</p>;
  return (
    <div className="feuille-formulaire reglage-vidange">
      <Segments nom="Tous les combien de kilomètres" valeur={String(repere.km ?? '')} changer={(v) => void regler(repere.mois, Number(v))} choix={KM_VIDANGE.map((k) => [String(k), `${kmFr(k)} km`])} />
      <Segments nom="Ou tous les combien de temps" valeur={String(repere.mois ?? '')} changer={(v) => void regler(Number(v), repere.km)} choix={MOIS_VIDANGE.map((m) => [String(m), m === 12 ? 'ou 1 an' : 'ou 2 ans'])} />
      <form className="essentiel-rappel-autre" onSubmit={(e) => { e.preventDefault(); const n = Number(kmAutre.replace(/\D/g, '')); if (n > 0) { void regler(repere.mois, n); setKmAutre(''); } }}>
        <label className="champ-etiquete">Autre valeur (km)
          <input className="champ" inputMode="numeric" value={kmAutre} placeholder="Ex. 25 000" onChange={(e) => setKmAutre(e.target.value)} />
        </label>
        <button className="bouton" type="submit" disabled={!/\d/.test(kmAutre)}>Appliquer</button>
      </form>
      {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
    </div>
  );
}
