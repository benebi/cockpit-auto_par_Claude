import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, Check, Columns3 } from 'lucide-react';
import type { ReactNode } from 'react';
import { api, dateFr, euros, kmFr, type LigneComparaison, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { Vide } from '../composants/communs';
import { PastilleCritair } from '../composants/Critair';

const RESULTATS_CT: Record<string, string> = { favorable: 'Favorable', defavorable_majeure: 'Contre-visite', defavorable_critique: 'Défaillance critique' };
const ENERGIES: Record<string, string> = { GO: 'Gazole', ES: 'Essence', EL: 'Électrique', EE: 'Hybride essence', GL: 'Hybride gazole', GP: 'GPL', GN: 'GNV', FE: 'Superéthanol E85', H2: 'Hydrogène' };
const parKm = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €`;
const nom = (v: { marque: string | null; modele: string | null }) => [v.marque, v.modele].filter(Boolean).join(' ') || 'Véhicule';

interface Rangee {
  libelle: string;
  aide?: string;
  valeur: (l: LigneComparaison) => ReactNode;
  /** Valeur numérique comparée : la plus basse est signalée (coûts, points à vérifier). */
  plusBas?: (l: LigneComparaison) => number | null;
}

const GROUPES: { titre: string; rangees: Rangee[] }[] = [
  {
    titre: 'Véhicule',
    rangees: [
      { libelle: 'Énergie', valeur: (l) => (l.energie ? ENERGIES[l.energie] ?? l.energie : '—') },
      { libelle: "Crit'Air", valeur: (l) => (l.critair ? <PastilleCritair classe={l.critair.classe} nonClasse={l.critair.nonClasse} taille={22} /> : '—') },
      { libelle: 'Âge', valeur: (l) => (l.ageAnnees !== null ? `${l.ageAnnees} an${l.ageAnnees > 1 ? 's' : ''}` : '—') },
      { libelle: 'Kilométrage connu', valeur: (l) => (l.kilometrage ? <>{kmFr(l.kilometrage.km)}<div className="petit muet">{dateFr(l.kilometrage.date)}</div></> : '—') },
      { libelle: 'Rythme', aide: 'entre le premier et le dernier relevé', valeur: (l) => (l.kmParAn !== null ? `${kmFr(l.kmParAn)} / an` : '—') },
    ],
  },
  {
    titre: 'Coûts',
    rangees: [
      { libelle: 'Dépenses sur 12 mois', valeur: (l) => euros(l.depenses12Mois, 0), plusBas: (l) => (l.usage === 'possede' ? l.depenses12Mois : null) },
      { libelle: 'Dépenses enregistrées', aide: 'toutes périodes', valeur: (l) => euros(l.depensesTotal, 0) },
      { libelle: 'Coût au km', aide: 'dépenses sur la période des relevés', valeur: (l) => (l.coutParKm !== null ? parKm(l.coutParKm) : '—'), plusBas: (l) => (l.usage === 'possede' ? l.coutParKm : null) },
      { libelle: 'Consommation', valeur: (l) => (l.consommation ? `${l.consommation.parCent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${l.consommation.unite}/100 km` : '—') },
      { libelle: 'Énergie pour 100 km', valeur: (l) => (l.energieParCentKm !== null ? euros(l.energieParCentKm) : '—'), plusBas: (l) => l.energieParCentKm },
      { libelle: 'Budget des 12 prochains mois', aide: 'postes chiffrés par les documents', valeur: (l) => (l.budget12Mois !== null ? euros(l.budget12Mois, 0) : '—'), plusBas: (l) => (l.usage === 'possede' ? l.budget12Mois : null) },
      { libelle: 'Coût net de possession', aide: 'achat + dépenses − revente estimée', valeur: (l) => (l.coutNetPossession !== null ? euros(l.coutNetPossession, 0) : '—') },
      { libelle: 'Coût de possession au km', valeur: (l) => (l.coutPossessionParKm !== null ? parKm(l.coutPossessionParKm) : '—'), plusBas: (l) => l.coutPossessionParKm },
    ],
  },
  {
    titre: 'Entretien et dossier',
    rangees: [
      { libelle: 'Points à vérifier', valeur: (l) => l.entretienAVerifier, plusBas: (l) => l.entretienAVerifier },
      { libelle: 'Organes avec facture', valeur: (l) => `${l.entretienProuve} sur ${l.entretienTotal}` },
      { libelle: 'Dernier contrôle technique', valeur: (l) => (l.dernierCt ? <>{RESULTATS_CT[l.dernierCt.resultat ?? ''] ?? '—'}<div className="petit muet">{dateFr(l.dernierCt.date)}</div></> : 'aucun PV') },
      { libelle: 'Prochaine échéance', valeur: (l) => (l.prochaine ? <>{l.prochaine.libelle}<div className="petit muet">{dateFr(l.prochaine.date)}{l.prochaine.joursRestants < 0 ? ' · dépassée' : ''}</div></> : '—') },
      { libelle: 'Années couvertes par un document', valeur: (l) => (l.couverture ? `${l.couverture.couvertes} sur ${l.couverture.annees}` : '—') },
      { libelle: 'Actions ouvertes', valeur: (l) => l.nbActions },
    ],
  },
];

/** Plus petite valeur de la rangée, seulement si au moins deux véhicules sont comparables et qu'ils diffèrent. */
function minimum(r: Rangee, lignes: LigneComparaison[]): number | null {
  if (!r.plusBas) return null;
  const vals = lignes.map(r.plusBas).filter((v): v is number => v !== null);
  if (vals.length < 2 || new Set(vals).size < 2) return null;
  return Math.min(...vals);
}

/** Deux à quatre véhicules côte à côte, à partir des mêmes calculs que leurs pages. */
export function PageComparer({ vehicules, choisir }: { vehicules: Vehicule[]; choisir: (id: string) => void }) {
  const { version } = useApp();
  const [choisis, setChoisis] = useState<string[]>(() => vehicules.slice(0, 4).map((v) => v.id));
  const [lignes, setLignes] = useState<LigneComparaison[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const cle = useMemo(() => choisis.join(','), [choisis]);

  useEffect(() => {
    if (choisis.length < 2) { setLignes(null); return; }
    api.comparer(choisis).then((l) => { setLignes(l); setErreur(null); }).catch((e: Error) => setErreur(e.message));
  }, [cle, version]);

  if (vehicules.length < 2) {
    return <Vide icone={<Columns3 size={22} />} titre="Il faut au moins deux véhicules" texte="Ajoutez un deuxième véhicule (le vôtre ou un véhicule à l’étude) pour les comparer côte à côte." />;
  }

  const basculer = (id: string) => setChoisis((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 4 ? c : [...c, id]));
  const etude = lignes?.some((l) => l.usage === 'etude');

  return (
    <div className="pile">
      <div className="carte">
        <div className="carte-titre"><h2><Columns3 size={16} /> Véhicules comparés</h2><span className="petit muet">2 à 4</span></div>
        <div className="choix-comparaison">
          {vehicules.map((v) => {
            const actif = choisis.includes(v.id);
            return (
              <button key={v.id} className={`puce-choix ${actif ? 'actif' : ''}`} aria-pressed={actif} onClick={() => basculer(v.id)} disabled={!actif && choisis.length >= 4}>
                {actif && <Check size={13} />} {nom(v)} {v.plaque && <span className="muet">· {v.plaque}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {choisis.length < 2 ? <div className="carte vide">Choisissez au moins deux véhicules.</div> : erreur ? <div className="carte vide">{erreur}</div> : !lignes ? <div className="vide chargement" role="status">Chargement…</div> : (
        <div className="carte">
          <div className="tableau-defilant">
            <table className="tableau comparaison">
              <thead>
                <tr>
                  <th><span className="visuellement-cache">Critère</span></th>
                  {lignes.map((l) => (
                    <th key={l.id}>
                      <button className="bouton-nu entete-comparaison" onClick={() => choisir(l.id)} title="Ouvrir le cockpit de ce véhicule">
                        <strong>{nom(l)}</strong>
                        <span className="plaque petite">{l.plaque ?? 'plaque inconnue'}</span>
                        {l.usage === 'etude' && <span className="badge accent">À l’étude</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              {GROUPES.map((g) => (
                <tbody key={g.titre}>
                  <tr className="groupe"><th colSpan={lignes.length + 1}>{g.titre}</th></tr>
                  {g.rangees.map((r) => {
                    const min = minimum(r, lignes);
                    return (
                      <tr key={r.libelle}>
                        <th scope="row">{r.libelle}{r.aide && <div className="petit muet">{r.aide}</div>}</th>
                        {lignes.map((l) => {
                          const meilleur = min !== null && r.plusBas!(l) === min;
                          return (
                            <td key={l.id} className={meilleur ? 'meilleur' : undefined}>
                              {r.valeur(l)}
                              {meilleur && <div className="badge-plus-bas"><ArrowDown size={11} /> le plus bas</div>}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
          <p className="petit muet" style={{ marginTop: 12 }}>
            Chaque case reprend le calcul de la page du véhicule ; « — » signifie que les documents ne permettent pas de la remplir.
            {etude && " Pour un véhicule à l’étude, les montants sont ceux des factures de son dossier : ils ne sont pas comparés aux dépenses de vos véhicules."}
            {' '}Une comparaison de documents ne dit rien de l'état réel des véhicules.
          </p>
        </div>
      )}
    </div>
  );
}
