import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FournisseurApp } from './contexte';
import './styles.css';

// Interface installable : le service worker ne met en cache que l'interface, jamais les données (voir public/sw.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <FournisseurApp>
      <App />
    </FournisseurApp>
  </StrictMode>,
);
