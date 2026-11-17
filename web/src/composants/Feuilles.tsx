import { useRef, useState, type ReactNode } from 'react';
import { Camera, Download, FileUp, Gauge, Loader2, LogOut, PenLine, Trash2, X, Images } from 'lucide-react';
import { api, APPAREIL, texteRapportCourt, type EtatDemo } from '../api';
import { useApp } from '../contexte';
import { useDialogue } from './communs';

/** Feuille qui monte du bas de l'écran sur téléphone (fenêtre centrée sur ordinateur). */
export function Feuille({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  const boite = useRef<HTMLDivElement>(null);
  useDialogue(boite, true, fermer);
  return (
    <div className="voile voile-feuille" onClick={(e) => { if (e.target === e.currentTarget) fermer(); }}>
      <div ref={boite} className="feuille" role="dialog" aria-modal="true" aria-label={titre}>
        <div className="feuille-poignee" aria-hidden="true" />
        <div className="feuille-entete">
          <h2>{titre}</h2>
          <button className="bouton fermer-feuille" onClick={fermer} aria-label="Fermer"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Choix d'ajout : scanner avec l'appareil photo, ou choisir une photo ou un fichier déjà sur l'appareil. */
/** Écran tactile : on sépare galerie et fichiers, pour que « choisir » ne propose jamais l'appareil photo (Android). */
const tactile = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** Demande à l'application d'ouvrir le bon sélecteur (les champs fichier vivent dans App, hors de la feuille qui se ferme). */
export const demanderFichiers = (source: 'galerie' | 'documents') => window.dispatchEvent(new CustomEvent('cockpit:choisir', { detail: source }));

export function FeuilleAjout({ titre = 'Ajouter', aide, photographier, choisir, noter, releve, decrire, fermer, sansPhoto }: { titre?: string; aide?: string; photographier: () => void; choisir: () => void; noter?: () => void; releve?: () => void; decrire?: () => void; fermer: () => void; sansPhoto?: boolean }) {
  const mobile = tactile();
  return (
    <Feuille titre={titre} fermer={fermer}>
      {aide && <p className="second feuille-aide">{aide}</p>}
      <div className="feuille-choix">
        {!sansPhoto && (
          <button className="choix-grand primaire" onClick={() => { fermer(); photographier(); }}>
            <span className="choix-icone"><Camera size={24} /></span>
            <span><strong>Scanner avec l’appareil photo</strong><span className="petit">Carte grise, facture, ticket, contrôle technique…</span></span>
          </button>
        )}
        {mobile ? (
          <>
            <button className="choix-grand" onClick={() => { fermer(); demanderFichiers('galerie'); }}>
              <span className="choix-icone"><Images size={24} /></span>
              <span><strong>Choisir dans la galerie</strong><span className="petit">Une photo déjà prise, une capture d’écran</span></span>
            </button>
            <button className="choix-grand" onClick={() => { fermer(); demanderFichiers('documents'); }}>
              <span className="choix-icone"><FileUp size={24} /></span>
              <span><strong>Choisir un PDF ou un fichier</strong><span className="petit">Reçu par e-mail, dans Fichiers ou Téléchargements</span></span>
            </button>
          </>
        ) : (
          <button className="choix-grand" onClick={() => { fermer(); choisir(); }}>
            <span className="choix-icone"><FileUp size={24} /></span>
            <span><strong>Choisir une photo ou un PDF</strong><span className="petit">Déjà sur l’appareil ou reçu par e-mail</span></span>
          </button>
        )}
        {decrire && (
          <button className="choix-grand" onClick={() => { fermer(); decrire(); }}>
            <span className="choix-icone"><PenLine size={24} /></span>
            <span><strong>Décrire la voiture à la main</strong><span className="petit">Sans document : la marque et le modèle suffisent</span></span>
          </button>
        )}
        {noter && (
          <button className="choix-grand" onClick={() => { fermer(); noter(); }}>
            <span className="choix-icone"><PenLine size={24} /></span>
            <span><strong>Écrire une note</strong><span className="petit">Un entretien fait, des km, une remarque : en une phrase</span></span>
          </button>
        )}
        {releve && (
          <button className="choix-grand" onClick={() => { fermer(); releve(); }}>
            <span className="choix-icone"><Gauge size={24} /></span>
            <span><strong>Relever le compteur</strong><span className="petit">Les kilomètres du jour, pour des rappels justes</span></span>
          </button>
        )}
      </div>
    </Feuille>
  );
}

/** Suppression d'un véhicule : conséquences dites clairement, copie proposée, puis confirmation en un geste. */
export function FeuilleSuppression({ vehicule, fermer, apres }: { vehicule: { id: string; nom: string; demo?: boolean }; fermer: () => void; apres?: () => void }) {
  const { rafraichir, notifier } = useApp();
  const [enCours, setEnCours] = useState(false);
  const supprimer = async () => {
    setEnCours(true);
    try {
      const r = await api.supprimerVehicule(vehicule.id);
      notifier({ type: r.verifie ? 'ok' : 'danger', titre: `${vehicule.nom} supprimé`, texte: texteRapportCourt(r) });
      fermer();
      apres?.();
      rafraichir();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Suppression impossible', texte: (err as Error).message });
      setEnCours(false);
    }
  };
  return (
    <Feuille titre={`Supprimer ${vehicule.nom} ?`} fermer={fermer}>
      <p className="second feuille-aide">
        {vehicule.demo
          ? 'Ce véhicule de démonstration et ses documents fictifs seront retirés.'
          : `Le véhicule et tous ses documents seront effacés définitivement de ${APPAREIL} : photos, texte lu, informations et notes. Cette action ne peut pas être annulée.`}
      </p>
      {!vehicule.demo && (
        <a className="bouton feuille-bouton" href={`/api/vehicules/${vehicule.id}/export?mode=complet`} download><Download size={16} /> Garder une copie avant (ZIP)</a>
      )}
      <button className="bouton danger-plein feuille-bouton" onClick={() => void supprimer()} disabled={enCours}>
        {enCours ? <Loader2 size={16} className="tourne" /> : <Trash2 size={16} />} Supprimer définitivement
      </button>
      <button className="bouton feuille-bouton" onClick={fermer}>Annuler</button>
    </Feuille>
  );
}

/**
 * Quitter la démonstration. Si l'espace ne contient que la démo, tout est effacé et l'on revient à l'accueil.
 * S'il contient aussi des données à vous, rien de vous n'est effacé : seules les voitures de démo sont retirées,
 * après une sauvegarde proposée et une confirmation explicite.
 */
export function FeuilleQuitterDemo({ fermer, demo }: { fermer: () => void; demo: EtatDemo | null }) {
  const { notifier, rafraichir } = useApp();
  const [enCours, setEnCours] = useState(false);
  const [compris, setCompris] = useState(false);
  const seule = demo?.seule === true;
  const quitter = async () => {
    setEnCours(true);
    try {
      const fait = await api.quitterDemo();
      if (fait === 'tout') {
        window.location.hash = '';
        window.location.reload();
        return;
      }
      notifier({ type: 'ok', titre: 'Voitures de démo retirées', texte: 'Vos propres véhicules et documents sont gardés.' });
      fermer();
      window.location.hash = '/garage';
      rafraichir();
    } catch (err) {
      notifier({ type: 'danger', titre: 'Effacement impossible', texte: (err as Error).message });
      setEnCours(false);
    }
  };
  if (seule) {
    return (
      <Feuille titre="Quitter la démo ?" fermer={fermer}>
        <p className="second feuille-aide">Les voitures fictives et leurs documents sont effacés. Vous revenez à l’accueil pour ajouter votre propre voiture.</p>
        <button className="bouton primaire feuille-bouton" onClick={() => void quitter()} disabled={enCours}>
          {enCours ? <Loader2 size={16} className="tourne" /> : <LogOut size={16} />} Quitter la démo et commencer
        </button>
        <button className="bouton feuille-bouton" onClick={fermer}>Rester dans la démo</button>
      </Feuille>
    );
  }
  const perso = [
    demo?.vehiculesPerso ? `${demo.vehiculesPerso} véhicule${demo.vehiculesPerso > 1 ? 's' : ''}` : '',
    demo?.documentsPerso ? `${demo.documentsPerso} document${demo.documentsPerso > 1 ? 's' : ''} ou note${demo.documentsPerso > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' et ');
  return (
    <Feuille titre="Retirer les voitures de démo ?" fermer={fermer}>
      <p className="second feuille-aide">
        Vous avez aussi ajouté des données à vous{perso ? ` (${perso})` : ''} : elles ne sont pas effacées. Seules les {demo?.vehicules.length ?? 0} voitures de démo
        sont supprimées, avec ce qui leur est rattaché (y compris ce que vous y avez noté).
      </p>
      <a className="bouton feuille-bouton" href="/api/sauvegarde" download><Download size={16} /> Enregistrer d’abord une sauvegarde complète</a>
      <label className="suite-doc-option petit" style={{ margin: '4px 0 8px' }}>
        <input type="checkbox" checked={compris} onChange={(e) => setCompris(e.target.checked)} />
        J’ai compris : les voitures de démo sont supprimées, mes autres véhicules et documents sont gardés.
      </label>
      <button className="bouton danger-plein feuille-bouton" onClick={() => void quitter()} disabled={enCours || !compris || !demo?.vehicules.length}>
        {enCours ? <Loader2 size={16} className="tourne" /> : <Trash2 size={16} />} Retirer les voitures de démo
      </button>
      <button className="bouton feuille-bouton" onClick={fermer}>Annuler</button>
    </Feuille>
  );
}
