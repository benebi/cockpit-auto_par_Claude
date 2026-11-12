import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, Stamp } from 'lucide-react';
import { api, dateFr, euros, type Contravention } from '../api';
import { useApp } from '../contexte';
import { Delai } from './communs';

const SUITES = { payee: 'Payée', contestee: 'Contestée', conducteur_designe: 'Conducteur désigné' } as const;

/** Avis de contravention : montant du moment, dates limites, liens officiels, et la suite indiquée par l'utilisateur. */
export function CarteContraventions({ vehiculeId }: { vehiculeId: string }) {
  const { version, rafraichir, notifier, ouvrirDocument } = useApp();
  const [liste, setListe] = useState<Contravention[]>([]);
  useEffect(() => { api.contraventions(vehiculeId).then(setListe).catch(() => setListe([])); }, [vehiculeId, version]);
  if (!liste.length) return null;
  const indiquer = async (c: Contravention, type: keyof typeof SUITES) => {
    try {
      const r = await api.suiteContravention(vehiculeId, c.id, type);
      notifier({ type: 'ok', titre: `Avis marqué « ${SUITES[type]} »`, texte: 'Le rappel est retiré du cockpit et de l’agenda.', action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId); rafraichir(); } } });
      rafraichir();
    } catch (e) {
      notifier({ type: 'danger', titre: 'Non enregistré', texte: (e as Error).message });
    }
  };
  return (
    <div className="carte">
      <div className="carte-titre"><h2><Stamp size={16} /> Contraventions</h2></div>
      <ul className="liste">
        {liste.map((c) => {
          const montant = c.etape === 'minoree' ? c.minoreeCentimes : c.etape === 'forfaitaire' ? c.forfaitaireCentimes : c.etape === 'majoree_possible' ? c.majoreeCentimes : null;
          return (
            <li key={c.id} className="contravention">
              <div className="ligne-espacee" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <strong>{c.infraction ?? 'Avis de contravention'}</strong>
                  <div className="muet petit">
                    {[c.dateInfraction ? `le ${dateFr(c.dateInfraction)}` : null, c.points ? `${c.points} point${c.points > 1 ? 's' : ''} en jeu` : null, c.numero ? `avis ${c.numero}` : null].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {c.suite ? <span className="badge ok"><CheckCircle2 size={12} /> {SUITES[c.suite.type]}</span> : montant !== null ? <span className="montant-avis">{euros(montant, montant % 100 ? 2 : 0)}</span> : null}
              </div>
              {!c.suite && c.prochaineLimite && (
                <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span className="petit">{c.prochaineLimite.libelle} : {dateFr(c.prochaineLimite.date)}</span>
                  <Delai jours={c.prochaineLimite.joursRestants} />
                </div>
              )}
              {!c.suite && c.limites && c.etape === 'minoree' && c.limites.minoreeTelepaiement && (
                <div className="muet petit">Payé en ligne, le tarif minoré vaut jusqu’au {dateFr(c.limites.minoreeTelepaiement)}. Contestation ou désignation avant le {dateFr(c.limites.contestation)}.</div>
              )}
              {!c.suite && !c.limites && <div className="petit" style={{ color: 'var(--attention)' }}>Date d’envoi non lue : vérifiez-la sur l’avis, les délais en dépendent.</div>}
              {!c.suite && (
                <>
                  <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <a className="bouton primaire" href="https://www.amendes.gouv.fr" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Payer sur amendes.gouv.fr</a>
                    <a className="bouton" href="https://usagers.antai.gouv.fr" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Contester ou désigner</a>
                  </div>
                  <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <span className="muet petit">C’est fait ?</span>
                    {(Object.keys(SUITES) as (keyof typeof SUITES)[]).map((t) => (
                      <button key={t} className="bouton petit" onClick={() => void indiquer(c, t)}>{SUITES[t]}</button>
                    ))}
                  </div>
                </>
              )}
              {c.documentId && <button className="bouton discret petit" onClick={() => ouvrirDocument(c.documentId!)}><FileText size={13} /> Voir l’avis</button>}
            </li>
          );
        })}
      </ul>
      <div className="muet petit" style={{ marginTop: 8 }}>Délais officiels comptés depuis la date d’envoi de l’avis (service-public.gouv.fr). L’application ne paie rien et n’envoie rien.</div>
    </div>
  );
}
