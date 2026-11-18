import { useEffect, useState } from 'react';
import { BellRing, Camera, Car, CheckCircle2, Eye, Home, Loader2 } from 'lucide-react';
import { demanderQuestionsEssentiel } from '../essentielSuite';
import { api, type LigneEssentiel, type ResultatImport, type ResumeVehicule, type Vehicule } from '../api';
import { useApp } from '../contexte';

/** Types de document au nom féminin : « Carte grise rangée », « Facture rangée »… */
const FEMININS = new Set(['carte_grise', 'facture', 'attestation_assurance', 'texte_libre']);
import { libelleType } from '../importation';
import { ChoixTypeDocument } from './ChoixTypeDocument';
import { dateLongue } from './dates';

/** Code carburant de la carte grise (case P.3), dit en clair. */
const CARBURANTS: Record<string, string> = { ES: 'Essence', GO: 'Diesel', EL: 'Électrique', EH: 'Hybride', EE: 'Hybride rechargeable', HE: 'Hybride', GP: 'GPL', EG: 'Essence et GPL', FE: 'Superéthanol', GN: 'Gaz naturel' };

/** Les marques les plus vendues en France : de quoi répondre d'un geste. */
const MARQUES_COURANTES = ['Renault', 'Peugeot', 'Citroën', 'Dacia', 'Toyota', 'Volkswagen'];

const nom = (v: Pick<ResumeVehicule, 'marque' | 'modele'>) => [v.marque, v.modele].filter(Boolean).join(' ');

/**
 * Juste après un document qui fait apparaître un véhicule nouveau (carte grise, facture, contravention…) :
 * le véhicule est proposé prérempli, plaque corrigeable, et créé d'un geste. Pas de « est-ce bien le vôtre ? » :
 * il est considéré comme le vôtre, « à l'étude avant achat » reste une option discrète.
 * Ensuite : ajouter un autre document, ou aller à l'accueil.
 */
export function SuitePremierDocument({ resultat, ajouter, accueil, fermer, retirer }: {
  resultat: ResultatImport & { vehicule: ResumeVehicule };
  ajouter: () => void;
  accueil: () => void;
  fermer: () => void;
  /** Lecture ratée : le document est retiré sans rien laisser. */
  retirer: () => Promise<void>;
}) {
  const { rafraichir, notifier, ouvrirDocument } = useApp();
  const v = resultat.vehicule;
  const [plaque, setPlaque] = useState(v.plaque ?? '');
  const [etude, setEtude] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [cree, setCree] = useState<ResumeVehicule | null>(null);
  // Premier bénéfice tout de suite : ce que le document a déjà appris à l'appli (une échéance lue, jamais devinée).
  const [connues, setConnues] = useState<LigneEssentiel[] | null>(null);
  useEffect(() => {
    if (!cree) return;
    let vivant = true;
    void api.cockpit(cree.id).then((t) => { if (vivant) setConnues((t.essentiel?.lignes ?? []).filter((l) => l.statut !== 'inconnu')); }).catch(() => { if (vivant) setConnues([]); });
    return () => { vivant = false; };
  }, [cree]);
  const [erreur, setErreur] = useState('');
  // Type du document : celui lu, ou celui que l'utilisateur a choisi quand la lecture ne l'a pas reconnu.
  const [type, setType] = useState(resultat.type);
  const [typeLaisse, setTypeLaisse] = useState(false);
  const inconnu = type === 'inconnu' && !typeLaisse;

  const creer = async () => {
    setEnCours(true);
    setErreur('');
    try {
      const r = await api.identifierVehicule(v.id, plaque, etude ? 'etude' : undefined);
      setCree(r.vehicule ?? { ...v, plaque: plaque || null, confirme: true });
      rafraichir();
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  };

  // Une marque lue qui n'est pas celle de la voiture décrite : ce n'est pas elle, on ne la propose pas.
  const sansAccent = (m: string) => m.normalize('NFD').replace(/[^a-zA-Z0-9 ]/g, '').toLowerCase().trim();
  const memeMarque = (a: string | null, b: string | null) => {
    if (!a || !b) return true;
    const [x, y] = [sansAccent(a), sansAccent(b)];
    // « Citroën » et « CITROEN », « Mercedes » et « MERCEDES-BENZ » : la même marque.
    return x === y || x.startsWith(y) || y.startsWith(x);
  };
  // Voitures décrites à la main, sans plaque ni numéro de série : ce document est peut-être le leur. On le demande,
  // on ne le suppose jamais.
  const [aLaMain, setALaMain] = useState<Vehicule[]>([]);
  useEffect(() => {
    let vivant = true;
    void api.vehicules().then((r) => { if (vivant) setALaMain(r.vehicules.filter((x) => x.id !== v.id && x.confirme && x.usage !== 'etude' && !x.plaque && !x.vin && memeMarque(x.marque, v.marque)).slice(0, 3)); }).catch(() => undefined);
    return () => { vivant = false; };
  }, [v.id]);
  // Rattachement touché par erreur : il se défait depuis l'écran « C'est prêt », tant qu'on y est.
  const [rattachee, setRattachee] = useState<Vehicule | null>(null);
  const detacher = async () => {
    if (!rattachee) return;
    setEnCours(true);
    try {
      await api.defaireReconnaissance(rattachee.id);
      notifier({ type: 'info', titre: 'Rattachement annulé', texte: 'Le document propose de nouveau sa propre voiture, à confirmer dans « Mon garage ».' });
      rafraichir();
      fermer();
    } catch (e) {
      notifier({ type: 'attention', titre: 'Annulation impossible', texte: (e as Error).message });
      setEnCours(false);
    }
  };
  const reconnaitre = async (cible: Vehicule) => {
    setEnCours(true);
    setErreur('');
    try {
      const r = await api.reconnaitreVehicule(v.id, cible.id);
      window.dispatchEvent(new CustomEvent('cockpit:choisir-vehicule', { detail: cible.id }));
      setCree(r.vehicule ?? { ...v, id: cible.id, marque: cible.marque, modele: cible.modele, confirme: true });
      setRattachee(cible);
      rafraichir();
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  };

  const nePasCreer = async () => {
    if (resultat.lotId) await api.annulerLot(resultat.lotId);
    notifier({ type: 'info', titre: 'Aucune voiture créée', texte: 'Le document reste rangé dans vos documents, à classer.' });
    rafraichir();
    fermer();
  };

  const nommer = async (marque: string) => {
    if (!cree) return;
    setEnCours(true);
    try {
      await api.entretienFait(cree.id, { type: 'marque', marque });
      setCree({ ...cree, marque: marque.toUpperCase() });
      rafraichir();
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  };

  if (cree) {
    const titre = nom(cree) || 'Votre voiture';
    return (
      <div className="suite-doc" aria-live="polite">
        <span className="suite-doc-icone ok"><CheckCircle2 size={34} /></span>
        <h2 id="titre-import">C’est prêt !</h2>
        <p className="suite-doc-texte">
          <strong>{titre}</strong>{cree.plaque ? <> · <span className="plaque-mini">{cree.plaque}</span></> : null}
          {etude ? ' est dans vos voitures à l’étude.' : ' est dans votre garage.'}
        </p>
        <p className="petit second">
          {type === 'inconnu' ? 'Document' : libelleType(type)} {type !== 'inconnu' && FEMININS.has(type) ? 'rangée' : 'rangé'}{resultat.nbAppliques + resultat.nbProposes ? ` · ${resultat.nbAppliques + resultat.nbProposes} information${resultat.nbAppliques + resultat.nbProposes > 1 ? 's' : ''} lue${resultat.nbAppliques + resultat.nbProposes > 1 ? 's' : ''}` : ''}.
          {' '}{etude ? 'Ajoutez d’autres papiers pour compléter son suivi : carte grise, factures, contrôle technique, assurance.'
            : connues?.length ? '' : 'Encore une minute : dites quand ont été faits la vidange, le contrôle technique, les plaquettes et les pneus, et l’appli vous préviendra.'}
        </p>
        {!cree.marque && (
          // Facture sans marque ni modèle : la marque se dit d'un geste, si l'on veut. Rien n'attend la réponse.
          <div className="suite-doc-connu suite-doc-marque" role="group" aria-label="Marque de la voiture">
            <span className="petit second">Quelle voiture ? (facultatif)</span>
            <div className="puces-choix">
              {MARQUES_COURANTES.map((m) => <button key={m} type="button" className="puce-choix" disabled={enCours} onClick={() => void nommer(m)}>{m}</button>)}
            </div>
          </div>
        )}
        {!etude && !!connues?.length && (
          <div className="suite-doc-connu">
            <span className="petit second">Déjà noté grâce à ce document</span>
            <ul>
              {connues.map((l) => <li key={l.cle} className={l.statut}><span className="second">{l.libelle}</span><strong>{l.quand}</strong>{l.restant && <span className="petit second">{l.restant}</span>}</li>)}
            </ul>
            {connues.length < 4 && <span className="petit second">Pour le reste, répondez quand vous voulez : l’appli vous préviendra.</span>}
          </div>
        )}
        <div className="suite-doc-actions">
          {!etude && (
            <button className="bouton primaire grand" onClick={() => { fermer(); accueil(); demanderQuestionsEssentiel(); }} autoFocus>
              <BellRing size={18} /> Régler mes rappels
            </button>
          )}
          <button className={`bouton ${etude ? 'primaire ' : ''}grand`} onClick={() => { fermer(); ajouter(); }} autoFocus={etude}>
            <Camera size={18} /> Ajouter un autre document
          </button>
          <button className="bouton grand" onClick={() => { fermer(); accueil(); }}>
            <Home size={18} /> Aller à l’accueil
          </button>
        </div>
        <button className="lien petit" onClick={() => ouvrirDocument(resultat.documentId)}><Eye size={14} /> Voir ce qui a été lu</button>
        {rattachee && <button className="lien petit second" disabled={enCours} onClick={() => void detacher()}>Ce n’est pas cette voiture ? Annuler</button>}
      </div>
    );
  }

  return (
    <form className="suite-doc" onSubmit={(e) => { e.preventDefault(); void creer(); }}>
      <span className="suite-doc-icone"><Car size={34} /></span>
      <h2 id="titre-import">{v.plaque ? 'C’est bien votre voiture ?' : 'Ajoutons votre voiture'}</h2>
      {inconnu ? (
        <>
          <p className="suite-doc-texte" style={{ margin: 0 }}>
            J’ai lu {v.plaque ? <>la plaque <strong>{v.plaque}</strong></> : 'ce document'}, mais je ne reconnais pas ce document. C’est :
          </p>
          <ChoixTypeDocument documentId={resultat.documentId} choisi={(r) => (r ? setType(r.type) : setTypeLaisse(true))} />
        </>
      ) : (
        <p className="petit second" style={{ margin: 0 }}>
          Lu sur : {type === 'inconnu' ? 'un document non classé' : libelleType(type).toLowerCase()}
          {!v.plaque && ' · aucune plaque lisible, tapez-la si vous l’avez sous la main'}
        </p>
      )}
      <label className="plaque-saisie">
        <span className="plaque-bande" aria-hidden="true"><span className="plaque-etoiles">★</span>F</span>
        <input
          value={plaque}
          onChange={(e) => setPlaque(e.target.value.toUpperCase())}
          placeholder="AB-123-CD"
          aria-label="Plaque d’immatriculation"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={14}
          // Clavier ouvert : le bouton « Créer ma voiture » est ramené à l'écran une fois le clavier affiché.
          onFocus={(e) => { const f = e.currentTarget.form; window.setTimeout(() => f?.querySelector('.suite-doc-actions')?.scrollIntoView({ block: 'nearest' }), 350); }}
        />
      </label>
      {v.plaque && <p className="petit second" style={{ margin: 0 }}>Vérifiez la plaque : touchez-la pour la corriger.</p>}
      {(nom(v) || v.energie || v.miseEnCirculation) && (
        <dl className="suite-doc-lu">
          {nom(v) && <div><dt>Voiture</dt><dd>{nom(v)}</dd></div>}
          {v.energie && <div><dt>Carburant</dt><dd>{CARBURANTS[v.energie.toUpperCase()] ?? v.energie}</dd></div>}
          {v.miseEnCirculation && <div><dt>Mise en circulation</dt><dd>{new Date(`${v.miseEnCirculation}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>}
        </dl>
      )}
      {/* Ce que la carte grise dit du contrôle technique : la date imprimée, sinon ce que l'âge de la voiture permet de savoir. */}
      {v.ct && (v.ct.sorte === 'lue' || type === 'carte_grise') && (
        <div className="suite-doc-ct">
          <strong>{v.ct.sorte === 'lue' ? `Contrôle technique avant le ${dateLongue(v.ct.date!)}` : v.ct.sorte === 'premier' ? `Premier contrôle technique avant le ${dateLongue(v.ct.date!)}` : 'Déjà contrôlée'}</strong>
          <span>{v.ct.sorte === 'lue' ? (type === 'carte_grise' ? 'Date imprimée sur la carte grise.' : type === 'pv_ct' ? 'Date lue sur le procès-verbal.' : 'Date lue sur le document.') : v.ct.sorte === 'premier' ? 'Moins de 4 ans : elle n’a encore jamais été contrôlée.' : 'Sa date n’est pas sur la carte grise : vous la trouverez sur la vignette du pare-brise.'}</span>
        </div>
      )}
      <p className="petit second" style={{ margin: 0 }}>Rien n’est encore enregistré.</p>
      {erreur && <p className="petit" style={{ color: 'var(--danger)', margin: 0 }}>{erreur}</p>}
      <div className="suite-doc-actions">
        <button type="submit" className="bouton primaire grand" disabled={enCours} data-focus-initial>
          {enCours ? <Loader2 size={18} className="tourne" /> : <CheckCircle2 size={18} />} Oui, enregistrer
        </button>
      </div>
      {aLaMain.length > 0 && (
        <div className="suite-doc-deja">
          <p className="petit second" style={{ margin: 0 }}>Ou bien, c’est une voiture déjà dans votre garage :</p>
          {aLaMain.map((x) => (
            <button key={x.id} type="button" className="bouton grand" disabled={enCours} onClick={() => void reconnaitre(x)}>
              <Car size={18} /> C’est ma {nom(x) || 'voiture'}
            </button>
          ))}
        </div>
      )}
      <div className="suite-doc-liens">
        <button type="button" className="lien petit second" onClick={() => void retirer()}>Ce n’est pas ça ? Ne rien enregistrer</button>
      </div>
    </form>
  );
}
