import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ExternalLink, FileText, ParkingMeter } from 'lucide-react';
import { api, dateFr, euros, type AvisStationnement } from '../api';
import { useApp } from '../contexte';
import { Delai } from './communs';
import { Feuille } from './Feuilles';

const eur = (c: number) => euros(c, c % 100 ? 2 : 0);

/** « Payé » : on demande combien, l'avis pouvant porter un tarif minoré et un tarif normal. */
function FeuillePaiement({ s, fermer, valider }: { s: AvisStationnement; fermer: () => void; valider: (centimes: number | null) => Promise<void> }) {
  const [choix, setChoix] = useState('');
  const [libre, setLibre] = useState('');
  const options = [
    s.minoreCentimes !== null ? { cle: 'minore', libelle: 'Tarif minoré', centimes: s.minoreCentimes } : null,
    s.montantCentimes !== null ? { cle: 'normal', libelle: 'Forfait', centimes: s.montantCentimes } : null,
  ].filter((x): x is { cle: string; libelle: string; centimes: number } => x !== null);
  const centimesLibres = (() => { const n = Number(libre.replace(/\s|€/g, '').replace(',', '.')); return libre.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null; })();
  const centimes = choix === 'autre' ? centimesLibres : choix === 'inconnu' || !choix ? null : options.find((o) => o.cle === choix)?.centimes ?? null;
  const pret = choix === 'inconnu' || centimes !== null;
  return (
    <Feuille titre="Combien avez-vous payé ?" fermer={fermer}>
      <p className="muet petit" style={{ marginTop: 0 }}>Seul le montant que vous choisissez sera compté dans vos coûts, en « Péages et stationnement ».</p>
      <div className="choix-montants" role="radiogroup" aria-label="Montant payé">
        {options.map((o) => (
          <button key={o.cle} role="radio" aria-checked={choix === o.cle} className={`bouton choix-montant${choix === o.cle ? ' actif' : ''}`} onClick={() => setChoix(o.cle)}>
            <span>{o.libelle}</span><strong>{eur(o.centimes)}</strong>
          </button>
        ))}
        <button role="radio" aria-checked={choix === 'autre'} className={`bouton choix-montant${choix === 'autre' ? ' actif' : ''}`} onClick={() => setChoix('autre')}><span>Autre montant</span></button>
        <button role="radio" aria-checked={choix === 'inconnu'} className={`bouton choix-montant${choix === 'inconnu' ? ' actif' : ''}`} onClick={() => setChoix('inconnu')}><span>Je ne sais plus</span></button>
      </div>
      {choix === 'autre' && (
        <label className="champ-paiement">Montant payé (€)
          <input className="champ" inputMode="decimal" autoFocus value={libre} onChange={(e) => setLibre(e.target.value)} placeholder="ex. 35" />
        </label>
      )}
      <button className="bouton primaire bouton-plein" disabled={!pret} onClick={() => void valider(centimes).then(fermer)}>
        <CheckCircle2 size={16} /> {centimes !== null ? `Payé : ${eur(centimes)}` : 'Marquer payé'}
      </button>
    </Feuille>
  );
}

const SUITES = { paye: 'Payé', rapo: 'Recours envoyé' } as const;

/**
 * Avis de paiement de stationnement (forfait post-stationnement) : une redevance de la commune, pas une amende.
 * Montant, date limite (celle de l'avis fait foi), recours, et la suite indiquée par l'utilisateur.
 */
export function CarteStationnement({ vehiculeId }: { vehiculeId: string }) {
  const { version, rafraichir, notifier, ouvrirDocument } = useApp();
  const [liste, setListe] = useState<AvisStationnement[]>([]);
  const [paiement, setPaiement] = useState<AvisStationnement | null>(null);
  useEffect(() => { api.stationnement(vehiculeId).then(setListe).catch(() => setListe([])); }, [vehiculeId, version]);
  if (!liste.length) return null;
  const indiquer = async (s: AvisStationnement, type: keyof typeof SUITES, centimes: number | null = null) => {
    try {
      const r = await api.suiteStationnement(vehiculeId, s.id, type, centimes);
      notifier({ type: 'ok', titre: centimes !== null ? `Stationnement payé : ${eur(centimes)}` : `Avis marqué « ${SUITES[type]} »`, texte: type === 'rapo' ? 'Le recours ne suspend pas le délai de paiement : gardez la date limite en tête.' : 'Le rappel est retiré du cockpit et de l’agenda.', action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId); rafraichir(); } } });
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Non enregistré', texte: (e as Error).message });
    }
  };
  return (
    <div className="carte">
      <div className="carte-titre"><h2><ParkingMeter size={16} /> Stationnement</h2></div>
      <ul className="liste">
        {liste.map((s) => {
          const limite = s.dateLimiteAvis ?? s.reperes?.paiement ?? null;
          return (
            <li key={s.id} className="contravention">
              <div className="ligne-espacee" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <strong>Forfait post-stationnement</strong>
                  <div className="muet petit">{[s.dateConstat ? `le ${dateFr(s.dateConstat)}` : null, s.lieu, s.numero ? `avis ${s.numero}` : null].filter(Boolean).join(' · ')}</div>
                </div>
                {s.suite && <span className="badge ok"><CheckCircle2 size={12} /> {SUITES[s.suite.type]}{s.suite.centimesPayes !== null ? ` · ${eur(s.suite.centimesPayes)}` : ''}</span>}
              </div>
              {s.suite?.type !== 'paye' && (s.montantCentimes !== null || limite) && (
                <div className="montant-actuel">
                  <span>
                    <span className="petit muet" style={{ display: 'block' }}>À payer</span>
                    {s.montantCentimes !== null && <strong>{eur(s.montantCentimes)}</strong>}{' '}
                    {limite && <span className="muet">{s.dateLimiteAvis ? `avant le ${dateFr(limite)}` : `sous 3 mois après réception (au plus tôt vers le ${dateFr(limite)})`}</span>}
                  </span>
                  {s.prochaineLimite && <Delai jours={s.prochaineLimite.joursRestants} />}
                </div>
              )}
              {s.minoreCentimes !== null && !s.suite && <div className="petit">Tarif minoré de {eur(s.minoreCentimes)} si vous payez vite : le délai est indiqué sur l’avis.</div>}
              {s.suite?.type === 'rapo' && <div className="petit" style={{ color: 'var(--attention)' }}>Le recours ne suspend pas le délai de paiement.</div>}
              {!s.suite && (
                <details className="repli details-avis">
                  <summary><span className="petit">Délais et recours</span><ChevronDown size={16} aria-hidden="true" /></summary>
                  <ul className="petit" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    <li>Ce n’est pas une amende : c’est la redevance due à la commune pour un stationnement payant non réglé.</li>
                    <li>Paiement sous 3 mois après réception de l’avis ; la date limite exacte est imprimée dessus.</li>
                    <li>Sans paiement, le forfait est majoré de 20 % (50 € au moins).</li>
                    <li>Pour contester : recours administratif préalable (RAPO) auprès de la commune ou de l’organisme indiqué sur l’avis, sous 1 mois après réception{s.reperes ? ` (au plus tôt vers le ${dateFr(s.reperes.rapo)})` : ''}. Il ne suspend pas le délai de paiement. En cas de refus, Tribunal du stationnement payant sous 1 mois.</li>
                  </ul>
                  <div className="muet petit" style={{ marginTop: 6 }}>Source : service-public.gouv.fr (fiche F34440). L’application ne paie rien et n’envoie rien.</div>
                </details>
              )}
              {!s.suite && (
                <>
                  <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <a className="bouton primaire" href="https://www.service-public.gouv.fr/particuliers/vosdroits/R49631" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Payer en ligne</a>
                    <a className="bouton" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F34440" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Contester (RAPO)</a>
                  </div>
                  <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <span className="muet petit">C’est fait ?</span>
                    <button className="bouton petit" onClick={() => setPaiement(s)}>Payé</button>
                    <button className="bouton petit" onClick={() => void indiquer(s, 'rapo')}>Recours envoyé</button>
                  </div>
                </>
              )}
              {s.suite?.type === 'rapo' && <button className="bouton petit" onClick={() => setPaiement(s)}>Finalement payé</button>}
              {s.documentId && <button className="bouton discret petit" onClick={() => ouvrirDocument(s.documentId!)}><FileText size={13} /> Voir l’avis</button>}
            </li>
          );
        })}
      </ul>
      {paiement && <FeuillePaiement s={paiement} fermer={() => setPaiement(null)} valider={(centimes) => indiquer(paiement, 'paye', centimes)} />}
    </div>
  );
}
