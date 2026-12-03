import { useRef, useState } from 'react';
import { AlertTriangle, ArchiveRestore, Download, Loader2, Trash2 } from 'lucide-react';
import { api, dateFr, TEXTE_TOUT_EFFACE } from '../api';
import { useApp } from '../contexte';

const LIMITE_SAUVEGARDE = 1024 * 1024 * 1024;

/**
 * Mode secours (téléphone) : la base de l'appareil ne se relit plus (journal abîmé, sauvegarde piégée).
 * Plutôt qu'un écran vide et des erreurs partout, trois sorties : garder ce qui est lisible,
 * remplacer par une sauvegarde (vérifiée avant que rien ne soit effacé), ou tout effacer.
 */
export function EcranSecours({ raison }: { raison: string | null }) {
  const { notifier } = useApp();
  const [enCours, setEnCours] = useState<null | 'restaurer' | 'effacer'>(null);
  const [confirmer, setConfirmer] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  const recharger = () => { window.location.hash = ''; window.location.reload(); };

  // Le fichier est fabriqué dans la page et donné au navigateur directement : rien ne dépend du service worker.
  const exporter = async () => {
    try {
      const m = await import('../local/moteur');
      const r = await (await m.moteurLocal()).traiter(new Request(new URL('/api/secours/export', location.origin)));
      if (!r.ok) throw new Error('Export impossible.');
      const nom = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'cockpit-secours.zip';
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = nom;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      notifier({ type: 'danger', titre: 'Export impossible', texte: (err as Error).message });
    }
  };
  const restaurer = async (f: File) => {
    if (f.size > LIMITE_SAUVEGARDE) {
      notifier({ type: 'danger', titre: 'Restauration refusée', texte: 'Sauvegarde trop volumineuse (1 Go maximum).' });
      return;
    }
    setEnCours('restaurer');
    try {
      const r = await api.remplacerParSauvegarde(f);
      notifier({ type: 'ok', titre: 'Tout est revenu', texte: `Sauvegarde du ${dateFr(r.creeLe)} : ${r.nbEntrees} entrées et ${r.nbFichiers} originaux, toutes empreintes vérifiées.` });
      recharger();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Restauration refusée', texte: (err as { apresEffacement?: boolean }).apresEffacement ? (err as Error).message : `${(err as Error).message} Rien n'a été effacé.` });
      setEnCours(null);
    }
  };
  const effacer = async () => {
    setEnCours('effacer');
    try {
      await api.toutEffacer();
      notifier({ type: 'ok', titre: 'Tout est effacé', texte: TEXTE_TOUT_EFFACE });
      recharger();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Effacement impossible', texte: (err as Error).message });
      setEnCours(null);
    }
  };

  return (
    <div className="accueil" role="alert" aria-labelledby="titre-secours">
      <div className="carte" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'left' }}>
        <h1 id="titre-secours" className="ligne" style={{ gap: 8, fontSize: '1.375rem' }}><AlertTriangle size={22} aria-hidden="true" /> Données illisibles</h1>
        <p className="second">
          Les données enregistrées sur cet appareil ne se relisent plus correctement, peut-être après la restauration d’une sauvegarde abîmée
          ou une écriture interrompue. Rien n’est modifié tant que vous ne choisissez pas.
        </p>
        {raison && <p className="petit muet">Détail technique : {raison}</p>}
        <ol className="liste-secours" style={{ paddingLeft: 18, display: 'grid', gap: 14 }}>
          <li>
            <strong>Garder ce qui est lisible.</strong>
            <div className="petit second">Un ZIP avec le journal brut et les originaux trouvés, à garder avant toute autre action.</div>
            <button className="bouton feuille-bouton" onClick={() => void exporter()} disabled={!!enCours}><Download size={16} /> Exporter ce qui est lisible</button>
          </li>
          <li>
            <strong>Remplacer par une sauvegarde.</strong>
            <div className="petit second">La sauvegarde est entièrement vérifiée d’abord ; les données actuelles ne sont effacées que si elle est valable.</div>
            <input ref={entree} type="file" hidden accept=".zip,application/zip" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restaurer(f); }} />
            <button className="bouton feuille-bouton" onClick={() => entree.current?.click()} disabled={!!enCours}>
              {enCours === 'restaurer' ? <Loader2 size={16} className="tourne" /> : <ArchiveRestore size={16} />} Restaurer une sauvegarde
            </button>
          </li>
          <li>
            <strong>Tout effacer et repartir de zéro.</strong>
            <div className="petit second">Supprime toutes les données de l’application sur cet appareil. Cette action ne peut pas être annulée.</div>
            {!confirmer ? (
              <button className="bouton danger feuille-bouton" onClick={() => setConfirmer(true)} disabled={!!enCours}><Trash2 size={16} /> Tout effacer…</button>
            ) : (
              <button className="bouton danger-plein feuille-bouton" onClick={() => void effacer()} disabled={!!enCours}>
                {enCours === 'effacer' ? <Loader2 size={16} className="tourne" /> : <Trash2 size={16} />} Confirmer : tout effacer définitivement
              </button>
            )}
          </li>
        </ol>
      </div>
    </div>
  );
}
