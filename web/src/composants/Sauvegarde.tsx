import { useRef } from 'react';
import { ArchiveRestore, DatabaseBackup, Download } from 'lucide-react';
import { api, dateFr } from '../api';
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
    </div>
  );
}
