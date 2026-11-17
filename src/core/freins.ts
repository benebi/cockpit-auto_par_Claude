import { assertionsDe, texteValeur, type Etat } from './etat.js';
import type { Assertion, ElementFrein } from './types.js';
import { apres } from './pneus.js';

/**
 * Freins : mesures saisies par l'utilisateur ou relevées par un atelier.
 * Les seuils ne s'appliquent qu'à ces mesures ; aucune usure n'est extrapolée.
 */

export interface ReglesFreins {
  plaquettesConseilMm: number;
  liquideEauMaxPourcent: number;
  source: string;
}

export interface MesureFrein {
  element: ElementFrein;
  essieu: 'avant' | 'arriere' | 'tous';
  valeur: number;
  unite: 'mm' | '%';
  minimum: number | null;
  date: string | null;
  assertionId: string;
  documentId: string | null;
  statut: 'sous_minimum' | 'a_surveiller' | 'ok';
  explication: string;
}

export interface VueFreins {
  mesures: MesureFrein[];
  regles: ReglesFreins;
}

const ESSIEUX = ['avant', 'arriere', 'tous'] as const;
const nom = (e: string) => (e === 'arriere' ? 'arrière' : e);

export function vueFreins(etat: Etat, vehiculeId: string, regles: ReglesFreins): VueFreins {
  const toutes = assertionsDe(etat, vehiculeId, 'frein.mesure').sort((a, b) => (a.dateEffet ?? '').localeCompare(b.dateEffet ?? ''));
  const operations = assertionsDe(etat, vehiculeId, 'operation.realisee');
  const remplacee = (m: Assertion, element: ElementFrein, essieu: string) =>
    operations.some((o) => {
      const t = texteValeur(o).toLowerCase();
      // Seul un remplacement rend la mesure caduque : « contrôle plaquettes » ou « vérification du liquide » ne changent rien.
      if (/contr[ôo]le|v[ée]rif|mesure|niveau/.test(t) && !/remplac|purge|vidange/.test(t)) return false;
      const concerne = element === 'liquide'
        ? /liquide de frein|purge/.test(t) && /remplac|purge|vidange|changement/.test(t)
        : t.includes(element.slice(0, -1)) && /remplac|neu[fv]|montage|pose|fourniture|changement/.test(t) && (essieu === 'tous' || !/avant|arri/.test(t) || t.includes(essieu === 'arriere' ? 'arri' : 'avant'));
      return concerne && apres(o, m);
    });

  const mesures: MesureFrein[] = [];
  for (const element of ['plaquettes', 'disques', 'liquide'] as const) {
    for (const essieu of ESSIEUX) {
      const m = toutes.filter((a) => a.valeur.type === 'frein' && a.valeur.element === element && a.valeur.essieu === essieu).at(-1);
      if (!m || m.valeur.type !== 'frein' || remplacee(m, element, essieu)) continue;
      // « Avant et arrière : 5,5 mm » mesuré depuis : l'ancienne mesure d'un seul essieu ne compte plus ; et l'inverse, les deux essieux remesurés depuis.
      const plusRecente = (es: string) => toutes.some((a) => a.valeur.type === 'frein' && a.valeur.element === element && a.valeur.essieu === es && (a.dateEffet ?? '') > (m.dateEffet ?? ''));
      if (essieu !== 'tous' ? plusRecente('tous') : plusRecente('avant') && plusRecente('arriere')) continue;
      const v = m.valeur;
      // Le minimum gravé d'un disque peut avoir été donné lors d'une mesure antérieure.
      const minimum = element !== 'disques' ? null : v.minimum ?? toutes.flatMap((a) => (a.valeur.type === 'frein' && a.valeur.element === 'disques' && a.valeur.essieu === essieu && a.valeur.minimum ? [a.valeur.minimum] : [])).at(-1) ?? null;
      let statut: MesureFrein['statut'] = 'ok';
      let explication = 'Mesure dans les repères.';
      if (element === 'plaquettes' && v.valeur <= regles.plaquettesConseilMm) {
        statut = 'a_surveiller';
        explication = `Garniture au repère de ${regles.plaquettesConseilMm} mm ou en dessous.`;
      } else if (element === 'disques' && minimum !== null && v.valeur <= minimum) {
        statut = 'sous_minimum';
        explication = `Épaisseur égale ou inférieure au minimum gravé (${minimum.toLocaleString('fr-FR')} mm).`;
      } else if (element === 'disques' && minimum === null) {
        explication = "Minimum gravé inconnu : ajoutez-le (« mini 22 mm ») pour comparer.";
      } else if (element === 'liquide' && v.valeur >= regles.liquideEauMaxPourcent) {
        statut = 'a_surveiller';
        explication = `Teneur en eau de ${regles.liquideEauMaxPourcent} % ou plus.`;
      }
      mesures.push({
        element, essieu, valeur: v.valeur, unite: v.unite, minimum, date: m.dateEffet, assertionId: m.id,
        documentId: m.preuve?.documentId ?? null, statut, explication: `${explication}`,
      });
    }
  }
  return { mesures, regles };
}

export const libelleMesureFrein = (m: MesureFrein) =>
  m.element === 'liquide' ? 'Liquide de frein' : `${m.element === 'plaquettes' ? 'Plaquettes' : 'Disques'}${m.essieu === 'tous' ? '' : ` ${nom(m.essieu)}`}`;
