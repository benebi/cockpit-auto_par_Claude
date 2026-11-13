import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FournisseurApp } from './contexte';
import { LOCAL } from './api';
import './styles.css';
import './pages-mobile.css';

// Interface installable : le service worker ne met en cache que l'interface, jamais les données (voir public/sw.js).
// Version téléphone : il relaie aussi au moteur de la page les images et les liens /api/ (voir local/moteur.ts).
if (LOCAL) void import('./local/moteur').then((m) => m.servirLeServiceWorker());
if ((import.meta.env.PROD || LOCAL) && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(LOCAL ? '/sw.js?local=1' : '/sw.js').catch(() => undefined); });
}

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
      <App />
    </FournisseurApp>
  </StrictMode>,
);
