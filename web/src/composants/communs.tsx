import { AlertTriangle, BadgeCheck, CircleDollarSign, Database, FileQuestion, Info, Scale, ShieldAlert, Sparkles } from 'lucide-react';
import { delaiFr } from '../delai';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Action } from '../api';
import { useRetourFerme } from '../calques';

export const LIBELLES_NATURE: Record<string, string> = {
  releve: 'Relevé sur document',
  declaration_utilisateur: 'Déclaré par vous',
  declaration_tiers: 'Déclaré par un tiers',
  estimation: 'Estimation',
  calcul: 'Calcul',
  regle_officielle: 'Règle officielle',
  recommandation_constructeur: 'Recommandation',
  conseil_preventif: 'Conseil préventif',
  observation_utilisateur: 'Votre observation',
  donnees: 'Donnée manquante',
};

export const LIBELLES_METHODE: Record<string, string> = {
  texte_pdf: 'texte numérique',
  ocr: 'lecture optique',
  texte_libre: 'saisie libre',
  humain: 'saisie manuelle',
};

export const GRAVITES: Record<Action['gravite'], { libelle: string; classe: string; icone: ReactNode }> = {
  securite: { libelle: 'Sécurité', classe: 'danger', icone: <ShieldAlert size={13} /> },
  legal: { libelle: 'Obligation légale', classe: 'attention', icone: <Scale size={13} /> },
  financier: { libelle: 'Argent', classe: 'accent', icone: <CircleDollarSign size={13} /> },
  donnees: { libelle: 'Information à compléter', classe: '', icone: <Database size={13} /> },
  confort: { libelle: 'À examiner', classe: '', icone: <Info size={13} /> },
};

export function BadgeGravite({ gravite }: { gravite: Action['gravite'] }) {
  const g = GRAVITES[gravite];
  return <span className={`badge ${g.classe}`}>{g.icone}{g.libelle}</span>;
}

export function BadgeStatut({ statut, active }: { statut: string; active: boolean }) {
  if (statut === 'proposee' || (!active && statut === 'auto_appliquee')) return <span className="badge attention"><FileQuestion size={12} />À vérifier</span>;
  if (statut === 'confirmee') return <span className="badge ok"><BadgeCheck size={12} />Confirmé</span>;
  if (statut === 'auto_appliquee') return <span className="badge accent"><Sparkles size={12} />Automatique</span>;
  if (statut === 'corrigee') return <span className="badge">Corrigé</span>;
  if (statut === 'contestee') return <span className="badge danger"><AlertTriangle size={12} />Contesté</span>;
  return <span className="badge">{statut}</span>;
}

/** Délai en badge, dit comme sur le cockpit (« dans 3 mois », « en retard de 2 mois », « en retard de 1 200 km »). */
export function Delai({ jours, estimee, auMois, retardKm, environ }: { jours: number; estimee?: boolean | undefined; auMois?: boolean | undefined; retardKm?: number | undefined; environ?: boolean | undefined }) {
  if (retardKm) return <span className="badge danger">en retard {environ ? 'd’environ' : 'de'} {retardKm.toLocaleString('fr-FR')}{'\u00a0'}km</span>;
  const texte = delaiFr({ joursRestants: jours, estimee, auMois });
  const classe = jours < 0 ? 'danger' : jours <= 30 ? 'attention' : '';
  return <span className={`badge ${classe}`.trim()}>{texte}</span>;
}

export function Vide({ icone, titre, texte, children }: { icone?: ReactNode; titre: string; texte?: string; children?: ReactNode }) {
  return (
    <div className="vide">
      {icone}
      <h2 style={{ color: 'var(--texte-2)', margin: '8px 0 4px', fontSize: '1rem' }}>{titre}</h2>
      {texte && <p style={{ margin: '0 0 12px' }}>{texte}</p>}
      {children}
    </div>
  );
}

/** Champ qui ouvre le clavier virtuel quand il reçoit le focus. */
const estSaisie = (e: Element) => e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement
  || (e instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'submit', 'reset', 'file', 'range', 'color'].includes(e.type));

const FOCALISABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Comportement de boîte de dialogue au clavier : focus placé dans la boîte à l'ouverture, Tab qui reste à l'intérieur,
 * Échap pour fermer (si `fermer` est fourni), et retour du focus à l'élément d'origine à la fermeture.
 * Le bouton Retour du téléphone ferme aussi la boîte (si `fermer` est fourni) au lieu de changer de page.
 * Boîtes empilées (« Voir les preuves » au-dessus du suivi d'import) : seule celle du dessus réagit au clavier.
 */
/**
 * Safari (iPhone et Mac) ne donne pas le focus à un bouton qu'on touche : à l'ouverture d'une fenêtre, le focus est
 * sur <body> et il ne pourrait pas revenir au bouton d'origine. On retient donc le dernier élément touché.
 */
let dernierTouche: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => {
    dernierTouche = (e.target as Element | null)?.closest?.<HTMLElement>('button, a[href], [role="button"], [tabindex]:not([tabindex="-1"])') ?? null;
  }, true);
}
const pileDialogues: object[] = [];

export function useDialogue(ref: RefObject<HTMLElement | null>, actif: boolean, fermer?: () => void, focusInitial = true) {
  useRetourFerme(actif, fermer);
  // « fermer » est souvent une fonction recréée à chaque rendu : on la lit par une référence, pour que l'effet
  // ne se relance qu'à l'ouverture. Sinon l'élément d'origine serait recapturé en cours de route (à l'intérieur de la fenêtre).
  const rappel = useRef(fermer);
  rappel.current = fermer;
  useEffect(() => {
    if (!actif) return;
    const jeton = {};
    pileDialogues.push(jeton);
    const boite = ref.current;
    const actuel = document.activeElement as HTMLElement | null;
    const candidat = actuel && actuel !== document.body ? actuel : dernierTouche;
    const origine = candidat && !boite?.contains(candidat) ? candidat : null;
    if (focusInitial && boite && !boite.contains(document.activeElement)) {
      // Jamais un champ de saisie d'office : sur téléphone, le clavier s'ouvrirait et cacherait le bouton principal.
      // Un champ qui doit être prêt à taper le demande lui-même (autoFocus) ; sinon, l'élément marqué data-focus-initial, ou le premier bouton.
      const candidats = [...boite.querySelectorAll<HTMLElement>(FOCALISABLES)];
      const cible = boite.querySelector<HTMLElement>('[data-focus-initial]') ?? candidats.find((x) => !estSaisie(x));
      (cible ?? boite).focus({ preventScroll: true });
    }
    // Le contenu change pendant que la fenêtre est ouverte (lecture terminée, phrase « C'est bien ça ? » qui remplace l'attente) :
    // si l'élément qui avait le focus disparaît, le focus retombe sur la page entière et le lecteur d'écran se perd.
    // Il revient alors sur la réponse attendue de la fenêtre.
    // Seul cas visé : l'élément de la fenêtre qui avait le focus vient d'être retiré du document.
    let dansBoite: Element | null = boite?.contains(document.activeElement) ? document.activeElement : null;
    const suivre = (e: FocusEvent) => { dansBoite = e.target as Element; };
    boite?.addEventListener('focusin', suivre);
    const surveillance = focusInitial && boite && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      if (pileDialogues[pileDialogues.length - 1] !== jeton || !boite.isConnected) return;
      if (!dansBoite || dansBoite.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
      dansBoite = null;
      const cible = boite.querySelector<HTMLElement>('[data-focus-initial]') ?? [...boite.querySelectorAll<HTMLElement>(FOCALISABLES)].find((x) => !estSaisie(x));
      (cible ?? boite).focus({ preventScroll: true });
    }) : null;
    if (surveillance && boite) surveillance.observe(boite, { childList: true, subtree: true });
    const clavier = (e: KeyboardEvent) => {
      if (pileDialogues[pileDialogues.length - 1] !== jeton) return;
      if (e.key === 'Escape' && rappel.current) { e.preventDefault(); rappel.current(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const elts = [...ref.current.querySelectorAll<HTMLElement>(FOCALISABLES)].filter((x) => x.offsetParent !== null);
      if (!elts.length) return;
      const premier = elts[0]!;
      const dernier = elts[elts.length - 1]!;
      if (e.shiftKey && (document.activeElement === premier || !ref.current.contains(document.activeElement))) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && (document.activeElement === dernier || !ref.current.contains(document.activeElement))) { e.preventDefault(); premier.focus(); }
    };
    document.addEventListener('keydown', clavier);
    return () => {
      surveillance?.disconnect();
      boite?.removeEventListener('focusin', suivre);
      document.removeEventListener('keydown', clavier);
      const i = pileDialogues.indexOf(jeton);
      if (i >= 0) pileDialogues.splice(i, 1);
      if (origine && document.contains(origine)) origine.focus();
    };
  }, [actif, ref, focusInitial]);
}
