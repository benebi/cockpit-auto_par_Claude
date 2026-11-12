import { useDialogue } from './communs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Car, CornerDownLeft, FileText, Info, LayoutGrid, Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { api, APPAREIL, type ResultatRecherche } from '../api';
import { useApp } from '../contexte';

export interface PageNavigable { cle: string; libelle: string }

type Element =
  | { sorte: 'page'; cle: string; titre: string; detail: string }
  | { sorte: 'resultat'; r: ResultatRecherche };

const ICONES: Record<string, ReactNode> = { page: <LayoutGrid size={16} />, vehicule: <Car size={16} />, information: <Info size={16} />, document: <FileText size={16} /> };
const GROUPES: Record<string, string> = { page: 'Pages', vehicule: 'Véhicules', information: 'Informations', document: 'Documents' };
const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Ouvre la recherche avec Ctrl+K (ou Cmd+K) et « / » hors d'un champ de saisie. */
export function useRaccourciRecherche(ouvrir: () => void) {
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement | null;
      const dansChamp = !!cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT' || cible.isContentEditable);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !dansChamp)) {
        e.preventDefault();
        ouvrir();
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [ouvrir]);
}

export function PaletteRecherche({ pages, fermer, allerPage, choisirVehicule }: { pages: PageNavigable[]; fermer: () => void; allerPage: (cle: string) => void; choisirVehicule: (id: string) => void }) {
  const { ouvrirDocument } = useApp();
  const [q, setQ] = useState('');
  const [resultats, setResultats] = useState<ResultatRecherche[]>([]);
  const [actif, setActif] = useState(0);
  const entree = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResultats([]); return; }
    let annule = false;
    const t = setTimeout(() => api.rechercher(q).then((r) => !annule && setResultats(r)).catch(() => !annule && setResultats([])), 120);
    return () => { annule = true; clearTimeout(t); };
  }, [q]);

  const elements = useMemo<Element[]>(() => {
    const n = sansAccents(q.trim());
    const pagesTrouvees = pages.filter((p) => !n || sansAccents(p.libelle).includes(n)).map((p) => ({ sorte: 'page' as const, cle: p.cle, titre: p.libelle, detail: 'Aller à la page' }));
    return n.length < 2 ? pagesTrouvees : [...resultats.map((r) => ({ sorte: 'resultat' as const, r })), ...pagesTrouvees.slice(0, 3)];
  }, [q, pages, resultats]);
  useEffect(() => setActif(0), [elements]);
  useEffect(() => {
    liste.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [actif]);

  const choisir = (e: Element) => {
    fermer();
    if (e.sorte === 'page') return allerPage(e.cle);
    const r = e.r;
    if (r.vehiculeId) choisirVehicule(r.vehiculeId);
    if (r.type === 'vehicule') return allerPage('cockpit');
    if (r.documentId) ouvrirDocument(r.documentId, r.assertionId ?? undefined);
  };

  const boite = useRef<HTMLDivElement>(null);
  // Échap ferme où que soit le focus (champ ou résultat) ; le focus initial est déjà posé sur le champ.
  // Fonction stable : le dialogue ne se réinstalle pas (et ne déplace pas le focus) à chaque rendu du parent.
  const fermerRef = useRef(fermer);
  fermerRef.current = fermer;
  const fermerStable = useCallback(() => fermerRef.current(), []);
  useDialogue(boite, true, fermerStable, false);
  // Après useDialogue : il mémorise d'abord le bouton d'origine, auquel le focus revient à la fermeture.
  useEffect(() => entree.current?.focus(), []);
  const sorte = (e: Element) => (e.sorte === 'page' ? 'page' : e.r.type);
  return (
    <div className="voile modale-centre recherche-voile" onClick={fermer}>
      <div ref={boite} className="palette" role="dialog" aria-modal="true" aria-label="Rechercher" onClick={(e) => e.stopPropagation()}>
        <div className="palette-entree">
          <Search size={18} aria-hidden="true" />
          <input ref={entree} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher : vidange, distribution, FN-318-QR, assureur…" aria-label="Rechercher" role="combobox" aria-expanded={elements.length > 0} aria-controls="palette-resultats"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActif((a) => Math.min(elements.length - 1, a + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActif((a) => Math.max(0, a - 1)); }
              else if (e.key === 'Enter' && elements[actif]) { e.preventDefault(); choisir(elements[actif]!); }
            }} />
          <kbd className="seulement-clavier">Échap</kbd>
          {/* Sur téléphone, pas de touche Échap : un vrai bouton, assez grand pour le doigt. */}
          <button type="button" className="bouton discret fermer-palette" onClick={fermerStable} aria-label="Fermer la recherche"><X size={18} aria-hidden="true" /></button>
        </div>
        <ul className="palette-resultats" id="palette-resultats" role="listbox" ref={liste}>
          {elements.map((e, i) => {
            const s = sorte(e);
            const nouveauGroupe = i === 0 || sorte(elements[i - 1]!) !== s;
            const titre = e.sorte === 'page' ? e.titre : e.r.titre;
            const detail = e.sorte === 'page' ? e.detail : e.r.detail;
            return (
              <li key={`${s}-${i}`} role="presentation">
                {nouveauGroupe && <div className="palette-groupe">{GROUPES[s]}</div>}
                <button role="option" aria-selected={i === actif} className={`palette-element ${i === actif ? 'actif' : ''}`} onMouseMove={() => setActif(i)} onClick={() => choisir(e)}>
                  <span className="palette-icone">{ICONES[s]}</span>
                  <span style={{ minWidth: 0, flex: 1 }}><span className="palette-titre">{titre}</span><span className="palette-detail">{detail}</span></span>
                  {i === actif && <CornerDownLeft size={14} className="muet" />}
                </button>
              </li>
            );
          })}
        </ul>
        {q.trim().length >= 2 && !elements.length && <div className="vide" style={{ padding: 24 }}>Aucun résultat pour « {q.trim()} ».</div>}
        {q.trim().length < 2 && <div className="muet petit" style={{ padding: '10px 18px 14px', borderTop: '1px solid var(--bord)' }}>Cherche dans vos véhicules, les informations extraites et le texte de vos documents. Tout reste sur {APPAREIL}.</div>}
      </div>
    </div>
  );
}
