import { useState, type FormEvent } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../contexte';
import { Feuille } from './Feuilles';

/** Le compteur du jour, en un champ : c'est lui qui rend justes les rappels en kilomètres. */
export function FeuilleCompteur({ vehiculeId, dernier, estimation, fermer }: { vehiculeId: string; dernier: { km: number; ageJours: number } | null; estimation: number | null; fermer: () => void }) {
  const { rafraichir, notifier } = useApp();
  const [km, setKm] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  // Sept chiffres au plus : au-delà ce n'est pas un compteur, et rien ne doit en être gardé par morceaux.
  // « 112000,5 » : les dixièmes ne comptent pas, et ne doivent surtout pas devenir un chiffre de plus.
  const valeur = Number(km.trim().replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '').slice(0, 7));
  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!valeur) return;
    if (dernier && valeur < dernier.km) {
      // Un compteur ne recule pas : dire pourquoi rien ne change, plutôt qu'un « mis à jour » sans effet.
      setErreur(`C’est moins que votre dernier relevé (${dernier.km.toLocaleString('fr-FR')} km). Vérifiez le chiffre ; si c’est l’ancien relevé qui est faux, retirez-le dans l’historique.`);
      return;
    }
    setEnCours(true);
    setErreur('');
    try {
      const r = await api.noter(`${valeur} km`, vehiculeId);
      if (r.etat !== 'applique' || !r.nbAppliques) {
        // Chiffre refusé (il contredit un relevé connu) : rien n'est gardé, on le dit sur place.
        if (r.lotId) await api.annulerLot(r.lotId).catch(() => undefined);
        setErreur(r.explication.replace(/^Mis en attente : /, ''));
        setEnCours(false);
        return;
      }
      notifier({ type: 'ok', titre: 'Compteur mis à jour', texte: `${valeur.toLocaleString('fr-FR')} km aujourd’hui.`, ...(r.lotId ? { action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId!); rafraichir(); } } } : {}) });
      fermer();
      rafraichir();
    } catch (err) {
      setErreur((err as Error).message);
      setEnCours(false);
    }
  };
  return (
    <Feuille titre="Compteur" fermer={fermer}>
      <p className="second feuille-aide">
        {dernier ? `Dernier relevé : ${dernier.km.toLocaleString('fr-FR')} km, ${dernier.ageJours === 0 ? 'aujourd’hui' : `il y a ${dernier.ageJours} jour${dernier.ageJours > 1 ? 's' : ''}`}.` : 'Aucun relevé pour l’instant.'}
        {' '}Les rappels en kilomètres se calent dessus.
      </p>
      <form className="feuille-formulaire" onSubmit={enregistrer}>
        <label className="champ-etiquete">Kilométrage affiché aujourd’hui
          <input className="champ" inputMode="numeric" autoFocus data-focus-initial="" value={km} placeholder={estimation ? `Environ ${(Math.round(estimation / 100) * 100).toLocaleString('fr-FR')} ?` : 'Ex. 91 200'} onChange={(e) => setKm(e.target.value.replace(/[^\d.,\s]/g, '').slice(0, 10))} />
        </label>
        {erreur && <p className="erreur-champ" role="alert">{erreur}</p>}
        <button className="bouton primaire feuille-bouton" type="submit" disabled={enCours || !valeur}>
          {enCours ? <Loader2 size={18} className="tourne" /> : <Check size={18} />} Enregistrer
        </button>
      </form>
    </Feuille>
  );
}
