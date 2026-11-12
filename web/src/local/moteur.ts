import { ApplicationCommune } from '../../../src/app/application.js';
import { traiterApi } from '../../../src/app/routeur.js';
import { lecteurNavigateur } from './lecteur';
import { demarrerOnglet, etatOnglet, surEtatOnglet } from './onglet';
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

export const MESSAGE_AILLEURS = 'L’application est ouverte dans une autre fenêtre ou un autre onglet : c’est là qu’elle enregistre. Revenez-y, ou choisissez « Utiliser ici ».';

/** Une autre fenêtre a pris la main : celle-ci n'écrit plus rien et relira la base si elle reprend la main. */
surEtatOnglet((e) => {
  if (e !== 'ailleurs' || !moteur) return;
  const courant = moteur;
  moteur = null;
  void courant.then((m) => m.stockage.fermer(MESSAGE_AILLEURS)).catch(() => undefined);
});

let persistanceDemandee = false;
/**
 * Demande au navigateur de ne pas effacer ces données pour libérer de la place, au moment où il y a quelque chose
 * à protéger (première écriture) plutôt qu'à l'ouverture. Le résultat est affiché dans Sauvegarde (protection.ts).
 */
function demanderPersistance() {
  if (persistanceDemandee) return;
  persistanceDemandee = true;
  void import('../protection').then((p) => p.demanderProtection()).catch(() => undefined);
}

export function moteurLocal(): Promise<Moteur> {
  if (moteur) return moteur;
  const enCours: Promise<Moteur> = (async () => {
    await demarrerOnglet();
    if (etatOnglet() !== 'maitre') throw new Error(MESSAGE_AILLEURS);
    const stockage = await StockageLocal.ouvrir();
    const horloge = () => new Date();
    const instantanes = stockage.depot('instantanes');
    const app = new ApplicationCommune({
      journal: stockage.journal(horloge),
      coffre: stockage.depot('coffre'),
      donnees: stockage.depot('donnees'),
      instantanes,
      lecteur: lecteurNavigateur,
      horloge,
    });
    const traiter = async (requete: Request): Promise<Response> => {
      const url = new URL(requete.url, location.origin);
      // Instantané demandé : son contenu est lu sur l'appareil pour ce téléchargement seulement.
      const instantane = requete.method === 'GET' ? /^\/api\/instantanes\/([^/]+)$/.exec(url.pathname)?.[1] : undefined;
      if (instantane) await instantanes.precharger(decodeURIComponent(instantane));
      try {
        return await repondre(requete, url);
      } finally {
        if (instantane) instantanes.oublier(decodeURIComponent(instantane));
      }
    };
    // Les requêtes qui écrivent passent une par une : chacune forme un lot écrit en une seule transaction.
    let fileEcritures: Promise<unknown> = Promise.resolve();
    const repondre = (requete: Request, url: URL): Promise<Response> => {
      if (requete.method === 'GET') return executer(requete, url);
      const t = fileEcritures.then(() => executer(requete, url));
      fileEcritures = t.catch(() => undefined);
      return t;
    };
    const executer = async (requete: Request, url: URL): Promise<Response> => {
      const ecrit = requete.method !== 'GET';
      const entetes: Record<string, string> = {};
      requete.headers.forEach((v, k) => { entetes[k.toLowerCase()] = v; });
      if (ecrit) stockage.debutLot();
      let r: Awaited<ReturnType<typeof traiterApi>>;
      try {
        r = await traiterApi(app, {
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
      } finally {
        // Même en cas d'exception, ce qui a changé en mémoire part sur le disque (ou l'échec est constaté ci-dessous).
        if (ecrit) await stockage.finLot().catch(() => undefined);
      }
      // Une écriture n'est confirmée à l'interface qu'une fois recopiée sur l'appareil.
      if (ecrit) {
        try {
          await stockage.attendre();
        } catch (e) {
          // Rien n'a été écrit : la mémoire ne reflète plus l'appareil. Le moteur sera recréé depuis IndexedDB.
          if (moteur === enCours) moteur = null;
          stockage.fermer('Une écriture a échoué : les données sont relues depuis l’appareil.');
          return new Response(JSON.stringify({ erreur: (e as Error).message }), { status: 507, headers: { 'Content-Type': 'application/json' } });
        }
        if (r.statut < 400) demanderPersistance();
      }
      return new Response(typeof r.corps === 'string' ? r.corps : r.corps.slice().buffer, { status: r.statut, headers: r.entetes });
    };
    return { traiter, stockage };
  })();
  moteur = enCours;
  // Échec d'ouverture (autre fenêtre, base bloquée) : on réessaiera au prochain appel.
  enCours.catch(() => { if (moteur === enCours) moteur = null; });
  return enCours;
}

/** Supprime toute la base de l'appareil ; le moteur repart d'une base vide au prochain appel. */
export async function effacerToutLocal(): Promise<void> {
  const courant = moteur;
  moteur = null;
  if (courant) await (await courant).stockage.toutEffacer();
  else await StockageLocal.effacerSansOuvrir();
}

/** Réponse à un téléchargement préparée dans la page (sans passer par le service worker), voir telechargement.ts. */
export async function reponseLocale(url: string): Promise<Response> {
  return (await moteurLocal()).traiter(new Request(new URL(url, location.origin), { method: 'GET' }));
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
