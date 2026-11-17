import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export const SERIES = ['var(--serie-1)', 'var(--serie-2)', 'var(--serie-3)', 'var(--serie-4)', 'var(--serie-5)', 'var(--serie-6)', 'var(--serie-7)'];

/** Ordre fixe des catégories de dépense : une catégorie garde sa couleur sur toutes les pages. */
export const ORDRE_CATEGORIES = ['entretien', 'energie', 'assurance', 'taxes', 'peage_stationnement', 'accessoires', 'lavage', 'amende', 'achat', 'autre'];
/** Au-delà de la palette, une catégorie prend le gris neutre (« autres ») : jamais une teinte réutilisée. */
export const couleurCategorie = (c: string) => {
  const i = ORDRE_CATEGORIES.indexOf(c);
  return i >= 0 && i < SERIES.length ? SERIES[i]! : 'var(--texte-3)';
};

function pasLisible(max: number): number {
  if (max <= 0) return 1;
  const brut = max / 4;
  const p = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= brut) ?? brut;
}

/**
 * Largeur réelle du graphique, en pixels : le dessin se fait à l'échelle 1, pour que les graduations restent à la taille
 * du texte de l'appli sur un téléphone (à 640 unités réduites dans 280 px, elles tombaient sous 5 px).
 */
function useLargeur(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(640);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const mesurer = () => { const l = Math.round(e.clientWidth); if (l > 0) setLargeur(l); };
    mesurer();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(mesurer);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  return [ref, largeur];
}

function Infobulle({ texte, x, y }: { texte: ReactNode; x: number; y: number }) {
  return <div className="infobulle" style={{ left: x + 12, top: y - 34 }}>{texte}</div>;
}

/** Barres empilées par période (ex. dépenses par année et par catégorie). */
export function BarresEmpilees({
  periodes, series, valeurs, format, hauteur = 220, libellePeriode = (p: string) => p,
}: {
  periodes: string[];
  /** Libellé court d'une période sous l'axe et dans l'infobulle. */
  libellePeriode?: (p: string) => string;
  series: { cle: string; libelle: string; couleur: string }[];
  valeurs: (periode: string, serie: string) => number;
  format: (v: number) => string;
  hauteur?: number;
}) {
  const [survol, setSurvol] = useState<{ texte: ReactNode; x: number; y: number } | null>(null);
  const [cadre, largeur] = useLargeur();
  const marge = { g: 56, d: 8, h: 10, b: 26 };
  const totaux = periodes.map((p) => series.reduce((s, x) => s + valeurs(p, x.cle), 0));
  const pas = pasLisible(Math.max(...totaux, 0));
  const max = Math.max(pas * Math.ceil(Math.max(...totaux, 0) / pas), pas);
  const h = hauteur - marge.h - marge.b;
  const bande = (largeur - marge.g - marge.d) / Math.max(periodes.length, 1);
  const bw = Math.min(56, bande * 0.62);
  const Y = (v: number) => marge.h + h - (v / max) * h;
  const graduations = Array.from({ length: Math.round(max / pas) + 1 }, (_, i) => i * pas);
  // Écran étroit : une période sur deux (ou trois) sous l'axe, pour que les années ne se chevauchent pas.
  const unSur = Math.max(1, Math.ceil(40 / bande));
  return (
    <div ref={cadre}>
      <svg className="graphique" viewBox={`0 0 ${largeur} ${hauteur}`} width="100%" role="img" aria-label="Graphique en barres empilées">
        {graduations.map((g) => (
          <g key={g}>
            <line className="grille-axe" x1={marge.g} x2={largeur - marge.d} y1={Y(g)} y2={Y(g)} />
            <text x={marge.g - 8} y={Y(g) + 4} textAnchor="end">{format(g)}</text>
          </g>
        ))}
        {periodes.map((p, i) => {
          let cumul = 0;
          const x = marge.g + i * bande + (bande - bw) / 2;
          return (
            <g key={p}>
              {series.map((s) => {
                const v = valeurs(p, s.cle);
                if (!v) return null;
                const y0 = Y(cumul + v);
                const rect = (
                  <rect key={s.cle} x={x} y={y0} width={bw} height={Math.max(0, Y(cumul) - y0 - 1)} fill={s.couleur} rx={2}
                    onMouseMove={(e) => setSurvol({ texte: <>{libellePeriode(p)} · {s.libelle} : <b>{format(v)}</b></>, x: e.clientX, y: e.clientY })}
                    onMouseLeave={() => setSurvol(null)} />
                );
                cumul += v;
                return rect;
              })}
              {(periodes.length - 1 - i) % unSur === 0 && <text x={x + bw / 2} y={hauteur - 8} textAnchor="middle">{libellePeriode(p)}</text>}
            </g>
          );
        })}
      </svg>
      {survol && <Infobulle {...survol} />}
    </div>
  );
}

/** Courbe avec points (ex. kilométrage, consommation). */
export function Courbe({
  points, format, formatX, hauteur = 200, couleur = 'var(--serie-1)', zero = false, pointsEstimes = [], reference, signales,
}: {
  points: { x: number; y: number; etiquette: string }[];
  format: (v: number) => string;
  formatX: (v: number) => string;
  hauteur?: number;
  couleur?: string;
  zero?: boolean;
  pointsEstimes?: { x: number; y: number; etiquette: string }[];
  /** Ligne horizontale de repère (pointillés, avec son libellé). */
  reference?: { y: number; libelle: string };
  /** Indices des points à signaler : anneau plus large, en plus de l'info-bulle (jamais la couleur seule). */
  signales?: Set<number>;
}) {
  const [survol, setSurvol] = useState<{ texte: ReactNode; x: number; y: number } | null>(null);
  const [cadre, largeur] = useLargeur();
  if (points.length === 0) return <div className="vide">Pas encore de données.</div>;
  const marge = { g: 64, d: 14, h: 12, b: 26 };
  const tous = [...points, ...pointsEstimes];
  const xs = tous.map((p) => p.x);
  const ys = [...tous.map((p) => p.y), ...(reference ? [reference.y] : [])];
  const xmin = Math.min(...xs), xmax = Math.max(...xs) === xmin ? xmin + 1 : Math.max(...xs);
  const brutMin = zero ? 0 : Math.min(...ys);
  const brutMax = Math.max(...ys);
  const pas = pasLisible(brutMax - brutMin || brutMax || 1);
  const ymin = Math.floor(brutMin / pas) * pas;
  const ymax = Math.max(Math.ceil(brutMax / pas) * pas, ymin + pas);
  const X = (v: number) => marge.g + ((v - xmin) / (xmax - xmin)) * (largeur - marge.g - marge.d);
  const Y = (v: number) => marge.h + (1 - (v - ymin) / (ymax - ymin)) * (hauteur - marge.h - marge.b);
  const graduations = Array.from({ length: Math.round((ymax - ymin) / pas) + 1 }, (_, i) => ymin + i * pas);
  // Écran étroit : trois repères sous l'axe au lieu de cinq, lisibles sans se chevaucher.
  const nTicks = largeur < 420 ? 3 : 5;
  const ticksX = Array.from({ length: nTicks }, (_, i) => xmin + ((xmax - xmin) * i) / (nTicks - 1));
  const chemin = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');
  const dernier = points.at(-1)!;
  return (
    <div ref={cadre}>
      <svg className="graphique" viewBox={`0 0 ${largeur} ${hauteur}`} width="100%" role="img" aria-label="Courbe">
        {graduations.map((g) => (
          <g key={g}>
            <line className="grille-axe" x1={marge.g} x2={largeur - marge.d} y1={Y(g)} y2={Y(g)} />
            <text x={marge.g - 8} y={Y(g) + 4} textAnchor="end">{format(g)}</text>
          </g>
        ))}
        {ticksX.map((t, i) => <text key={i} x={X(t)} y={hauteur - 8} textAnchor={i === 0 ? 'start' : i === nTicks - 1 ? 'end' : 'middle'}>{formatX(t)}</text>)}
        <path d={chemin} fill="none" stroke={couleur} strokeWidth={2} strokeLinejoin="round" />
        {pointsEstimes.map((p, i) => (
          <g key={`e${i}`}>
            <line x1={X(dernier.x)} y1={Y(dernier.y)} x2={X(p.x)} y2={Y(p.y)} stroke={couleur} strokeWidth={1.5} strokeDasharray="4 4" />
            <circle cx={X(p.x)} cy={Y(p.y)} r={4} fill="var(--surface)" stroke={couleur} strokeWidth={1.5} strokeDasharray="2 2"
              onMouseMove={(e) => setSurvol({ texte: p.etiquette, x: e.clientX, y: e.clientY })} onMouseLeave={() => setSurvol(null)} />
          </g>
        ))}
        {points.map((p, i) => (
          <g key={i}>
            {signales?.has(i) && <circle cx={X(p.x)} cy={Y(p.y)} r={8} fill="none" stroke="var(--attention)" strokeWidth={2} />}
            <circle cx={X(p.x)} cy={Y(p.y)} r={signales?.has(i) ? 4.5 : 3.5} fill={couleur} stroke="var(--surface)" strokeWidth={1.5}
              onMouseMove={(e) => setSurvol({ texte: p.etiquette, x: e.clientX, y: e.clientY })} onMouseLeave={() => setSurvol(null)} />
          </g>
        ))}
        {/* Repère dessiné en dernier : son libellé (avec son liseré) reste lisible par-dessus la courbe et ses points. */}
        {reference && (
          <g className="reference">
            <line x1={marge.g} x2={largeur - marge.d} y1={Y(reference.y)} y2={Y(reference.y)} stroke="var(--texte-3)" strokeWidth={1.25} strokeDasharray="5 4" />
            <text x={largeur - marge.d - 4} y={Y(reference.y) - 5} textAnchor="end">{reference.libelle}</text>
          </g>
        )}
      </svg>
      {survol && <Infobulle {...survol} />}
    </div>
  );
}

/** Répartition horizontale (parts d'un total). */
export function Repartition({ elements, format }: { elements: { libelle: string; valeur: number; couleur: string }[]; format: (v: number) => string }) {
  const total = elements.reduce((s, e) => s + e.valeur, 0) || 1;
  return (
    <div className="colonne" style={{ gap: 10 }}>
      <div style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', background: 'var(--neutre-doux)' }}>
        {elements.map((e) => <div key={e.libelle} title={`${e.libelle} : ${format(e.valeur)}`} style={{ width: `${(e.valeur / total) * 100}%`, background: e.couleur }} />)}
      </div>
      {elements.map((e) => (
        <div key={e.libelle} className="ligne-espacee">
          <span className="ligne"><i style={{ width: 10, height: 10, borderRadius: 3, background: e.couleur, display: 'inline-block' }} />{e.libelle}</span>
          <span className="chiffre">{format(e.valeur)} <span className="muet">· {Math.round((e.valeur / total) * 100)} %</span></span>
        </div>
      ))}
    </div>
  );
}
