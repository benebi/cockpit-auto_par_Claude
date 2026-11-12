import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { VueCarnet } from './core/carnet.js';
import { date, echapper, euros, km, STYLE_DOCUMENT } from './carnet.js';

/**
 * Partage minimal et révocable : un lien de consultation en lecture seule, limité aux sections choisies,
 * qui expire de lui-même et peut être coupé à tout moment. Ni VIN, ni nom, ni document original n'y figurent.
 * Seuls le nombre de consultations et la date de la dernière sont notés : ni adresse, ni appareil.
 */

export const SECTIONS_PARTAGE = {
  entretien: 'Interventions et organes suivis',
  controles: 'Contrôles techniques',
  kilometrage: 'Kilométrages relevés',
  montants: 'Montants des factures',
  plaque: "Numéro d'immatriculation",
} as const;
export type SectionPartage = keyof typeof SECTIONS_PARTAGE;
export const DUREES_PARTAGE = [1, 7, 30, 90] as const;

export interface Partage {
  id: string;
  jeton: string;
  vehiculeId: string;
  sections: SectionPartage[];
  /** Mot libre du propriétaire pour s'y retrouver (« acheteur Leboncoin »), jamais montré au destinataire. */
  libelle: string;
  creeLe: string;
  expireLe: string;
  revoqueLe: string | null;
  consultations: number;
  derniereConsultation: string | null;
}

export type EtatPartage = 'actif' | 'expire' | 'revoque';
export const etatPartage = (p: Partage, maintenant: string): EtatPartage => (p.revoqueLe ? 'revoque' : p.expireLe <= maintenant ? 'expire' : 'actif');

/** Codes de la rubrique P.3 de la carte grise, en clair pour un destinataire non initié. */
const ENERGIES: Record<string, string> = { GO: 'Gazole', ES: 'Essence', EL: 'Électrique', EE: 'Hybride essence', GL: 'Hybride gazole', GP: 'GPL', GN: 'GNV', FE: 'Superéthanol E85', H2: 'Hydrogène' };

const empreinte = (t: string) => createHash('sha256').update(t).digest();

export class Partages {
  private fichier: string;
  constructor(racine: string, private horloge: () => Date) {
    this.fichier = path.join(racine, 'partages.json');
  }

  private lire(): Partage[] {
    if (!existsSync(this.fichier)) return [];
    try {
      return JSON.parse(readFileSync(this.fichier, 'utf8')) as Partage[];
    } catch {
      return [];
    }
  }

  private ecrire(l: Partage[]) {
    const tmp = `${this.fichier}.tmp`;
    writeFileSync(tmp, JSON.stringify(l, null, 1));
    renameSync(tmp, this.fichier);
  }

  private maintenant() {
    return this.horloge().toISOString();
  }

  lister(vehiculeId?: string) {
    const m = this.maintenant();
    return this.lire()
      .filter((p) => !vehiculeId || p.vehiculeId === vehiculeId)
      .map((p) => ({ ...p, etat: etatPartage(p, m) }))
      .sort((a, b) => b.creeLe.localeCompare(a.creeLe));
  }

  creer(vehiculeId: string, sections: SectionPartage[], jours: number, libelle = ''): Partage {
    const debut = this.horloge();
    const p: Partage = {
      id: randomBytes(6).toString('hex'),
      jeton: randomBytes(24).toString('base64url'),
      vehiculeId,
      sections: [...new Set(sections)],
      libelle: libelle.trim().slice(0, 60),
      creeLe: debut.toISOString(),
      expireLe: new Date(debut.getTime() + jours * 86_400_000).toISOString(),
      revoqueLe: null,
      consultations: 0,
      derniereConsultation: null,
    };
    this.ecrire([...this.lire(), p]);
    return p;
  }

  /** Coupe l'accès ; renvoie false si le partage n'existe pas. Un partage coupé ne se rouvre pas : on en crée un autre. */
  revoquer(id: string): boolean {
    const l = this.lire();
    const p = l.find((x) => x.id === id);
    if (!p) return false;
    p.revoqueLe ??= this.maintenant();
    this.ecrire(l);
    return true;
  }

  /** Efface tous les partages d'un véhicule (suppression du véhicule) : leurs liens deviennent inconnus. */
  effacerVehicule(vehiculeId: string) {
    const l = this.lire();
    if (l.some((p) => p.vehiculeId === vehiculeId)) this.ecrire(l.filter((p) => p.vehiculeId !== vehiculeId));
  }

  /** Retrouve le partage d'un jeton (comparaison à temps constant) et compte la consultation s'il est actif. */
  consulter(jeton: string): { partage: Partage; etat: EtatPartage } | null {
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return null;
    const cible = empreinte(jeton);
    const l = this.lire();
    const p = l.find((x) => timingSafeEqual(empreinte(x.jeton), cible));
    if (!p) return null;
    const m = this.maintenant();
    const etat = etatPartage(p, m);
    if (etat === 'actif') {
      p.consultations++;
      p.derniereConsultation = m;
      this.ecrire(l);
    }
    return { partage: p, etat };
  }
}

const ENTETES_PAGE = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">`;

/** Page servie pour un lien expiré, coupé ou inconnu : elle ne dit rien du véhicule. */
export function partageIndisponibleHtml(): string {
  return `<!doctype html><html lang="fr"><head>${ENTETES_PAGE}<title>Lien indisponible</title><style>${STYLE_DOCUMENT}</style></head><body>
<header><div><div class="sur">Consultation partagée</div><h1>Ce lien n'est plus valable</h1></div></header>
<p>Il a expiré ou son propriétaire a coupé l'accès. Demandez-lui un nouveau lien si besoin.</p></body></html>`;
}

export function partageHtml(v: VueCarnet, p: Partage, releves: { date: string; km: number; nature: string }[], aujourdhui: string): string {
  const e = echapper;
  const a = (s: SectionPartage) => p.sections.includes(s);
  const annee = v.vehicule.premiereImmatriculation?.slice(0, 4);
  const ident = [
    ['1re immatriculation', annee],
    ['Énergie', v.vehicule.energie && (ENERGIES[v.vehicule.energie] ?? v.vehicule.energie)],
    ['Dernier kilométrage connu', a('kilometrage') && v.kmActuel ? `${km(v.kmActuel.km)} le ${date(v.kmActuel.date)}` : null],
  ].filter(([, x]) => x).map(([l, x]) => `<div><span>${e(l!)}</span><strong>${e(x!)}</strong></div>`).join('');

  const blocs: string[] = [];
  if (a('entretien')) {
    const avecMontant = a('montants');
    const colonnes = 4 + (a('kilometrage') ? 1 : 0) + (avecMontant ? 1 : 0);
    const lignes = v.interventions.length
      ? v.interventions.map((i) => `<tr><td>${date(i.date)}</td>${a('kilometrage') ? `<td>${km(i.km)}</td>` : ''}
<td><ul>${i.operations.map((o) => `<li>${e(o)}</li>`).join('')}</ul>${i.recommandations.length ? `<p class="reco">Recommandé par l'atelier : ${i.recommandations.map(e).join(' ; ')}</p>` : ''}</td>
<td>${e(i.atelier ?? '—')}</td><td><small>${i.source === 'facture' ? 'facture' : 'déclaration du propriétaire'}</small></td>${avecMontant ? `<td class="montant">${i.montantCentimes !== null ? euros(i.montantCentimes) : '—'}</td>` : ''}</tr>`).join('')
      : `<tr><td colspan="${colonnes}" class="vide">Aucune intervention rapportée par un document.</td></tr>`;
    blocs.push(`<h2>Interventions</h2><table><tr><th>Date</th>${a('kilometrage') ? '<th>Kilométrage</th>' : ''}<th>Travaux</th><th>Atelier</th><th>Origine</th>${avecMontant ? '<th class="montant">Montant</th>' : ''}</tr>${lignes}</table>`);
    const organes = v.organes.filter((o) => o.nb > 0);
    if (organes.length) {
      blocs.push(`<h2>Organes suivis</h2><table><tr><th>Organe</th><th>Dernière intervention prouvée</th><th class="num">Nb</th></tr>${organes
        .map((o) => `<tr><td>${e(o.libelle)}</td><td>${o.derniere ? date(o.derniere) : 'date inconnue'}${a('kilometrage') && o.km !== null ? ` · ${km(o.km)}` : ''}</td><td class="num">${o.nb}</td></tr>`).join('')}</table>`);
    }
  }
  if (a('controles')) {
    const lignes = v.controles.length
      ? v.controles.map((c) => `<tr><td>${date(c.date)}</td><td>${e(c.nature)}</td><td>${e(c.resultat ?? '—')}</td>
<td>${c.defauts.length ? `<ul>${c.defauts.map((d) => `<li>${e(d)}</li>`).join('')}</ul>` : 'aucune défaillance relevée'}</td></tr>`).join('')
      : '<tr><td colspan="4" class="vide">Aucun procès-verbal de contrôle technique.</td></tr>';
    blocs.push(`<h2>Contrôles techniques</h2><table><tr><th>Date</th><th>Contrôle</th><th>Résultat</th><th>Défaillances</th></tr>${lignes}</table>`);
  }
  if (a('kilometrage')) {
    const reels = releves.filter((r) => r.nature !== 'estimation');
    blocs.push(`<h2>Kilométrages relevés</h2><table><tr><th>Date</th><th>Kilométrage</th><th>Origine</th></tr>${reels.length
      ? reels.map((r) => `<tr><td>${date(r.date)}</td><td>${km(r.km)}</td><td>${r.nature === 'releve' ? 'lu sur un document' : 'déclaré'}</td></tr>`).join('')
      : '<tr><td colspan="3" class="vide">Aucun relevé.</td></tr>'}</table>`);
  }
  if (!blocs.length) blocs.push('<p class="vide">Aucune section partagée.</p>');

  const titre = e(v.vehicule.titre);
  return `<!doctype html><html lang="fr"><head>${ENTETES_PAGE}<title>${titre} : historique partagé</title><style>${STYLE_DOCUMENT}</style></head><body>
<header><div><div class="sur">Historique partagé</div><h1>${titre}</h1></div>${a('plaque') && v.vehicule.plaque ? `<div class="plaque">${e(v.vehicule.plaque)}</div>` : ''}</header>
<div class="ident">${ident}</div>
${blocs.join('\n')}
<footer>Consultation en lecture seule, partagée par le propriétaire du véhicule le ${date(p.creeLe.slice(0, 10))} et valable jusqu'au ${date(p.expireLe.slice(0, 10))}. Page éditée le ${date(aujourdhui)}.
Elle reprend uniquement ce que rapportent les documents enregistrés : ce n'est pas une expertise de l'état du véhicule, et une absence d'information ne prouve rien.</footer>
</body></html>`;
}
