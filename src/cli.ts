import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Cockpit, type ResultatImport } from './core/cockpit.js';
import { definition } from './core/catalogue.js';
import { identite, texteValeur } from './core/etat.js';
import { JournalSqlite } from './plateforme/journalSqlite.js';
import { chronologie, vueCouts } from './core/vues.js';
import type { ModeExport } from './export.js';
import { exporter } from './plateforme/exportDisque.js';
import { DepotDisque } from './plateforme/depotDisque.js';
import { FormatNonPrisEnCharge } from './extraction/lecture.js';
import { lireFichier } from './plateforme/lecteurNode.js';
import { lireMontant, masquerVin } from './extraction/outils.js';
import { calculerCockpit, type Action } from './rules/moteur.js';

const AIDE = `Cockpit automobile — prototype local

Utilisation : cockpit <commande> [arguments] [--donnees <dossier>] [--vehicule <id>]

  importer <fichiers…>          Ajoute des documents (PDF texte, .txt)
  noter "<texte>"               Saisie libre : « 87 452 km », « vibration au freinage »
  cockpit                       Action prioritaire, échéances, kilométrage, dépenses
  historique                    Chronologie du véhicule
  attente                       Ce qui attend une décision de votre part
  confirmer-vehicule <id>       Confirme l'identité proposée (une seule fois)
  confirmer <id>                Confirme une information proposée
  corriger <id> <valeur>        Corrige une information (l'ancienne reste dans l'historique)
  rattacher <lot> <vehicule>    Rattache un document en attente à un véhicule
  annuler <lot>                 Annule tout ce qu'un document a apporté
  paiement <montant> <date> "<justificatif>"   Confirme un paiement (AAAA-MM-JJ)
  exporter <dossier> [--vendeur]               Export complet, ou dossier vendeur filtré
  journal                       Journal brut des écritures

Les données restent sur cet ordinateur, dans le dossier --donnees (par défaut ./.cockpit-data).`;

function options(argv: string[]) {
  const pos: string[] = [];
  const opts: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const suivant = argv[i + 1];
      if (suivant !== undefined && !suivant.startsWith('--') && ['donnees', 'vehicule'].includes(a.slice(2))) {
        opts[a.slice(2)] = suivant;
        i++;
      } else opts[a.slice(2)] = true;
    } else pos.push(a);
  }
  return { pos, opts };
}

const euros = (c: number) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const dateFr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : 'date inconnue');

function afficherImport(nom: string, r: ResultatImport) {
  const etat = r.doublon ? 'déjà connu' : r.etat === 'applique' ? 'appliqué' : r.etat === 'annule' ? 'annulé' : 'en attente';
  console.log(`\n• ${nom} — ${r.type.replace('_', ' ')} — ${etat}`);
  console.log(`  ${r.explication}`);
  if (!r.doublon && r.lotId) console.log(`  ${r.nbAppliques} information(s) appliquée(s), ${r.nbProposes} à vérifier. Annuler : cockpit annuler ${r.lotId}`);
}

function afficherAction(a: Action, rang: string) {
  console.log(`${rang} ${a.titre}`);
  console.log(`   Pourquoi : ${a.pourquoi}`);
  if (a.source) console.log(`   Source (${a.nature.replace('_', ' ')}) : ${a.source}`);
  console.log(`   Se ferme avec : ${a.fermeture}`);
}

async function main() {
  const { pos, opts } = options(process.argv.slice(2));
  const [commande, ...args] = pos;
  if (!commande || commande === 'aide' || opts.aide) {
    console.log(AIDE);
    return;
  }
  const donnees = path.resolve(typeof opts.donnees === 'string' ? opts.donnees : '.cockpit-data');
  const coffre = path.join(donnees, 'coffre');
  mkdirSync(coffre, { recursive: true });
  const journal = new JournalSqlite(path.join(donnees, 'journal.db'));
  const c = new Cockpit(journal);
  const etat = () => c.etat();
  const vehiculeCible = (): string => {
    if (typeof opts.vehicule === 'string') return opts.vehicule;
    const ids = [...etat().vehicules.keys()];
    if (ids.length === 1) return ids[0]!;
    if (!ids.length) throw new Error('Aucun véhicule : commencez par importer un document (carte grise, facture…).');
    throw new Error(`Plusieurs véhicules : précisez --vehicule parmi ${ids.join(', ')}.`);
  };

  try {
    switch (commande) {
      case 'importer': {
        if (!args.length) throw new Error('Indiquez au moins un fichier.');
        for (const f of args) {
          try {
            const lu = await lireFichier(f);
            const r = c.importerDocument({ nom: path.basename(f), typeMime: lu.typeMime, octets: lu.octets, pages: lu.pages, methode: lu.methode });
            if (!r.doublon) {
              const empreinte = createHash('sha256').update(lu.octets).digest('hex');
              const dest = path.join(coffre, `${empreinte}${path.extname(f).toLowerCase()}`);
              if (!existsSync(dest)) copyFileSync(f, dest);
            }
            afficherImport(path.basename(f), r);
          } catch (e) {
            if (e instanceof FormatNonPrisEnCharge) console.log(`\n• ${path.basename(f)} — ignoré : ${e.message}`);
            else throw e;
          }
        }
        const v = [...etat().vehicules.values()].find((x) => !x.confirme);
        if (v) {
          const id = identite(etat(), v.id, true);
          console.log(`\nVéhicule proposé : ${[id['vehicule.marque']?.valeur, id['vehicule.modele']?.valeur, id['vehicule.plaque']?.valeur].filter(Boolean).join(' ') || 'identité incomplète'}${id['vehicule.vin'] ? `, VIN ${masquerVin(id['vehicule.vin'].valeur)}` : ''}.`);
          console.log(`Si c'est bien lui : cockpit confirmer-vehicule ${v.id}`);
        }
        break;
      }
      case 'noter': {
        const r = c.noter(args.join(' '), typeof opts.vehicule === 'string' ? opts.vehicule : undefined);
        afficherImport('saisie', r);
        break;
      }
      case 'cockpit': {
        const vid = vehiculeCible();
        const vue = calculerCockpit(etat(), vid, c.aujourdhui());
        console.log(`\n${vue.resume}${vue.confirme ? '' : ' (identité à confirmer)'}\n`);
        for (const a of vue.alertes) console.log(`⚠ ${a}\n`);
        if (vue.prioritaire) afficherAction(vue.prioritaire, '▶ Action prioritaire :');
        else console.log('Aucune action en attente.');
        vue.suivantes.forEach((a, i) => {
          console.log('');
          afficherAction(a, `${i + 2}.`);
        });
        if (vue.autres.length) console.log(`\n(+ ${vue.autres.length} autre(s) action(s))`);
        console.log('\nÉchéances');
        if (!vue.echeances.length) console.log('  Aucune échéance calculable avec les documents actuels.');
        for (const e of vue.echeances) console.log(`  ${e.libelle} : ${dateFr(e.date)} (${e.joursRestants >= 0 ? `dans ${e.joursRestants} j` : `dépassée de ${-e.joursRestants} j`})`);
        const k = vue.kilometrage;
        console.log('\nKilométrage');
        console.log(k.dernier
          ? `  ${k.dernier.km.toLocaleString('fr-FR')} km le ${dateFr(k.dernier.date)} (${k.dernier.ageJours} j, ${k.dernier.nature === 'releve' ? 'relevé sur document' : 'déclaré'})${k.estimationAujourdhui ? ` — estimation actuelle ≈ ${k.estimationAujourdhui.toLocaleString('fr-FR')} km (non enregistrée)` : ''}`
          : '  Inconnu');
        console.log('\nDépenses');
        console.log(`  Facturé : ${euros(vue.couts.factureCentimes)} (${vue.couts.nbFactures} facture(s))`);
        console.log(`  Paiements confirmés : ${euros(vue.couts.paiementsConfirmesCentimes)}`);
        if (vue.couts.mentionsAcquittees) console.log(`  « Acquittée » sur ${vue.couts.mentionsAcquittees} facture(s) : règlement non prouvé`);
        if (vue.manques.length) console.log(`\nManquant : ${vue.manques.join(', ')}`);
        console.log('\nDernières informations ajoutées');
        for (const d of vue.dernieres) console.log(`  ${d.titre} du ${dateFr(d.date)} — ${d.explication}`);
        break;
      }
      case 'historique': {
        const vid = vehiculeCible();
        for (const e of chronologie(etat(), vid)) {
          console.log(`\n${dateFr(e.date)} · ${e.titre}${e.etat === 'en_attente' ? ' (en attente)' : ''}`);
          for (const d of e.details) console.log(`   - ${d}`);
        }
        const couts = vueCouts(etat(), vid);
        if (couts.parAn.length) console.log(`\nFacturé par année : ${couts.parAn.map((a) => `${a.annee} ${euros(a.factureCentimes)}`).join(' · ')}`);
        break;
      }
      case 'attente': {
        const att = c.enAttente();
        if (!att.lots.length && !att.assertions.length) console.log('Rien en attente.');
        for (const l of att.lots) console.log(`Document en attente ${l.id} : ${l.explication}`);
        for (const a of att.assertions) console.log(`À vérifier ${a.id} : ${a.libelle} = ${a.valeur}`);
        const nonConfirmes = [...etat().vehicules.values()].filter((v) => !v.confirme);
        for (const v of nonConfirmes) console.log(`Véhicule à confirmer : cockpit confirmer-vehicule ${v.id}`);
        break;
      }
      case 'confirmer-vehicule': {
        const lots = c.confirmerVehicule(args[0] ?? vehiculeCible());
        console.log(`Véhicule confirmé. ${lots.length} document(s) appliqué(s).`);
        break;
      }
      case 'confirmer':
        c.confirmerAssertion(args[0] ?? '');
        console.log('Information confirmée.');
        break;
      case 'corriger': {
        const [id, ...reste] = args;
        const a = etat().assertions.get(id ?? '');
        if (!a) throw new Error(`Information inconnue : ${id}`);
        const brut = reste.join(' ');
        const valeur =
          a.valeur.type === 'nombre' ? { ...a.valeur, nombre: Number(brut.replace(/\s/g, '')) }
          : a.valeur.type === 'montant' ? { ...a.valeur, centimes: lireMontant(brut) ?? NaN }
          : a.valeur.type === 'date' ? { type: 'date' as const, date: brut }
          : { type: 'texte' as const, texte: brut };
        if ('nombre' in valeur && Number.isNaN(valeur.nombre)) throw new Error('Valeur numérique attendue.');
        if ('centimes' in valeur && Number.isNaN(valeur.centimes)) throw new Error('Montant attendu, par exemple 310,60.');
        c.corriger(a.id, valeur);
        console.log(`${definition(a.predicat).libelle} corrigé : ${texteValeur(a)} → ${brut}. L'ancienne valeur reste dans l'historique.`);
        break;
      }
      case 'rattacher':
        c.rattacherLot(args[0] ?? '', args[1] ?? vehiculeCible());
        console.log('Document rattaché.');
        break;
      case 'annuler':
        c.annulerLot(args[0] ?? '');
        console.log('Annulé. Le journal garde la trace de l\'annulation.');
        break;
      case 'paiement': {
        const [montant, date, ...just] = args;
        const centimes = lireMontant(montant);
        if (centimes === null || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !just.length) throw new Error('Usage : cockpit paiement 310,60 2025-02-05 "Relevé bancaire de février"');
        c.confirmerPaiement(vehiculeCible(), centimes, date!, just.join(' '));
        console.log(`Paiement de ${euros(centimes)} confirmé.`);
        break;
      }
      case 'exporter': {
        const mode: ModeExport = opts.vendeur ? 'vendeur' : 'complet';
        const fichiers = exporter(etat(), vehiculeCible(), new DepotDisque(coffre), path.resolve(args[0] ?? 'export'), mode, c.aujourdhui());
        console.log(`Export ${mode} : ${fichiers.length} fichier(s) dans ${args[0] ?? 'export'}.`);
        break;
      }
      case 'journal':
        for (const e of journal.toutes()) console.log(`${e.seq}\t${e.le}\t${e.type}`);
        break;
      default:
        console.log(`Commande inconnue : ${commande}\n`);
        console.log(AIDE);
        process.exitCode = 1;
    }
  } finally {
    journal.fermer();
  }
}

main().catch((e: Error) => {
  console.error(`Erreur : ${e.message}`);
  process.exitCode = 1;
});
