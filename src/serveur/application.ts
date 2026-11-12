import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ApplicationCommune } from '../app/application.js';
import { DepotDisque } from '../plateforme/depotDisque.js';
import { JournalSqlite } from '../plateforme/journalSqlite.js';
import { lecteurNode } from '../plateforme/lecteurNode.js';

/** L'application sur l'ordinateur : journal SQLite, coffre et instantanés dans le dossier de données. */
export class Application extends ApplicationCommune {
  constructor(readonly racine: string, horloge: () => Date = () => new Date()) {
    mkdirSync(racine, { recursive: true });
    super({
      journal: new JournalSqlite(path.join(racine, 'journal.db'), horloge),
      coffre: new DepotDisque(path.join(racine, 'coffre')),
      donnees: new DepotDisque(racine),
      instantanes: new DepotDisque(path.join(racine, 'instantanes')),
      lecteur: lecteurNode(path.join(racine, 'ocr')),
      horloge,
      octetsStockage: () => readdirSync(racine).filter((f) => f.startsWith('journal.db')).map((f) => new Uint8Array(readFileSync(path.join(racine, f)))),
    });
  }
}

export { ApplicationCommune };
export { ErreurUtilisateur, FormatNonPrisEnCharge } from '../app/application.js';
