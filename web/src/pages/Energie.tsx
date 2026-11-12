import { useEffect, useState } from 'react';
import { Fuel, PlugZap } from 'lucide-react';
import { api, dateFr, euros, kmFr, type Depenses } from '../api';
import { useApp } from '../contexte';
import { Courbe } from '../composants/graphiques';
import { Vide } from '../composants/communs';

const LIEUX: Record<string, string> = { domicile: 'Domicile', travail: 'Travail', public: 'Borne publique', station: 'Station' };

export function PageEnergie({ vehiculeId }: { vehiculeId: string }) {
  const { version, ouvrirDocument } = useApp();
  const [d, setD] = useState<Depenses['energie'] | null>(null);
  const [docs, setDocs] = useState<Record<string, string>>({});
  useEffect(() => {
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
  const points = d.pleins.filter((p) => p.conso !== null).map((p) => ({ x: Date.parse(p.date), y: p.conso!, etiquette: `${dateFr(p.date)} : ${p.conso!.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${p.unite}/100 km` }));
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
          {points.length ? <Courbe points={points} format={(v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} formatX={(v) => new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} couleur="var(--serie-2)" />
            : <div className="vide">Il faut deux pleins complets avec kilométrage pour mesurer la consommation.</div>}
        </div>
        <div className="carte">
          <div className="carte-titre"><h2>Prix payé par unité</h2></div>
          <Courbe points={prix} format={(v) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`} formatX={(v) => new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} couleur="var(--serie-3)" />
          {electrique && <div className="legende" style={{ marginTop: 8 }}>{repartLieux.map(([l, q]) => <span key={l}>{LIEUX[l] ?? l} : {Math.round(q)} kWh</span>)}</div>}
        </div>
      </div>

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
                  <td className="droite">{p.conso !== null ? `${p.conso.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
