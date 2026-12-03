/**
 * Banc d'essai de la lecture : lit chaque photo comme l'application (OCR local + extraction) et compare
 * champ par champ à la vérité (verite.json). Usage :
 *   npx tsx scripts/photos-test/banc.ts <dossier photos> <verite.json> [parallélisme] [filtre]
 *   npx tsx scripts/photos-test/banc.ts --textes <verite.json> <banc-resultats.json> [filtre]   (rejoue l'extraction seule)
 */
import { fork } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { composantsDe } from '../../src/core/composants.js';

type Champ = 'type' | 'plaque' | 'vin' | 'date' | 'montant' | 'km' | 'operations' | 'prochain_km' | 'resultat' | 'echeance' | 'marque' | 'modele' | 'energie';
const CHAMPS: Champ[] = ['type', 'plaque', 'vin', 'date', 'montant', 'km', 'operations', 'prochain_km', 'resultat', 'echeance', 'marque', 'modele', 'energie'];
/** Marque, modèle, énergie : comparés sans accents, casse ni tirets (« MERCEDES BENZ » est la bonne marque). */
const SANS_FORME: Champ[] = ['marque', 'modele', 'energie'];
const forme = (x: unknown) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[-\s]+/g, ' ').trim();
/** Date du jour vue par l'extraction (BANC_AUJOURDHUI=2026-11-18) : sans elle, l'échéance X.1 d'une carte grise n'est pas lue. */
const AUJOURDHUI = process.env.BANC_AUJOURDHUI || undefined;
/** Familles d'opérations d'entretien comptées par le banc : celles qui alimentent les échéances. */
// La vidange est reconnue comme dans l'appli (« Huile de boîte 75W80 » n'en est pas une).
const FAMILLES: [string, { test(l: string): boolean }][] = [
  ['vidange', { test: (l) => composantsDe(l).some((c) => c.id === 'vidange') }], ['filtre_huile', /filtre\s*(?:[àa]\s*)?huile/i], ['filtre_air', /filtre\s*[àa]\s*air/i], ['filtre_habitacle', /habitacle|pollen/i],
  ['plaquettes', /plaquette/i], ['disques', /disque/i], ['liquide_frein', /liquide de frein|purge/i], ['pneus', { test: (l) => composantsDe(l).some((c) => c.id.startsWith('pneus_')) || (/pneu/i.test(l) && !/permut|crevaison|r[ée]par|gonfl|pression|gardiennage|monte\s+saisonni|vos\s+pneus/i.test(l)) }], ['geometrie', { test: (l) => composantsDe(l).some((c) => c.id === 'geometrie') }], ['balais', /balais|essuie/i],
];

/** Mots gardés par le banc : une liste pour une photo, ou une liste par page (plusieurs photos d'un même document). */
function motsParPage(mots: number[][] | number[][][] | undefined) {
  if (!mots?.length) return undefined;
  const pages = (Array.isArray(mots[0]![0]) ? mots : [mots]) as number[][][];
  // Quatrième élément, depuis le 17/11 : les positions des caractères douteux.
  return pages.map((p) => p.map(([debut, fin, score, doutes]) => ({ debut: debut!, fin: fin!, score: score!, ...(Array.isArray(doutes) ? { doutes: doutes as number[] } : {}), x0: 0, y0: 0, x1: 0, y1: 0 })));
}

async function champs(texteLu: string, confianceOcr = 1, mots?: import('../../src/core/types.js').MotOcr[][]) {
  const { classer } = await import('../../src/extraction/classifier.js');
  const { extraire } = await import('../../src/extraction/extracteurs.js');
  const { detecterVehicule } = await import('../../src/extraction/reperage.js');
  // Plusieurs pages (PDF) : séparées par un saut de page « \f », lues ensemble comme dans l'application.
  const pages = texteLu.split('\f');
  const { type } = classer(pages);
  let faits = extraire(type, pages, AUJOURDHUI);
  if (!faits.some((f) => f.predicat === 'vehicule.plaque' || f.predicat === 'vehicule.vin')) faits = [...faits, ...detecterVehicule(pages)];
  // Comme l'application : une valeur lue dans un morceau de ligne peu sûr n'est que proposée.
  if (mots) faits = (await import('../../src/extraction/extracteurs.js')).selonLesMots(faits, mots, undefined, [texteLu]);
  const v = (p: string) => faits.find((f) => f.predicat === p);
  // Comme l'application (src/core/cockpit.ts) : une valeur lue est appliquée d'office si sa confiance, pondérée par celle
  // de la lecture optique, atteint le seuil de son prédicat ; sinon elle est proposée, à confirmer.
  const { definition } = await import('../../src/core/catalogue.js');
  const { SEUIL_LECTURE_ACCEPTEE } = await import('../../src/core/cockpit.js');
  const facteur = Math.min(1, confianceOcr / 0.95) * 0.97;
  const affirme = (...predicats: string[]) => {
    const f = predicats.map(v).find((x) => x);
    if (!f) return false;
    const def = definition(f.predicat);
    const seuil = def.sensibilite === 'identifiant_vehicule' ? def.seuilAuto : Math.min(def.seuilAuto, SEUIL_LECTURE_ACCEPTEE);
    return !def.jamaisAuto && f.confiance * facteur >= seuil;
  };
  const texte = (p: string) => { const x = v(p)?.valeur; return x?.type === 'texte' ? x.texte : x?.type === 'date' ? x.date : null; };
  const plein = v('energie.plein');
  const lu = {
    type,
    plaque: texte('vehicule.plaque'),
    vin: texte('vehicule.vin'),
    date: texte('document.date') ?? texte('ct.date') ?? texte('contravention.date_infraction') ?? texte('stationnement.date_constat') ?? texte('assurance.debut') ?? texte('vehicule.date_premiere_immatriculation') ?? plein?.dateEffet ?? null,
    montant: (() => { for (const p of ['cout.facture', 'cout.devis', 'contravention.montant_forfaitaire', 'stationnement.montant']) { const x = v(p)?.valeur; if (x?.type === 'montant') return x.centimes; } return plein?.valeur.type === 'plein' ? plein.valeur.centimes : null; })(),
    operations: (() => {
      const libelles = faits.filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
      return FAMILLES.filter(([, m]) => libelles.some((l) => m.test(l))).map(([n]) => n).sort().join('+');
    })(),
    prochain_km: (() => {
      const annonce = v('entretien.prochain_annonce')?.valeur;
      if (annonce?.type === 'echeance_entretien' && annonce.km !== null) return annonce.km;
      for (const f of faits) if (f.predicat === 'recommandation.atelier' && f.valeur.type === 'operation' && /prochain/i.test(f.valeur.libelle)) { const m = f.valeur.libelle.match(/(\d{1,3}(?:[\s\u00a0\u202f.]\d{3})+|\d{4,7})\s*km/i); if (m) return Number(m[1]!.replace(/\D/g, '')); }
      return null;
    })(),
    resultat: texte('ct.resultat'),
    echeance: texte('ct.date_validite') ?? texte('ct.date_limite_contre_visite') ?? (() => { const a = v('entretien.prochain_annonce')?.valeur; return a?.type === 'echeance_entretien' ? a.date : null; })(),
    km: (() => { const x = v('odometre.releve')?.valeur; return x?.type === 'nombre' ? x.nombre : null; })(),
    marque: texte('vehicule.marque'),
    modele: texte('vehicule.modele'),
    energie: texte('vehicule.energie'),
    /** Champs dont la valeur serait appliquée d'office (les autres sont proposés, à confirmer). */
    affirmes: [
      affirme('vehicule.plaque') && 'plaque', affirme('vehicule.vin') && 'vin',
      affirme('document.date', 'ct.date', 'contravention.date_infraction', 'stationnement.date_constat', 'assurance.debut', 'vehicule.date_premiere_immatriculation') && 'date',
      affirme('cout.facture', 'cout.devis', 'contravention.montant_forfaitaire', 'stationnement.montant') && 'montant',
      affirme('ct.resultat') && 'resultat', affirme('ct.date_validite', 'ct.date_limite_contre_visite') && 'echeance', affirme('odometre.releve') && 'km',
      affirme('vehicule.marque') && 'marque', affirme('vehicule.modele') && 'modele', affirme('vehicule.energie') && 'energie',
    ].filter((x): x is string => !!x),
  };
  return lu;
}

async function lire(fichier: string) {
  const { ocr } = await import('../../src/extraction/ocr.js');
  const t0 = Date.now();
  const page = await ocr(new Uint8Array(readFileSync(fichier)), path.join(tmpdir(), `cockpit-ocr-banc-${process.env.COCKPIT_MODELE_OCR ?? 'defaut'}`));
  const ms = Date.now() - t0;
  return { fichier: path.basename(fichier), ms, confiance: page.confiance, lu: await champs(page.texte, page.confiance, [page.mots]), texte: page.texte, mots: page.mots.map((m) => (m.doutes ? [m.debut, m.fin, m.score ?? 1, m.doutes] : [m.debut, m.fin, m.score ?? 1])) };
}

if (process.argv[2] === '--travailleur') {
  const fichiers: string[] = JSON.parse(process.argv[3]!);
  const res = [];
  for (const f of fichiers) res.push(await lire(f));
  const { arreterOcr } = await import('../../src/extraction/ocr.js');
  await arreterOcr();
  process.send!(res);
} else {
  const [dossier, veritePath, par = '4', filtre = ''] = process.argv.slice(2);
  const verite = JSON.parse(readFileSync(veritePath!, 'utf8')) as Record<string, Record<string, unknown>>;
  const fichiers = dossier === '--textes' ? [] : readdirSync(dossier!).filter((f) => f.endsWith('.jpg') && f.includes(filtre)).sort().map((f) => path.join(dossier!, f));
  const n = Number(par);
  const lots = Array.from({ length: n }, (_, i) => fichiers.filter((_, j) => j % n === i));
  const t0 = Date.now();
  // « --textes <resultats.json> » : rejoue l'extraction sur des textes déjà lus (quelques secondes), pour régler les règles sans relire les photos.
  const rejoue = dossier === '--textes';
  const resultats = rejoue ? await Promise.all((JSON.parse(readFileSync(par, 'utf8')) as Awaited<ReturnType<typeof lire>>[]).filter((r) => r.fichier.includes(filtre)).map(async (r) => ({ ...r, lu: await champs(r.texte, r.confiance, motsParPage((r as { mots?: number[][] | number[][][] }).mots)) }))) : (await Promise.all(lots.map((lot) => new Promise<Awaited<ReturnType<typeof lire>>[]>((ok, ko) => {
    const p = fork(fileURLToPath(import.meta.url), ['--travailleur', JSON.stringify(lot)], { execArgv: ['--import', 'tsx'] });
    p.on('message', (m) => ok(m as Awaited<ReturnType<typeof lire>>[]));
    p.on('error', ko);
  })))).flat();
  const sortie = rejoue ? 'banc-rejoue' : 'banc';
  const stats: Record<string, { ok: number; total: number }> = {};
  const erreurs: string[] = [];
  const parScenario: Record<string, { ok: number; total: number }> = {};
  // Second défaut grave : une valeur fausse appliquée d'office (une valeur fausse seulement proposée se corrige d'un geste).
  let fauxAffirmes = 0;
  let opsEnTrop = 0;
  const fauxParScenario: Record<string, number> = {};
  for (const r of resultats) {
    const id = r.fichier.split('--')[0]!;
    const scenario = r.fichier.split('--')[1]!.replace('.jpg', '');
    const attendu = verite[id]!;
    // Opération lue qui n'a pas été faite : elle remettrait à zéro un rappel d'entretien, c'est une valeur fausse.
    const luOps = String((r.lu as Record<string, unknown>).operations ?? '').split('+').filter(Boolean);
    const vraiesOps = new Set(String(attendu.operations ?? '').split('+'));
    if (attendu.operations !== undefined) for (const o of luOps) if (!vraiesOps.has(o)) { opsEnTrop++; erreurs.push(`${r.fichier.padEnd(36)} operations en trop : ${o}`); }
    for (const c of CHAMPS) {
      const a = attendu[c];
      if (a === undefined || a === null) continue;
      const s = (stats[c] ??= { ok: 0, total: 0 });
      const sc = (parScenario[scenario] ??= { ok: 0, total: 0 });
      s.total++; sc.total++;
      const lu = (r.lu as Record<string, unknown>)[c];
      const affirme = lu !== null && lu !== '' && r.lu.affirmes.includes(c);
      if (lu === a || (SANS_FORME.includes(c) && lu !== null && forme(lu) === forme(a))) { s.ok++; sc.ok++; } else {
        if (affirme) { fauxAffirmes++; fauxParScenario[scenario] = (fauxParScenario[scenario] ?? 0) + 1; }
        erreurs.push(`${r.fichier.padEnd(36)} ${c.padEnd(8)} attendu ${String(a).padEnd(20)} lu ${String(lu)}${affirme ? '  FAUX AFFIRMÉ' : lu !== null && lu !== '' && lu !== 'inconnu' && c !== 'operations' && c !== 'prochain_km' && c !== 'type' ? '  (proposé)' : ''}`);
      }
    }
  }
  // Le pire défaut : affirmer un type faux. « Non reconnu » est un moindre mal, compté à part.
  const fauxType = resultats.filter((r) => { const a = verite[r.fichier.split('--')[0]!]!.type; return r.lu.type !== a && r.lu.type !== 'inconnu'; });
  const nonReconnus = resultats.filter((r) => r.lu.type === 'inconnu' && verite[r.fichier.split('--')[0]!]!.type !== 'inconnu').length;
  for (const r of fauxType) erreurs.unshift(`${r.fichier.padEnd(36)} FAUX TYPE attendu ${String(verite[r.fichier.split('--')[0]!]!.type).padEnd(20)} lu ${r.lu.type}`);
  const pct = (s: { ok: number; total: number }) => `${s.ok}/${s.total} (${((100 * s.ok) / s.total).toFixed(1)} %)`;
  const lignes = [
    `${resultats.length} photos en ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(resultats.reduce((s, r) => s + r.ms, 0) / resultats.length / 1000).toFixed(1)} s par photo`,
    ...CHAMPS.filter((c) => stats[c]).map((c) => `${c.padEnd(8)} ${pct(stats[c]!)}`),
    `TOTAL    ${pct(Object.values(stats).reduce((a, b) => ({ ok: a.ok + b.ok, total: a.total + b.total }), { ok: 0, total: 0 }))}`,
    `faux type ${fauxType.length}/${resultats.length} · non reconnus ${nonReconnus}`,
    `valeurs fausses affirmées ${fauxAffirmes}${fauxAffirmes ? ` (${Object.entries(fauxParScenario).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}`,
    `opérations en trop ${opsEnTrop}`,
    '', ...Object.entries(parScenario).map(([s, v]) => `${s.padEnd(12)} ${pct(v)}`),
  ];
  console.log(lignes.join('\n'));
  writeFileSync(path.join(tmpdir(), `${sortie}-erreurs.txt`), erreurs.join('\n'));
  writeFileSync(path.join(tmpdir(), `${sortie}-resultats.json`), JSON.stringify(resultats, null, 1));
  console.log(`\n${erreurs.length} erreurs : ${path.join(tmpdir(), `${sortie}-erreurs.txt`)}`);
}
