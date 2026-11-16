import { FileText, ShieldAlert, ShieldCheck } from 'lucide-react';
import { dateFr, euros, type Assurance } from '../api';
import { useApp } from '../contexte';
import { useModules } from '../modules';

/** Ce que dit la dernière attestation d'assurance connue, avec sa preuve. */
export function BlocAssurance({ a }: { a: Assurance | null }) {
  const { ouvrirDocument } = useApp();
  // Mode simple : l'échéance (date de fin) est déjà listée au-dessus ; le contrat et la cotisation sont dans l'attestation.
  const simple = useModules().profil === 'simple';
  if (!a) {
    return (
      <div className="bloc-assurance">
        <ShieldAlert size={22} color="var(--texte-3)" />
        <div><strong>Assurance</strong><div className="petit muet">Aucune attestation connue. Déposez-la pour suivre l'échéance du contrat.</div></div>
      </div>
    );
  }
  const couleur = a.statut === 'expiree' ? 'var(--danger)' : a.statut === 'bientot' ? 'var(--attention)' : 'var(--ok)';
  return (
    <div className="bloc-assurance">
      {a.statut === 'valide' ? <ShieldCheck size={22} color={couleur} /> : <ShieldAlert size={22} color={couleur} />}
      <div style={{ minWidth: 0 }}>
        <strong>Assurance{a.assureur ? ` · ${a.assureur}` : ''}</strong>
        {!(simple && a.statut === 'valide') && <div className="petit" style={{ color: a.statut === 'valide' ? undefined : couleur }}>
          {a.statut === 'expiree' ? `Attestation expirée le ${dateFr(a.fin)} : ajoutez celle en cours.` : simple ? `Valable jusqu’au ${dateFr(a.fin)}.` : `Attestation valable du ${dateFr(a.debut)} au ${dateFr(a.fin)}.`}
        </div>}
        {!simple && <div className="petit muet">{[a.contrat && `Contrat ${a.contrat}`, a.cotisationCentimes !== null && `cotisation indiquée ${euros(a.cotisationCentimes, 0)}`].filter(Boolean).join(' · ')}</div>}
        {a.documentId && <button className="bouton discret petit" style={{ paddingLeft: 0 }} onClick={() => ouvrirDocument(a.documentId!, a.assertionId)}><FileText size={13} /> Voir l'attestation</button>}
      </div>
    </div>
  );
}
