import { useEffect, useState } from 'react';

/**
 * Fonctions affichables à la demande. Le mode « Essentiel » (par défaut, clé simple) ne garde que le cœur :
 * documents → véhicule → ce qu'il faut faire et quand. « Avancé » (clé complet) montre tout ;
 * chaque fonction peut aussi être cochée une à une.
 * Le choix est gardé sur l'appareil seulement. Masquer une fonction ne supprime aucune donnée.
 */
export interface Module {
  cle: string;
  libelle: string;
  description: string;
  groupe: 'Ma voiture' | 'Démarches et achat' | 'Sur le cockpit' | 'Données';
  /** Fait partie du mode Essentiel. */
  simple: boolean;
}

export const MODULES: Module[] = [
  { cle: 'historique', libelle: 'Historique', description: 'Tous vos documents et ce qu’ils ont apporté, date par date.', groupe: 'Ma voiture', simple: true },
  { cle: 'entretien', libelle: 'Entretien', description: 'Organes suivis par facture, pneus, freins, rappels.', groupe: 'Ma voiture', simple: false },
  { cle: 'couts', libelle: 'Coûts', description: 'Dépenses, budget, coût de possession, bilan.', groupe: 'Ma voiture', simple: false },
  { cle: 'energie', libelle: 'Énergie', description: 'Pleins ou recharges, consommation.', groupe: 'Ma voiture', simple: false },
  { cle: 'dossier', libelle: 'Dossier', description: 'Tous les documents, dossier à transmettre ou à la revente.', groupe: 'Ma voiture', simple: false },
  { cle: 'demarches', libelle: 'Démarches', description: 'Vente, sinistre, destruction : les étapes officielles.', groupe: 'Démarches et achat', simple: false },
  { cle: 'achat', libelle: 'Achat d’occasion', description: 'Vérifier une voiture avant de l’acheter.', groupe: 'Démarches et achat', simple: false },
  { cle: 'comparer', libelle: 'Comparer', description: 'Comparer plusieurs véhicules côte à côte.', groupe: 'Démarches et achat', simple: false },
  { cle: 'ateliers', libelle: 'Ateliers', description: 'Les garages où vous êtes allé et ce qu’ils ont fait.', groupe: 'Démarches et achat', simple: false },
  { cle: 'contraventions', libelle: 'Contraventions', description: 'Avis d’amende : montants, dates limites, liens officiels.', groupe: 'Sur le cockpit', simple: true },
  { cle: 'kilometrage', libelle: 'Courbe du kilométrage', description: 'Graphique des relevés de compteur.', groupe: 'Sur le cockpit', simple: false },
  { cle: 'pensebetes', libelle: 'Notes', description: 'Vos remarques et ce qu’il ne faut pas oublier, avec une date ou des km si vous voulez.', groupe: 'Sur le cockpit', simple: true },
  { cle: 'critair', libelle: 'Crit’Air', description: 'Vignette probable d’après la carte grise.', groupe: 'Sur le cockpit', simple: false },
  { cle: 'validation', libelle: 'À valider', description: 'Les lectures incertaines, à confirmer ou ignorer quand vous voulez.', groupe: 'Données', simple: true },
  { cle: 'compteur-validation', libelle: 'Compteur « à valider »', description: 'Le petit nombre affiché sur le menu.', groupe: 'Données', simple: false },
  { cle: 'decouvrir', libelle: 'Découvrir', description: 'Le tour guidé de l’appli.', groupe: 'Données', simple: false },
];

export type Profil = 'simple' | 'complet' | 'perso';
interface Choix { profil: Profil; actifs: string[] }

const CLE = 'cockpit.modules';
const EVENEMENT = 'cockpit-modules';
export const actifsDuProfil = (p: 'simple' | 'complet') => MODULES.filter((m) => p === 'complet' || m.simple).map((m) => m.cle);

function lire(): Choix {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) {
      const c = JSON.parse(brut) as Choix;
      if (c.profil === 'simple' || c.profil === 'complet') return { profil: c.profil, actifs: actifsDuProfil(c.profil) };
      if (Array.isArray(c.actifs)) return { profil: 'perso', actifs: c.actifs };
    }
  } catch { /* stockage indisponible ou illisible : profil simple */ }
  return { profil: 'simple', actifs: actifsDuProfil('simple') };
}

function ecrire(c: Choix) {
  try { localStorage.setItem(CLE, JSON.stringify(c)); } catch { /* stockage indisponible : le choix vaut pour la session */ }
  memoire = c;
  window.dispatchEvent(new Event(EVENEMENT));
}

let memoire: Choix | null = null;
const courant = () => (memoire ??= lire());

/** Une fonction est-elle affichée ? Les pages hors liste (garage, cockpit, agenda, sauvegarde…) le sont toujours. */
export function estActif(cle: string): boolean {
  return !MODULES.some((m) => m.cle === cle) || courant().actifs.includes(cle);
}

export function choisirProfil(p: 'simple' | 'complet') { ecrire({ profil: p, actifs: actifsDuProfil(p) }); }

export function basculer(cle: string) {
  const c = courant();
  const actifs = c.actifs.includes(cle) ? c.actifs.filter((x) => x !== cle) : [...c.actifs, cle];
  const profil: Profil = ['simple', 'complet'].find((p) => {
    const ref = actifsDuProfil(p as 'simple' | 'complet');
    return ref.length === actifs.length && ref.every((x) => actifs.includes(x));
  }) as Profil | undefined ?? 'perso';
  ecrire({ profil, actifs });
}

/** Relit le choix à chaque changement, dans tous les composants qui l'utilisent. */
export function useModules(): { profil: Profil; actif: (cle: string) => boolean } {
  const [c, setC] = useState(courant);
  useEffect(() => {
    const maj = () => setC(courant());
    window.addEventListener(EVENEMENT, maj);
    return () => window.removeEventListener(EVENEMENT, maj);
  }, []);
  return { profil: c.profil, actif: (cle) => !MODULES.some((m) => m.cle === cle) || c.actifs.includes(cle) };
}
