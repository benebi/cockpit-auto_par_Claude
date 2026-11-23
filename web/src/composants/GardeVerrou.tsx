import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Fingerprint, Lock } from 'lucide-react';
import { ATTENTE_MS, ESSAIS_MAX, DELAI_ARRIERE_PLAN_MS, deverrouillerBiometrie, lireEssais, lireVerrou, verifierCode } from '../verrou';

/** Évènement envoyé par les réglages quand le verrou est activé ou retiré. */
export const EVENEMENT_VERROU = 'cockpit-verrou';

/**
 * Verrou facultatif : quand l'utilisateur l'a activé (Réglages), l'appli demande le code au lancement et après plus
 * de 5 minutes en arrière-plan. Au lancement, rien n'est affiché avant le bon code ; au retour, l'appli reste montée
 * (rien ne se perd) mais cachée derrière l'écran de verrou.
 */
export function GardeVerrou({ children }: { children: ReactNode }) {
  const [actif, setActif] = useState(() => !!lireVerrou());
  const [verrouille, setVerrouille] = useState(actif);
  const [montee, setMontee] = useState(!actif);
  useEffect(() => {
    let cache = 0;
    const surVisibilite = () => {
      if (document.visibilityState === 'hidden') cache = Date.now();
      else if (cache && lireVerrou() && Date.now() - cache > DELAI_ARRIERE_PLAN_MS) setVerrouille(true);
    };
    const surReglage = () => setActif(!!lireVerrou());
    document.addEventListener('visibilitychange', surVisibilite);
    window.addEventListener(EVENEMENT_VERROU, surReglage);
    return () => { document.removeEventListener('visibilitychange', surVisibilite); window.removeEventListener(EVENEMENT_VERROU, surReglage); };
  }, []);
  const ouvrir = () => { setVerrouille(false); setMontee(true); };
  return (
    <>
      {actif && verrouille && <EcranVerrou ouvrir={ouvrir} />}
      {montee && <div style={{ display: actif && verrouille ? 'none' : 'contents' }}>{children}</div>}
    </>
  );
}

function EcranVerrou({ ouvrir }: { ouvrir: () => void }) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [attente, setAttente] = useState(() => Math.max(0, lireEssais().jusqua - Date.now()));
  const [aide, setAide] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const biometrie = !!lireVerrou()?.biometrie;
  useEffect(() => {
    if (attente <= 0) return;
    const t = setTimeout(() => setAttente(Math.max(0, lireEssais().jusqua - Date.now())), 1000);
    return () => clearTimeout(t);
  }, [attente]);
  useEffect(() => { if (attente <= 0) champ.current?.focus(); }, [attente]);
  const essayer = async (valeur: string) => {
    const r = await verifierCode(valeur);
    setCode('');
    if (r === 'ok') return ouvrir();
    if (r === 'attendre') { setAttente(ATTENTE_MS); setMessage('Trop d’essais. Patientez un instant.'); return; }
    const reste = ESSAIS_MAX - lireEssais().nombre;
    setMessage(`Code incorrect. Encore ${reste} essai${reste > 1 ? 's' : ''} avant une courte attente.`);
  };
  const empreinte = async () => { if (await deverrouillerBiometrie()) ouvrir(); else setMessage('Empreinte non reconnue. Entrez votre code.'); };
  const secondes = Math.ceil(attente / 1000);
  return (
    <main className="accueil ecran-verrou" aria-labelledby="titre-verrou">
      <span className="accueil-tuile-icone" aria-hidden="true"><Lock size={28} /></span>
      <h1 id="titre-verrou">Appli verrouillée</h1>
      <form className="verrou-formulaire" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) void essayer(code); }}>
        <label htmlFor="verrou-code">Votre code à 4 chiffres</label>
        <input id="verrou-code" ref={champ} className="verrou-code" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
          maxLength={4} value={code} disabled={attente > 0} aria-describedby="verrou-message"
          onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setCode(v); if (v.length === 4) void essayer(v); }} />
        <p id="verrou-message" className="verrou-message" role="status">{attente > 0 ? `Réessayez dans ${secondes} s.` : message}</p>
        <button className="bouton primaire feuille-bouton" type="submit" disabled={code.length !== 4 || attente > 0}>Ouvrir</button>
      </form>
      {biometrie && <button className="bouton feuille-bouton" type="button" onClick={() => void empreinte()}><Fingerprint size={18} aria-hidden="true" /> Empreinte ou visage</button>}
      <button className="lien" type="button" aria-expanded={aide} onClick={() => setAide(!aide)}>Code oublié ?</button>
      {aide && (
        <p className="petit second verrou-aide">
          Le code n’est gardé nulle part en clair, personne ne peut le retrouver. Pour repartir : effacez les données de l’appli
          dans les réglages du téléphone, puis restaurez votre sauvegarde.
        </p>
      )}
    </main>
  );
}
