import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArchiveRestore, ChevronDown, DatabaseBackup, Download, Eye, EyeOff, History, KeyRound, Loader2, TriangleAlert } from 'lucide-react';
import { api, APPAREIL, dateFr, LOCAL, type Instantane } from '../api';
import { useApp } from '../contexte';
import { Feuille } from './Feuilles';
import {
  chiffrerSauvegarde, dechiffrerSauvegarde, estChiffree, EXTENSION_CHIFFREE, LONGUEUR_MIN_MOT_DE_PASSE, MotDePasseIncorrect, problemeMotDePasse,
} from '../../../src/chiffrement';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { EVENEMENT_FICHIER_PRODUIT, remettre } from '../telechargement';
import { phraseVerifiee, PHRASE_ILLISIBLE, relireSauvegarde, type SauvegardeVerifiee } from '../relireSauvegarde';
import { demanderProtection, etatProtection, surProtection, type EtatProtection } from '../protection';

/**
 * Protection des données contre l'effacement par le navigateur, dite telle qu'elle est (version téléphone) :
 * stockage persistant accordé ou non, règle des 7 jours de Safari hors écran d'accueil, navigation privée.
 */
export function EtatProtectionDonnees() {
  const [etat, setEtat] = useState<EtatProtection | null>(null);
  const [demande, setDemande] = useState(false);
  const [refus, setRefus] = useState(false);
  useEffect(() => {
    const lire = () => { void etatProtection().then(setEtat).catch(() => setEtat(null)); };
    lire();
    return surProtection(lire);
  }, []);
  if (!etat) return null;
  const ios7jours = etat.ios && !etat.installee;
  const protege = etat.persiste === true && !ios7jours && !etat.espaceReduit;
  const mo = (o: number) => `${Math.max(1, Math.round(o / 1_048_576)).toLocaleString('fr-FR')} Mo`;
  return (
    <div className={`protection-donnees ${protege ? 'ok' : 'alerte'}`} role="status" data-persiste={String(etat.persiste)}>
      <strong className="ligne" style={{ gap: 6 }}>
        {protege ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
        {protege ? 'Données protégées sur cet appareil' : ios7jours ? 'Ajoutez l’application à l’écran d’accueil' : 'Une sauvegarde est votre vraie protection'}
      </strong>
      {ios7jours && <p><strong>Sur iPhone et iPad, dans Safari :</strong> tout est effacé après 7 jours sans ouvrir l’application. Ajoutez-la à l’écran d’accueil (bouton Partager, puis « Sur l’écran d’accueil ») et ouvrez-la depuis son icône.</p>}
      {etat.espaceReduit && <p>Très peu d’espace disponible : c’est sans doute une fenêtre de navigation privée, dont tout disparaît à la fermeture.</p>}
      {!protege && !ios7jours && !etat.espaceReduit && <p>Le navigateur peut effacer les données s’il manque de place.</p>}
      <details className="pourquoi-action">
        <summary>{protege ? 'Détails' : 'Pourquoi ?'} <ChevronDown size={14} aria-hidden="true" /></summary>
        <div className="protection-details">
          {etat.persiste === true && <p>Le navigateur s’est engagé à ne pas les effacer pour faire de la place.</p>}
          {etat.persiste === false && <p>Le navigateur accorde en général la protection contre l’effacement une fois l’application installée.</p>}
          {etat.persiste === null && <p>Ce navigateur ne dit pas s’il peut les effacer pour faire de la place.</p>}
          {etat.usage !== null && etat.quota !== null && <p className="petit second">{mo(etat.usage)} utilisés sur {mo(etat.quota)} disponibles pour l’application.</p>}
          {etat.persiste === false && (
            <button className="bouton petit" disabled={demande} onClick={() => { setDemande(true); setRefus(false); void demanderProtection().then((ok) => setRefus(!ok)).finally(() => setDemande(false)); }}>Demander la protection</button>
          )}
          {refus && <p className="petit" role="status">Le navigateur n’a pas accordé la protection pour l’instant. Il l’accorde en général une fois l’application installée ou ouverte régulièrement.</p>}
          {!protege && <p className="petit second">Dans tous les cas, une sauvegarde rangée ailleurs reste la seule protection contre la perte du téléphone.</p>}
        </div>
      </details>
    </div>
  );
}

const CLE_DERNIERE = 'derniere-sauvegarde';
const lireDerniere = () => { try { return localStorage.getItem(CLE_DERNIERE); } catch { return null; } };

type ResultatRestauration = { nbEntrees: number; nbFichiers: number; creeLe: string };

/** Champ mot de passe avec bouton « afficher » (taper sans voir est pénible sur un téléphone). */
function ChampMotDePasse({ libelle, valeur, changer, nouveau, autoFocus, id }: { libelle: string; valeur: string; changer: (v: string) => void; nouveau?: boolean; autoFocus?: boolean; id: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="champ-etiquete champ-mdp" htmlFor={id}>{libelle}
      <span className="champ-mdp-ligne">
        <input id={id} aria-label={libelle} className="champ" type={visible ? 'text' : 'password'} autoComplete={nouveau ? 'new-password' : 'current-password'} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          autoFocus={autoFocus} value={valeur} onChange={(e) => changer(e.target.value)} />
        <button type="button" className="bouton discret" onClick={() => setVisible(!visible)} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={visible}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}

/** Feuille qui demande le mot de passe d'une sauvegarde protégée, puis la restaure. */
function FeuilleOuvrir({ octets, fermer, installer }: { octets: Uint8Array; fermer: () => void; installer: (zip: Blob) => Promise<void> }) {
  const { notifier } = useApp();
  const [mdp, setMdp] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (!mdp || enCours) return;
    setEnCours(true);
    setErreur(null);
    let zip: Uint8Array;
    try {
      zip = await dechiffrerSauvegarde(octets, mdp);
    } catch (err) {
      setEnCours(false);
      setErreur(err instanceof MotDePasseIncorrect ? err.message : (err as Error).message);
      return;
    }
    try {
      await installer(new Blob([zip as BlobPart], { type: 'application/zip' }));
    } catch (err) {
      notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as Error).message });
    }
    fermer();
  };
  return (
    <Feuille titre="Sauvegarde protégée" fermer={fermer}>
      <form className="feuille-formulaire" onSubmit={(e) => void valider(e)}>
        <p className="second feuille-aide">Cette sauvegarde est protégée par un mot de passe. Saisissez celui choisi au moment de l’enregistrer.</p>
        <ChampMotDePasse id="mdp-ouvrir" libelle="Mot de passe" valeur={mdp} changer={(v) => { setMdp(v); setErreur(null); }} autoFocus />
        {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
        <button type="submit" className="bouton primaire feuille-bouton" disabled={!mdp || enCours}>
          {enCours ? <><Loader2 size={18} className="tourne" /> Ouverture…</> : <><ArchiveRestore size={18} /> Ouvrir et restaurer</>}
        </button>
        <button type="button" className="bouton feuille-bouton" onClick={fermer}>Annuler</button>
      </form>
    </Feuille>
  );
}

const EVENEMENT_RESTAURER = 'cockpit:restaurer';
/** Un fichier de sauvegarde se reconnaît à son nom : « .zip » ou, protégé par mot de passe, « .cockpit ». */
export const estFichierSauvegarde = (f: { name: string }) => /\.zip$/i.test(f.name) || f.name.toLowerCase().endsWith(EXTENSION_CHIFFREE);
/** Demande la restauration d'un fichier, d'où qu'il vienne (bouton, « Charger un document », partage depuis une autre appli). */
export const demanderRestauration = (f: File) => { window.dispatchEvent(new CustomEvent(EVENEMENT_RESTAURER, { detail: f })); };

/**
 * La restauration, présente une seule fois dans l'application. Sur un téléphone où il n'y a aucune voiture à soi
 * (appli neuve, démo, voiture créée puis annulée), la sauvegarde s'installe sans question. S'il y a déjà une voiture,
 * rien n'est remplacé sans un accord explicite, et seulement après vérification complète de la sauvegarde.
 */
export function Restauration() {
  const { rafraichir, notifier } = useApp();
  const [protegee, setProtegee] = useState<Uint8Array | null>(null);
  const [remplacer, setRemplacer] = useState<{ zip: Blob; contenu: string } | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Une restauration à la fois : un second fichier choisi pendant la première n'est pas lancé par-dessus.
  const occupe = useRef(false);
  const reussi = async (r: ResultatRestauration) => {
    const jour = /^\d{4}-\d{2}-\d{2}/.test(String(r.creeLe)) ? String(r.creeLe).slice(0, 10) : null;
    // Le fichier qui vient de servir est une sauvegarde valable, rangée hors de ce téléphone : sa date vaut ici aussi.
    try {
      const connue = lireDerniere();
      if (jour && (!connue || connue.slice(0, 10) < jour)) localStorage.setItem(CLE_DERNIERE, new Date(`${jour}T12:00:00`).toISOString());
    } catch { /* stockage indisponible */ }
    let voitures = 0;
    try { voitures = (await api.vehicules()).vehicules.length; } catch { /* le message se passe du compte */ }
    const quoi = voitures > 1 ? `Vos ${voitures} voitures, leurs échéances et leurs documents sont là` : voitures === 1 ? 'Votre voiture, ses échéances et ses documents sont là' : 'Vos documents sont là';
    // Nouveau téléphone : les notifications ne voyagent pas avec la sauvegarde ; on le dit tout de suite.
    const { estNatif } = await import('../natif/pont');
    const { etatNotifications } = await import('../notifications');
    const aReactiver = estNatif() && (await etatNotifications().catch(() => 'actives')) !== 'actives';
    notifier({ type: 'ok', titre: 'Tout est revenu', texte: `${quoi}${jour ? `, tels qu’à la sauvegarde du ${dateFr(jour)}` : ''}. Chaque fichier a été vérifié.${aReactiver ? ' Réactivez les notifications sur ce téléphone : Réglages, « Activer les notifications ».' : ''}` });
    rafraichir();
    if (LOCAL) window.location.hash = '/cockpit';
  };
  const refuser = (err: unknown) => notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as Error).message });
  const installer = async (zip: Blob) => {
    const { vehicules, vide, demo } = await api.vehicules();
    if (vide || !LOCAL) { await reussi(await api.restaurer(zip)); return; }
    // Il y a déjà quelque chose sur ce téléphone. La sauvegarde est vérifiée en entier avant toute question :
    // un fichier qui n'en est pas une est refusé ici, sans jamais proposer d'effacer quoi que ce soit.
    await api.verifierSauvegarde(zip);
    const siennes = vehicules.filter((v) => !v.demo);
    const documents = demo?.documentsPerso ?? 0;
    // Rien à soi (démo seule, voiture créée puis annulée) : la sauvegarde s'installe sans question.
    if (!siennes.length && !documents) { await reussi(await api.remplacerParSauvegarde(zip)); return; }
    const noms = siennes.map((v) => [v.marque, v.modele, v.plaque].filter(Boolean).join(' ') || 'une voiture sans nom');
    setRemplacer({ zip, contenu: siennes.length ? `${siennes.length > 1 ? `${siennes.length} voitures` : 'une voiture'} (${noms.join(', ')})` : `${documents > 1 ? `${documents} documents ou notes` : 'un document ou une note'}` });
  };
  useEffect(() => {
    const surDemande = (e: Event) => {
      const f = (e as CustomEvent<File>).detail;
      if (occupe.current) { notifier({ type: 'attention', titre: 'Restauration déjà en cours', texte: 'Attendez qu’elle se termine.' }); return; }
      occupe.current = true;
      void (async () => {
        // Taille contrôlée avant toute lecture du fichier en mémoire.
        if (f.size > 1024 * 1024 * 1024) throw new Error('Sauvegarde trop volumineuse (1 Go maximum).');
        const debut = new Uint8Array(await f.slice(0, 32).arrayBuffer());
        if (estChiffree(debut)) setProtegee(new Uint8Array(await f.arrayBuffer()));
        else await installer(f);
      })().catch(refuser).finally(() => { occupe.current = false; });
    };
    window.addEventListener(EVENEMENT_RESTAURER, surDemande);
    return () => window.removeEventListener(EVENEMENT_RESTAURER, surDemande);
  });
  return (
    <>
      {protegee && <FeuilleOuvrir octets={protegee} fermer={() => setProtegee(null)} installer={installer} />}
      {remplacer && (
        <Feuille titre="Remplacer ce qui est sur ce téléphone ?" fermer={() => { if (!enCours) setRemplacer(null); }}>
          <div className="feuille-formulaire">
            <p className="second feuille-aide">
              {APPAREIL.charAt(0).toUpperCase() + APPAREIL.slice(1)} contient déjà <strong>{remplacer.contenu}</strong>. Une sauvegarde ne se mélange pas avec ce qui existe : elle le remplace.
            </p>
            <div className="encart-attention"><TriangleAlert size={18} aria-hidden="true" />
              <span><strong>Ce qui est sur {APPAREIL} sera effacé</strong>, puis remplacé par le contenu de la sauvegarde. Elle vient d’être vérifiée en entier.</span>
            </div>
            <button type="button" className="bouton danger-plein feuille-bouton" disabled={enCours} onClick={() => {
              setEnCours(true);
              void api.remplacerParSauvegarde(remplacer.zip).then(reussi)
                .catch((err) => { notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as { apresEffacement?: boolean }).apresEffacement ? (err as Error).message : `${(err as Error).message} Rien n’a été effacé.` }); rafraichir(); })
                .finally(() => { setEnCours(false); setRemplacer(null); });
            }}>
              {enCours ? <><Loader2 size={18} className="tourne" /> Remplacement…</> : <><ArchiveRestore size={18} /> Remplacer par la sauvegarde</>}
            </button>
            <button type="button" className="bouton feuille-bouton" disabled={enCours} onClick={() => setRemplacer(null)}>Garder ce qui est là</button>
          </div>
        </Feuille>
      )}
    </>
  );
}

/** Bouton de restauration d'une sauvegarde complète, protégée ou non. */
export function BoutonRestaurer({ libelle = 'Restaurer une sauvegarde' }: { libelle?: string }) {
  const entree = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={entree} type="file" hidden accept={`.zip,${EXTENSION_CHIFFREE},application/zip,application/x-zip-compressed,application/octet-stream`} onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) demanderRestauration(f);
      }} />
      <button className="bouton discret" onClick={() => entree.current?.click()}><ArchiveRestore size={15} /> {libelle}</button>
    </>
  );
}

/** Propose le fichier à l'utilisateur (feuille de partage sur iPhone, sinon téléchargement ; voir telechargement.ts). */
function telecharger(octets: Uint8Array, nom: string) {
  void remettre(new File([octets as BlobPart], nom, { type: 'application/octet-stream' }));
}

/** Feuille de choix du mot de passe, puis enregistrement de la sauvegarde chiffrée. */
function FeuilleProteger({ fermer, fait }: { fermer: () => void; fait: (v: SauvegardeVerifiee | null) => void }) {
  const { notifier } = useApp();
  const [mdp, setMdp] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [compris, setCompris] = useState(false);
  const [tente, setTente] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const probleme = problemeMotDePasse(mdp, confirmation);
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    setTente(true);
    if (probleme || !compris || enCours) return;
    setEnCours(true);
    try {
      const { zip, aujourdhui } = await api.sauvegardeBrute();
      const chiffree = await chiffrerSauvegarde(zip, mdp);
      telecharger(chiffree, `cockpit-sauvegarde-${aujourdhui}-protegee${EXTENSION_CHIFFREE}`);
      // Relue aussitôt, avec le mot de passe choisi : on sait qu'elle s'ouvrira et ce qu'elle contient.
      let verification: SauvegardeVerifiee | null = null;
      try { verification = await relireSauvegarde(chiffree, mdp); } catch { /* dite plus bas */ }
      fait(verification);
      if (verification) notifier({ type: 'ok', titre: phraseVerifiee(verification), texte: 'Sauvegarde protégée. Gardez le mot de passe en lieu sûr : il sera demandé pour la restaurer.' });
      else notifier({ type: 'danger', titre: 'Sauvegarde à refaire', texte: PHRASE_ILLISIBLE });
      fermer();
    } catch (err) {
      setEnCours(false);
      notifier({ type: 'danger', titre: 'Sauvegarde impossible', texte: (err as Error).message });
    }
  };
  return (
    <Feuille titre="Protéger par un mot de passe" fermer={fermer}>
      <form className="feuille-formulaire" onSubmit={(e) => void valider(e)}>
        <p className="second feuille-aide">Le fichier est verrouillé sur {APPAREIL} : sans le mot de passe, personne ne peut lire vos documents, même si le fichier voyage par e-mail ou est rangé en ligne.</p>
        <ChampMotDePasse id="mdp-nouveau" libelle={`Mot de passe (${LONGUEUR_MIN_MOT_DE_PASSE} caractères minimum)`} valeur={mdp} changer={setMdp} nouveau autoFocus />
        <ChampMotDePasse id="mdp-confirmation" libelle="Le même, encore une fois" valeur={confirmation} changer={setConfirmation} nouveau />
        {tente && probleme && <p className="erreur-champ" role="alert">{probleme}</p>}
        <div className="encart-attention"><TriangleAlert size={18} aria-hidden="true" />
          <span><strong>Un mot de passe oublié ne se récupère pas.</strong> Il n’est enregistré nulle part : ni sur {APPAREIL}, ni chez nous. Sans lui, la sauvegarde est définitivement illisible.</span>
        </div>
        <label className="case-a-cocher">
          <input type="checkbox" checked={compris} onChange={(e) => setCompris(e.target.checked)} />
          <span>J’ai noté mon mot de passe en lieu sûr</span>
        </label>
        {tente && !compris && !probleme && <p className="erreur-champ" role="alert">Cochez la case pour confirmer que vous avez noté le mot de passe.</p>}
        <button type="submit" className="bouton primaire feuille-bouton" disabled={enCours}>
          {enCours ? <><Loader2 size={18} className="tourne" /> Chiffrement…</> : <><KeyRound size={18} /> Enregistrer la sauvegarde protégée</>}
        </button>
        <button type="button" className="bouton feuille-bouton" onClick={fermer}>Annuler</button>
      </form>
    </Feuille>
  );
}


function etatSauvegarde(iso: string | null): { texte: string; alerte: boolean } {
  if (!iso) return LOCAL
    ? { texte: 'Aucune sauvegarde pour l’instant. Elle vous rend tout si vous perdez ou changez de téléphone.', alerte: false }
    : { texte: `Aucune sauvegarde faite depuis ${APPAREIL}. Si l’ordinateur est perdu, tout est perdu.`, alerte: true };
  const jours = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  const quand = jours <= 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : `il y a ${jours} jours`;
  return { texte: `Dernière sauvegarde ${quand} (${dateFr(iso)}).`, alerte: jours > 30 };
}

/** Sauvegarde complète en un geste, avec la date de la dernière (mémorisée sur cet appareil). */
export function CarteSauvegarde() {
  const { version } = useApp();
  const [derniere, setDerniere] = useState(lireDerniere);
  // Une restauration note la date de la sauvegarde qui vient de servir.
  useEffect(() => setDerniere(lireDerniere()), [version]);
  const [proteger, setProteger] = useState(false);
  // Résultat de la relecture de la sauvegarde qui vient d'être faite : null (rien), contenu, ou illisible.
  const [relue, setRelue] = useState<SauvegardeVerifiee | 'illisible' | null>(null);
  const etat = etatSauvegarde(derniere);
  const noter = () => {
    const maintenant = new Date().toISOString();
    try { localStorage.setItem(CLE_DERNIERE, maintenant); } catch { /* stockage indisponible */ }
    setDerniere(maintenant);
  };
  // Une sauvegarde qui ne se relit pas n'est pas notée comme faite.
  const apresRelecture = (v: SauvegardeVerifiee | null) => { setRelue(v ?? 'illisible'); if (v) noter(); };
  // Téléphone : la date n'est notée qu'une fois le fichier réellement produit et relu (voir telechargement.ts).
  useEffect(() => {
    if (!LOCAL) return;
    const surFichier = (e: Event) => {
      const d = (e as CustomEvent<{ chemin: string; verification?: SauvegardeVerifiee; illisible?: boolean }>).detail;
      if (d?.chemin === '/api/sauvegarde') apresRelecture(d.illisible ? null : d.verification ?? null);
    };
    window.addEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier);
    return () => window.removeEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier);
  }, []);
  return (
    <div className="carte carte-sauvegarde">
      <span className={`sauvegarde-icone ${etat.alerte ? 'alerte' : ''}`} aria-hidden="true"><DatabaseBackup size={26} /></span>
      <h2>Mettez vos données à l’abri</h2>
      <p className={`sauvegarde-etat ${etat.alerte ? 'alerte' : ''}`}>{etat.texte}</p>
      {relue && (
        <p className={`sauvegarde-relue ${relue === 'illisible' ? 'alerte' : 'ok'}`} role="status">
          {relue === 'illisible' ? <TriangleAlert size={16} aria-hidden="true" /> : <ShieldCheck size={16} aria-hidden="true" />}
          <span>{relue === 'illisible' ? PHRASE_ILLISIBLE : phraseVerifiee(relue)}</span>
        </p>
      )}
      {LOCAL && <EtatProtectionDonnees />}
      <a className="bouton primaire bouton-large" href="/api/sauvegarde" onClick={LOCAL ? undefined : noter}><Download size={18} /> Enregistrer une sauvegarde</a>
      <button className="bouton bouton-large" style={{ marginTop: 8 }} onClick={() => setProteger(true)}><KeyRound size={18} /> Avec un mot de passe</button>
      <p className="petit second" style={{ margin: '10px 0 0' }}>
        {LOCAL
          ? 'Un seul fichier avec tous vos documents, à ranger hors du téléphone (Fichiers, en ligne, e-mail). Avec un mot de passe, vous seul pouvez le lire.'
          : 'Un seul fichier avec tous vos documents. Rangez-le dans Fichiers, en ligne, ou envoyez-le-vous par e-mail : il se restaure sur un autre appareil, après vérification de chaque fichier. Sans mot de passe, toute personne qui ouvre le fichier peut lire vos documents ; avec, il est illisible sans lui.'}
      </p>
      <div className="ligne" style={{ justifyContent: 'center', marginTop: 8 }}><BoutonRestaurer /></div>
      {proteger && <FeuilleProteger fermer={() => setProteger(false)} fait={apresRelecture} />}
    </div>
  );
}

/** Les trois situations où la sauvegarde sert, dites simplement. */
export function QuestionsSauvegarde() {
  return (
    <details className="carte repli questions-sauvegarde">
      <summary>
        <span className="ligne" style={{ gap: 8 }}><ShieldCheck size={17} /> Changer de téléphone, téléphone perdu : comment faire</span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <h3>Je change de téléphone</h3>
      <ol>
        <li>Sur l’ancien téléphone, touchez « Enregistrer une sauvegarde » et envoyez-vous le fichier (e-mail, drive, Fichiers).</li>
        <li>Sur le nouveau, ouvrez l’application : sur l’écran d’accueil, touchez « Nouveau téléphone ? Restaurer ma sauvegarde » et choisissez ce fichier.</li>
        <li>Tout revient : voitures, documents, rappels. Chaque fichier est vérifié avant d’être repris.</li>
      </ol>
      <h3>Mon téléphone est perdu ou cassé</h3>
      <p>Vos données n’existent que sur {APPAREIL} : rien n’est envoyé ailleurs, donc nous ne pouvons pas vous les rendre. Seule une sauvegarde rangée hors du téléphone permet de tout retrouver. Refaites-en une de temps en temps, par exemple après chaque passage au garage.</p>
      <h3>L’application s’est vidée toute seule</h3>
      <p>Cela arrive si l’on efface les données de navigation du téléphone, ou sur iPhone après 7 jours sans ouvrir l’application quand elle n’est pas sur l’écran d’accueil. Restaurez votre dernière sauvegarde, puis mettez l’application sur l’écran d’accueil pour l’éviter.</p>
    </details>
  );
}

const taille = (o: number) => (o < 1_048_576 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1_048_576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
const heure = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');

/** Instantanés automatiques gardés sur l'appareil : un par jour d'activité, les 7 derniers. */
export function Instantanes() {
  const { version } = useApp();
  const [liste, setListe] = useState<Instantane[] | null>(null);
  useEffect(() => { api.instantanes().then(setListe).catch(() => setListe([])); }, [version]);
  return (
    <details className="carte repli">
      <summary>
        <span className="ligne" style={{ gap: 8 }}><History size={17} /> Copies automatiques{liste?.length ? ` (${liste.length})` : ''}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <p className="petit second" style={{ marginTop: 0 }}>
        Une copie complète est prise chaque jour où vous modifiez quelque chose, {LOCAL ? 'sur cet appareil' : 'dans le dossier de données de cet ordinateur'} ; les 7 dernières sont gardées. Rien ne sort de l'appareil. Un effacement définitif les supprime toutes, puis en refait une sans le document effacé.
      </p>
      {liste && !liste.length && <p className="petit muet" style={{ margin: 0 }}>Aucun instantané pour l’instant : le premier sera pris à la prochaine modification.</p>}
      {liste && liste.length > 0 && (
        <ul className="liste">
          {liste.map((i) => (
            <li key={i.nom} className="ligne-espacee" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span><span className="chiffre">{dateFr(i.jour)}</span>{i.creeLe && <span className="muet petit"> · mis à jour à {heure(i.creeLe)}</span>}</span>
              <span className="muet petit">{i.nbEntrees} entrées · {taille(i.octets)}</span>
              <a className="bouton petit" href={`/api/instantanes/${i.nom}`} aria-label={`Télécharger l'instantané du ${dateFr(i.jour)}`}><Download size={13} /> Télécharger</a>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
