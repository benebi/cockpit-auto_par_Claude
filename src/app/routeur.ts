import { chargerDemo } from './demo.js';
import { Refus } from '../core/cockpit.js';
import { ErreurUtilisateur, FormatNonPrisEnCharge, type ApplicationCommune } from './application.js';
import { extension } from '../plateforme/depot.js';

/**
 * Routes de l'application, indépendantes du transport : le serveur de l'ordinateur et la version téléphone
 * (qui répond dans la page, sans réseau) appellent la même fonction et obtiennent les mêmes réponses.
 */
export interface Requete {
  methode: string;
  /** Chemin commençant par /api/. */
  chemin: string;
  query: URLSearchParams;
  entetes: Record<string, string | undefined>;
  /** Corps de la requête ; lève ErreurUtilisateur au-delà de la limite. */
  corps(limite: number): Promise<Uint8Array>;
}

export interface Reponse {
  statut: number;
  entetes: Record<string, string>;
  corps: Uint8Array | string;
}

export const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

/**
 * Types servis pour un fichier du coffre : uniquement des formats inertes. Jamais text/html ni image/svg+xml,
 * même si un tel fichier s'y trouvait (version antérieure, sauvegarde fabriquée) : il serait servi en binaire à télécharger.
 */
export const TYPES_COFFRE: Record<string, string> = {
  '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
};
/** CSP d'un fichier du coffre : rien ne s'exécute. `sandbox` empêche le lecteur PDF des navigateurs : elle est omise pour les PDF. */
export const cspCoffre = (pdf: boolean) => `default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; object-src 'self'${pdf ? '' : '; sandbox'}`;
/** CSP des pages HTML produites par l'application (carnet, bilan) : aucune ressource ni script. */
const CSP_PAGE = "default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'";

export function reponseCoffre(nom: string, octets: Uint8Array): Reponse {
  const type = TYPES_COFFRE[extension(nom)] ?? 'application/octet-stream';
  const pdf = type === 'application/pdf';
  return fichier(200, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': cspCoffre(pdf),
    'Content-Disposition': type === 'application/octet-stream' ? 'attachment' : 'inline',
    'Cache-Control': 'private, max-age=3600',
  }, octets);
}

export const LIMITE_OCTETS = 40 * 1024 * 1024;
export const LIMITE_SAUVEGARDE = 1024 * 1024 * 1024;
export const LIMITE_RELEVE = 5 * 1024 * 1024;

export const messageLimite = (limite: number) =>
  limite === LIMITE_SAUVEGARDE ? 'Sauvegarde trop volumineuse (1 Go maximum).' : limite === LIMITE_RELEVE ? 'Relevé trop volumineux (5 Mo maximum).' : 'Fichier trop volumineux (40 Mo maximum).';

const json = (statut: number, corps: unknown): Reponse => ({ statut, entetes: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, corps: JSON.stringify(corps) });
const fichier = (statut: number, entetes: Record<string, string>, corps: Uint8Array | string): Reponse => ({ statut, entetes, corps });

function depuisBase64(t: string): Uint8Array {
  const s = atob(t);
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o;
}

/** Traite une requête /api/ : contrôle anti-CSRF, route, erreurs lisibles, puis instantané après une écriture réussie. */
export async function traiterApi(app: ApplicationCommune, req: Requete): Promise<Reponse> {
  // Toute écriture exige un en-tête que seule notre interface envoie (protection CSRF).
  if (req.methode !== 'GET' && req.entetes['x-cockpit'] !== '1') return json(403, { erreur: 'Requête refusée.' });
  let r: Reponse;
  try {
    r = await router(app, req);
  } catch (e) {
    if (e instanceof FormatNonPrisEnCharge) return json(422, { erreur: e.message, code: e.code });
    if (e instanceof ErreurUtilisateur || e instanceof Refus || (e instanceof Error && /inconnu/i.test(e.message))) return json(400, { erreur: e.message });
    console.error(e);
    return json(500, { erreur: 'Erreur interne.' });
  }
  // Instantané automatique après une écriture réussie, mais hors de la réponse : elle n'attend pas la copie de l'espace.
  if (req.methode === 'POST' && r.statut < 400) app.differer(() => app.instantanes.prendreSansErreur());
  return r;
}

async function router(app: ApplicationCommune, req: Requete): Promise<Reponse> {
  const url = { searchParams: req.query };
  const p = req.chemin.replace(/^\/api/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const m = req.methode;
  const corpsJson = async () => {
    const b = await req.corps(LIMITE_OCTETS);
    if (!b.length) return {} as Record<string, unknown>;
    try {
      return JSON.parse(new TextDecoder().decode(b)) as Record<string, unknown>;
    } catch {
      throw new ErreurUtilisateur('Requête illisible.');
    }
  };
  const c = app.cockpit;

  // GET
  if (m === 'GET') {
    if (p[0] === 'vehicules' && !p[1]) return json(200, { vehicules: app.vehicules(), vide: app.estVide(), aujourdhui: c.aujourdhui(), demo: app.etatDemo() });
    if (p[0] === 'sante') return json(200, { etat: 'ok' });
    if (p[0] === 'vehicules' && p[1]) {
      const id = p[1];
      if (!c.etat().vehicules.has(id)) return json(404, { erreur: 'Véhicule inconnu.' });
      switch (p[2]) {
        case 'cockpit': return json(200, app.tableauDeBord(id));
        case 'historique': return json(200, app.historique(id));
        case 'depenses': return json(200, app.depenses(id));
        case 'kilometrage': return json(200, app.kilometrage(id));
        case 'entretien': return json(200, app.entretien(id));
        case 'controle': return json(200, app.controle(id));
        case 'demarches': return json(200, app.demarches(id));
        case 'pneus': return json(200, app.pneus(id));
        case 'freins': return json(200, app.freins(id));
        case 'budget': return json(200, app.budget(id));
        case 'energie': return json(200, app.analyseEnergie(id));
        case 'bilan': return json(200, app.bilan(id, Number(url.searchParams.get('annee')) || undefined));
        case 'possession': return json(200, app.possession(id));
        case 'achat': return json(200, app.achat(id));
        case 'agenda.ics': {
          // Un fichier par voiture, nommé d'après elle : deux calendriers téléchargés ne s'écrasent pas et se reconnaissent.
          const v = app.vehicules().find((x) => x.id === id);
          const nom = [v?.marque, v?.modele].filter(Boolean).join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
          return fichier(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="cockpit-echeances${nom ? `-${nom}` : ''}.ics"`, 'Cache-Control': 'no-store' }, app.agenda(id));
        }
        case 'bilan.html': {
          return fichier(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': CSP_PAGE }, app.bilanImprimable(id, Number(url.searchParams.get('annee')) || undefined));
        }
        case 'carnet.html': {
          return fichier(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': CSP_PAGE }, app.carnet(id));
        }
        case 'dossier': return json(200, app.dossier(id));
        case 'partages': return json(200, app.listePartages(id));
        case 'pense-betes': return json(200, app.penseBetes(id));
        case 'a-dire-au-garage': return json(200, app.aDireAuGarage(id));
        case 'contraventions': return json(200, app.contraventions(id));
        case 'stationnement': return json(200, app.stationnement(id));
        case 'attente': return json(200, app.attente(id));
        case 'export': {
          const mode = url.searchParams.get('mode') === 'vendeur' ? 'vendeur' : 'complet';
          const zip = app.exportZip(id, mode);
          return fichier(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-${mode}-${c.aujourdhui()}.zip"` }, zip);
        }
      }
    }
    if (p[0] === 'garage') return json(200, app.garage());
    if (p[0] === 'rappels') return json(200, app.rappels(Math.min(3650, Math.max(1, Number(url.searchParams.get('horizon')) || 183))));
    // Alertes à programmer en notifications locales par l'application installée (rien n'est envoyé).
    // « jourMeme=1 » ajoute l'alerte du jour même ; le téléphone filtre ensuite selon le réglage « Me prévenir ».
    if (p[0] === 'alertes') return json(200, app.alertes(undefined, { jourMeme: url.searchParams.get('jourMeme') === '1' }));
    if (p[0] === 'comparaison') return json(200, app.comparer((url.searchParams.get('ids') ?? '').split(',').filter(Boolean)));
    if (p[0] === 'recherche') return json(200, app.rechercher(url.searchParams.get('q') ?? ''));
    if (p[0] === 'sauvegarde') {
      const zip = app.sauvegarde();
      return fichier(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-sauvegarde-${c.aujourdhui()}.zip"`, 'Cache-Control': 'no-store' }, zip);
    }
    if (p[0] === 'instantanes' && !p[1]) return json(200, app.instantanes.lister());
    if (p[0] === 'instantanes' && p[1]) {
      const f = app.instantanes.fichier(p[1]);
      if (!f) return json(404, { erreur: 'Instantané inconnu.' });
      return fichier(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-instantane-${p[1]}"`, 'Cache-Control': 'no-store' }, f);
    }
    if (p[0] === 'agenda.ics') {
      return fichier(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="cockpit-garage.ics"`, 'Cache-Control': 'no-store' }, app.agenda());
    }
    if (p[0] === 'achats') return json(200, app.achats());
    if (p[0] === 'ateliers') return json(200, app.ateliers());
    if (p[0] === 'attente') return json(200, app.attente());
    if (p[0] === 'journal') return json(200, app.journalVue());
    if (p[0] === 'documents' && p[1] && p[2] === 'caviarde') {
      const d = await app.documentCaviarde(p[1]);
      return d ? json(200, d) : json(404, { erreur: 'Document inconnu.' });
    }
    if (p[0] === 'documents' && p[1]) {
      const d = app.document(p[1]);
      return d ? json(200, d) : json(404, { erreur: 'Document inconnu.' });
    }
    if (p[0] === 'coffre' && p[1]) {
      const f = app.fichierCoffre(p[1]);
      if (!f) return json(404, { erreur: 'Fichier inconnu.' });
      return reponseCoffre(p[1], f);
    }
    return json(404, { erreur: 'Route inconnue.' });
  }

  // POST
  if (m === 'POST') {
    if (p[0] === 'import') {
      const nom = decodeURIComponent(String(req.entetes['x-nom-fichier'] ?? 'document'));
      const octets = await req.corps(LIMITE_OCTETS);
      const suggere = req.entetes['x-vehicule'] || undefined;
      // Netteté de la photo d'origine, mesurée par l'interface avant le redressement.
      const nettete = Number(req.entetes['x-nettete']);
      return json(200, await app.importer(nom, octets, suggere, { redressee: req.entetes['x-redressee'] === '1', ...(req.entetes['x-nettete'] && Number.isFinite(nettete) ? { nettete } : {}) }));
    }
    if (p[0] === 'import-pages') {
      const corps = await corpsJson();
      const images = (corps.pages as string[]).map((d) => depuisBase64(d.replace(/^data:image\/\w+;base64,/, '')));
      const original = typeof corps.original === 'string' ? depuisBase64(corps.original) : null;
      return json(200, await app.importerPages(String(corps.nom ?? 'scan'), original, images));
    }
    // Reprise d'une autre appli : « apercu » ne fait que lire ; sans lui, l'historique est enregistré.
    if (p[0] === 'reprise') {
      const corps = await corpsJson();
      const texte = String(corps.texte ?? '');
      if (!texte.trim()) throw new ErreurUtilisateur('Fichier vide.');
      const v = typeof corps.vehiculeId === 'string' ? corps.vehiculeId : undefined;
      return json(200, p[1] === 'apercu' ? app.apercuReprise(texte, v) : app.reprendreHistorique(texte, v));
    }
    if (p[0] === 'noter') {
      const corps = await corpsJson();
      const texte = String(corps.texte ?? '').trim();
      if (!texte) throw new ErreurUtilisateur('Texte vide.');
      return json(200, app.noter(texte, typeof corps.vehiculeId === 'string' ? corps.vehiculeId : undefined));
    }
    if (p[0] === 'vehicules' && !p[1]) return json(200, app.creerVehicule(await corpsJson()));
    if (p[0] === 'vehicules' && p[1] && p[2] === 'reconnaitre') {
      const corps = await corpsJson();
      return json(200, app.reconnaitreVehicule(p[1], String(corps.vehiculeId ?? '')));
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'defaire-reconnaissance') return json(200, app.defaireReconnaissance(p[1]));
    if (p[0] === 'vehicules' && p[1] && p[2] === 'identifier') {
      const corps = await corpsJson();
      const usage = corps.usage === 'etude' ? 'etude' : undefined;
      return json(200, app.identifierVehicule(p[1], String(corps.plaque ?? ''), usage));
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'usage') {
      const corps = await corpsJson();
      if (corps.usage !== 'etude' && corps.usage !== 'possede' && corps.usage !== 'vendue') throw new ErreurUtilisateur('Statut inconnu.');
      return json(200, { lotId: app.definirUsage(p[1], corps.usage) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'annonce') {
      const corps = await corpsJson();
      return json(200, { lotId: app.annonce(p[1], String(corps.prix ?? ''), String(corps.km ?? ''), String(corps.source ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'demarches' && p[3]) {
      const corps = await corpsJson();
      const action = String(corps.action);
      if (action !== 'ouvrir' && action !== 'declarer' && action !== 'prouver') throw new ErreurUtilisateur('Action inconnue.');
      const lotId = app.agirDemarche(p[1], p[3], action, typeof corps.etape === 'string' ? corps.etape : undefined, typeof corps.documentId === 'string' ? corps.documentId : undefined);
      return json(200, { lotId });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'achat') {
      const corps = await corpsJson();
      return json(200, { lotId: app.declarerAchat(p[1], String(corps.prix ?? ''), String(corps.date ?? ''), String(corps.km ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'entretien-fait') {
      return json(200, { lotId: app.declarerEntretien(p[1], await corpsJson()) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'intervalles') {
      const corps = await corpsJson();
      return json(200, { lotId: app.definirIntervalle(p[1], String(corps.composant ?? ''), String(corps.mois ?? ''), String(corps.km ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'stationnement' && p[3] && p[4] === 'suite') {
      const corps = await corpsJson();
      return json(200, { lotId: app.suiteStationnement(p[1], p[3], String(corps.type ?? ''), corps.centimes ?? null) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'contraventions' && p[3] && p[4] === 'suite') {
      const corps = await corpsJson();
      return json(200, { lotId: app.suiteContravention(p[1], p[3], String(corps.type ?? ''), corps.centimes ?? null) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'pense-betes' && p[3] && p[4] === 'fait') {
      return json(200, { lotId: app.penseBeteFait(p[1], p[3]) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'pense-betes') {
      const corps = await corpsJson();
      return json(200, { lotId: app.noterPenseBete(p[1], String(corps.texte ?? ''), String(corps.date ?? ''), String(corps.km ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'partages') {
      const corps = await corpsJson();
      return json(200, app.creerPartage(p[1], corps.sections, corps.jours, corps.libelle));
    }
    if (p[0] === 'partages' && p[1] && p[2] === 'revoquer') {
      app.revoquerPartage(p[1]);
      return json(200, { ok: true });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'revente') {
      const corps = await corpsJson();
      return json(200, { lotId: app.declarerRevente(p[1], String(corps.prix ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'supprimer') {
      const corps = await corpsJson();
      if (corps.confirmation !== 'SUPPRIMER') throw new ErreurUtilisateur('Confirmation manquante.');
      return json(200, app.supprimerVehicule(p[1]));
    }
    if (p[0] === 'documents' && p[1] && p[2] === 'abandonner') return json(200, app.abandonnerImport(p[1]));
    if (p[0] === 'documents' && p[1] && p[2] === 'type') {
      const corps = await corpsJson();
      return json(200, app.reclasserDocument(p[1], String(corps.type ?? '')));
    }
    if (p[0] === 'documents' && p[1] && p[2] === 'kilometrage') return json(200, app.completerKilometrage(p[1], String((await corpsJson()).km ?? '')));
    if (p[0] === 'documents' && p[1] && p[2] === 'effacer') {
      const corps = await corpsJson();
      if (corps.confirmation !== true) throw new ErreurUtilisateur('Confirmation manquante.');
      return json(200, app.effacerDocument(p[1]));
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'confirmer') return json(200, { appliques: c.confirmerVehicule(p[1]) });
    if (p[0] === 'lots' && p[1] && p[2] === 'annuler') {
      return json(200, { ok: true, ...c.annulerLot(p[1]) });
    }
    if (p[0] === 'lots' && p[1] && p[2] === 'retablir') {
      c.retablirLot(p[1]);
      return json(200, { ok: true });
    }
    if (p[0] === 'lots' && p[1] && p[2] === 'autre-voiture') return json(200, c.autreVoiture(p[1]));
    if (p[0] === 'lots' && p[1] && p[2] === 'rattacher') {
      const corps = await corpsJson();
      c.rattacherLot(p[1], String(corps.vehiculeId));
      return json(200, { ok: true });
    }
    if (p[0] === 'assertions' && p[1] && p[2] === 'ignorer') {
      c.ignorerAssertion(p[1]);
      return json(200, { ok: true });
    }
    if (p[0] === 'assertions' && p[1] && p[2] === 'remettre') {
      c.remettreAValider(p[1]);
      return json(200, { ok: true });
    }
    if (p[0] === 'assertions' && p[1] && p[2] === 'confirmer') {
      c.confirmerAssertion(p[1]);
      return json(200, { ok: true });
    }
    if (p[0] === 'assertions' && p[1] && p[2] === 'corriger') {
      const corps = await corpsJson();
      return json(200, { id: app.corriger(p[1], String(corps.valeur ?? '')) });
    }
    if (p[0] === 'rapprochement') {
      const texte = new TextDecoder().decode(await req.corps(LIMITE_RELEVE));
      return json(200, app.rapprochement(texte));
    }
    if (p[0] === 'paiements') {
      const corps = await corpsJson();
      const centimes = Math.round(Number(String(corps.montant).replace(/\s/g, '').replace(',', '.')) * 100);
      if (!Number.isFinite(centimes) || !/^\d{4}-\d{2}-\d{2}$/.test(String(corps.date)) || !String(corps.justificatif ?? '').trim()) {
        throw new ErreurUtilisateur('Montant, date et justificatif sont nécessaires.');
      }
      return json(200, { id: c.confirmerPaiement(String(corps.vehiculeId), centimes, String(corps.date), String(corps.justificatif)) });
    }
    if (p[0] === 'restauration' && p[1] === 'verifier') {
      return json(200, await app.verifierSauvegarde(await req.corps(LIMITE_SAUVEGARDE)));
    }
    if (p[0] === 'restauration') {
      const zip = await req.corps(LIMITE_SAUVEGARDE);
      return json(200, await app.restaurer(zip));
    }
    if (p[0] === 'demo') {
      if (!app.peutChargerDemo()) throw new ErreurUtilisateur('La démo se charge seulement quand le garage est vide.');
      chargerDemo(app);
      return json(200, { ok: true });
    }
  }
  return json(404, { erreur: 'Route inconnue.' });
}
