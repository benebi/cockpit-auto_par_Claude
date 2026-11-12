import { AlertTriangle, BadgeCheck, CircleDollarSign, Database, FileQuestion, Info, Scale, ShieldAlert, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Action } from '../api';

export const LIBELLES_NATURE: Record<string, string> = {
  releve: 'Relevé sur document',
  declaration_utilisateur: 'Déclaré par vous',
  declaration_tiers: 'Déclaré par un tiers',
  estimation: 'Estimation',
  calcul: 'Calcul',
  regle_officielle: 'Règle officielle',
  recommandation_constructeur: 'Recommandation',
  conseil_preventif: 'Conseil préventif',
  observation_utilisateur: 'Votre observation',
  donnees: 'Donnée manquante',
};

export const LIBELLES_METHODE: Record<string, string> = {
  texte_pdf: 'texte numérique',
  ocr: 'lecture optique',
  texte_libre: 'saisie libre',
  humain: 'saisie manuelle',
};

export const GRAVITES: Record<Action['gravite'], { libelle: string; classe: string; icone: ReactNode }> = {
  securite: { libelle: 'Sécurité', classe: 'danger', icone: <ShieldAlert size={13} /> },
  legal: { libelle: 'Obligation légale', classe: 'attention', icone: <Scale size={13} /> },
  financier: { libelle: 'Argent', classe: 'accent', icone: <CircleDollarSign size={13} /> },
  donnees: { libelle: 'Information à compléter', classe: '', icone: <Database size={13} /> },
  confort: { libelle: 'À examiner', classe: '', icone: <Info size={13} /> },
};

export function BadgeGravite({ gravite }: { gravite: Action['gravite'] }) {
  const g = GRAVITES[gravite];
  return <span className={`badge ${g.classe}`}>{g.icone}{g.libelle}</span>;
}

export function BadgeStatut({ statut, active }: { statut: string; active: boolean }) {
  if (statut === 'proposee' || (!active && statut === 'auto_appliquee')) return <span className="badge attention"><FileQuestion size={12} />À vérifier</span>;
  if (statut === 'confirmee') return <span className="badge ok"><BadgeCheck size={12} />Confirmé</span>;
  if (statut === 'auto_appliquee') return <span className="badge accent"><Sparkles size={12} />Automatique</span>;
  if (statut === 'corrigee') return <span className="badge">Corrigé</span>;
  if (statut === 'contestee') return <span className="badge danger"><AlertTriangle size={12} />Contesté</span>;
  return <span className="badge">{statut}</span>;
}

export function Delai({ jours }: { jours: number }) {
  if (jours < 0) return <span className="badge danger">dépassé de {-jours} j</span>;
  if (jours <= 30) return <span className="badge attention">dans {jours} j</span>;
  if (jours < 120) return <span className="badge">dans {jours} j</span>;
  const mois = Math.round(jours / 30.4);
  return <span className="badge">dans {mois} mois</span>;
}

export function Vide({ icone, titre, texte, children }: { icone?: ReactNode; titre: string; texte?: string; children?: ReactNode }) {
  return (
    <div className="vide">
      {icone}
      <h3 style={{ color: 'var(--texte-2)', margin: '8px 0 4px' }}>{titre}</h3>
      {texte && <p style={{ margin: '0 0 12px' }}>{texte}</p>}
      {children}
    </div>
  );
}
