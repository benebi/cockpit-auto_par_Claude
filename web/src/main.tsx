import { ecouterRaccourcis, ecouterRetour, estNatif } from './natif/pont';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FournisseurApp } from './contexte';
import { LOCAL } from './api';
import { BandeauMiseAJour, GardeOnglet } from './composants/Garde';
import { GardeVerrou } from './composants/GardeVerrou';
import { enregistrerServiceWorker, prechargerMoteurLecture, rechargerSiModulePerime, suivreClavier } from './plateforme';
import { redemanderProtectionAuDemarrage, surveillerInstallation } from './protection';
import { intercepterTelechargements } from './telechargement';
import { garderDoubleTouche } from './doubleTouche';
import './styles.css';
import './pages-mobile.css';
import './correctifs-tactiles.css';
import './zones-systeme.css';
import './directions.css';

// APERÇU SEULEMENT : direction de thème choisie par l'adresse (?theme=a, b, c ; ?theme=0 pour l'original), retenue sur cet appareil.
try {
  const demande = new URLSearchParams(location.search).get('theme');
  if (demande !== null) { if (/^[abc]$/.test(demande)) localStorage.setItem('cockpit.direction', demande); else localStorage.removeItem('cockpit.direction'); }
  const direction = localStorage.getItem('cockpit.direction');
  if (direction) document.documentElement.dataset.direction = direction;
} catch { /* stockage indisponible : thème d'origine */ }

// Interface installable : le service worker ne met en cache que l'interface, jamais les données (voir public/sw.js).
// Version téléphone : il relaie aussi au moteur de la page les images et les liens /api/ (voir local/moteur.ts),
// et précache toute l'interface pour qu'elle s'ouvre hors ligne dès la première visite ; le moteur de lecture
// (24 Mo) est téléchargé ensuite, en arrière-plan, sans jamais retarder l'usage.
if (LOCAL) {
  void import('./local/moteur').then((m) => m.servirLeServiceWorker());
  intercepterTelechargements();
  surveillerInstallation();
  redemanderProtectionAuDemarrage();
  rechargerSiModulePerime();
  prechargerMoteurLecture();
}
suivreClavier();
ecouterRetour();
ecouterRaccourcis();
garderDoubleTouche();
if (import.meta.env.PROD || LOCAL) enregistrerServiceWorker(LOCAL ? (estNatif() ? '/sw.js?local=1&natif=1' : '/sw.js?local=1') : '/sw.js');

// Clavier virtuel : la hauteur réellement visible est exposée en CSS (--vv-hauteur, --vv-haut), pour que les fenêtres
// centrées tiennent au-dessus du clavier, sur iPhone comme sur Android.
const vv = window.visualViewport;
if (vv) {
  const maj = () => {
    document.documentElement.style.setProperty('--vv-hauteur', `${Math.round(vv.height)}px`);
    document.documentElement.style.setProperty('--vv-haut', `${Math.round(vv.offsetTop)}px`);
  };
  vv.addEventListener('resize', maj);
  vv.addEventListener('scroll', maj);
  maj();
}

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <FournisseurApp>
      {LOCAL ? <GardeOnglet><GardeVerrou><App /></GardeVerrou></GardeOnglet> : <App />}
      {LOCAL && <BandeauMiseAJour />}
    </FournisseurApp>
  </StrictMode>,
);
