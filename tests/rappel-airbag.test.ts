import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/**
 * Rappel grave du constructeur relevé au contrôle technique depuis le 1er janvier 2026 (airbags Takata). Les libellés
 * ci-dessous sont plausibles, pas recopiés d'un vrai procès-verbal : le texte officiel n'a pas pu être relu. Chaque cas
 * vérifie aussi le sens dangereux : ne jamais dire qu'une voiture est sous rappel d'après une phrase générale.
 */
const rappel = (f: FaitExtrait[]) => f.find((x) => x.predicat === 'ct.rappel_constructeur');
const ENTETE = 'PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nDate du contrôle : 12/02/2026\nImmatriculation : AB-123-CD\n';

describe('rappel airbag sur un procès-verbal', () => {
  it('défaillance critique « stop drive » listée : arrêt immédiat, affirmé, et résultat critique', () => {
    const f = extraire('pv_ct', [`${ENTETE}R - DÉFAVORABLE pour défaillances critiques\nDéfaillances critiques\n0.7.1.a.3 Véhicule faisant l'objet d'un rappel airbag (stop drive) non réalisé\n`]);
    expect(rappel(f)?.valeur).toEqual({ type: 'texte', texte: 'arret_immediat' });
    expect(rappel(f)!.confiance).toBeGreaterThanOrEqual(0.9);
    expect(f.find((x) => x.predicat === 'ct.resultat')?.valeur).toEqual({ type: 'texte', texte: 'defavorable_critique' });
  });

  it('ordre écrit en clair hors liste : arrêt immédiat', () => {
    const f = extraire('pv_ct', [`${ENTETE}Observation : campagne de rappel du constructeur, cesser immédiatement l'utilisation du véhicule.\n`]);
    expect(rappel(f)?.valeur).toEqual({ type: 'texte', texte: 'arret_immediat' });
  });

  it('simple mention d’un rappel : proposée, jamais un arrêt', () => {
    const f = extraire('pv_ct', [`${ENTETE}A - FAVORABLE\nInformation : véhicule concerné par une campagne de rappel du constructeur. Contactez votre concessionnaire.\n`]);
    expect(rappel(f)?.valeur).toEqual({ type: 'texte', texte: 'rappel_grave' });
    expect(rappel(f)!.confiance).toBeLessThan(0.6);
  });

  it('phrase générale imprimée sur tous les procès-verbaux : rien n’est dit de la voiture', () => {
    for (const phrase of [
      'Vérifiez si votre véhicule est concerné par un rappel airbag sur www.ecologie.gouv.fr/rappel-airbag-takata.',
      'Pensez à consulter les campagnes de rappel de votre constructeur.',
      'Rappel : airbags Takata, renseignez-vous auprès de votre marque.',
    ]) expect(rappel(extraire('pv_ct', [`${ENTETE}A - FAVORABLE\n${phrase}\n`]))).toBeUndefined();
  });

  it('un « rappel » sans rapport (rappel de la date, rappel de freinage) n’est pas un rappel du constructeur', () => {
    const f = extraire('pv_ct', [`${ENTETE}Rappel : prochain contrôle avant le 11/02/2028.\nDéfaillances mineures\n1.1.13.a.1 Garnitures ou plaquettes de freins : usure prononcée AV\n`]);
    expect(rappel(f)).toBeUndefined();
  });

  it('rappel absent ou déjà fait : rien n’est dit, et un rappel non réalisé reste lu', () => {
    for (const l of ['Rappel airbag Takata : néant', 'Aucun rappel airbag en cours pour ce véhicule', 'Campagne de rappel airbag : réalisée le 03/01/2026',
      'Rappel de sécurité airbag effectué, le véhicule peut circuler', 'Rappel constructeur airbag : non concerné', 'Information rappel airbag : sans objet',
      'Rappel airbag réalisé. Le véhicule ne doit plus circuler sans contrôle annuel']) {
      expect(rappel(extraire('pv_ct', [`${ENTETE}A - FAVORABLE\n${l}\n`])), l).toBeUndefined();
    }
    expect(rappel(extraire('pv_ct', [`${ENTETE}Observation : rappel airbag non effectué, contactez le constructeur\n`]))?.valeur).toEqual({ type: 'texte', texte: 'rappel_grave' });
  });
});
