import { useCallback, useEffect, useRef, useState } from 'react';
import { jourLocal } from '../jour';
import { BadgeCheck, CircleHelp, Droplets, Fuel, Landmark, Package, ParkingMeter, Plus, Receipt, ShieldCheck, Wallet, Wrench, Stamp } from 'lucide-react';
import { api, euros, type Depenses } from '../api';
import { useApp } from '../contexte';
import { BarresEmpilees, couleurCategorie, ORDRE_CATEGORIES, Repartition } from '../composants/graphiques';
import { CarteBudget } from '../composants/CarteBudget';
import { CartePossession } from '../composants/CartePossession';
import { CarteBilan } from '../composants/CarteBilan';
import { useDialogue, Vide } from '../composants/communs';
import { BoutonRapprochement } from '../composants/Rapprochement';
import { dateLongue } from '../composants/dates';

const ORDRE = ORDRE_CATEGORIES;
const couleur = couleurCategorie;

function BadgePaiement({ p }: { p: string }) {
  if (p === 'confirme') return <span className="badge ok"><BadgeCheck size={12} />Payé (prouvé)</span>;
  if (p === 'acquittee_declaree') return <span className="badge attention" title="La mention « acquittée » est une déclaration du garage, pas une preuve de paiement."><CircleHelp size={12} />« Acquittée », non prouvé</span>;
  if (p === 'inconnu') return <span className="badge"><CircleHelp size={12} />Règlement inconnu</span>;
  return <span className="muet petit">Déclaré</span>;
}

function FormulairePaiement({ vehiculeId, montantInitial, fermer }: { vehiculeId: string; montantInitial: string; fermer: () => void }) {
  const { notifier, rafraichir } = useApp();
  const [montant, setMontant] = useState(montantInitial);
  const [date, setDate] = useState(jourLocal());
  const [justificatif, setJustificatif] = useState('');
  // Vraie fenêtre : Échap la ferme, le focus y reste, les lecteurs d'écran l'annoncent.
  // Fonction stable : le dialogue ne se réinstalle pas (et ne déplace pas le focus) à chaque rendu de la page.
  const boite = useRef<HTMLDivElement>(null);
  const fermerRef = useRef(fermer);
  fermerRef.current = fermer;
  useDialogue(boite, true, useCallback(() => fermerRef.current(), []));
  return (
    <div className="voile modale-centre" onClick={fermer}>
      <div ref={boite} className="modale" role="dialog" aria-modal="true" aria-labelledby="titre-paiement" onClick={(e) => e.stopPropagation()}>
        <h2 id="titre-paiement">Confirmer un paiement</h2>
        <p className="second">Un paiement devient une « dépense certaine » seulement avec un justificatif : relevé bancaire, reçu de carte, virement.</p>
        <div className="colonne">
          <label>Montant (€)<input className="champ" style={{ width: '100%' }} value={montant} onChange={(e) => setMontant(e.target.value)} /></label>
          <label>Date du paiement<input className="champ" type="date" lang="fr" style={{ width: '100%' }} value={date} onChange={(e) => setDate(e.target.value)} />{date && <span className="date-lisible">{dateLongue(date)}</span>}</label>
          <label>Justificatif<input className="champ" style={{ width: '100%' }} placeholder="Ex. relevé bancaire d'avril, ligne CB GARAGE…" value={justificatif} onChange={(e) => setJustificatif(e.target.value)} /></label>
        </div>
        <div className="ligne" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="bouton discret" onClick={fermer}>Annuler</button>
          <button className="bouton primaire" disabled={!justificatif.trim()} onClick={async () => {
            try {
              await api.paiement(vehiculeId, montant, date, justificatif);
              notifier({ type: 'ok', titre: 'Paiement confirmé' });
              rafraichir();
              fermer();
            } catch (e) {
              notifier({ type: 'danger', titre: 'Paiement non enregistré', texte: (e as Error).message });
            }
          }}>Confirmer le paiement</button>
        </div>
      </div>
    </div>
  );
}

const ONGLETS = [
  { cle: 'depenses', libelle: 'Dépenses' },
  { cle: 'budget', libelle: 'Budget' },
  { cle: 'possession', libelle: 'Possession' },
  { cle: 'bilan', libelle: 'Bilan' },
] as const;
type Onglet = (typeof ONGLETS)[number]['cle'];

const moisFr = (iso: string) => {
  const t = new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const ICONES_CATEGORIE: Record<string, typeof Receipt> = { energie: Fuel, entretien: Wrench, assurance: ShieldCheck, taxes: Landmark, peage_stationnement: ParkingMeter, accessoires: Package, lavage: Droplets, amende: Stamp };
/** Le montant est déjà à droite : on le retire de la fin du libellé (« Plein 42 L · 72,42 € »). */
const sansMontant = (t: string) => t.replace(/\s*·\s*[\d\s\u00a0\u202f.,]+\s?€\s*$/u, '');
const jourFr = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export function PageCouts({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [d, setD] = useState<Depenses | null>(null);
  const [paiement, setPaiement] = useState<string | null>(null);
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [onglet, setOnglet] = useState<Onglet>(() => {
    try { return (sessionStorage.getItem('onglet-couts') as Onglet | null) ?? 'depenses'; } catch { return 'depenses'; }
  });
  useEffect(() => { try { sessionStorage.setItem('onglet-couts', onglet); } catch { /* stockage indisponible */ } }, [onglet]);
  useEffect(() => {
    api.depenses(vehiculeId).then(setD).catch(() => setD(null));
    api.historique(vehiculeId).then((h) => setDocs(Object.fromEntries(h.filter((e) => e.documentId).map((e) => [e.lotId, e.documentId!])))).catch(() => {});
  }, [vehiculeId, version]);
  if (!d) return <div className="vide chargement" role="status">Chargement…</div>;
  if (!d.lignes.length) return <Vide icone={<Wallet size={28} />} titre="Aucune dépense pour l’instant" texte="Photographiez une facture ou un ticket de carburant, ou notez « assurance 540 € » avec le bouton +." />;

  const annees = [...new Set(d.parAnCategorie.map((x) => x.annee))];
  const categories = ORDRE.filter((c) => d.parCategorie.some((x) => x.categorie === c));
  const factures = d.lignes.filter((l) => l.statut === 'facture');
  const confirmees = factures.filter((l) => l.paiement === 'confirme').reduce((s, l) => s + l.centimes, 0);
  const totalFactures = factures.reduce((s, l) => s + l.centimes, 0);
  const parMois = new Map<string, typeof d.lignes>();
  for (const l of d.lignes) { const m = l.date ? l.date.slice(0, 7) : ''; parMois.set(m, [...(parMois.get(m) ?? []), l]); }

  return (
    <div className="pile">
      <div className="segments" role="tablist" aria-label="Vues des coûts">
        {ONGLETS.map((o) => (
          <button key={o.cle} role="tab" id={`onglet-${o.cle}`} aria-selected={onglet === o.cle} tabIndex={onglet === o.cle ? 0 : -1} aria-controls="panneau-couts" onClick={() => setOnglet(o.cle)}>{o.libelle}</button>
        ))}
      </div>

      <div id="panneau-couts" role="tabpanel" aria-labelledby={`onglet-${onglet}`} className="pile">
        {onglet === 'depenses' && (
          <>
            <div className="carte">
              <div className="etiquette petit muet">Total connu</div>
              <div className="chiffre-vedette">{euros(d.totalCentimes, 0)}</div>
              <div className="petit second" style={{ marginTop: 4 }}>
                {[d.coutParKm !== null && `${d.coutParKm.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € par km sur 12 mois`,
                  totalFactures > 0 && `${euros(confirmees, 0)} payés avec preuve sur ${euros(totalFactures, 0)} facturés`].filter(Boolean).join(' · ')}
              </div>
              <div style={{ marginTop: 14 }}>
                <Repartition elements={d.parCategorie.map((c) => ({ libelle: d.libelles[c.categorie] ?? c.categorie, valeur: c.centimes, couleur: couleur(c.categorie) }))} format={(v) => euros(v, 0)} />
              </div>
            </div>

            <div className="carte">
              <div className="carte-titre">
                <h2><Receipt size={16} /> Toutes les dépenses</h2>
              </div>
              <div className="ligne" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                <BoutonRapprochement />
                <button className="bouton petit" onClick={() => setPaiement('')}><Plus size={13} /> Prouver un paiement</button>
              </div>
              {[...parMois].map(([mois, lignes]) => (
                <section key={mois || 'sans-date'}>
                  <h3 className="titre-mois">{mois ? moisFr(mois) : 'Sans date'}</h3>
                  <ul className="liste-lignes">
                    {lignes.map((l) => {
                      const doc = docs[l.lotId];
                      const corps = (
                        <>
                          <span className="ligne-liste-icone" style={{ background: `color-mix(in srgb, ${couleur(l.categorie)} 16%, transparent)`, color: couleur(l.categorie) }} aria-hidden="true">{(() => { const I = ICONES_CATEGORIE[l.categorie] ?? Receipt; return <I size={17} />; })()}</span>
                          <span className="ligne-liste-corps">
                            <span className="ligne-liste-titre" style={{ display: 'block' }}>{sansMontant(l.libelle)}</span>
                            <span className="ligne-liste-sous" style={{ display: 'block' }}>{d.libelles[l.categorie] ?? l.categorie}{l.date ? ` · ${jourFr(l.date)}` : ''}</span>
                          </span>
                          <span className="ligne-liste-valeur">{euros(l.centimes)}</span>
                        </>
                      );
                      return (
                        <li key={l.assertionId}>
                          {doc
                            ? <button className="ligne-liste" onClick={() => ouvrirDocument(doc, l.assertionId)} >{corps}<span className="visuellement-cache"> : voir le document</span></button>
                            : <div className="ligne-liste">{corps}</div>}
                          {l.paiement !== 'sans_objet' && (
                            <div className="ligne" style={{ gap: 8, flexWrap: 'wrap', margin: '-4px 0 10px 48px' }}>
                              <BadgePaiement p={l.paiement} />
                              {l.statut === 'facture' && l.paiement !== 'confirme' && <button className="bouton discret petit" onClick={() => setPaiement((l.centimes / 100).toFixed(2).replace('.', ','))}>Prouver le paiement</button>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}

        {onglet === 'budget' && <CarteBudget vehiculeId={vehiculeId} />}
        {onglet === 'possession' && <CartePossession vehiculeId={vehiculeId} />}
        {onglet === 'bilan' && (
          <>
            {annees.length > 0 && (
              <div className="carte">
                <div className="carte-titre"><h2>Dépenses par année</h2></div>
                <BarresEmpilees periodes={annees} series={categories.map((c) => ({ cle: c, libelle: d.libelles[c] ?? c, couleur: couleur(c) }))}
                  valeurs={(p, s) => d.parAnCategorie.find((x) => x.annee === p && x.categorie === s)?.centimes ?? 0} format={(v) => euros(v, 0)} />
                <div className="legende">{categories.map((c) => <span key={c}><i style={{ background: couleur(c) }} />{d.libelles[c]}</span>)}</div>
              </div>
            )}
            <CarteBilan vehiculeId={vehiculeId} />
          </>
        )}
      </div>
      {paiement !== null && <FormulairePaiement vehiculeId={vehiculeId} montantInitial={paiement} fermer={() => setPaiement(null)} />}
    </div>
  );
}
