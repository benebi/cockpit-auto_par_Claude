import { useEffect, useRef, useState } from 'react';
import { ArchiveRestore, ChevronDown, DatabaseBackup, Download, History, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, APPAREIL, dateFr, LOCAL, type Instantane } from '../api';
import { useApp } from '../contexte';
import { EVENEMENT_FICHIER_PRODUIT } from '../telechargement';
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
        {protege ? 'Données protégées sur cet appareil' : 'Données non protégées contre l’effacement'}
      </strong>
      {etat.persiste === true && <p>Le navigateur s’est engagé à ne pas les effacer pour faire de la place.</p>}
      {etat.persiste === false && <p>Le navigateur peut les effacer s’il manque de place sur l’appareil. Il accorde en général la protection une fois l’application installée.</p>}
      {etat.persiste === null && <p>Ce navigateur ne dit pas s’il peut les effacer pour faire de la place.</p>}
      {ios7jours && <p><strong>Sur iPhone et iPad, dans Safari :</strong> tout est effacé après 7 jours sans ouvrir l’application. Ajoutez-la à l’écran d’accueil (bouton Partager, puis « Sur l’écran d’accueil ») et ouvrez-la depuis son icône.</p>}
      {etat.espaceReduit && <p>Très peu d’espace disponible : c’est sans doute une fenêtre de navigation privée, dont tout disparaît à la fermeture.</p>}
      {etat.usage !== null && etat.quota !== null && <p className="petit second">{mo(etat.usage)} utilisés sur {mo(etat.quota)} disponibles pour l’application.</p>}
      {etat.persiste === false && (
        <button className="bouton petit" disabled={demande} onClick={() => { setDemande(true); setRefus(false); void demanderProtection().then((ok) => setRefus(!ok)).finally(() => setDemande(false)); }}>Demander la protection</button>
      )}
      {refus && <p className="petit" role="status">Le navigateur n’a pas accordé la protection pour l’instant. Il l’accorde en général une fois l’application installée ou ouverte régulièrement.</p>}
      {!protege && <p className="petit second">Dans tous les cas, une sauvegarde rangée ailleurs reste la seule protection contre la perte du téléphone.</p>}
    </div>
  );
}

/** Bouton de restauration d'une sauvegarde complète (espace vide uniquement). */
export function BoutonRestaurer() {
  const { rafraichir, notifier } = useApp();
  const entree = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={entree} type="file" hidden accept=".zip,application/zip" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const r = await api.restaurer(f);
          notifier({ type: 'ok', titre: 'Sauvegarde restaurée', texte: `Sauvegarde du ${dateFr(r.creeLe)} : ${r.nbEntrees} entrées du journal et ${r.nbFichiers} originaux, toutes empreintes vérifiées.` });
          rafraichir();
        } catch (err) {
          notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as Error).message });
        }
      }} />
      <button className="bouton discret" onClick={() => entree.current?.click()}><ArchiveRestore size={15} /> Restaurer une sauvegarde</button>
    </>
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
  const etat = etatSauvegarde(derniere);
  const noter = () => {
    const maintenant = new Date().toISOString();
    try { localStorage.setItem(CLE_DERNIERE, maintenant); } catch { /* stockage indisponible */ }
    setDerniere(maintenant);
  };
  // Téléphone : la date n'est notée qu'une fois le fichier réellement produit (voir telechargement.ts).
  useEffect(() => {
    if (!LOCAL) return;
    const surFichier = (e: Event) => { if ((e as CustomEvent<{ chemin: string }>).detail?.chemin === '/api/sauvegarde') noter(); };
    window.addEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier);
    return () => window.removeEventListener(EVENEMENT_FICHIER_PRODUIT, surFichier);
  }, []);
  return (
    <div className="carte carte-sauvegarde">
      <span className={`sauvegarde-icone ${etat.alerte ? 'alerte' : ''}`} aria-hidden="true"><DatabaseBackup size={26} /></span>
      <h2>Mettez vos données à l’abri</h2>
      <p className={`sauvegarde-etat ${etat.alerte ? 'alerte' : ''}`}>{etat.texte}</p>
      {LOCAL && <EtatProtectionDonnees />}
      <a className="bouton primaire bouton-large" href="/api/sauvegarde" onClick={LOCAL ? undefined : noter}><Download size={18} /> Enregistrer une sauvegarde</a>
      <p className="petit second" style={{ margin: '10px 0 0' }}>
        Un seul fichier avec tous vos documents. Rangez-le dans Fichiers, un drive ou envoyez-le-vous par e-mail : il se restaure sur un autre {LOCAL ? 'téléphone' : 'appareil'}, après vérification de chaque fichier. Il contient vos documents en clair.
      </p>
      <div className="ligne" style={{ justifyContent: 'center', marginTop: 8 }}><BoutonRestaurer /></div>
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
