import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export type TypeToast = 'info' | 'ok' | 'attention' | 'danger';
interface Toast {
  id: number;
  type: TypeToast;
  titre: string;
  texte?: string;
  action?: { libelle: string; faire: () => void };
  /** Notifications d'une même série (réponses à la suite) : la nouvelle remplace la précédente de même série. */
  serie?: string;
}

interface Contexte {
  /** Incrémenté après chaque écriture : les pages rechargent leurs données. */
  version: number;
  rafraichir: () => void;
  notifier: (t: Omit<Toast, 'id'>) => void;
  /** Retire les « Annuler » encore affichés (changement de voiture) : ils déferaient la saisie d'une autre voiture. */
  oublierAnnuler: () => void;
  ouvrirDocument: (documentId: string, assertionId?: string) => void;
  document: { id: string; assertionId?: string } | null;
  fermerDocument: () => void;
}

const Ctx = createContext<Contexte | null>(null);

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** Les dates ISO (2026-11-12) écrites par le moteur deviennent « 12 nov. 2026 » dans ce qui est affiché. */
export const datesEnClair = (t: string) =>
  t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (x, a: string, m: string, j: string) => (MOIS[Number(m) - 1] ? `${Number(j)} ${MOIS[Number(m) - 1]} ${a}` : x));

/**
 * Durée d'affichage : un toast avec action (« Annuler », « Rétablir ») laisse le temps d'agir, une erreur reste un peu
 * plus longtemps qu'une information. Tous se ferment au doigt ; survol ou focus mettent le compte à rebours en pause
 * (WCAG 2.2.1). Une erreur n'est pas permanente : posée en bas de l'écran, elle cacherait le contenu jusqu'à ce qu'on la ferme.
 */
// Une question (« Oui ») attend sa réponse une minute : elle ne s'efface pas pendant qu'on la lit.
// Une confirmation sans texte se lit d'un coup d'œil : elle part plus vite et ne reste pas sur la ligne qu'elle confirme.
// Essai du 4/12 : une confirmation part d'elle-même après quelques secondes, même avec « Annuler » ou « Rétablir » (8 s pour agir).
const duree = (t: Toast) => (t.action?.libelle === 'Oui' ? 60000 : t.action ? 8000 : t.type === 'danger' ? 8000 : t.texte ? 6000 : 4000);

function ToastVue({ t, retirer }: { t: Toast; retirer: (id: number) => void }) {
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lancer = useCallback(() => {
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => retirer(t.id), duree(t));
  }, [t, retirer]);
  const pause = () => clearTimeout(minuteur.current);
  useEffect(() => { lancer(); return () => clearTimeout(minuteur.current); }, [lancer]);
  return (
    <div className={`toast ${t.type}`} onPointerEnter={pause} onPointerLeave={lancer} onFocus={pause} onBlur={lancer}>
      <div className="toast-ligne">
        <strong className="toast-titre">{datesEnClair(t.titre)}</strong>
        {t.action && <button className="bouton petit" onClick={() => { t.action!.faire(); retirer(t.id); }}>{t.action.libelle}</button>}
        <button className="bouton discret fermer-toast" onClick={() => retirer(t.id)} aria-label="Fermer la notification"><X size={16} aria-hidden="true" /></button>
      </div>
      {t.texte && <div className="second petit" style={{ marginTop: 4 }}>{datesEnClair(t.texte)}</div>}
    </div>
  );
}

export function FournisseurApp({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [document, setDocument] = useState<{ id: string; assertionId?: string } | null>(null);
  const rafraichir = useCallback(() => setVersion((v) => v + 1), []);
  const retirer = useCallback((id: number) => setToasts((l) => l.filter((x) => x.id !== id)), []);
  const notifier = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    // Deux notifications au plus : sur téléphone, une pile plus haute recouvre le haut des feuilles (bouton Fermer).
    // Réponses à la suite (les questions de l'essentiel) : une seule confirmation de la série reste à l'écran.
    // Une simple confirmation remplace la précédente : elles ne s'empilent plus au-dessus de la ligne modifiée (essais à froid).
    // Un seul « Annuler » à l'écran : celui de la dernière action. L'ancien, resté visible, ferait défaire autre chose que ce qu'on croit.
    const simple = (x: Omit<Toast, 'id'>) => !x.action && x.type !== 'danger';
    setToasts((l) => [...l.filter((x) => !(t.serie && x.serie === t.serie) && !(simple(t) && simple(x)) && !(t.action && x.action)).slice(-1), { ...t, id }]);
  }, []);
  // Changer d'écran retire les confirmations de l'écran quitté ; les erreurs restent.
  useEffect(() => {
    const ecran = () => window.location.hash.replace(/^#\/?/, '').split('/')[0] ?? '';
    let avant = ecran();
    const surHash = () => {
      const apres = ecran();
      // Une confirmation née avec ce changement d'écran (« Tout est revenu », puis retour au cockpit) le suit.
      // Essai du 4/12 : toutes les confirmations partent au changement d'onglet (« Annuler » compris) ; seules les erreurs et les questions restent.
      if (apres !== avant) { const seuil = Date.now() - 2000; setToasts((l) => l.filter((x) => x.action?.libelle === 'Oui' || x.type === 'danger' || x.id > seuil)); }
      avant = apres;
    };
    window.addEventListener('hashchange', surHash);
    return () => window.removeEventListener('hashchange', surHash);
  }, []);
  // Une feuille ou une fenêtre qui s'ouvre sur un écran sans fenêtre (Ajouter, une fiche…) retire les notifications
  // d'avant : sur un petit écran en texte agrandi, « Vidange : c'est noté · Annuler » recouvrait « Oui, c'est ça » de la
  // feuille suivante. Les erreurs restent ; une notification née avec la fenêtre (moins d'une demi-seconde) la suit, et
  // les questions à la suite (l'essentiel) gardent la leur, la fenêtre restant ouverte de l'une à l'autre.
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const compter = () => window.document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length;
    let avant = compter();
    const observateur = new MutationObserver(() => {
      const n = compter();
      if (avant === 0 && n > 0) {
        const seuil = Date.now() - 500;
        setToasts((l) => (l.some((x) => x.type !== 'danger' && x.id <= seuil) ? l.filter((x) => x.type === 'danger' || x.id > seuil) : l));
      }
      avant = n;
    });
    observateur.observe(window.document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role'] });
    return () => observateur.disconnect();
  }, []);
  // Ceux qui viennent d'apparaître restent (« Voiture créée · Annuler » arrive en même temps que la nouvelle voiture).
  const oublierAnnuler = useCallback(() => { const avant = Date.now() - 1500; setToasts((l) => l.filter((x) => !x.action || x.id >= avant)); }, []);
  // Hauteur occupée par les notifications : une feuille ouverte s'arrête dessous, son bouton Fermer n'est jamais recouvert
  // (texte agrandi dans les réglages du téléphone, où une notification prend trois ou quatre lignes).
  const pile = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const racine = window.document.documentElement;
    const mesurer = () => {
      const r = pile.current?.getBoundingClientRect();
      racine.style.setProperty('--toasts-haut', r && r.height > 0 ? `${Math.ceil(r.height) + 8}px` : '0px');
    };
    mesurer();
    if (!pile.current || typeof ResizeObserver === 'undefined') return;
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(pile.current);
    return () => observateur.disconnect();
  }, [toasts.length]);
  // Messages venus hors de React (téléchargements préparés dans la page, voir telechargement.ts).
  useEffect(() => {
    const surMessage = (e: Event) => notifier((e as CustomEvent<Omit<Toast, 'id'>>).detail);
    window.addEventListener('cockpit:notifier', surMessage);
    return () => window.removeEventListener('cockpit:notifier', surMessage);
  }, [notifier]);
  // Valeur stable : une notification qui apparaît ou s'efface ne redessine pas tout l'écran (téléphone lent, e2e/rapidite).
  const valeur = useMemo<Contexte>(() => ({
    version, rafraichir, notifier, oublierAnnuler, document,
    ouvrirDocument: (id, assertionId) => setDocument({ id, ...(assertionId ? { assertionId } : {}) }),
    fermerDocument: () => setDocument(null),
  }), [version, rafraichir, notifier, oublierAnnuler, document]);
  return (
    <Ctx.Provider value={valeur}>
      {children}
      {/* Deux zones toujours présentes : les erreurs sont annoncées tout de suite (role=alert), le reste poliment. */}
      <div className="toasts" ref={pile}>
        <div className="toasts-zone" aria-live="polite">
          {toasts.filter((t) => t.type !== 'danger').map((t) => <ToastVue key={t.id} t={t} retirer={retirer} />)}
        </div>
        <div className="toasts-zone" role="alert">
          {toasts.filter((t) => t.type === 'danger').map((t) => <ToastVue key={t.id} t={t} retirer={retirer} />)}
        </div>
      </div>
    </Ctx.Provider>
  );
}

export function useApp(): Contexte {
  const c = useContext(Ctx);
  if (!c) throw new Error('Contexte absent');
  return c;
}
