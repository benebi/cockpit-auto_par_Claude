import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArchiveRestore, ChevronDown, DatabaseBackup, Download, Eye, EyeOff, History, KeyRound, Loader2, TriangleAlert } from 'lucide-react';
import { api, APPAREIL, dateFr, LOCAL, type Instantane } from '../api';
import { useApp } from '../contexte';
import { Feuille } from './Feuilles';
import {
  chiffrerSauvegarde, dechiffrerSauvegarde, estChiffree, EXTENSION_CHIFFREE, LONGUEUR_MIN_MOT_DE_PASSE, MotDePasseIncorrect, problemeMotDePasse,
} from '../../../src/chiffrement';

type Restauration = { nbEntrees: number; nbFichiers: number; creeLe: string };

/** Champ mot de passe avec bouton « afficher » (taper sans voir est pénible sur un téléphone). */
function ChampMotDePasse({ libelle, valeur, changer, nouveau, autoFocus, id }: { libelle: string; valeur: string; changer: (v: string) => void; nouveau?: boolean; autoFocus?: boolean; id: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="champ-etiquete champ-mdp" htmlFor={id}>{libelle}
      <span className="champ-mdp-ligne">
        <input id={id} className="champ" type={visible ? 'text' : 'password'} autoComplete={nouveau ? 'new-password' : 'current-password'} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          autoFocus={autoFocus} value={valeur} onChange={(e) => changer(e.target.value)} />
        <button type="button" className="bouton discret" onClick={() => setVisible(!visible)} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={visible}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}

/** Feuille qui demande le mot de passe d'une sauvegarde protégée, puis la restaure. */
function FeuilleOuvrir({ octets, fermer, reussi }: { octets: Uint8Array; fermer: () => void; reussi: (r: Restauration) => void }) {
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
      reussi(await api.restaurer(new Blob([zip as BlobPart], { type: 'application/zip' })));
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

/** Bouton de restauration d'une sauvegarde complète (espace vide uniquement), protégée ou non. */
export function BoutonRestaurer() {
  const { rafraichir, notifier } = useApp();
  const entree = useRef<HTMLInputElement>(null);
  const [protegee, setProtegee] = useState<Uint8Array | null>(null);
  const reussi = (r: Restauration) => {
    notifier({ type: 'ok', titre: 'Sauvegarde restaurée', texte: `Sauvegarde du ${dateFr(r.creeLe)} : ${r.nbEntrees} entrées du journal et ${r.nbFichiers} originaux, toutes empreintes vérifiées.` });
    rafraichir();
  };
  return (
    <>
      <input ref={entree} type="file" hidden accept={`.zip,${EXTENSION_CHIFFREE},application/zip,application/x-zip-compressed,application/octet-stream`} onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        // Taille contrôlée avant toute lecture du fichier en mémoire.
        if (f.size > 1024 * 1024 * 1024) {
          notifier({ type: 'danger', titre: 'Restauration refusée', texte: 'Sauvegarde trop volumineuse (1 Go maximum).' });
          return;
        }
        try {
          const debut = new Uint8Array(await f.slice(0, 32).arrayBuffer());
          if (estChiffree(debut)) {
            setProtegee(new Uint8Array(await f.arrayBuffer()));
            return;
          }
          reussi(await api.restaurer(f));
        } catch (err) {
          notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as Error).message });
        }
      }} />
      <button className="bouton discret" onClick={() => entree.current?.click()}><ArchiveRestore size={15} /> Restaurer une sauvegarde</button>
      {protegee && <FeuilleOuvrir octets={protegee} fermer={() => setProtegee(null)} reussi={reussi} />}
    </>
  );
}

/** Propose le fichier à l'utilisateur (téléchargement ; sur téléphone, « Enregistrer dans Fichiers »). */
function telecharger(octets: Uint8Array, nom: string) {
  const url = URL.createObjectURL(new Blob([octets as BlobPart], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Feuille de choix du mot de passe, puis enregistrement de la sauvegarde chiffrée. */
function FeuilleProteger({ fermer, fait }: { fermer: () => void; fait: () => void }) {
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
      telecharger(await chiffrerSauvegarde(zip, mdp), `cockpit-sauvegarde-${aujourdhui}-protegee${EXTENSION_CHIFFREE}`);
      fait();
      notifier({ type: 'ok', titre: 'Sauvegarde protégée enregistrée', texte: 'Gardez le mot de passe en lieu sûr : il sera demandé pour la restaurer.' });
      fermer();
    } catch (err) {
      setEnCours(false);
      notifier({ type: 'danger', titre: 'Sauvegarde impossible', texte: (err as Error).message });
    }
  };
  return (
    <Feuille titre="Protéger par un mot de passe" fermer={fermer}>
      <form className="feuille-formulaire" onSubmit={(e) => void valider(e)}>
        <p className="second feuille-aide">Le fichier sera chiffré sur {APPAREIL} : sans le mot de passe, personne ne peut lire vos documents, même si le fichier circule par e-mail ou sur un drive.</p>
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

const CLE_DERNIERE = 'derniere-sauvegarde';
const lireDerniere = () => { try { return localStorage.getItem(CLE_DERNIERE); } catch { return null; } };

function etatSauvegarde(iso: string | null): { texte: string; alerte: boolean } {
  if (!iso) return { texte: `Aucune sauvegarde faite depuis ${APPAREIL}. Si ${LOCAL ? 'le téléphone' : 'l’ordinateur'} est perdu, tout est perdu.`, alerte: true };
  const jours = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  const quand = jours <= 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : `il y a ${jours} jours`;
  return { texte: `Dernière sauvegarde ${quand} (${dateFr(iso)}).`, alerte: jours > 30 };
}

/** Sauvegarde complète en un geste, avec la date de la dernière (mémorisée sur cet appareil). */
export function CarteSauvegarde() {
  const [derniere, setDerniere] = useState(lireDerniere);
  const [proteger, setProteger] = useState(false);
  const etat = etatSauvegarde(derniere);
  const noter = () => {
    const maintenant = new Date().toISOString();
    try { localStorage.setItem(CLE_DERNIERE, maintenant); } catch { /* stockage indisponible */ }
    setDerniere(maintenant);
  };
  return (
    <div className="carte carte-sauvegarde">
      <span className={`sauvegarde-icone ${etat.alerte ? 'alerte' : ''}`} aria-hidden="true"><DatabaseBackup size={26} /></span>
      <h2>Mettez vos données à l’abri</h2>
      <p className={`sauvegarde-etat ${etat.alerte ? 'alerte' : ''}`}>{etat.texte}</p>
      <a className="bouton primaire bouton-large" href="/api/sauvegarde" onClick={noter}><Download size={18} /> Enregistrer une sauvegarde</a>
      <button className="bouton bouton-large" style={{ marginTop: 8 }} onClick={() => setProteger(true)}><KeyRound size={18} /> Avec un mot de passe</button>
      <p className="petit second" style={{ margin: '10px 0 0' }}>
        Un seul fichier avec tous vos documents. Rangez-le dans Fichiers, un drive ou envoyez-le-vous par e-mail : il se restaure sur un autre {LOCAL ? 'téléphone' : 'appareil'}, après vérification de chaque fichier. Sans mot de passe, il contient vos documents en clair ; avec, il est chiffré et illisible sans lui.
      </p>
      <div className="ligne" style={{ justifyContent: 'center', marginTop: 8 }}><BoutonRestaurer /></div>
      {proteger && <FeuilleProteger fermer={() => setProteger(false)} fait={noter} />}
    </div>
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
      {liste && !liste.length && <p className="petit muet" style={{ margin: 0 }}>Aucun instantané pour l'instant : le premier sera pris à la prochaine modification.</p>}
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
