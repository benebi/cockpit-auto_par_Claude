import { useEffect, useRef, useState } from 'react';
import { ArchiveRestore, ChevronDown, DatabaseBackup, Download, History } from 'lucide-react';
import { api, APPAREIL, dateFr, LOCAL, type Instantane } from '../api';
import { useApp } from '../contexte';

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
        // Taille contrôlée avant toute lecture du fichier en mémoire.
        if (f.size > 1024 * 1024 * 1024) {
          notifier({ type: 'danger', titre: 'Restauration refusée', texte: 'Sauvegarde trop volumineuse (1 Go maximum).' });
          return;
        }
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
  return (
    <div className="carte carte-sauvegarde">
      <span className={`sauvegarde-icone ${etat.alerte ? 'alerte' : ''}`} aria-hidden="true"><DatabaseBackup size={26} /></span>
      <h2>Mettez vos données à l’abri</h2>
      <p className={`sauvegarde-etat ${etat.alerte ? 'alerte' : ''}`}>{etat.texte}</p>
      <a className="bouton primaire bouton-large" href="/api/sauvegarde" onClick={noter}><Download size={18} /> Enregistrer une sauvegarde</a>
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
