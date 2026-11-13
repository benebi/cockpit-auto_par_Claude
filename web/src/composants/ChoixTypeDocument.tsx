import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api, type ResultatImport } from '../api';
import { useApp } from '../contexte';

/** Types proposés quand la lecture ne reconnaît pas un document : un geste suffit. */
const CHOIX: { type: string; libelle: string }[] = [
  { type: 'carte_grise', libelle: 'Carte grise' },
  { type: 'facture', libelle: 'Facture' },
  { type: 'pv_ct', libelle: 'Contrôle technique' },
  { type: 'attestation_assurance', libelle: 'Assurance' },
  { type: 'avis_contravention', libelle: 'Contravention' },
  { type: 'avis_fps', libelle: 'Stationnement (FPS)' },
  { type: 'ticket_energie', libelle: 'Ticket carburant' },
  { type: 'devis', libelle: 'Devis' },
];

/**
 * « Qu'est-ce que c'est ? » : l'utilisateur dit le type d'un document non reconnu, et il est relu comme tel.
 * « Autre » le laisse rangé tel quel, sans rien inventer.
 */
export function ChoixTypeDocument({ documentId, choisi }: { documentId: string; choisi: (r: ResultatImport | null) => void }) {
  const { rafraichir, notifier } = useApp();
  const [enCours, setEnCours] = useState<string | null>(null);
  const choisir = async (type: string) => {
    setEnCours(type);
    try {
      const r = await api.reclasserDocument(documentId, type);
      rafraichir();
      choisi(r);
    } catch (e) {
      notifier({ type: 'danger', titre: 'Classement impossible', texte: (e as Error).message });
    } finally {
      setEnCours(null);
    }
  };
  return (
    <div className="choix-type" role="group" aria-label="Type du document">
      {CHOIX.map((c) => (
        <button key={c.type} type="button" className="bouton petit" disabled={!!enCours} onClick={() => void choisir(c.type)}>
          {enCours === c.type && <Loader2 size={14} className="tourne" />} {c.libelle}
        </button>
      ))}
      <button type="button" className="bouton petit discret" disabled={!!enCours} onClick={() => choisi(null)}>Autre</button>
    </div>
  );
}
