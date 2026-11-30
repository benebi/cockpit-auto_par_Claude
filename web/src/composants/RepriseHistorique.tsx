import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api, type ApercuReprise } from '../api';
import { useApp } from '../contexte';
import { Feuille } from './Feuilles';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const moisAn = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const jour = (iso: string) => iso.split('-').reverse().join('/');
const pluriel = (n: number, mot: string) => `${n.toLocaleString('fr-FR')} ${mot}${n > 1 ? 's' : ''}`;

/**
 * « Vous venez d'une autre appli ? » : l'export CSV de Drivvo, Fuelio ou Simply Auto. Ce qui sera ajouté est montré avant
 * d'enregistrer ; une fois repris, tout s'annule d'un geste. S'ouvre sur l'événement « cockpit:reprendre-historique ».
 */
export function RepriseHistorique({ vehiculeId, repris }: { vehiculeId: string | null; repris: (vehiculeId: string) => void }) {
  const { rafraichir, notifier } = useApp();
  const entree = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<{ nom: string; texte: string } | null>(null);
  const [apercu, setApercu] = useState<ApercuReprise | null>(null);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    // Sans fichier : on le demande. Avec un fichier (un CSV chargé comme un document) : on le montre tout de suite.
    const ouvrir = (e: Event) => { const f = (e as CustomEvent<File | undefined>).detail; if (f instanceof File) void choisiRef.current(f); else entree.current?.click(); };
    window.addEventListener('cockpit:reprendre-historique', ouvrir);
    return () => window.removeEventListener('cockpit:reprendre-historique', ouvrir);
  }, []);
  const fermer = () => { setApercu(null); setFichier(null); };
  const choisi = async (f: File | undefined) => {
    if (!f) return;
    try {
      const texte = await f.text();
      setApercu(await api.apercuReprise(texte, vehiculeId ?? undefined));
      setFichier({ nom: f.name, texte });
    } catch (e) {
      notifier({ type: 'danger', titre: 'Fichier non repris', texte: (e as Error).message });
    }
  };
  const choisiRef = useRef(choisi);
  choisiRef.current = choisi;
  const enregistrer = async () => {
    if (!fichier) return;
    setEnCours(true);
    try {
      const r = await api.reprendreHistorique(fichier.texte, vehiculeId ?? undefined);
      fermer();
      const lots = r.lots ?? [];
      notifier({
        type: 'ok', titre: 'Historique repris', texte: r.explication,
        ...(lots.length ? { action: { libelle: 'Annuler', faire: async () => { for (const l of [...lots].reverse()) await api.annulerLot(l); rafraichir(); } } } : {}),
      });
      if (r.vehiculeId) repris(r.vehiculeId);
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Reprise impossible', texte: (e as Error).message });
    } finally { setEnCours(false); }
  };
  const a = apercu;
  const rien = a && !a.pleins && !a.nbEntretiens && !a.depenses;
  return (
    <>
      <input ref={entree} type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void choisi(f); }} />
      {a && (
        <Feuille titre={`Reprendre l’historique de ${a.appli}`} fermer={fermer}>
          <p className="petit muet">Voici ce qui sera ajouté. Rien n’est enregistré avant votre accord.</p>
          <dl className="reprise-resume">
            <dt>Voiture</dt>
            <dd>{a.cible ? `${a.cible.marque ?? ''} ${a.cible.modele ?? ''}`.trim() || 'votre voiture' : a.voitureDuFichier ? `${a.voitureDuFichier} (nouvelle)` : 'une nouvelle voiture'}</dd>
            {a.periode && <><dt>Période</dt><dd>{a.periode.debut.slice(0, 7) === a.periode.fin.slice(0, 7) ? moisAn(a.periode.debut) : `de ${moisAn(a.periode.debut)} à ${moisAn(a.periode.fin)}`}</dd></>}
            {a.pleins > 0 && <><dt>Pleins</dt><dd>{pluriel(a.pleins, 'plein')}</dd></>}
            {a.nbEntretiens > 0 && <><dt>Entretiens</dt><dd>{pluriel(a.nbEntretiens, 'entretien')}{a.entretiens[0] ? `, dont ${a.entretiens[0].libelle.toLowerCase()} le ${jour(a.entretiens[0].date)}` : ''}</dd></>}
            {a.depenses > 0 && <><dt>Dépenses</dt><dd>{pluriel(a.depenses, 'dépense')}</dd></>}
            {a.dernierKm && <><dt>Compteur</dt><dd>{a.dernierKm.km.toLocaleString('fr-FR')} km le {jour(a.dernierKm.date)}</dd></>}
          </dl>
          {rien && <p>Tout l’historique de ce fichier est déjà dans l’appli.</p>}
          {(a.dejaLa > 0 || a.ignorees > 0 || a.autresVoitures > 0) && (
            <p className="petit muet">
              {[a.dejaLa ? `${pluriel(a.dejaLa, 'ligne')} déjà dans l’appli, non ajoutée${a.dejaLa > 1 ? 's' : ''} deux fois.` : '',
                a.ignorees ? `${pluriel(a.ignorees, 'ligne')} sans date lisible, laissée${a.ignorees > 1 ? 's' : ''} de côté.` : '',
                a.autresVoitures ? `Le fichier contient ${pluriel(a.autresVoitures, 'autre voiture')} : seule celle qui a le plus de lignes est reprise.` : ''].filter(Boolean).join(' ')}
            </p>
          )}
          {!rien && <button className="bouton primaire feuille-bouton" onClick={() => void enregistrer()} disabled={enCours}>{enCours ? <Loader2 size={18} className="tourne" /> : <Check size={18} />} Oui, enregistrer</button>}
          <button className="bouton feuille-bouton" onClick={fermer}>{rien ? 'Fermer' : 'Ne rien enregistrer'}</button>
        </Feuille>
      )}
    </>
  );
}
