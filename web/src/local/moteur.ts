import { ApplicationCommune } from '../../../src/app/application.js';
import { traiterApi } from '../../../src/app/routeur.js';
import { lecteurNavigateur } from './lecteur';
import { StockageLocal } from './stockage';

/**
 * Moteur de la version téléphone : la même application que sur l'ordinateur, exécutée dans la page.
 * Les appels /api/ de l'interface lui sont remis directement ; ceux des images et des liens
 * (originaux, exports, impressions) lui parviennent par le service worker.
 */
export interface Moteur {
  traiter(requete: Request): Promise<Response>;
  stockage: StockageLocal;
}

let moteur: Promise<Moteur> | null = null;

export function moteurLocal(): Promise<Moteur> {
  moteur ??= (async () => {
    // Demande au navigateur de ne pas effacer ces données pour libérer de la place.
    void navigator.storage?.persist?.().catch(() => false);
    const stockage = await StockageLocal.ouvrir();
    const horloge = () => new Date();
    const app = new ApplicationCommune({
      journal: stockage.journal(horloge),
      coffre: stockage.depot('coffre'),
      donnees: stockage.depot('donnees'),
      instantanes: stockage.depot('instantanes'),
      lecteur: lecteurNavigateur,
      horloge,
    });
    const traiter = async (requete: Request): Promise<Response> => {
      const url = new URL(requete.url, location.origin);
      const entetes: Record<string, string> = {};
      requete.headers.forEach((v, k) => { entetes[k.toLowerCase()] = v; });
      const r = await traiterApi(app, {
        methode: requete.method,
        chemin: url.pathname,
        query: url.searchParams,
        entetes,
        corps: async (limite) => {
          const o = new Uint8Array(await requete.arrayBuffer());
          if (o.length > limite) throw new Error('Fichier trop volumineux.');
          return o;
        },
      });
      // Une écriture n'est confirmée à l'interface qu'une fois recopiée sur l'appareil.
      if (requete.method !== 'GET') {
        try {
          await stockage.attendre();
        } catch (e) {
          return new Response(JSON.stringify({ erreur: (e as Error).message }), { status: 507, headers: { 'Content-Type': 'application/json' } });
        }
      }
      return new Response(typeof r.corps === 'string' ? r.corps : r.corps.slice().buffer, { status: r.statut, headers: r.entetes });
    };
    return { traiter, stockage };
  })();
  return moteur;
}

/** Supprime toute la base de l'appareil ; le moteur repart d'une base vide au prochain appel. */
export async function effacerToutLocal(): Promise<void> {
  const courant = moteur;
  moteur = null;
  if (courant) await (await courant).stockage.toutEffacer();
  else await StockageLocal.effacerSansOuvrir();
}

/** Répond aux requêtes que le service worker relaie (images du coffre, téléchargements, pages imprimables). */
export function servirLeServiceWorker() {
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    const d = e.data as { type?: string; url?: string } | null;
    const port = e.ports[0];
    if (d?.type !== 'cockpit-api' || !d.url || !port) return;
    void moteurLocal()
      .then((m) => m.traiter(new Request(new URL(d.url!, location.origin), { method: 'GET' })))
      .then(async (r) => {
        const corps = await r.arrayBuffer();
        const entetes: Record<string, string> = {};
        r.headers.forEach((v, k) => { entetes[k] = v; });
        port.postMessage({ statut: r.status, entetes, corps }, [corps]);
      })
      .catch((err) => port.postMessage({ statut: 500, entetes: { 'Content-Type': 'text/plain; charset=utf-8' }, corps: new TextEncoder().encode(String(err)).buffer }));
  });
}
