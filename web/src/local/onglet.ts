/**
 * Une seule fenêtre écrit dans la base de l'appareil (version téléphone).
 *
 * Deux onglets (ou la web app installée et un onglet du navigateur) qui écrivent chacun depuis leur copie en mémoire
 * perdent des écritures : numéros du journal en double, données affichées mais jamais enregistrées.
 * Un verrou Web Locks désigne la fenêtre qui travaille ; les autres l'expliquent et attendent leur tour
 * (elles prennent la main d'elles-mêmes quand la première se ferme, ou sur demande, « Utiliser ici »).
 * Sans Web Locks (navigateur ancien), chaque fenêtre travaille comme avant.
 */
export type EtatOnglet = 'attente' | 'maitre' | 'ailleurs';

const NOM = 'cockpit-automobile-base';
let etat: EtatOnglet = 'attente';
let enFile = false;
let demarre: Promise<EtatOnglet> | null = null;
const abonnes = new Set<(e: EtatOnglet) => void>();

type Verrous = {
  request: (nom: string, options: { ifAvailable?: boolean; steal?: boolean }, rappel: (verrou: unknown) => unknown) => Promise<unknown>;
};
const verrous = (): Verrous | undefined => (typeof navigator !== 'undefined' ? (navigator as unknown as { locks?: Verrous }).locks : undefined);

function changer(e: EtatOnglet) {
  if (etat === e) return;
  etat = e;
  for (const f of abonnes) f(e);
}

/**
 * Demande le verrou. `ok(true)` dès qu'il est tenu (il l'est ensuite jusqu'à la fermeture de la page),
 * `ok(false)` s'il est pris ailleurs (avec ifAvailable). Si une autre fenêtre le vole, cette fenêtre passe « ailleurs ».
 */
function prendre(options: { ifAvailable?: boolean; steal?: boolean }): Promise<boolean> {
  const l = verrous()!;
  return new Promise<boolean>((ok) => {
    l.request(NOM, options, (verrou) => {
      if (!verrou) { ok(false); return undefined; }
      ok(true);
      changer('maitre');
      return new Promise(() => {}); // tenu tant que la page vit
    }).catch((e: unknown) => {
      // AbortError : une autre fenêtre a pris la main (« Utiliser ici »).
      if ((e as { name?: string })?.name === 'AbortError') { changer('ailleurs'); attendreSonTour(); }
      ok(false);
    });
  });
}

/** Fait la queue : la main revient à cette fenêtre dès que celle qui la tient se ferme. */
function attendreSonTour() {
  if (enFile) return;
  enFile = true;
  void prendre({}).then((ok) => { enFile = false; if (!ok && etat !== 'maitre') attendreSonTour(); });
}

/** Détermine, une fois, si cette fenêtre peut utiliser la base. */
export function demarrerOnglet(): Promise<EtatOnglet> {
  demarre ??= (async () => {
    if (!verrous()) { changer('maitre'); return etat; }
    try {
      const ok = await prendre({ ifAvailable: true });
      if (!ok) { changer('ailleurs'); attendreSonTour(); }
    } catch {
      changer('maitre');
    }
    return etat;
  })();
  return demarre;
}

/** Prend la main depuis cette fenêtre : l'autre fenêtre est prévenue et cesse d'écrire. */
export async function utiliserIci(): Promise<void> {
  if (!verrous()) return;
  await prendre({ steal: true });
}

export const etatOnglet = () => etat;

export function surEtatOnglet(f: (e: EtatOnglet) => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}
