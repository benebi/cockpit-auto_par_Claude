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

type Champ = 'type' | 'plaque' | 'vin' | 'date' | 'montant' | 'km' | 'operations' | 'prochain_km' | 'resultat' | 'echeance';
const CHAMPS: Champ[] = ['type', 'plaque', 'vin', 'date', 'montant', 'km', 'operations', 'prochain_km', 'resultat', 'echeance'];
/** Familles d'opérations d'entretien comptées par le banc : celles qui alimentent les échéances. */
const FAMILLES: [string, RegExp][] = [
  ['vidange', /vidange/i], ['filtre_huile', /filtre\s*(?:[àa]\s*)?huile/i], ['filtre_air', /filtre\s*[àa]\s*air/i], ['filtre_habitacle', /habitacle|pollen/i],
  ['plaquettes', /plaquette/i], ['disques', /disque/i], ['liquide_frein', /liquide de frein|purge/i], ['pneus', /pneu/i], ['geometrie', /g[ée]om[ée]trie/i], ['balais', /balais|essuie/i],
];

async function champs(texteLu: string) {
  const { classer } = await import('../../src/extraction/classifier.js');
  const { extraire } = await import('../../src/extraction/extracteurs.js');
  const { detecterVehicule } = await import('../../src/extraction/reperage.js');
  const page = { texte: texteLu };
  const { type } = classer([page.texte]);
  let faits = extraire(type, [page.texte]);
  if (!faits.some((f) => f.predicat === 'vehicule.plaque' || f.predicat === 'vehicule.vin')) faits = [...faits, ...detecterVehicule([page.texte])];
  const v = (p: string) => faits.find((f) => f.predicat === p);
  const texte = (p: string) => { const x = v(p)?.valeur; return x?.type === 'texte' ? x.texte : x?.type === 'date' ? x.date : null; };
  const plein = v('energie.plein');
  const lu = {
    type,
    plaque: texte('vehicule.plaque'),
    vin: texte('vehicule.vin'),
    date: texte('document.date') ?? texte('ct.date') ?? texte('contravention.date_infraction') ?? texte('stationnement.date_constat') ?? texte('assurance.debut') ?? texte('vehicule.date_premiere_immatriculation') ?? plein?.dateEffet ?? null,
    montant: (() => { for (const p of ['cout.facture', 'contravention.montant_forfaitaire', 'stationnement.montant']) { const x = v(p)?.valeur; if (x?.type === 'montant') return x.centimes; } return plein?.valeur.type === 'plein' ? plein.valeur.centimes : null; })(),
    operations: (() => {
      const libelles = faits.filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
      return FAMILLES.filter(([, m]) => libelles.some((l) => m.test(l))).map(([n]) => n).sort().join('+');
    })(),
    prochain_km: (() => {
      for (const f of faits) if (f.predicat === 'recommandation.atelier' && f.valeur.type === 'operation' && /prochain/i.test(f.valeur.libelle)) { const m = f.valeur.libelle.match(/(\d{1,3}(?:[\s\u00a0\u202f.]\d{3})+|\d{4,7})\s*km/i); if (m) return Number(m[1]!.replace(/\D/g, '')); }
      return null;
    })(),
    resultat: texte('ct.resultat'),
    echeance: texte('ct.date_validite') ?? texte('ct.date_limite_contre_visite'),
    km: (() => { const x = v('odometre.releve')?.valeur; return x?.type === 'nombre' ? x.nombre : null; })(),
  };
  return lu;
}

async function lire(fichier: string) {
  const { ocr } = await import('../../src/extraction/ocr.js');
  const t0 = Date.now();
  const page = await ocr(new Uint8Array(readFileSync(fichier)), path.join(tmpdir(), `cockpit-ocr-banc-${process.env.COCKPIT_MODELE_OCR ?? 'defaut'}`));
  const ms = Date.now() - t0;
  return { fichier: path.basename(fichier), ms, confiance: page.confiance, lu: await champs(page.texte), texte: page.texte };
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
  const resultats = rejoue ? await Promise.all((JSON.parse(readFileSync(par, 'utf8')) as Awaited<ReturnType<typeof lire>>[]).filter((r) => r.fichier.includes(filtre)).map(async (r) => ({ ...r, lu: await champs(r.texte) }))) : (await Promise.all(lots.map((lot) => new Promise<Awaited<ReturnType<typeof lire>>[]>((ok, ko) => {
    const p = fork(fileURLToPath(import.meta.url), ['--travailleur', JSON.stringify(lot)], { execArgv: ['--import', 'tsx'] });
    p.on('message', (m) => ok(m as Awaited<ReturnType<typeof lire>>[]));
    p.on('error', ko);
  })))).flat();
  const sortie = rejoue ? 'banc-rejoue' : 'banc';
  const stats: Record<string, { ok: number; total: number }> = {};
  const erreurs: string[] = [];
  const parScenario: Record<string, { ok: number; total: number }> = {};
  for (const r of resultats) {
    const id = r.fichier.split('--')[0]!;
    const scenario = r.fichier.split('--')[1]!.replace('.jpg', '');
    const attendu = verite[id]!;
    for (const c of CHAMPS) {
      const a = attendu[c];
      if (a === undefined || a === null) continue;
      const s = (stats[c] ??= { ok: 0, total: 0 });
      const sc = (parScenario[scenario] ??= { ok: 0, total: 0 });
      s.total++; sc.total++;
      const lu = (r.lu as Record<string, unknown>)[c];
      if (lu === a) { s.ok++; sc.ok++; } else erreurs.push(`${r.fichier.padEnd(36)} ${c.padEnd(8)} attendu ${String(a).padEnd(20)} lu ${String(lu)}`);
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
    '', ...Object.entries(parScenario).map(([s, v]) => `${s.padEnd(12)} ${pct(v)}`),
  ];
  console.log(lignes.join('\n'));
  writeFileSync(path.join(tmpdir(), `${sortie}-erreurs.txt`), erreurs.join('\n'));
  writeFileSync(path.join(tmpdir(), `${sortie}-resultats.json`), JSON.stringify(resultats, null, 1));
  console.log(`\n${erreurs.length} erreurs : ${path.join(tmpdir(), `${sortie}-erreurs.txt`)}`);
}
