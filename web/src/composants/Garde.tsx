import { useEffect, useState, type ReactNode } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { demarrerOnglet, etatOnglet, surEtatOnglet, utiliserIci, type EtatOnglet } from '../local/onglet';
import { appliquerMiseAJour, EVENEMENT_MISE_A_JOUR, versionEnAttente } from '../plateforme';

/**
 * Version téléphone : l'application n'est affichée que dans la fenêtre qui détient la base (voir local/onglet.ts).
 * Les autres fenêtres l'expliquent et proposent de reprendre la main ici ; elles la reprennent seules quand
 * la première se ferme. Chaque reprise remonte l'application, qui relit alors la base.
 */
export function GardeOnglet({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatOnglet>(etatOnglet);
  const [generation, setGeneration] = useState(0);
  const [prise, setPrise] = useState(false);
  useEffect(() => {
    const desabonner = surEtatOnglet((e) => { setEtat(e); if (e === 'maitre') setGeneration((g) => g + 1); });
    void demarrerOnglet().then(setEtat);
    return desabonner;
  }, []);
  if (etat === 'attente') return <div className="vide chargement" role="status">Chargement…</div>;
  if (etat === 'ailleurs') {
    return (
      <main className="accueil ecran-ailleurs" role="alert">
        <span className="accueil-tuile-icone" aria-hidden="true"><Copy size={28} /></span>
        <h1>Déjà ouverte ailleurs</h1>
        <p className="accueil-accroche">L’application est ouverte dans une autre fenêtre ou un autre onglet. Une seule à la fois peut enregistrer, pour qu’aucune modification ne se perde.</p>
        <button className="bouton primaire feuille-bouton" disabled={prise} onClick={() => { setPrise(true); void utiliserIci().finally(() => setPrise(false)); }}>Utiliser ici</button>
        <p className="petit second">L’autre fenêtre cessera d’enregistrer. Vous pouvez aussi simplement y revenir, ou la fermer : cette fenêtre prendra alors le relais.</p>
      </main>
    );
  }
  return <div key={generation} style={{ display: 'contents' }}>{children}</div>;
}

/** Nouvelle version prête : un bandeau propose de recharger, au moment choisi par l'utilisateur. */
export function BandeauMiseAJour() {
  const [prete, setPrete] = useState(() => !!versionEnAttente());
  useEffect(() => {
    const surPrete = () => setPrete(true);
    window.addEventListener(EVENEMENT_MISE_A_JOUR, surPrete);
    return () => window.removeEventListener(EVENEMENT_MISE_A_JOUR, surPrete);
  }, []);
  if (!prete) return null;
  return (
    <div className="bandeau-mise-a-jour" role="status">
      <span>Nouvelle version de l’application prête.</span>
      <button className="bouton petit primaire" onClick={appliquerMiseAJour}><RefreshCw size={14} /> Recharger</button>
      <button className="bouton petit discret" onClick={() => setPrete(false)}>Plus tard</button>
    </div>
  );
}
