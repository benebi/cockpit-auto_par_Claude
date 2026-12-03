import { ArrowRight, BookOpenText, CalendarClock, ClipboardCheck, Columns3, Disc3, FileSearch, FileStack, Fuel, HandCoins, Keyboard, Leaf, MessageSquareText, Scale, Search, ShieldCheck, Stamp, Trash2, Upload, Wallet, Warehouse, Wrench, Share2, NotebookPen, CalendarDays } from 'lucide-react';
import type { ReactNode } from 'react';
import { APPAREIL } from '../api';

/** Pré-remplit la saisie rapide de l'en-tête, sans rien enregistrer : l'utilisateur valide lui-même. */
export const preremplirSaisie = (texte: string) => window.dispatchEvent(new CustomEvent('cockpit:saisie', { detail: texte }));

interface Fonction { icone: ReactNode; titre: string; texte: string; page?: string; action?: { libelle: string; faire: () => void } }

const EXEMPLES = ['plein 42 L 76,50 € à 96 500 km', '96 800 km', 'péage A6 23,40 €', 'profondeur pneus AVG 3,1 mm AVD 3,3 mm', 'plaquettes avant 4 mm', 'bruit à l’avant en freinant', 'achat 9 500 €'];

export function PageDecouvrir({ aller, importer, rechercher }: { aller: (page: string) => void; importer: () => void; rechercher: () => void }) {
  const groupes: { titre: string; fonctions: Fonction[] }[] = [
    {
      titre: 'Ajouter des informations',
      fonctions: [
        { icone: <Upload size={18} />, titre: 'Photographier ou charger un document', texte: `Carte grise, facture, devis, contrôle technique, attestation d'assurance, ticket de carburant, avis d'amende. Le bouton + en bas de l'écran ouvre l'appareil photo ou vos fichiers. Tout est lu sur ${APPAREIL} ; chaque information garde sa preuve surlignée.`, action: { libelle: 'Ajouter un document', faire: importer } },
        { icone: <MessageSquareText size={18} />, titre: 'Écrire comme on parle', texte: "Bouton + › Noter : écrivez « plein 42 L 76 € à 88 500 km », « 91 200 km » ou « bruit à l’avant en freinant ». L’appli range l’information au bon endroit. Une observation reste une observation : jamais de diagnostic. Touchez un exemple ci-dessous pour l’essayer." },
      ],
    },
    {
      titre: 'Suivre le véhicule',
      fonctions: [
        { icone: <Warehouse size={18} />, titre: 'Mon garage et les rappels', texte: 'Tous les véhicules, le plus urgent en premier, les échéances à venir, un agenda .ics et des notifications locales sur demande.', page: 'garage' },
        { icone: <CalendarDays size={18} />, titre: 'Agenda du garage', texte: `Toutes les échéances de vos véhicules, mois par mois : contrôle technique, assurance, rappels, notes datées. Chaque véhicule garde sa couleur, toujours doublée de sa plaque. Notifications sur ${APPAREIL}, sur demande.`, page: 'agenda' },
        { icone: <CalendarClock size={18} />, titre: 'Cockpit', texte: "L’action prioritaire expliquée avec sa source, les échéances, l’assurance et la classe Crit’Air probable.", page: 'cockpit' },
        { icone: <NotebookPen size={18} />, titre: 'Notes', texte: "Sur le cockpit : vos remarques (« bruit en freinant ») et ce qu’il ne faut pas oublier, avec une date ou un kilométrage si vous voulez. Datée, une note rejoint l’agenda ; c’est vous qui la marquez faite.", page: 'cockpit' },
        { icone: <Columns3 size={18} />, titre: 'Comparer des véhicules', texte: 'Deux à quatre véhicules côte à côte : coûts, consommation, budget, entretien, contrôle technique. La valeur la plus basse est signalée.', page: 'comparer' },
        { icone: <ClipboardCheck size={18} />, titre: 'Entretien', texte: "Chaque organe daté par sa dernière facture, les recommandations d’atelier sans suite, des rappels que vous réglez vous-même (mois ou km), et un carnet d’entretien imprimable.", page: 'entretien' },
        { icone: <Disc3 size={18} />, titre: 'Pneus et freins', texte: 'Vos mesures comparées aux repères (et au minimum légal pour une voiture), sur une vue de dessus du véhicule.', page: 'entretien' },
        { icone: <Fuel size={18} />, titre: 'Énergie', texte: 'Consommation plein-à-plein et habituelle, pleins inhabituels signalés sans diagnostic, prix payés, dépenses sur 12 mois.', page: 'energie' },
        { icone: <Wrench size={18} />, titre: 'Mes ateliers', texte: 'Les garages et centres de contrôle cités par vos documents : visites, dernière visite, travaux et montants facturés. Sans avis ni classement.', page: 'ateliers' },
      ],
    },
    {
      titre: 'Dépenses',
      fonctions: [
        { icone: <Wallet size={18} />, titre: 'Coûts et budget', texte: "Dépenses par année, paiements prouvés distincts des mentions « acquittée », budget des 12 prochains mois justifié ligne à ligne.", page: 'couts' },
        { icone: <Wallet size={18} />, titre: 'Rapprocher un relevé bancaire', texte: "Page Coûts : importez le CSV de votre banque, l’application propose les débits du même montant que vos factures non payées. Vous confirmez ligne à ligne ; le relevé n’est pas conservé.", page: 'couts' },
        { icone: <Scale size={18} />, titre: 'Coût total de possession', texte: "Déclarez le prix d’achat et votre estimation de revente : coût net, par mois et par kilomètre.", page: 'couts' },
      ],
    },
    {
      titre: 'Acheter, vendre, déménager',
      fonctions: [
        { icone: <HandCoins size={18} />, titre: "Achat d’occasion", texte: 'Les documents du vendeur passés au crible : kilométrage annoncé contre relevés, questions à poser, travaux déjà chiffrés, comparaison des annonces.', page: 'achat' },
        { icone: <Stamp size={18} />, titre: 'Démarches guidées', texte: "Vente, achat, changement d’adresse, sinistre, destruction : chaque étape n’est prouvée qu’avec un document. L’application n’effectue aucune démarche à votre place.", page: 'demarches' },
        { icone: <FileStack size={18} />, titre: 'Dossier et dossier vendeur', texte: "Export complet, ou dossier pour un acheteur avec originaux caviardés (nom, adresse, VIN masqués), contrôle de cohérence du dossier.", page: 'dossier' },
        { icone: <Share2 size={18} />, titre: 'Partager une consultation', texte: "Depuis la page Dossier : un lien en lecture seule avec les seules sections choisies, qui expire de lui-même et se coupe d’un clic. Jamais de VIN ni d’original.", page: 'dossier' },
      ],
    },
    {
      titre: 'Confiance et données',
      fonctions: [
        { icone: <Search size={18} />, titre: 'Recherche', texte: 'Ctrl+K ou « / » : véhicules, informations et texte des documents. Chaque résultat ouvre sa preuve.', action: { libelle: 'Ouvrir la recherche', faire: rechercher } },
        { icone: <FileSearch size={18} />, titre: 'À valider', texte: "Ce que l’application n’a pas osé appliquer seule : valeurs douteuses, documents à rattacher.", page: 'validation' },
        { icone: <BookOpenText size={18} />, titre: 'Journal, annulation et sauvegarde', texte: 'Chaque écriture est tracée et annulable. La sauvegarde complète se restaure sur un autre appareil après vérification des empreintes.', page: 'journal' },
        { icone: <Trash2 size={18} />, titre: 'Effacement vérifiable', texte: "Depuis la fiche d’un document ou la page Dossier : l’original et son contenu disparaissent, et une vérification le confirme.", page: 'dossier' },
      ],
    },
  ];

  return (
    <div className="pile">
      <div className="carte decouvrir-intro">
        <ShieldCheck size={22} color="var(--accent)" />
        <div>
          <strong>Tout reste sur {APPAREIL}.</strong>
          <div className="second">L’application lit vos documents, relie chaque information à sa preuve et s’abstient quand elle n’est pas sûre. Elle ne pose aucun diagnostic et n’affirme jamais qu’un véhicule est sain.</div>
        </div>
      </div>
      {groupes.map((g) => (
        <section key={g.titre}>
          <h2 className="decouvrir-titre">{g.titre}</h2>
          <div className="grille-decouvrir">
            {g.fonctions.map((f) => (
              <div key={f.titre} className="carte fonction">
                <div className="fonction-icone">{f.icone}</div>
                <strong>{f.titre}</strong>
                <p className="second petit">{f.texte}</p>
                {f.action ? (
                  <button className="bouton petit" onClick={f.action.faire}>{f.action.libelle} <ArrowRight size={13} /></button>
                ) : f.page ? (
                  <button className="bouton petit" onClick={() => aller(f.page!)}>Essayer <ArrowRight size={13} /></button>
                ) : null}
              </div>
            ))}
          </div>
          {g.titre === 'Ajouter des informations' && (
            <div className="exemples">
              {EXEMPLES.map((e) => <button key={e} className="badge exemple" onClick={() => preremplirSaisie(e)}>« {e} »</button>)}
            </div>
          )}
        </section>
      ))}
      <div className="carte">
        <div className="carte-titre"><h2><Keyboard size={16} /> Raccourcis</h2></div>
        <ul className="liste raccourcis">
          <li><span>Rechercher</span><span><kbd>Ctrl</kbd> <kbd>K</kbd> ou <kbd>/</kbd></span></li>
          <li><span>Fermer un panneau ou la recherche</span><kbd>Échap</kbd></li>
          <li><span>Ajouter des documents</span><span>glisser-déposer n’importe où dans la fenêtre</span></li>
        </ul>
        <div className="muet petit ligne" style={{ marginTop: 8 }}><Leaf size={13} /> Le pack de règles France porte la mention « à vérifier » : ses références sont à relire contre les textes officiels avant diffusion.</div>
      </div>
    </div>
  );
}
