import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type TypeToast = 'info' | 'ok' | 'attention' | 'danger';
interface Toast {
  id: number;
  type: TypeToast;
  titre: string;
  texte?: string;
  action?: { libelle: string; faire: () => void };
}

interface Contexte {
  /** Incrémenté après chaque écriture : les pages rechargent leurs données. */
  version: number;
  rafraichir: () => void;
  notifier: (t: Omit<Toast, 'id'>) => void;
  ouvrirDocument: (documentId: string, assertionId?: string) => void;
  document: { id: string; assertionId?: string } | null;
  fermerDocument: () => void;
}

const Ctx = createContext<Contexte | null>(null);

export function FournisseurApp({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [document, setDocument] = useState<{ id: string; assertionId?: string } | null>(null);
  const rafraichir = useCallback(() => setVersion((v) => v + 1), []);
  const notifier = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((l) => [...l.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), t.action ? 9000 : 5000);
  }, []);
  // Messages venus hors de React (téléchargements préparés dans la page, voir telechargement.ts).
  useEffect(() => {
    const surMessage = (e: Event) => notifier((e as CustomEvent<Omit<Toast, 'id'>>).detail);
    window.addEventListener('cockpit:notifier', surMessage);
    return () => window.removeEventListener('cockpit:notifier', surMessage);
  }, [notifier]);
  return (
    <Ctx.Provider value={{ version, rafraichir, notifier, document, ouvrirDocument: (id, assertionId) => setDocument({ id, ...(assertionId ? { assertionId } : {}) }), fermerDocument: () => setDocument(null) }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <div className="ligne-espacee">
              <strong>{t.titre}</strong>
              {t.action && <button className="bouton petit" onClick={() => { t.action!.faire(); setToasts((l) => l.filter((x) => x.id !== t.id)); }}>{t.action.libelle}</button>}
            </div>
            {t.texte && <div className="second petit" style={{ marginTop: 4 }}>{t.texte}</div>}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useApp(): Contexte {
  const c = useContext(Ctx);
  if (!c) throw new Error('Contexte absent');
  return c;
}
