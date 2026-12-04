import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api, type Vehicule } from '../api';
import { useApp } from '../contexte';
import { Feuille } from './Feuilles';
import { deuxRouesProbable, marqueConnue, modelesDe, NOMS_MARQUES, peutEtreUtilitaire, proposer, proposerVoitures, toutElectrique } from '../marques';

const ENERGIES: [string, string][] = [['ES', 'Essence'], ['GO', 'Diesel'], ['EH', 'Hybride'], ['EL', 'Électrique']];

/**
 * Décrire sa voiture sans aucun document : la marque et le modèle se touchent plus qu’ils ne se tapent,
 * tout le reste est facultatif. Rien de ce qui n’est pas indiqué n’est supposé.
 */
const CLE_BROUILLON = 'cockpit:brouillon-voiture';
interface Brouillon { marque: string; modele: string; plaque: string; km: string; energie: string | null; date: string }

export function FeuilleNouvelleVoiture({ fermer, creee }: { fermer: () => void; creee: (vehiculeId: string) => void }) {
  const { rafraichir, notifier } = useApp();
  // Fermée par mégarde (retour arrière, croix) : ce qui était tapé revient à la réouverture, un jour durant.
  const [brouillon] = useState(() => {
    try { const b = JSON.parse(localStorage.getItem(CLE_BROUILLON) ?? 'null') as (Brouillon & { quand: number }) | null; return b && Date.now() - b.quand < 86_400_000 ? b : null; } catch { return null; }
  });
  const [marque, setMarque] = useState(brouillon?.marque ?? '');
  const [modele, setModele] = useState(brouillon?.modele ?? '');
  const [plaque, setPlaque] = useState(brouillon?.plaque ?? '');
  const [km, setKm] = useState(brouillon?.km ?? '');
  const [energieChoisie, setEnergie] = useState<string | null>(brouillon?.energie ?? null);
  const [date, setDate] = useState(brouillon?.date ?? '');
  useEffect(() => {
    try {
      if ([marque, modele, plaque, km, date].some((x) => x.trim())) localStorage.setItem(CLE_BROUILLON, JSON.stringify({ marque, modele, plaque, km, energie: energieChoisie, date, quand: Date.now() }));
      else localStorage.removeItem(CLE_BROUILLON);
    } catch { /* stockage indisponible : rien n'est gardé */ }
  }, [marque, modele, plaque, km, energieChoisie, date]);
  const [utilitaire, setUtilitaire] = useState(false);
  // Moto ou scooter : d'office chez une marque qui ne fait que des deux-roues, sur un toucher chez Honda, BMW ou Suzuki.
  const [deuxRouesTouche, setDeuxRouesTouche] = useState<boolean | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  // Une voiture déjà au garage (même marque et même modèle, sans plaque pour les distinguer) : on le dit avant d'en créer une seconde.
  const [garage, setGarage] = useState<Vehicule[]>([]);
  const [doublonAccepte, setDoublonAccepte] = useState(false);
  /** Essai du 4/12 : « Il manque le modèle » ne se dit qu'après un appui sur « Créer ma voiture », jamais avant toute erreur. */
  const [essaye, setEssaye] = useState(false);
  useEffect(() => { api.vehicules().then((r) => setGarage(r.vehicules.filter((v) => !v.demo))).catch(() => undefined); }, []);

  // « Toyotta » : à une lettre près d’une seule marque connue, c’est elle (la proposition n’a pas besoin d’être touchée).
  const voisine = (t: string) => { const v = t.trim().length >= 5 && !marqueConnue(t) ? proposer(NOMS_MARQUES, t, 2) : []; return marqueConnue(t) ?? (v.length === 1 ? v[0]! : null); };
  // « renaut clio » dans la case Marque : le premier mot est la marque (corrigée à une lettre près), le reste ne se répète pas avec le modèle.
  const [premierMot, ...autresMots] = marque.trim().split(/\s+/);
  const connue = voisine(marque) ?? (autresMots.length && premierMot ? voisine(premierMot) : null);
  // Un modèle qui n’existe qu’en électrique : l’énergie est connue sans la demander, et reste modifiable d’un toucher.
  const energie = energieChoisie ?? (toutElectrique(marque, modele) ? 'EL' : '');
  // Le modèle tapé à la place de la marque (« clio ») ou avec elle (« renault clio ») : la voiture entière est proposée.
  const voitures = modele.trim() ? [] : proposerVoitures(marque, 6);
  // Marque reconnue telle quelle : plus rien à proposer. Sinon, ce qui ressemble à la saisie.
  const marques = connue && connue.toLowerCase() === marque.trim().toLowerCase() ? [] : proposer(NOMS_MARQUES, marque, 8);
  const modeles = modelesDe(marque);
  const propositionsModele = modeles.some((m) => m.toLowerCase() === modele.trim().toLowerCase()) ? [] : proposer(modeles, modele, 8);
  const aujourdhui = new Date();
  const jour = `${aujourdhui.getFullYear()}-${String(aujourdhui.getMonth() + 1).padStart(2, '0')}-${String(aujourdhui.getDate()).padStart(2, '0')}`;

  const simple = (t: string | null | undefined) => (t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const pareille = !plaque.trim() && modele.trim()
    ? garage.find((v) => simple(v.marque) === simple(connue ?? marque) && simple(v.modele) === simple(modele))
    : undefined;
  const doublon = pareille && !doublonAccepte ? pareille : undefined;

  const deuxRoues = deuxRouesTouche ?? deuxRouesProbable(marque, modele) === 'oui';
  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (!marque.trim() || !modele.trim()) { setEssaye(true); return; }
    if (enCours || doublon) return;
    setEnCours(true);
    setErreur('');
    try {
      // Le modèle tapé aussi dans la case Marque (« renault clio » puis « clio ») n'est pas doublé : « RENAULT CLIO », pas « RENAULT CLIO CLIO ».
      const reste = autresMots.filter((m) => !modele.toLowerCase().split(/\s+/).includes(m.toLowerCase())).join(' ');
      const marqueFinale = connue && autresMots.length && voisine(premierMot ?? '') === connue ? [connue, reste].filter(Boolean).join(' ') : connue ?? marque;
      const r = await api.creerVehicule({ marque: marqueFinale, modele, plaque, energie, km, miseEnCirculation: date, ...(utilitaire && peutEtreUtilitaire(modele) ? { utilitaire: true } : {}), ...(deuxRoues ? { deuxRoues: true } : {}) });
      // Même série que les réponses aux quatre questions : la première réponse remplace ce message, et son « Annuler » ne traîne pas.
      notifier({ type: 'ok', serie: 'essentiel', titre: 'Voiture créée', action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId); rafraichir(); } } });
      try { localStorage.removeItem(CLE_BROUILLON); } catch { /* rien */ }
      creee(r.vehiculeId);
    } catch (err) {
      setErreur((err as Error).message);
      setEnCours(false);
    }
  };

  return (
    <Feuille titre="Décrire ma voiture" fermer={fermer}>
      <p className="second feuille-aide">La marque et le modèle suffisent. Les papiers pourront venir plus tard.</p>
      <form className="feuille-formulaire nouvelle-voiture" onSubmit={creer}>
        <label className="champ-etiquete">Marque
          <input className="champ" autoFocus data-focus-initial="" autoComplete="off" autoCapitalize="words" enterKeyHint="next" value={marque} placeholder="Touchez ou écrivez" onChange={(e) => { setMarque(e.target.value); setModele(''); setEnergie(null); }} />
        </label>
        {marques.length > 0 && (
          <div className="puces-choix" role="group" aria-label="Marques proposées">
            {marques.map((m) => <button key={m} type="button" className="puce-choix" onClick={() => { setMarque(m); setModele(''); setEnergie(null); }}>{m}</button>)}
          </div>
        )}
        {voitures.length > 0 && (
          <div className="puces-choix" role="group" aria-label="Voitures proposées">
            {voitures.map((v) => <button key={`${v.marque} ${v.modele}`} type="button" className="puce-choix" onClick={() => { setMarque(v.marque); setModele(v.modele); setEnergie(null); }}>{v.modele.toLowerCase().startsWith(v.marque.toLowerCase()) ? v.modele : `${v.marque} ${v.modele}`}</button>)}
          </div>
        )}
        {marque.trim() && (
          <>
            <label className="champ-etiquete">Modèle
              <input className="champ" autoComplete="off" autoCapitalize="words" enterKeyHint="done" value={modele} placeholder={modeles.length ? 'Touchez ou écrivez' : 'Ex. Clio'} onChange={(e) => setModele(e.target.value)} />
            </label>
            {propositionsModele.length > 0 && (
              <div className="puces-choix" role="group" aria-label="Modèles proposés">
                {propositionsModele.map((m) => <button key={m} type="button" className="puce-choix" onClick={() => setModele(m)}>{m}</button>)}
              </div>
            )}
          </>
        )}
        {marque.trim() && modele.trim() && (
          <fieldset className="nouvelle-voiture-plus">
            <legend>Pour des rappels plus justes (facultatif)</legend>
            <label className="champ-etiquete">Kilométrage au compteur
              <input className="champ" inputMode="numeric" autoComplete="off" value={km} placeholder="Ex. 85 000" onChange={(e) => setKm(e.target.value)} />
            </label>
            <label className="champ-etiquete">Date de 1re mise en circulation
              <input className="champ" type="date" lang="fr" max={jour} value={date} onChange={(e) => { setDate(e.target.value); setErreur(''); }} onInvalid={(e) => { e.preventDefault(); setErreur('La date de mise en circulation ne peut pas être dans le futur.'); }} />
              <span className="petit second">Case B de la carte grise. Voiture neuve : la date de livraison. Elle sert au premier contrôle technique et aux premiers entretiens.</span>
            </label>
            <label className="champ-etiquete">Plaque d’immatriculation
              <input className="champ" autoComplete="off" autoCapitalize="characters" value={plaque} placeholder="Ex. AB-123-CD" onChange={(e) => setPlaque(e.target.value.toUpperCase())} />
            </label>
            <div className="champ-etiquete" role="group" aria-label="Énergie">Énergie
              <div className="puces-choix">
                {ENERGIES.map(([code, nom]) => <button key={code} type="button" className="puce-choix" aria-pressed={energie === code} onClick={() => setEnergie(energie === code ? '' : code)}>{nom}</button>)}
              </div>
              {energie === 'EL' && <span className="petit second">Électrique : pas de vidange à suivre.</span>}
            </div>
            {deuxRouesProbable(marque, modele) !== 'non' && (
              <div className="champ-etiquete" role="group" aria-label="Moto ou scooter">Deux-roues
                <div className="puces-choix">
                  <button type="button" className="puce-choix" aria-pressed={deuxRoues} onClick={() => setDeuxRouesTouche(!deuxRoues)}>Moto ou scooter</button>
                </div>
                <span className="petit second">{deuxRoues ? 'Deux-roues : premier contrôle technique à 5 ans, puis tous les 3 ans.' : 'À toucher si c’est une moto ou un scooter : son contrôle technique suit d’autres règles.'}</span>
              </div>
            )}
            {peutEtreUtilitaire(modele) && (
              <div className="champ-etiquete" role="group" aria-label="Genre du véhicule">Sur la carte grise (case J.1)
                <div className="puces-choix">
                  <button type="button" className="puce-choix" aria-pressed={utilitaire} onClick={() => setUtilitaire(!utilitaire)}>Utilitaire (CTTE)</button>
                </div>
                <span className="petit second">{utilitaire ? 'Utilitaire : un contrôle pollution est dû chaque année entre deux contrôles techniques.' : 'À toucher si c’est une camionnette ou un fourgon : son contrôle technique suit d’autres règles.'}</span>
              </div>
            )}
          </fieldset>
        )}
        {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
        {doublon && (
          <div className="avertissement-doublon" role="status">
            <p style={{ margin: 0 }}><strong>Vous avez déjà une {[doublon.marque, doublon.modele].filter(Boolean).join(' ')}</strong>{doublon.plaque ? ` (${doublon.plaque})` : ''} dans votre garage.</p>
            <p className="petit second" style={{ margin: '4px 0 8px' }}>Si c’est la même, inutile de la créer à nouveau. Si c’en est une autre, indiquez sa plaque plus haut pour les distinguer, ou continuez.</p>
            <button type="button" className="bouton" onClick={() => setDoublonAccepte(true)}>C’est une autre voiture</button>
          </div>
        )}
        {essaye && (!marque.trim() || !modele.trim()) && <p className="erreur-champ" role="alert" style={{ margin: 0 }}>{!marque.trim() ? 'Il manque la marque : touchez une proposition ou écrivez-la.' : 'Il manque le modèle : touchez une proposition ou écrivez-le.'}</p>}
        <button className="bouton primaire feuille-bouton" type="submit" disabled={enCours || !!doublon}>
          {enCours ? <Loader2 size={18} className="tourne" /> : <Check size={18} />} Créer ma voiture
        </button>
      </form>
    </Feuille>
  );
}
