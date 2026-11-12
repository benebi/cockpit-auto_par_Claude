import { useRef, useState } from 'react';
import { Check, FileSpreadsheet, Landmark, X } from 'lucide-react';
import { api, dateFr, euros, type Rapprochement } from '../api';
import { useApp } from '../contexte';
import { useDialogue } from './communs';

/** Lit un fichier texte en UTF-8, ou en Windows-1252 (exports bancaires courants) si l'UTF-8 est invalide. */
async function lireTexte(f: File): Promise<string> {
  const octets = new Uint8Array(await f.arrayBuffer());
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder('windows-1252').decode(octets);
  }
}

/** Bouton + fenêtre : rapprocher un relevé bancaire CSV des factures dont le paiement n'est pas prouvé. */
export function BoutonRapprochement() {
  const { notifier, rafraichir } = useApp();
  const entree = useRef<HTMLInputElement>(null);
  const fenetre = useRef<HTMLDivElement>(null);
  const [r, setR] = useState<Rapprochement | null>(null);
  const [confirmees, setConfirmees] = useState<Set<string>>(new Set());
  const fermer = () => { setR(null); setConfirmees(new Set()); };
  useDialogue(fenetre, !!r, fermer);

  const choisir = async (f: File | undefined) => {
    if (!f) return;
    try {
      setR(await api.rapprochement(await lireTexte(f)));
    } catch (e) {
      notifier({ type: 'danger', titre: 'Relevé non lu', texte: (e as Error).message });
    } finally {
      if (entree.current) entree.current.value = '';
    }
  };
  const confirmer = async (s: Rapprochement['suggestions'][number], c: Rapprochement['suggestions'][number]['candidats'][number]) => {
    try {
      await api.paiement(s.vehiculeId, (s.centimes / 100).toFixed(2), c.date, `Relevé bancaire : « ${c.libelle || 'ligne sans libellé'} », débit du ${dateFr(c.date)}`);
      setConfirmees((x) => new Set(x).add(s.assertionId));
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Paiement non enregistré', texte: (e as Error).message });
    }
  };

  return (
    <>
      <button className="bouton petit" onClick={() => entree.current?.click()} title="Fichier CSV exporté depuis votre banque en ligne"><Landmark size={13} /> Rapprocher un relevé</button>
      <input ref={entree} type="file" accept=".csv,.txt,text/csv,text/plain" hidden onChange={(e) => choisir(e.target.files?.[0])} />
      {r && (
        <div className="voile modale-centre" onClick={fermer}>
          <div ref={fenetre} className="modale modale-large" role="dialog" aria-modal="true" aria-labelledby="titre-rapprochement" onClick={(e) => e.stopPropagation()}>
            <div className="ligne-espacee">
              <h2 id="titre-rapprochement" className="ligne" style={{ margin: 0 }}><FileSpreadsheet size={18} /> Rapprochement du relevé</h2>
              <button className="bouton discret petit" onClick={fermer} aria-label="Fermer"><X size={16} /></button>
            </div>
            <p className="second petit">
              {r.releve.nbLignes} opération{r.releve.nbLignes > 1 ? 's' : ''} lue{r.releve.nbLignes > 1 ? 's' : ''}{r.releve.du ? `, du ${dateFr(r.releve.du)} au ${dateFr(r.releve.au)}` : ''}.
              Le relevé n'est pas conservé : seule la ligne que vous confirmez est notée, avec un libellé masqué.
            </p>
            {!r.suggestions.length && <p className="vide">Aucun débit du même montant qu'une facture non payée, entre 15 jours avant et 90 jours après sa date.</p>}
            <ul className="liste-rapprochement">
              {r.suggestions.map((s) => (
                <li key={s.assertionId}>
                  <div className="ligne-espacee" style={{ alignItems: 'baseline', flexWrap: 'wrap', gap: 6 }}>
                    <strong>{s.libelle} · {euros(s.centimes)}</strong>
                    <span className="muet petit">Facture du {dateFr(s.date)} · {s.vehicule}</span>
                  </div>
                  {confirmees.has(s.assertionId) ? (
                    <div className="badge ok" style={{ marginTop: 6 }}><Check size={12} /> Paiement confirmé (annulable depuis le journal)</div>
                  ) : (
                    <ul className="candidats">
                      {s.candidats.map((c) => (
                        <li key={`${c.date}-${c.libelle}`}>
                          <span><span className="chiffre">{dateFr(c.date)}</span> · {c.libelle || <span className="muet">sans libellé</span>} <span className="muet petit">({c.ecartJours >= 0 ? `${c.ecartJours} j après` : `${-c.ecartJours} j avant`} la facture)</span></span>
                          <button className="bouton petit" onClick={() => confirmer(s, c)}><Check size={13} /> C'est ce paiement</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <p className="muet petit" style={{ marginBottom: 0 }}>Un montant identique ne suffit pas à prouver un paiement : vérifiez le libellé avant de confirmer. Rien n'est confirmé sans votre clic.</p>
          </div>
        </div>
      )}
    </>
  );
}
