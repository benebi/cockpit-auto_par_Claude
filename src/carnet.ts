import type { VueCarnet } from './core/carnet.js';

export const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const date = (d: string | null) => (d ? d.split('-').reverse().join('/') : 'date inconnue');
export const km = (n: number | null) => (n === null ? '—' : `${n.toLocaleString('fr-FR')} km`);
export const euros = (c: number) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Feuille de style commune aux pages autonomes (carnet, consultation partagée). */
export const STYLE_DOCUMENT = `@page{size:A4;margin:14mm}
:root{--encre:#1d2433;--doux:#5b6475;--trait:#d9dee8;--fond:#f5f7fb;--accent:#2f5bd3;--attention:#a35c00}
*{box-sizing:border-box}
body{font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--encre);background:#fff;max-width:900px;margin:24px auto;padding:0 16px}
header{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:3px solid var(--encre);padding-bottom:10px;flex-wrap:wrap}
header h1{margin:0;font-size:24px;letter-spacing:-.01em}
header .sur{text-transform:uppercase;font-size:11px;letter-spacing:.12em;color:var(--doux)}
.plaque{display:inline-block;border:2px solid var(--encre);border-radius:4px;padding:2px 10px;font:600 16px/1.3 ui-monospace,monospace;letter-spacing:.06em}
.ident{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:16px 0;padding:12px;background:var(--fond);border-radius:8px}
.ident span{display:block;font-size:11px;color:var(--doux)}
h2{font-size:15px;margin:26px 0 8px;padding-bottom:4px;border-bottom:1px solid var(--trait);break-after:avoid}
table{border-collapse:collapse;width:100%}
th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--doux);font-weight:600}
td,th{text-align:left;padding:6px 8px;border-bottom:1px solid var(--trait);vertical-align:top}
tr{break-inside:avoid}
ul{margin:0;padding-left:16px}
small,.vide{color:var(--doux)}
.num{text-align:right;width:28px;color:var(--doux)}
.montant{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.total td{font-weight:600;border-bottom:none}
.reco{margin:4px 0 0;font-size:12px;color:var(--attention)}
.statut{font-size:11px;font-weight:600;padding:1px 6px;border-radius:999px;border:1px solid var(--trait)}
.statut.a_verifier{color:var(--attention);border-color:currentColor}
.statut.a_jour{color:var(--accent);border-color:currentColor}
.vierge td{height:34px}
.consigne{margin-top:12px;padding:8px 12px;border-left:3px solid var(--accent);background:var(--fond);font-size:12px}
footer{margin-top:28px;font-size:11px;color:var(--doux)}
@media print{body{margin:0;max-width:none}.consigne{display:none}}
@media (max-width:600px){body{margin:12px auto}td,th{padding:5px 4px}table{display:block;overflow-x:auto}header h1{font-size:20px}}
`;

const STATUTS: Record<string, string> = { a_jour: 'à jour', a_verifier: 'à vérifier', inconnu: 'aucune preuve' };

/**
 * Carnet d'entretien imprimable (Fichier > Imprimer, ou Ctrl+P, puis « Enregistrer en PDF »).
 * Page autonome : aucun script, styles en ligne, aucune ressource externe.
 */
export function carnetHtml(v: VueCarnet, echeances: { libelle: string; date: string; joursRestants: number }[], aujourdhui: string): string {
  const e = echapper;
  const ident = [
    ['Immatriculation', v.vehicule.plaque],
    ['VIN (partiel)', v.vehicule.vin],
    ['1re immatriculation', v.vehicule.premiereImmatriculation && date(v.vehicule.premiereImmatriculation)],
    ['Énergie', v.vehicule.energie],
    ['Dernier kilométrage connu', v.kmActuel && `${km(v.kmActuel.km)} le ${date(v.kmActuel.date)}`],
  ].filter(([, x]) => x).map(([l, x]) => `<div><span>${e(l!)}</span><strong>${e(x!)}</strong></div>`).join('');

  const interventions = v.interventions.length
    ? v.interventions.map((i, n) => `<tr>
<td class="num">${n + 1}</td><td>${date(i.date)}</td><td>${km(i.km)}</td>
<td><ul>${i.operations.map((o) => `<li>${e(o)}</li>`).join('')}</ul>${i.recommandations.length ? `<p class="reco">Recommandé par l'atelier : ${i.recommandations.map(e).join(' ; ')}</p>` : ''}</td>
<td>${e(i.atelier ?? '—')}<br><small>${i.source === 'facture' ? 'facture' : 'déclaration'}</small></td>
<td class="montant">${i.montantCentimes !== null ? euros(i.montantCentimes) : '—'}</td></tr>`).join('')
    : '<tr><td colspan="6" class="vide">Aucune intervention rapportée par un document.</td></tr>';

  const controles = v.controles.length
    ? v.controles.map((c) => `<tr><td>${date(c.date)}</td><td>${km(c.km)}</td><td>${e(c.nature)}${c.centre ? `<br><small>${e(c.centre)}</small>` : ''}</td>
<td>${e(c.resultat ?? '—')}${c.contreVisiteAvant ? `<br><small>contre-visite avant le ${date(c.contreVisiteAvant)}</small>` : ''}</td>
<td>${c.defauts.length ? `<ul>${c.defauts.map((d) => `<li>${e(d)}</li>`).join('')}</ul>` : 'aucune défaillance relevée'}</td></tr>`).join('')
    : '<tr><td colspan="5" class="vide">Aucun procès-verbal de contrôle technique.</td></tr>';

  const organes = v.organes.filter((o) => o.nb > 0 || o.statut === 'a_verifier')
    .map((o) => `<tr><td>${e(o.libelle)}</td><td>${o.derniere || o.km !== null ? `${o.derniere ? date(o.derniere) : 'date inconnue'}${o.km !== null ? ` · ${km(o.km)}` : ''}` : '—'}</td><td class="num">${o.nb}</td><td><span class="statut ${o.statut}">${STATUTS[o.statut] ?? o.statut}</span><br><small>${e(o.raison)}</small></td></tr>`)
    .join('') || '<tr><td colspan="4" class="vide">Aucune intervention prouvée.</td></tr>';

  const mesures = v.mesures.length
    ? `<h2>Mesures et montages</h2><table><tr><th>Date</th><th>Mesure</th><th>Origine</th></tr>${v.mesures.map((m) => `<tr><td>${date(m.date)}</td><td>${e(m.texte)}</td><td>${m.nature === 'releve' ? 'relevé sur document' : 'déclaré'}</td></tr>`).join('')}</table>`
    : '';

  const aVenir = echeances.length
    ? `<h2>Prochaines échéances</h2><table><tr><th>Échéance</th><th>Date</th><th></th></tr>${echeances.map((x) => `<tr><td>${e(x.libelle)}</td><td>${date(x.date)}</td><td>${x.joursRestants < 0 ? `<span class="statut a_verifier">dépassée de ${-x.joursRestants} j</span>` : `dans ${x.joursRestants} j`}</td></tr>`).join('')}</table>`
    : '';

  // Feuillets vierges : le carnet imprimé peut être complété à la main au garage.
  const vierges = Array.from({ length: 4 }, () => '<tr class="vierge"><td></td><td></td><td></td><td></td><td></td></tr>').join('');

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Carnet d'entretien — ${e(v.vehicule.titre)}${v.vehicule.plaque ? ` ${e(v.vehicule.plaque)}` : ''}</title>
<style>
${STYLE_DOCUMENT}</style></head><body>
<header><div><div class="sur">Carnet d'entretien</div><h1>${e(v.vehicule.titre)}</h1></div>${v.vehicule.plaque ? `<div class="plaque">${e(v.vehicule.plaque)}</div>` : ''}</header>
<p class="consigne">Pour l'enregistrer en PDF ou l'imprimer : sur iPhone, bouton Partager puis « Imprimer » ; sur Android, menu ⋮ puis « Partager » ou « Imprimer » ; sur ordinateur, Ctrl+P (⌘P sur Mac).</p>
<div class="ident">${ident}</div>
<h2>Interventions</h2>
<table><tr><th class="num">N°</th><th>Date</th><th>Kilométrage</th><th>Travaux</th><th>Atelier</th><th class="montant">Montant</th></tr>${interventions}
${v.totalCentimes ? `<tr class="total"><td colspan="5">Total des montants facturés</td><td class="montant">${euros(v.totalCentimes)}</td></tr>` : ''}</table>
<h2>Contrôles techniques</h2>
<table><tr><th>Date</th><th>Kilométrage</th><th>Contrôle</th><th>Résultat</th><th>Défaillances</th></tr>${controles}</table>
<h2>État des organes suivis</h2>
<table><tr><th>Organe</th><th>Dernière intervention prouvée</th><th class="num">Nb</th><th>Repère</th></tr>${organes}</table>
${mesures}
${aVenir}
<h2>À compléter à la main</h2>
<table><tr><th>Date</th><th>Kilométrage</th><th>Travaux</th><th>Atelier</th><th>Cachet</th></tr>${vierges}</table>
<footer>Édité le ${date(aujourdhui)} par Cockpit automobile. Ce carnet reprend uniquement ce que rapportent les documents enregistrés ; il ne constitue pas une expertise de l'état du véhicule et ne remplace pas le carnet du constructeur, qui fait foi pour les intervalles d'entretien. Un montant facturé n'indique pas que la facture a été payée.</footer>
</body></html>`;
}
