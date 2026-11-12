import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FournisseurApp } from './contexte';
import { LOCAL } from './api';
import { BandeauMiseAJour, GardeOnglet } from './composants/Garde';
import { enregistrerServiceWorker, rechargerSiModulePerime, suivreClavier } from './plateforme';
import { surveillerInstallation } from './protection';
import { intercepterTelechargements } from './telechargement';
import './styles.css';
import './pages-mobile.css';
import './correctifs-tactiles.css';

// Interface installable : le service worker ne met en cache que l'interface, jamais les données (voir public/sw.js).
// Version téléphone : il relaie aussi au moteur de la page les images et les liens /api/ (voir local/moteur.ts),
// et précache toute l'interface pour qu'elle s'ouvre hors ligne dès la première visite.
if (LOCAL) {
  void import('./local/moteur').then((m) => m.servirLeServiceWorker());
  intercepterTelechargements();
  surveillerInstallation();
  rechargerSiModulePerime();
}
suivreClavier();
if (import.meta.env.PROD || LOCAL) enregistrerServiceWorker(LOCAL ? '/sw.js?local=1' : '/sw.js');

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <FournisseurApp>
      {LOCAL ? <GardeOnglet><App /></GardeOnglet> : <App />}
      {LOCAL && <BandeauMiseAJour />}
    </FournisseurApp>
  </StrictMode>,
);
