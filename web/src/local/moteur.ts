import { ApplicationCommune } from '../../../src/app/application.js';
import { traiterApi } from '../../../src/app/routeur.js';
import type { Lecteur } from '../../../src/extraction/lecture.js';
import { imageReduite } from '../photo';
import { demarrerOnglet, etatOnglet, surEtatOnglet } from './onglet';
import { StockageLocal } from './stockage';

/**
 * Moteur de la version téléphone : la même application que sur l'ordinateur, exécutée dans la page.
 * Les appels /api/ de l'interface lui sont remis directement ; ceux des images et des liens
 * (originaux, exports, impressions) lui parviennent par le service worker.
 *
 * Si la base de l'appareil ne se relit pas (journal abîmé, sauvegarde piégée restaurée par une version antérieure),
 * le moteur passe en mode secours : toutes les routes répondent 503 « corrompu », sauf l'export brut de ce qui reste lisible,
 * et l'interface propose d'exporter, de tout effacer ou de remplacer par une sauvegarde.
 */
export interface Moteur {
  traiter(requete: Request): Promise<Response>;
  stockage: StockageLocal;
  /** Raison du mode secours, ou null si la base se relit normalement. */
  secours: string | null;
}

let moteur: Promise<Moteur> | null = null;

/** Travail différé (instantané automatique) : quand la page est inactive, au plus tard 2 s après la réponse. */
const differer = (travail: () => void) => {
  const ric = (globalThis as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(travail, { timeout: 2000 });
  else setTimeout(travail, 50);
};

const reponseJson = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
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
  // Repère lu à l'ouverture suivante (protection.ts) : il y a désormais des données à protéger sur ce téléphone.
  try { localStorage.setItem('cockpit.donnees', '1'); } catch { /* stockage indisponible */ }
  void import('../protection').then((p) => p.demanderProtection()).catch(() => undefined);
}

/**
 * Lecteur de documents chargé au premier document seulement : son code (lecture optique, PDF, compteur, environ 100 ko
 * compressés) n'est plus sur le chemin de l'ouverture de l'appli, ce qui compte sur un téléphone lent en 3G.
 */
const chargerLecteur = () => import('./lecteur').then((m) => m.lecteurNavigateur);
const lecteurDiffere: Lecteur = {
  pdf: async (octets) => (await chargerLecteur()).pdf(octets),
  ocr: async (image, options) => (await chargerLecteur()).ocr(image, options),
};

export function moteurLocal(): Promise<Moteur> {
  if (moteur) return moteur;
  const enCours: Promise<Moteur> = (async () => {
    await demarrerOnglet();
    if (etatOnglet() !== 'maitre') throw new Error(MESSAGE_AILLEURS);
    const stockage = await StockageLocal.ouvrir();
    const horloge = () => new Date();
    const instantanes = stockage.depot('instantanes');
    let secours: string | null = null;
    let app: ApplicationCommune | null = null;
    try {
      app = new ApplicationCommune({
        journal: stockage.journal(horloge),
        coffre: stockage.depot('coffre'),
        donnees: stockage.depot('donnees'),
        instantanes,
        lecteur: lecteurDiffere,
        horloge,
        differer,
        decoderImage: imageReduite,
      });
      app.controlerLisible();
    } catch (e) {
      console.warn('Base illisible, mode secours :', e);
      secours = (e as Error)?.message ?? 'Données illisibles.';
      app = null;
    }
    const traiter = async (requete: Request): Promise<Response> => {
      const url = new URL(requete.url, location.origin);
      if (!app) {
        if (url.pathname === '/api/sante') return reponseJson(200, { etat: 'corrompu', raison: secours });
        if (url.pathname === '/api/secours/export' && requete.method === 'GET') return exportSecours(stockage);
        return reponseJson(503, { erreur: 'Les données de cet appareil sont illisibles : exportez ce qui peut l’être, restaurez une sauvegarde ou effacez tout.', code: 'corrompu' });
      }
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
      if (!app) return reponseJson(503, { erreur: secours ?? 'Données illisibles.', code: 'corrompu' });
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
          // La taille est contrôlée avant de lire le contenu en mémoire.
          const blob = await requete.blob();
          if (blob.size > limite) throw new Error('Fichier trop volumineux.');
          return new Uint8Array(await blob.arrayBuffer());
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
          return reponseJson(507, { erreur: (e as Error).message });
        }
        if (r.statut < 400) demanderPersistance();
      }
      return new Response(typeof r.corps === 'string' ? r.corps : r.corps.slice().buffer, { status: r.statut, headers: r.entetes });
    };
    return { traiter, stockage, secours };
  })();
  moteur = enCours;
  // Échec d'ouverture (autre fenêtre, base bloquée) : on réessaiera au prochain appel.
  enCours.catch(() => { if (moteur === enCours) moteur = null; });
  return enCours;
}

/**
 * Mode secours : tout ce qui est encore stocké, sans interprétation (journal ligne à ligne, originaux),
 * dans un ZIP à garder avant d'effacer. Ce n'est pas une sauvegarde restaurable telle quelle.
 */
async function exportSecours(stockage: StockageLocal): Promise<Response> {
  const { zipSync, strToU8 } = await import('fflate');
  const contenu: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  const lignes: string[] = [];
  for (const e of stockage.entrees) {
    try { lignes.push(JSON.stringify(e)); } catch { lignes.push('{"illisible":true}'); }
  }
  contenu['journal-brut.jsonl'] = strToU8(lignes.join('\n'));
  const coffre = stockage.depot('coffre');
  for (const nom of coffre.noms()) {
    const octets = coffre.lire(nom);
    if (octets && /^[A-Za-z0-9._-]{1,120}$/.test(nom)) contenu[`originaux/${nom}.bin`] = [octets, { level: 0 }];
  }
  contenu['LISEZMOI.txt'] = strToU8("Export de secours de Cockpit automobile : données brutes trouvées sur l'appareil, telles quelles.\nLes originaux sont nommés par leur empreinte SHA-256 ; l'extension .bin est ajoutée pour qu'aucun ne s'ouvre par accident.\n");
  const zip = zipSync(contenu);
  return new Response(zip.slice().buffer, {
    status: 200,
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-secours-${new Date().toISOString().slice(0, 10)}.zip"`, 'Cache-Control': 'no-store' },
  });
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
