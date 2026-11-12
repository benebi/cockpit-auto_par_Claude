import path from 'node:path';
import { Application } from './application.js';
import { creerServeur } from './serveur.js';
import { arreterOcr } from '../extraction/ocr.js';

const args = process.argv.slice(2);
const val = (nom: string) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const port = Number(val('port') ?? process.env.PORT ?? 4317);
const dossier = path.resolve(val('donnees') ?? process.env.COCKPIT_DONNEES ?? '.cockpit-data');

const app = new Application(dossier);
app.instantanes.prendreSansErreur();
const serveur = creerServeur(app, port);
// Écoute uniquement sur la boucle locale : rien n'est exposé au réseau.
serveur.listen(port, '127.0.0.1', () => {
  console.log(`Cockpit automobile prêt : http://localhost:${port}`);
  console.log(`Données locales : ${dossier}`);
});

const arreter = async () => {
  serveur.close();
  await arreterOcr();
  app.fermer();
  process.exit(0);
};
process.on('SIGINT', arreter);
process.on('SIGTERM', arreter);
