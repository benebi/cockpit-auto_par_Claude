import { useEffect, useRef, useState } from 'react';
import { ArchiveRestore, DatabaseBackup, Download, History } from 'lucide-react';
import { api, dateFr, LOCAL, type Instantane } from '../api';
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
        try {
          const r = await api.restaurer(f);
          notifier({ type: 'ok', titre: 'Sauvegarde restaurée', texte: `Sauvegarde du ${dateFr(r.creeLe)} : ${r.nbEntrees} entrées du journal et ${r.nbFichiers} originaux, toutes empreintes vérifiées.` });
          rafraichir();
        } catch (err) {
          notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as Error).message });
        }
      }} />
      <button className="bouton" onClick={() => entree.current?.click()}><ArchiveRestore size={15} /> Restaurer une sauvegarde</button>
    </>
  );
}

export function CarteSauvegarde() {
  return (
    <div className="carte">
      <div className="carte-titre"><h2><DatabaseBackup size={16} /> Sauvegarde complète</h2></div>
      <p className="second" style={{ marginTop: 0 }}>
        Tout l'espace en un fichier : le journal et tous les originaux, avec l'empreinte SHA-256 de chaque fichier. Il se restaure sur un autre ordinateur, dans un espace vide, après vérification de chaque empreinte.
      </p>
      <p className="petit muet" style={{ marginTop: 0 }}>La sauvegarde contient vos documents en clair : gardez-la en lieu sûr. Un document effacé après la sauvegarde y reste présent.</p>
      <a className="bouton primaire" href="/api/sauvegarde"><Download size={14} /> Télécharger la sauvegarde (ZIP)</a>
      <Instantanes />
    </div>
  );
}

const taille = (o: number) => (o < 1_048_576 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1_048_576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
const heure = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');

/** Instantanés automatiques gardés sur cet ordinateur : un par jour d'activité, les 7 derniers. */
function Instantanes() {
  const { version } = useApp();
  const [liste, setListe] = useState<Instantane[] | null>(null);
  useEffect(() => { api.instantanes().then(setListe).catch(() => setListe([])); }, [version]);
  return (
    <div style={{ marginTop: 16 }}>
      <h3 className="ligne" style={{ margin: '0 0 4px', fontSize: 14 }}><History size={15} /> Instantanés automatiques</h3>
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
    </div>
  );
}
