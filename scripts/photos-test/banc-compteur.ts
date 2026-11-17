/**
 * Banc du relevé de compteur : npx tsx scripts/photos-test/banc-compteur.ts <photos> <verite.json> [filtre]
 * Les pages lues sont gardées dans /tmp/banc-compteur-pages.json ; `--rejouer` relit ces pages sans OCR (quelques secondes)
 * pour mesurer un changement des règles d'interprétation.
 * Compte les kilométrages affirmés justes, proposés (bonne valeur parmi les candidats), manqués, et surtout les
 * kilométrages FAUX AFFIRMÉS (objectif 0). Écrit /tmp/banc-compteur.json (lectures brutes) et /tmp/banc-compteur-erreurs.txt.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { decoderImage, moteurDePage } from '../../src/extraction/ocr.js';
import { lireCompteurImage } from '../../src/extraction/compteur.js';
import type { PageOcr } from '../../src/extraction/ocrCommun.js';
import type { Gris } from '../../src/extraction/pretraitement.js';

const rejouer = process.argv.includes('--rejouer');
const [dossier, cheminVerite, filtre] = process.argv.slice(2).filter((a) => a !== '--rejouer');
const CACHE = process.env.PAGES ?? '/tmp/banc-compteur-pages.json';
const pages: Record<string, Record<string, PageOcr>> = rejouer ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
for (const [f, p] of Object.entries(pages)) if (Array.isArray(p)) pages[f] = Object.fromEntries(p.map((x: PageOcr, j: number) => [`${j}`, x]));
let moteur: Awaited<ReturnType<typeof moteurDePage>> = null;
async function lireCompteur(f: string, octets: Uint8Array) {
  const photo = decoderImage(octets)!;
  let i = 0;
  const lirePage = async (g: Gris, o?: { apercu?: number; sansAplanir?: boolean }) => {
    // Clé : rang de la lecture et empreinte de l'image lue ; une lecture d'une autre image (règle changée) est refaite.
    let h = g.largeur * 31 + g.hauteur;
    for (let j = 0; j < g.px.length; j += 997) h = (h * 33 + g.px[j]!) >>> 0;
    const rang = i++;
    const k = `${rang}:${h}`;
    // En rejeu, une page déjà lue est reprise telle quelle ; une page jamais lue (lecture arrêtée plus tôt) est lue maintenant.
    // Ancien cache (rangées par rang seulement) : valable tant que les lectures nouvelles ne viennent qu'après les anciennes.
    const deja = pages[f]?.[k] ?? pages[f]?.[String(rang)];
    if (rejouer && deja) return deja;
    moteur ??= await moteurDePage();
    const p = await moteur!(g, o);
    (pages[f] ??= {})[k] = p;
    return p;
  };
  return lireCompteurImage(photo, lirePage);
}
const verite: Record<string, { km: number | null; unite: string }> = JSON.parse(readFileSync(cheminVerite!, 'utf8'));
const photos = readdirSync(dossier!).filter((f) => f.endsWith('.jpg') && (!filtre || f.includes(filtre))).sort();
const compte = { juste: 0, propose: 0, manque: 0, faux: 0, total: 0 };
const parScenario: Record<string, typeof compte> = {};
const erreurs: string[] = [];
const lectures: unknown[] = [];
const debut = Date.now();
for (const f of photos) {
  const id = f.split('--')[0]!;
  const scenario = f.split('--')[1]!.replace('.jpg', '');
  const v = verite[id];
  if (!v) continue;
  const r = await lireCompteur(f, new Uint8Array(readFileSync(path.join(dossier!, f))));
  lectures.push({ fichier: f, ...r });
  const s = (parScenario[scenario] ??= { juste: 0, propose: 0, manque: 0, faux: 0, total: 0 });
  const issue = r.km !== null ? (r.km === v.km && r.unite === v.unite ? 'juste' : 'faux') : v.km === null ? 'juste' : r.candidats.includes(v.km) ? 'propose' : 'manque';
  compte[issue]++; compte.total++; s[issue]++; s.total++;
  if (issue !== 'juste') erreurs.push(`${f.padEnd(44)} attendu ${String(v.km).padEnd(8)} ${v.unite}  lu ${r.km} ${r.unite} (${r.confiance.toFixed(2)}) candidats ${r.candidats.join(',')} ${r.raison ?? ''}${issue === 'faux' ? '  FAUX AFFIRMÉ' : ''}`);
}
const pc = (x: number, t: number) => `${x}/${t} (${((100 * x) / Math.max(1, t)).toFixed(1)} %)`;
console.log(`affirmés justes ${pc(compte.juste, compte.total)} · proposés ${compte.propose} · manqués ${compte.manque} · FAUX AFFIRMÉS ${compte.faux}`);
for (const [s, c] of Object.entries(parScenario)) console.log(`${s.padEnd(10)} justes ${pc(c.juste, c.total)}  proposés ${c.propose}  manqués ${c.manque}  faux ${c.faux}`);
console.log(`${photos.length} photos en ${Math.round((Date.now() - debut) / 1000)} s`);
writeFileSync(CACHE, JSON.stringify(pages));
writeFileSync('/tmp/banc-compteur.json', JSON.stringify(lectures, null, 1));
writeFileSync('/tmp/banc-compteur-erreurs.txt', erreurs.join('\n') + '\n');
console.log(erreurs.join('\n'));
