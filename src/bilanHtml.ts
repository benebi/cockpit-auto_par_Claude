import type { VueBilan } from './core/bilan.js';
import { date, echapper, euros, km, STYLE_DOCUMENT } from './carnet.js';

const ecart = (actuel: number, precedent: number) => {
  if (!precedent && !actuel) return '—';
  if (!precedent) return 'nouveau';
  const d = actuel - precedent;
  return d === 0 ? 'identique' : `${d > 0 ? '+' : '−'}${euros(Math.abs(d))}`;
};

const STYLE_BILAN = `
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:16px 0}
.kpis div{border:1px solid var(--trait);border-radius:8px;padding:10px 12px}
.kpis span{display:block;font-size:11px;color:var(--doux);text-transform:uppercase;letter-spacing:.05em}
.kpis strong{display:block;font-size:20px;margin:2px 0;font-variant-numeric:tabular-nums}
.kpis small{color:var(--doux)}
.barre{height:8px;border-radius:4px;background:var(--encre);min-width:2px}
.barre.prec{background:var(--trait);margin-top:3px}
.col-barre{width:28%}
.en-cours{display:inline-block;margin-left:8px;font-size:11px;font-weight:600;padding:1px 8px;border-radius:999px;border:1px solid var(--attention);color:var(--attention);vertical-align:middle}`;

/**
 * Bilan annuel imprimable (Fichier > Imprimer, puis « Enregistrer en PDF »).
 * Page autonome : aucun script ni ressource externe ; les barres sont des blocs dimensionnés, doublés de leurs valeurs en clair.
 */
export function bilanHtml(b: VueBilan, libelles: Record<string, string>, vehicule: { titre: string; plaque: string | null }, aujourdhui: string): string {
  const e = echapper;
  const max = Math.max(1, ...b.depenses.parCategorie.flatMap((c) => [c.centimes, c.precedenteCentimes]));
  const pct = (c: number) => `${Math.round((c / max) * 100)}%`;

  const kpis = [
    ['Kilomètres relevés', b.kilometres ? km(b.kilometres.km) : '—', b.kilometres ? `du ${date(b.kilometres.du)} au ${date(b.kilometres.au)}` : 'moins de deux relevés exploitables'],
    ['Dépenses', euros(b.depenses.totalCentimes), `${b.annee - 1} : ${euros(b.depenses.precedenteCentimes)} · écart ${ecart(b.depenses.totalCentimes, b.depenses.precedenteCentimes)}`],
    ['Coût au kilomètre', b.coutParKm !== null ? `${b.coutParKm.toLocaleString('fr-FR', { minimumFractionDigits: 3 })} €` : '—', b.coutParKm !== null ? 'sur la période couverte par les relevés' : 'période de relevés trop courte (moins de 6 mois)'],
    ['Énergie', b.energie.length ? b.energie.map((x) => `${x.quantite.toLocaleString('fr-FR')} ${x.unite}`).join(' + ') : '—', b.energie.length ? b.energie.map((x) => `${x.nbPleins} ${x.unite === 'kWh' ? 'recharge' : 'plein'}${x.nbPleins > 1 ? 's' : ''} · ${euros(x.centimes)}`).join(' ; ') : 'aucun plein saisi'],
  ].map(([l, v, s]) => `<div><span>${e(l!)}</span><strong>${e(v!)}</strong><small>${e(s!)}</small></div>`).join('');

  const categories = b.depenses.parCategorie.length
    ? b.depenses.parCategorie.map((c) => `<tr><td>${e(libelles[c.categorie] ?? c.categorie)}</td><td class="montant">${euros(c.centimes)}</td><td class="montant">${euros(c.precedenteCentimes)}</td><td class="montant">${ecart(c.centimes, c.precedenteCentimes)}</td>
<td class="col-barre" aria-hidden="true"><div class="barre" style="width:${pct(c.centimes)}"></div><div class="barre prec" style="width:${pct(c.precedenteCentimes)}"></div></td></tr>`).join('')
      + `<tr class="total"><td>Total</td><td class="montant">${euros(b.depenses.totalCentimes)}</td><td class="montant">${euros(b.depenses.precedenteCentimes)}</td><td class="montant">${ecart(b.depenses.totalCentimes, b.depenses.precedenteCentimes)}</td><td></td></tr>`
    : `<tr><td colspan="5" class="vide">Aucune dépense datée de ${b.annee} ou ${b.annee - 1}.</td></tr>`;

  const interventions = b.interventions.length
    ? b.interventions.map((i) => `<tr><td>${date(i.date)}</td><td>${km(i.km)}</td><td><ul>${i.operations.map((o) => `<li>${e(o)}</li>`).join('')}</ul></td><td>${e(i.atelier ?? '—')}</td><td class="montant">${i.montantCentimes !== null ? euros(i.montantCentimes) : '—'}</td></tr>`).join('')
    : '<tr><td colspan="5" class="vide">Aucune intervention rapportée par un document.</td></tr>';

  const controles = b.controles.length
    ? b.controles.map((c) => `<tr><td>${date(c.date)}</td><td>${e(c.nature)}</td><td>${e(c.resultat ?? '—')}</td><td class="num">${c.nbDefauts}</td></tr>`).join('')
    : '<tr><td colspan="4" class="vide">Aucun contrôle technique cette année.</td></tr>';

  const titre = `${e(vehicule.titre)}${vehicule.plaque ? ` · ${e(vehicule.plaque)}` : ''}`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bilan ${b.annee} : ${titre}</title>
<style>${STYLE_DOCUMENT}${STYLE_BILAN}</style></head><body>
<header><div><div class="sur">Bilan de l'année</div><h1>${b.annee}${b.enCours ? '<span class="en-cours">année en cours : totaux partiels</span>' : ''}</h1></div><div><strong>${e(vehicule.titre)}</strong>${vehicule.plaque ? ` <span class="plaque">${e(vehicule.plaque)}</span>` : ''}</div></header>
<p class="consigne">Pour l'enregistrer en PDF ou l'imprimer : sur iPhone, bouton Partager puis « Imprimer » ; sur Android, menu ⋮ puis « Partager » ou « Imprimer » ; sur ordinateur, Ctrl+P (⌘P sur Mac).</p>
<div class="kpis">${kpis}</div>
<h2>Dépenses par poste</h2>
<table><tr><th>Poste</th><th class="montant">${b.annee}</th><th class="montant">${b.annee - 1}</th><th class="montant">Écart</th><th><span class="vide">Barres : ${b.annee} puis ${b.annee - 1}</span></th></tr>${categories}</table>
<h2>Interventions</h2>
<table><tr><th>Date</th><th>Kilométrage</th><th>Travaux</th><th>Atelier</th><th class="montant">Montant</th></tr>${interventions}</table>
<h2>Contrôles techniques</h2>
<table><tr><th>Date</th><th>Contrôle</th><th>Résultat</th><th class="num">Défaillances</th></tr>${controles}</table>
<footer>Édité le ${date(aujourdhui)} par Cockpit automobile. ${e(b.avertissement)} Un devis n'est pas compté ; un montant facturé n'indique pas que la facture a été payée. Ce bilan n'est ni une expertise du véhicule ni un justificatif fiscal.</footer>
</body></html>`;
}
