import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Application, ErreurUtilisateur, FormatNonPrisEnCharge } from './application.js';
import { chargerDemo } from '../app/demo.js';

const RACINE_WEB = fileURLToPath(new URL('../../web/dist/', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

const LIMITE_OCTETS = 40 * 1024 * 1024;

const LIMITE_SAUVEGARDE = 1024 * 1024 * 1024;
const LIMITE_RELEVE = 5 * 1024 * 1024;

async function lireCorps(req: IncomingMessage, limite = LIMITE_OCTETS): Promise<Buffer> {
  const morceaux: Buffer[] = [];
  let taille = 0;
  for await (const m of req) {
    taille += (m as Buffer).length;
    if (taille > limite) throw new ErreurUtilisateur(limite === LIMITE_OCTETS ? 'Fichier trop volumineux (40 Mo maximum).' : 'Sauvegarde trop volumineuse (1 Go maximum).');
    morceaux.push(m as Buffer);
  }
  return Buffer.concat(morceaux);
}

const json = (res: ServerResponse, statut: number, corps: unknown) => {
  res.writeHead(statut, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corps));
};

export function creerServeur(app: Application, port: number) {
  const hotesAutorises = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    // Protection contre le DNS rebinding : seul l'hôte local est servi.
    if (!hotesAutorises.has(req.headers.host ?? '')) {
      res.writeHead(421).end('Hôte non autorisé');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    try {
      if (url.pathname.startsWith('/api/')) {
        // Toute écriture exige un en-tête que seul notre interface envoie (protection CSRF).
        if (req.method !== 'GET' && req.headers['x-cockpit'] !== '1') {
          json(res, 403, { erreur: 'Requête refusée.' });
          return;
        }
        await routeApi(app, req, res, url);
        if (req.method === 'POST' && res.statusCode < 400) app.instantanes.prendreSansErreur();
        return;
      }
      if (url.pathname.startsWith('/partage/') && req.method === 'GET') {
        // Consultation partagée : page sans script, non indexée, jamais mise en cache.
        const html = app.pagePartage(url.pathname.slice('/partage/'.length));
        res.writeHead(html ? 200 : 410, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        });
        res.end(html ?? Application.pageIndisponible());
        return;
      }
      servirStatique(res, url.pathname);
    } catch (e) {
      if (e instanceof FormatNonPrisEnCharge) json(res, 422, { erreur: e.message, code: e.code });
      else if (e instanceof ErreurUtilisateur || (e instanceof Error && /inconnu/i.test(e.message))) json(res, 400, { erreur: e.message });
      else {
        console.error(e);
        json(res, 500, { erreur: 'Erreur interne.' });
      }
    }
  });
}

function servirStatique(res: ServerResponse, chemin: string) {
  const relatif = path.normalize(decodeURIComponent(chemin)).replace(/^([/\\])+/, '');
  let fichier = path.join(RACINE_WEB, relatif);
  if (!fichier.startsWith(RACINE_WEB) || !existsSync(fichier) || statSync(fichier).isDirectory()) fichier = path.join(RACINE_WEB, 'index.html');
  if (!existsSync(fichier)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end("Interface non construite : lancez « npm run app ».");
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(fichier)] ?? 'application/octet-stream',
    'Cache-Control': fichier.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; script-src 'self'",
  });
  res.end(readFileSync(fichier));
}

async function routeApi(app: Application, req: IncomingMessage, res: ServerResponse, url: URL) {
  const p = url.pathname.replace(/^\/api/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const m = req.method ?? 'GET';
  const corpsJson = async () => {
    const b = await lireCorps(req);
    return (b.length ? JSON.parse(b.toString('utf8')) : {}) as Record<string, unknown>;
  };
  const c = app.cockpit;

  // GET
  if (m === 'GET') {
    if (p[0] === 'vehicules' && !p[1]) return json(res, 200, { vehicules: app.vehicules(), vide: app.estVide(), aujourdhui: c.aujourdhui() });
    if (p[0] === 'vehicules' && p[1]) {
      const id = p[1];
      if (!c.etat().vehicules.has(id)) return json(res, 404, { erreur: 'Véhicule inconnu.' });
      switch (p[2]) {
        case 'cockpit': return json(res, 200, app.tableauDeBord(id));
        case 'historique': return json(res, 200, app.historique(id));
        case 'depenses': return json(res, 200, app.depenses(id));
        case 'kilometrage': return json(res, 200, app.kilometrage(id));
        case 'entretien': return json(res, 200, app.entretien(id));
        case 'controle': return json(res, 200, app.controle(id));
        case 'demarches': return json(res, 200, app.demarches(id));
        case 'pneus': return json(res, 200, app.pneus(id));
        case 'freins': return json(res, 200, app.freins(id));
        case 'budget': return json(res, 200, app.budget(id));
        case 'energie': return json(res, 200, app.analyseEnergie(id));
        case 'bilan': return json(res, 200, app.bilan(id, Number(url.searchParams.get('annee')) || undefined));
        case 'possession': return json(res, 200, app.possession(id));
        case 'achat': return json(res, 200, app.achat(id));
        case 'agenda.ics': {
          res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="cockpit-echeances.ics"`, 'Cache-Control': 'no-store' });
          res.end(app.agenda(id));
          return;
        }
        case 'bilan.html': {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
          res.end(app.bilanImprimable(id, Number(url.searchParams.get('annee')) || undefined));
          return;
        }
        case 'carnet.html': {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(app.carnet(id));
          return;
        }
        case 'dossier': return json(res, 200, app.dossier(id));
        case 'partages': return json(res, 200, app.listePartages(id));
        case 'pense-betes': return json(res, 200, app.penseBetes(id));
        case 'attente': return json(res, 200, app.attente(id));
        case 'export': {
          const mode = url.searchParams.get('mode') === 'vendeur' ? 'vendeur' : 'complet';
          const zip = app.exportZip(id, mode);
          res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-${mode}-${c.aujourdhui()}.zip"` });
          res.end(Buffer.from(zip));
          return;
        }
      }
    }
    if (p[0] === 'garage') return json(res, 200, app.garage());
    if (p[0] === 'rappels') return json(res, 200, app.rappels(Math.min(3650, Math.max(1, Number(url.searchParams.get('horizon')) || 183))));
    if (p[0] === 'comparaison') return json(res, 200, app.comparer((url.searchParams.get('ids') ?? '').split(',').filter(Boolean)));
    if (p[0] === 'recherche') return json(res, 200, app.rechercher(url.searchParams.get('q') ?? ''));
    if (p[0] === 'sauvegarde') {
      const zip = app.sauvegarde();
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-sauvegarde-${c.aujourdhui()}.zip"`, 'Cache-Control': 'no-store' });
      res.end(Buffer.from(zip));
      return;
    }
    if (p[0] === 'instantanes' && !p[1]) return json(res, 200, app.instantanes.lister());
    if (p[0] === 'instantanes' && p[1]) {
      const f = app.instantanes.fichier(p[1]);
      if (!f) return json(res, 404, { erreur: 'Instantané inconnu.' });
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cockpit-instantane-${p[1]}"`, 'Cache-Control': 'no-store' });
      res.end(f);
      return;
    }
    if (p[0] === 'agenda.ics') {
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="cockpit-garage.ics"`, 'Cache-Control': 'no-store' });
      res.end(app.agenda());
      return;
    }
    if (p[0] === 'achats') return json(res, 200, app.achats());
    if (p[0] === 'ateliers') return json(res, 200, app.ateliers());
    if (p[0] === 'attente') return json(res, 200, app.attente());
    if (p[0] === 'journal') return json(res, 200, app.journalVue());
    if (p[0] === 'documents' && p[1] && p[2] === 'caviarde') {
      const d = app.documentCaviarde(p[1]);
      return d ? json(res, 200, d) : json(res, 404, { erreur: 'Document inconnu.' });
    }
    if (p[0] === 'documents' && p[1]) {
      const d = app.document(p[1]);
      return d ? json(res, 200, d) : json(res, 404, { erreur: 'Document inconnu.' });
    }
    if (p[0] === 'coffre' && p[1]) {
      const f = app.fichierCoffre(p[1]);
      if (!f) return json(res, 404, { erreur: 'Fichier inconnu.' });
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(p[1])] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=3600', 'Content-Disposition': 'inline' });
      res.end(f);
      return;
    }
    return json(res, 404, { erreur: 'Route inconnue.' });
  }

  // POST
  if (m === 'POST') {
    if (p[0] === 'import') {
      const nom = decodeURIComponent(String(req.headers['x-nom-fichier'] ?? 'document'));
      const octets = await lireCorps(req);
      const suggere = typeof req.headers['x-vehicule'] === 'string' ? req.headers['x-vehicule'] : undefined;
      return json(res, 200, await app.importer(nom, new Uint8Array(octets), suggere));
    }
    if (p[0] === 'import-pages') {
      const corps = await corpsJson();
      const images = (corps.pages as string[]).map((d) => new Uint8Array(Buffer.from(d.replace(/^data:image\/\w+;base64,/, ''), 'base64')));
      const original = typeof corps.original === 'string' ? new Uint8Array(Buffer.from(corps.original, 'base64')) : null;
      return json(res, 200, await app.importerPages(String(corps.nom ?? 'scan'), original, images));
    }
    if (p[0] === 'noter') {
      const corps = await corpsJson();
      const texte = String(corps.texte ?? '').trim();
      if (!texte) throw new ErreurUtilisateur('Texte vide.');
      return json(res, 200, c.noter(texte, typeof corps.vehiculeId === 'string' ? corps.vehiculeId : undefined));
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'usage') {
      const corps = await corpsJson();
      if (corps.usage !== 'etude' && corps.usage !== 'possede') throw new ErreurUtilisateur('Statut inconnu.');
      return json(res, 200, { lotId: app.definirUsage(p[1], corps.usage) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'annonce') {
      const corps = await corpsJson();
      return json(res, 200, { lotId: app.annonce(p[1], String(corps.prix ?? ''), String(corps.km ?? ''), String(corps.source ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'demarches' && p[3]) {
      const corps = await corpsJson();
      const action = String(corps.action);
      if (action !== 'ouvrir' && action !== 'declarer' && action !== 'prouver') throw new ErreurUtilisateur('Action inconnue.');
      const lotId = app.agirDemarche(p[1], p[3], action, typeof corps.etape === 'string' ? corps.etape : undefined, typeof corps.documentId === 'string' ? corps.documentId : undefined);
      return json(res, 200, { lotId });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'achat') {
      const corps = await corpsJson();
      return json(res, 200, { lotId: app.declarerAchat(p[1], String(corps.prix ?? ''), String(corps.date ?? ''), String(corps.km ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'intervalles') {
      const corps = await corpsJson();
      return json(res, 200, { lotId: app.definirIntervalle(p[1], String(corps.composant ?? ''), String(corps.mois ?? ''), String(corps.km ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'pense-betes' && p[3] && p[4] === 'fait') {
      return json(res, 200, { lotId: app.penseBeteFait(p[1], p[3]) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'pense-betes') {
      const corps = await corpsJson();
      return json(res, 200, { lotId: app.noterPenseBete(p[1], String(corps.texte ?? ''), String(corps.date ?? ''), String(corps.km ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'partages') {
      const corps = await corpsJson();
      return json(res, 200, app.creerPartage(p[1], corps.sections, corps.jours, corps.libelle));
    }
    if (p[0] === 'partages' && p[1] && p[2] === 'revoquer') {
      app.revoquerPartage(p[1]);
      return json(res, 200, { ok: true });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'revente') {
      const corps = await corpsJson();
      return json(res, 200, { lotId: app.declarerRevente(p[1], String(corps.prix ?? '')) });
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'supprimer') {
      const corps = await corpsJson();
      if (corps.confirmation !== 'SUPPRIMER') throw new ErreurUtilisateur('Confirmation manquante.');
      return json(res, 200, app.supprimerVehicule(p[1]));
    }
    if (p[0] === 'documents' && p[1] && p[2] === 'effacer') {
      const corps = await corpsJson();
      if (corps.confirmation !== true) throw new ErreurUtilisateur('Confirmation manquante.');
      return json(res, 200, app.effacerDocument(p[1]));
    }
    if (p[0] === 'vehicules' && p[1] && p[2] === 'confirmer') return json(res, 200, { appliques: c.confirmerVehicule(p[1]) });
    if (p[0] === 'lots' && p[1] && p[2] === 'annuler') {
      c.annulerLot(p[1]);
      return json(res, 200, { ok: true });
    }
    if (p[0] === 'lots' && p[1] && p[2] === 'rattacher') {
      const corps = await corpsJson();
      c.rattacherLot(p[1], String(corps.vehiculeId));
      return json(res, 200, { ok: true });
    }
    if (p[0] === 'assertions' && p[1] && p[2] === 'confirmer') {
      c.confirmerAssertion(p[1]);
      return json(res, 200, { ok: true });
    }
    if (p[0] === 'assertions' && p[1] && p[2] === 'corriger') {
      const corps = await corpsJson();
      return json(res, 200, { id: app.corriger(p[1], String(corps.valeur ?? '')) });
    }
    if (p[0] === 'rapprochement') {
      const texte = (await lireCorps(req, LIMITE_RELEVE)).toString('utf8');
      return json(res, 200, app.rapprochement(texte));
    }
    if (p[0] === 'paiements') {
      const corps = await corpsJson();
      const centimes = Math.round(Number(String(corps.montant).replace(/\s/g, '').replace(',', '.')) * 100);
      if (!Number.isFinite(centimes) || !/^\d{4}-\d{2}-\d{2}$/.test(String(corps.date)) || !String(corps.justificatif ?? '').trim()) {
        throw new ErreurUtilisateur('Montant, date et justificatif sont nécessaires.');
      }
      return json(res, 200, { id: c.confirmerPaiement(String(corps.vehiculeId), centimes, String(corps.date), String(corps.justificatif)) });
    }
    if (p[0] === 'restauration') {
      const zip = await lireCorps(req, LIMITE_SAUVEGARDE);
      return json(res, 200, app.restaurer(new Uint8Array(zip)));
    }
    if (p[0] === 'demo') {
      if (!app.estVide()) throw new ErreurUtilisateur('Les données de démonstration ne se chargent que dans un espace vide.');
      chargerDemo(app);
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { erreur: 'Route inconnue.' });
}
