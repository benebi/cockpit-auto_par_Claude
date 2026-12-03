import { identite, type Etat } from './etat.js';
import { profilCt } from './reglesCt.js';

/**
 * Classe Crit'Air probable, déduite de la carte grise (énergie P.3, norme Euro V.9, date B).
 * C'est une déduction : seule la vignette officielle fait foi. Sans énergie connue, on s'abstient.
 */

export interface PalierCritair { euroMin: number; depuis: string; classe: number }
export interface ReglesCritair {
  source: string;
  portee: string;
  energies: { zero: string[]; un: string[]; essence: string[]; diesel: string[] };
  paliers: {
    essence: PalierCritair[];
    diesel: PalierCritair[];
    /** Utilitaires légers (N1) : dates plus tardives ; essence non classée avant le 01/10/1997. */
    utilitaire_essence?: PalierCritair[];
    utilitaire_diesel?: PalierCritair[];
    /** Deux-roues, tricycles et quadricycles (catégorie L), quelle que soit l'énergie thermique. */
    deux_roues?: PalierCritair[];
    cyclomoteur?: PalierCritair[];
  };
}

export interface VueCritair {
  /** 0 à 5, ou null quand on s'abstient ou que le véhicule n'est pas classable. */
  classe: number | null;
  nonClasse: boolean;
  base: 'energie' | 'norme_euro' | 'date_immatriculation' | null;
  raison: string;
  preuves: string[];
  source: string;
  avertissement: string;
}

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const normaliser = (e: string) => e.toUpperCase().replace(/\s+/g, '');

export function vueCritair(etat: Etat, vehiculeId: string, regles: ReglesCritair): VueCritair {
  const id = identite(etat, vehiculeId);
  const energie = id['vehicule.energie'];
  const norme = id['vehicule.norme_euro'];
  const premiere = id['vehicule.date_premiere_immatriculation'];
  const base = { source: regles.source, avertissement: `Classe déduite des documents, sans valeur officielle. ${regles.portee}` };
  const abstention = (raison: string, preuves: string[] = []): VueCritair => ({ classe: null, nonClasse: false, base: null, raison, preuves, ...base });

  if (!energie) return abstention("L’énergie (champ P.3 de la carte grise) est inconnue : la classe ne peut pas être déduite.");
  const code = normaliser(String(energie.valeur));
  const preuves = [energie.assertion.id];
  const E = regles.energies;
  if (E.zero.includes(code)) return { classe: 0, nonClasse: false, base: 'energie', raison: `Énergie « ${code} » : véhicule sans émission à l'échappement.`, preuves, ...base };
  if (E.un.includes(code)) return { classe: 1, nonClasse: false, base: 'energie', raison: `Énergie « ${code} » : gaz ou hybride rechargeable.`, preuves, ...base };
  const famille = E.essence.includes(code) ? 'essence' : E.diesel.includes(code) ? 'diesel' : null;
  if (!famille) return abstention(`Code d'énergie « ${code} » non reconnu : vérifiez la carte grise.`, preuves);

  // Table selon la catégorie lue (J ou J.1) : voiture particulière par défaut, et on le dit.
  const profil = profilCt(id);
  const P = regles.paliers;
  const table = profil.famille === 'deux_roues' && P.deux_roues
    ? { paliers: (profil.cyclomoteur ? P.cyclomoteur : undefined) ?? P.deux_roues, nom: profil.cyclomoteur ? 'cyclomoteur' : 'deux-roues ou tricycle à moteur' }
    : profil.famille === 'utilitaire' && P.utilitaire_essence && P.utilitaire_diesel
      ? { paliers: famille === 'essence' ? P.utilitaire_essence : P.utilitaire_diesel, nom: 'utilitaire léger' }
      : { paliers: P[famille], nom: profil.categorieInconnue ? 'table des voitures particulières appliquée, la catégorie (J, J.1) n’étant pas lue' : 'voiture particulière' };
  const paliers = table.paliers;
  const libelleFamille = `${famille === 'essence' ? 'essence' : 'diesel'} (${table.nom})`;
  const euro = norme?.assertion.valeur.type === 'nombre' ? norme.assertion.valeur.nombre : null;
  if (norme && euro !== null) {
    const p = paliers.find((x) => euro >= x.euroMin);
    return p
      ? { classe: p.classe, nonClasse: false, base: 'norme_euro', raison: `Moteur ${libelleFamille}, norme Euro ${euro} (champ V.9).`, preuves: [...preuves, norme.assertion.id], ...base }
      : { classe: null, nonClasse: true, base: 'norme_euro', raison: `Moteur ${libelleFamille}, norme Euro ${euro} : antérieure aux classes Crit'Air.`, preuves: [...preuves, norme.assertion.id], ...base };
  }
  if (!premiere) return abstention(`Moteur ${libelleFamille}, mais ni la norme Euro (V.9) ni la date de 1re immatriculation (B) ne sont connues.`, preuves);
  const date = String(premiere.valeur);
  const p = paliers.find((x) => date >= x.depuis);
  const preuvesDate = [...preuves, premiere.assertion.id];
  return p
    ? { classe: p.classe, nonClasse: false, base: 'date_immatriculation', raison: `Moteur ${libelleFamille}, 1re immatriculation le ${dateFr(date)}. La norme Euro (champ V.9) n'étant pas lue, la date sert de repère.`, preuves: preuvesDate, ...base }
    : { classe: null, nonClasse: true, base: 'date_immatriculation', raison: `Moteur ${libelleFamille} immatriculé le ${dateFr(date)} : antérieur aux classes Crit'Air.`, preuves: preuvesDate, ...base };
}
