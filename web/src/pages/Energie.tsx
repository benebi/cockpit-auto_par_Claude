import { useEffect, useState } from 'react';
import { AlertCircle, Fuel, PlugZap } from 'lucide-react';
import { api, dateFr, euros, kmFr, type AnalyseEnergie, type Depenses } from '../api';
import { useApp } from '../contexte';
import { BarresEmpilees, couleurCategorie, Courbe } from '../composants/graphiques';
import { Vide } from '../composants/communs';

const LIEUX: Record<string, string> = { domicile: 'Domicile', travail: 'Travail', public: 'Borne publique', station: 'Station' };

export function PageEnergie({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [d, setD] = useState<Depenses['energie'] | null>(null);
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [an, setAn] = useState<AnalyseEnergie | null>(null);
  useEffect(() => {
    api.analyseEnergie(vehiculeId).then(setAn).catch(() => setAn(null));
    api.depenses(vehiculeId).then((x) => setD(x.energie)).catch(() => setD(null));
    api.historique(vehiculeId).then((h) => setDocs(Object.fromEntries(h.flatMap((e) => e.assertions.map((a) => [a.id, e.documentId ?? '']))))).catch(() => {});
  }, [vehiculeId, version]);
  if (!d) return <div className="vide">Chargement…</div>;
  if (!d.pleins.length) {
    return (
      <Vide icone={<Fuel size={28} />} titre="Aucun plein ni recharge" texte="Tapez « plein 42 L 76,50 € à 88 500 km » ou « recharge 30 kWh 6,20 € maison », importez un ticket, ou un fichier CSV (date ; km ; litres ; montant ; complet)." />
    );
  }
  const electrique = d.pleins.some((p) => p.unite === 'kWh');
  const uniteConso = d.pleins.find((p) => p.conso !== null)?.unite;
  const analyse = an?.unites.find((u) => u.unite === uniteConso) ?? null;
  const inhabituels = new Map((analyse?.inhabituels ?? []).map((x) => [x.assertionId, x]));
  const mesures = d.pleins.filter((p) => p.conso !== null && p.unite === uniteConso);
  const points = mesures.map((p) => ({ x: Date.parse(p.date), y: p.conso!, etiquette: `${dateFr(p.date)} : ${p.conso!.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${p.unite}/100 km${inhabituels.has(p.assertionId) ? ` · inhabituel (+${inhabituels.get(p.assertionId)!.ecartPourcent} %)` : ''}` }));
  const signales = new Set(mesures.flatMap((p, i) => (inhabituels.has(p.assertionId) ? [i] : [])));
  const fConso = (v: number, u: string) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${u}/100 km`;
  const fPrix = (v: number, u: string) => `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} €/${u}`;
  const prix = d.pleins.filter((p) => p.centimes !== null && p.quantite > 0).map((p) => ({ x: Date.parse(p.date), y: p.centimes! / 100 / p.quantite, etiquette: `${dateFr(p.date)} : ${(p.centimes! / 100 / p.quantite).toLocaleString('fr-FR', { maximumFractionDigits: 3 })} €/${p.unite}` }));
  const repartLieux = Object.entries(d.pleins.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.lieu ?? 'station']: (acc[p.lieu ?? 'station'] ?? 0) + p.quantite }), {}));

  return (
    <div className="pile">
      <div className="grille g4">
        {d.consommation.map((c) => (
          <div key={c.unite} className="carte kpi">
            <div className="etiquette">{c.unite === 'kWh' ? <PlugZap size={14} /> : <Fuel size={14} />} Consommation réelle</div>
            <div className="valeur">{c.parCent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} <span style={{ fontSize: 14 }}>{c.unite}/100 km</span></div>
            <div className="sous">{c.methode === 'plein_a_plein' ? 'Plein-à-plein' : 'Approximation (pas de charge complète)'} sur {kmFr(c.kmMesures)}</div>
          </div>
        ))}
        <div className="carte kpi"><div className="etiquette">Coût de l'énergie</div><div className="valeur">{d.coutParCentKm !== null ? euros(d.coutParCentKm) : '—'}</div><div className="sous">pour 100 km</div></div>
        {d.totaux.map((t) => (
          <div key={t.unite} className="carte kpi"><div className="etiquette">Total {t.unite === 'kWh' ? 'rechargé' : 'consommé'}</div><div className="valeur">{Math.round(t.quantite).toLocaleString('fr-FR')} {t.unite}</div><div className="sous">{euros(t.centimes, 0)}</div></div>
        ))}
        {d.couverture !== null && <div className="carte kpi"><div className="etiquette">Couverture des données</div><div className="valeur">{Math.round(d.couverture * 100)} %</div><div className="sous">des kilomètres ont une consommation mesurée</div></div>}
      </div>

      <div className="grille g2">
        <div className="carte">
          <div className="carte-titre"><h2>Consommation par plein</h2><span className="muet petit">{electrique ? 'charge-à-charge' : 'plein-à-plein'}</span></div>
          {points.length ? <Courbe points={points} format={(v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} formatX={(v) => new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} couleur="var(--serie-2)"
              reference={analyse?.habituelle ? { y: analyse.habituelle, libelle: `habituelle ${analyse.habituelle.toLocaleString('fr-FR')}` } : undefined} signales={signales} />
            : <div className="vide">Il faut deux pleins complets avec kilométrage pour mesurer la consommation.</div>}
          {analyse?.habituelle != null && (
            <div className="petit second" style={{ marginTop: 8 }}>
              Pointillés : votre consommation habituelle (médiane de {analyse.nbMesures} mesures).
              {analyse.inhabituels.length > 0 ? ` Cerclé : mesure au moins 20 % au-dessus (${analyse.inhabituels.length}).` : ' Aucune mesure nettement au-dessus.'}
            </div>
          )}
        </div>
        <div className="carte">
          <div className="carte-titre"><h2>Prix payé par unité</h2></div>
          <Courbe points={prix} format={(v) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`} formatX={(v) => new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} couleur="var(--serie-3)" />
          {electrique && <div className="legende" style={{ marginTop: 8 }}>{repartLieux.map(([l, q]) => <span key={l}>{LIEUX[l] ?? l} : {Math.round(q)} kWh</span>)}</div>}
        </div>
      </div>

      {an && (
        <div className="grille g2">
          <div className="carte">
            <div className="carte-titre"><h2>Énergie sur 12 mois</h2><span className="muet petit">{euros(an.parMois.reduce((s, m) => s + m.centimes, 0), 0)}</span></div>
            <BarresEmpilees periodes={an.parMois.map((m) => m.mois)} series={[{ cle: 'energie', libelle: 'Énergie', couleur: couleurCategorie('energie') }]}
              valeurs={(m) => an.parMois.find((x) => x.mois === m)?.centimes ?? 0} format={(v) => euros(v, 0)} hauteur={200}
              libellePeriode={(m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')} />
          </div>
          <div className="carte">
            <div className="carte-titre"><h2>Ce que disent vos pleins</h2></div>
            {an.unites.map((u) => (
              <div key={u.unite} className="pile" style={{ gap: 10 }}>
                {u.alerte && (
                  <div className="encart-attention" role="note">
                    <AlertCircle size={16} />
                    <div><strong>Deux dernières mesures au-dessus de l'habitude</strong> (au moins +{u.alerte.ecartPourcent} %). {an.explication}</div>
                  </div>
                )}
                {u.prix && (
                  <dl className="faits-energie">
                    <div><dt>Prix moyen payé</dt><dd>{fPrix(u.prix.moyen, u.unite)}</dd></div>
                    <div><dt>Dernier prix</dt><dd>{fPrix(u.prix.dernier.valeur, u.unite)}<span className="muet"> · {u.prix.dernier.valeur > u.prix.moyen ? 'au-dessus' : u.prix.dernier.valeur < u.prix.moyen ? 'en dessous' : 'égal'} de la moyenne</span></dd></div>
                    <div><dt>Le moins cher</dt><dd>{fPrix(u.prix.min.valeur, u.unite)}<span className="muet"> · {dateFr(u.prix.min.date)}</span></dd></div>
                    <div><dt>Le plus cher</dt><dd>{fPrix(u.prix.max.valeur, u.unite)}<span className="muet"> · {dateFr(u.prix.max.date)}</span></dd></div>
                    {u.habituelle !== null && <div><dt>Consommation habituelle</dt><dd>{fConso(u.habituelle, u.unite)}<span className="muet"> · médiane de {u.nbMesures} mesures</span></dd></div>}
                  </dl>
                )}
                {u.inhabituels.length > 0 && (
                  <div className="petit">
                    <strong>Mesures inhabituelles</strong>
                    <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                      {u.inhabituels.map((x) => <li key={x.assertionId}>{dateFr(x.date)} : {fConso(x.conso, u.unite)} (+{x.ecartPourcent} %)</li>)}
                    </ul>
                    <div className="muet" style={{ marginTop: 4 }}>{an.explication}</div>
                  </div>
                )}
                {u.habituelle === null && <div className="petit muet">Encore {Math.max(0, 4 - u.nbMesures)} mesure{4 - u.nbMesures > 1 ? 's' : ''} plein-à-plein pour établir votre consommation habituelle.</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="carte">
        <div className="carte-titre"><h2>Pleins et recharges</h2><span className="muet petit">{d.pleins.length} entrées</span></div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tableau">
            <thead><tr><th>Date</th><th>Kilométrage</th><th>Énergie</th><th className="droite">Quantité</th><th className="droite">Montant</th><th className="droite">Prix unitaire</th><th>Type</th><th className="droite">Conso.</th></tr></thead>
            <tbody>
              {[...d.pleins].reverse().map((p) => (
                <tr key={p.assertionId} className={docs[p.assertionId] ? 'cliquable' : ''} tabIndex={docs[p.assertionId] ? 0 : undefined} aria-label={docs[p.assertionId] ? 'Voir la preuve' : undefined} onClick={() => docs[p.assertionId] && ouvrirDocument(docs[p.assertionId]!, p.assertionId)} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && docs[p.assertionId]) { e.preventDefault(); ouvrirDocument(docs[p.assertionId]!, p.assertionId); } }}>
                  <td>{dateFr(p.date)}</td>
                  <td className="chiffre">{p.km !== null ? kmFr(p.km) : <span className="muet">—</span>}</td>
                  <td>{p.vecteur === 'electricite' ? 'Électricité' : p.vecteur.charAt(0).toUpperCase() + p.vecteur.slice(1)}{p.lieu && p.unite === 'kWh' ? <span className="muet"> · {LIEUX[p.lieu]}</span> : null}</td>
                  <td className="droite">{p.quantite.toLocaleString('fr-FR')} {p.unite}</td>
                  <td className="droite">{p.centimes !== null ? euros(p.centimes) : '—'}</td>
                  <td className="droite">{p.centimes !== null ? `${(p.centimes / 100 / p.quantite).toLocaleString('fr-FR', { maximumFractionDigits: 3 })} €` : '—'}</td>
                  <td>{p.complet ? <span className="badge">{p.unite === 'kWh' ? 'Charge complète' : 'Plein'}</span> : <span className="badge">{p.unite === 'kWh' ? 'Partielle' : 'Appoint'}</span>}</td>
                  <td className="droite">{p.conso !== null ? `${p.conso.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}` : ''}{inhabituels.has(p.assertionId) && <span className="badge attention" style={{ marginLeft: 6 }}>+{inhabituels.get(p.assertionId)!.ecartPourcent} %</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
