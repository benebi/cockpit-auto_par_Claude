import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ExternalLink, FileText, Stamp } from 'lucide-react';
import { api, dateFr, euros, type Contravention } from '../api';
import { useApp } from '../contexte';
import { Delai } from './communs';
import { Feuille } from './Feuilles';

const eur = (c: number) => euros(c, c % 100 ? 2 : 0);

/** Montants imprimés sur l'avis, chacun avec sa date limite : l'avis en porte plusieurs, on n'en choisit aucun à la place de l'utilisateur. */
function montantsAvis(c: Contravention) {
  const l = c.limites;
  return [
    c.minoreeCentimes !== null ? { cle: 'minoree', libelle: 'Minorée', centimes: c.minoreeCentimes, quand: l?.minoree ? `jusqu’au ${dateFr(l.minoree)}${l.minoreeTelepaiement ? ` (${dateFr(l.minoreeTelepaiement)} en ligne)` : ''}` : null } : null,
    c.forfaitaireCentimes !== null ? { cle: 'forfaitaire', libelle: 'Forfaitaire', centimes: c.forfaitaireCentimes, quand: l ? `jusqu’au ${dateFr(l.forfaitaire)} (${dateFr(l.forfaitaireTelepaiement)} en ligne)` : null } : null,
    c.majoreeCentimes !== null ? { cle: 'majoree', libelle: 'Majorée', centimes: c.majoreeCentimes, quand: l ? `après le ${dateFr(l.forfaitaireTelepaiement)}` : null } : null,
  ].filter((x): x is { cle: string; libelle: string; centimes: number; quand: string | null } => x !== null);
}

/** « Payée » : on demande combien, car l'avis ne dit pas quel montant a été réglé. */
function FeuillePaiement({ c, fermer, valider }: { c: Contravention; fermer: () => void; valider: (centimes: number | null) => Promise<void> }) {
  const [choix, setChoix] = useState<string>('');
  const [libre, setLibre] = useState('');
  const options = montantsAvis(c);
  const centimesLibres = (() => { const n = Number(libre.replace(/\s|€/g, '').replace(',', '.')); return libre.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null; })();
  const centimes = choix === 'autre' ? centimesLibres : choix === 'inconnu' || !choix ? null : options.find((o) => o.cle === choix)?.centimes ?? null;
  const pret = choix === 'inconnu' || centimes !== null;
  return (
    <Feuille titre="Combien avez-vous payé ?" fermer={fermer}>
      <p className="muet petit" style={{ marginTop: 0 }}>L’avis indique plusieurs montants selon la date du paiement. Seul le montant que vous choisissez sera compté dans vos coûts.</p>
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
          <input className="champ" inputMode="decimal" autoFocus value={libre} onChange={(e) => setLibre(e.target.value)} placeholder="ex. 90" />
        </label>
      )}
      {choix === 'inconnu' && <p className="muet petit">L’amende sera marquée payée, sans montant : rien ne sera ajouté à vos coûts.</p>}
      <button className="bouton primaire bouton-plein" disabled={!pret} onClick={() => void valider(centimes).then(fermer)}>
        <CheckCircle2 size={16} /> {centimes !== null ? `Payée : ${eur(centimes)}` : 'Marquer payée'}
      </button>
    </Feuille>
  );
}

const SUITES = { payee: 'Payée', contestee: 'Contestée', conducteur_designe: 'Conducteur désigné' } as const;

/** Avis de contravention : montant du moment, dates limites, liens officiels, et la suite indiquée par l'utilisateur. */
export function CarteContraventions({ vehiculeId }: { vehiculeId: string }) {
  const { version, rafraichir, notifier, ouvrirDocument } = useApp();
  const [liste, setListe] = useState<Contravention[]>([]);
  const [regle, setRegle] = useState<string | null>(null);
  const [paiement, setPaiement] = useState<Contravention | null>(null);
  useEffect(() => { api.contraventions(vehiculeId).then(setListe).catch(() => setListe([])); }, [vehiculeId, version]);
  if (!liste.length) return null;
  const indiquer = async (c: Contravention, type: keyof typeof SUITES, centimes: number | null = null) => {
    try {
      const r = await api.suiteContravention(vehiculeId, c.id, type, centimes);
      notifier({ type: 'ok', titre: centimes !== null ? `Amende payée : ${eur(centimes)}` : `Avis marqué « ${SUITES[type]} »`, texte: 'Le rappel est retiré du cockpit et de l’agenda.', action: { libelle: 'Annuler', faire: async () => { await api.annulerLot(r.lotId); rafraichir(); } } });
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
          const montants = montantsAvis(c);
          // Les étapes « en ligne » (paiement en ligne, délai prolongé) mettent en avant le même montant.
          const etape = c.etape as string;
          const enCours = etape === 'minoree' || etape === 'minoree_en_ligne' ? 'minoree' : etape === 'forfaitaire' || etape === 'forfaitaire_en_ligne' ? 'forfaitaire' : etape === 'majoree_possible' ? 'majoree' : null;
          return (
            <li key={c.id} className="contravention">
              <div className="ligne-espacee" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <strong>{c.infraction ? c.infraction.charAt(0).toUpperCase() + c.infraction.slice(1) : 'Avis de contravention'}</strong>
                  <div className="muet petit">
                    {[c.dateInfraction ? `le ${dateFr(c.dateInfraction)}` : null, c.points ? `${c.points} point${c.points > 1 ? 's' : ''} en jeu` : null, c.numero ? `avis ${c.numero}` : null].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {c.suite && <span className="badge ok"><CheckCircle2 size={12} /> {SUITES[c.suite.type]}{c.suite.centimesPayes !== null ? ` · ${eur(c.suite.centimesPayes)}` : ''}</span>}
              </div>
              {!c.suite && (() => {
                const maintenant = montants.find((m) => m.cle === enCours) ?? montants[0];
                return maintenant ? (
                  <div className="montant-actuel">
                    <span><span className="petit muet" style={{ display: 'block' }}>À payer en ce moment</span><strong>{eur(maintenant.centimes)}</strong> {maintenant.quand ? <span className="muet">{maintenant.quand}</span> : null}</span>
                    {c.prochaineLimite && <Delai jours={c.prochaineLimite.joursRestants} />}
                  </div>
                ) : null;
              })()}
              {c.suite?.type === 'payee' && c.suite.centimesPayes === null && <div className="muet petit">Montant payé non indiqué : non compté dans les coûts.</div>}
              {!c.suite && (
                <details className="repli details-avis">
                  <summary><span className="petit">Montants, délais, contester</span><ChevronDown size={16} aria-hidden="true" /></summary>
                  <ul className="montants-avis" aria-label="Montants indiqués sur l’avis">
                    {montants.map((m) => (
                      <li key={m.cle} className={m.cle === enCours ? 'en-cours' : undefined}>
                        <span>{m.libelle}{m.quand ? <span className="muet"> · {m.quand}</span> : null}</span>
                        <strong>{eur(m.centimes)}</strong>
                      </li>
                    ))}
                  </ul>
                  {c.limites && <div className="muet petit" style={{ marginTop: 6 }}>Contestation ou désignation avant le {dateFr(c.limites.contestation)}.</div>}
                  <div className="muet petit" style={{ marginTop: 6 }}>Délais officiels comptés depuis la date d’envoi de l’avis (service-public.gouv.fr). L’application ne paie rien et n’envoie rien.</div>
                  <a className="bouton petit" style={{ marginTop: 8 }} href="https://www.antai.gouv.fr" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Contester ou désigner sur antai.gouv.fr</a>
                </details>
              )}
              {!c.suite && !c.limites && <div className="petit" style={{ color: 'var(--attention)' }}>Date d’envoi non lue : vérifiez-la sur l’avis, les délais en dépendent.</div>}
              {!c.suite && (
                <>
                  <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <a className="bouton primaire" href="https://www.amendes.gouv.fr" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Payer sur amendes.gouv.fr</a>
                    <button className="bouton" aria-expanded={regle === c.id} onClick={() => setRegle((x) => (x === c.id ? null : c.id))}><CheckCircle2 size={14} /> Déjà réglée</button>
                  </div>
                  {regle === c.id && (
                    <div className="ligne" role="group" aria-label="Comment l’avis a été réglé" style={{ flexWrap: 'wrap', gap: 6 }}>
                      {(Object.keys(SUITES) as (keyof typeof SUITES)[]).map((t) => (
                        <button key={t} className="bouton petit" onClick={() => (t === 'payee' ? setPaiement(c) : void indiquer(c, t))}>{SUITES[t]}</button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {c.documentId && <button className="bouton discret petit" onClick={() => ouvrirDocument(c.documentId!)}><FileText size={13} /> Voir l’avis</button>}
            </li>
          );
        })}
      </ul>
      {paiement && <FeuillePaiement c={paiement} fermer={() => setPaiement(null)} valider={(centimes) => indiquer(paiement, 'payee', centimes)} />}
    </div>
  );
}
