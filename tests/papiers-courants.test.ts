import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';

/** Papiers de scripts/photos-test/corpus-courants.mjs : textes lus sur les photos. */
const valeur = (t: string, p: string, pages: string[]) => extraire(t as never, pages).find((f) => f.predicat === p)?.valeur;

describe('papiers courants : autres mises en page', () => {
  it('« Contrôle des plaquettes et des disques : bon état » ne compte ni plaquettes ni disques', () => {
    const t = "Facture atelier 2026/04/0388 du 22/04/2026\nVéhicule : PEUGEOT 2008 - GA-604-XT - 59 870 km\nHuile moteur 0W20 4,25 L (vidange)  63,75\nFiltre à huile  16,90\nContrôle des plaquettes et des disques : bon état  0,00\nTotal TTC  314,88 €\n";
    const ops = extraire('facture', [t]).filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
    expect(ops.some((o) => /plaquette|disque/i.test(o))).toBe(false);
    expect(ops.some((o) => /vidange|huile/i.test(o))).toBe(true);
    // Le sens dangereux : un remplacement reste compté.
    const remplace = extraire('facture', [t.replace('Contrôle des plaquettes et des disques : bon état  0,00', 'Remplacement des plaquettes avant  54,70')])
      .filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
    expect(remplace.some((o) => /plaquette/i.test(o))).toBe(true);
  });

  it('libellés affichés à l’apostrophe typographique, texte lu inchangé', () => {
    const t = "FACTURE N° 12 du 02/03/2026\nVéhicule GA-604-XT - 59 870 km\nFiltre d'habitacle  24,15\nTotal TTC  28,98 €\n";
    const op = extraire('facture', [t]).find((f) => f.predicat === 'operation.realisee');
    expect(op?.valeur).toEqual({ type: 'operation', libelle: 'Filtre d\u2019habitacle' });
    expect(op?.preuve?.extrait ?? t).toContain("d'habitacle");
  });

  it('un contrôle « OK » suivi d\'une vraie intervention payée reste compté', () => {
    const base = "Facture atelier 2026/03/0118 du 12/03/2026\nVéhicule : AB-123-CD - 84 500 km\nLIGNE\nTotal TTC  145,00 €\n";
    for (const ligne of ['Contrôle niveaux et vidange huile 5W30 : OK   89,00', 'Vérification sécurité OK - Vidange + filtre à huile   89,00', 'Contrôle freins OK, plaquettes AV   65,00']) {
      const ops = extraire('facture', [base.replace('LIGNE', ligne)]).filter((f) => f.predicat === 'operation.realisee');
      expect(ops.length, ligne).toBeGreaterThan(0);
    }
    const constat = extraire('facture', [base.replace('LIGNE', 'Contrôle freins : RAS')]).filter((f) => f.predicat === 'operation.realisee');
    expect(constat).toHaveLength(0);
  });

  it('attestation : « Période  01/01/2026 - 31/12/2026 »', () => {
    const t = "ATTESTATION D'ASSURANCE\nImmatriculation  HB-140-QE\nPériode  01/01/2026 - 31/12/2026\nFait à Besançon, le 18/12/2025.\n";
    expect(valeur('attestation_assurance', 'assurance.debut', [t])).toEqual({ type: 'date', date: '2026-01-01' });
    expect(valeur('attestation_assurance', 'assurance.fin', [t])).toEqual({ type: 'date', date: '2026-12-31' });
  });

  it('contrôle technique : « Kilométrage lu  118 205 »', () => {
    const t = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nImmatriculation  FH-552-DM  N° d'identification  VF7SXHMZ6HT512089\nDate du contrôle  09/04/2026  Kilométrage lu  118 205\nRésultat : A - FAVORABLE\nDate limite du prochain contrôle : 08/04/2028\n";
    expect(valeur('pv_ct', 'odometre.releve', [t])).toEqual({ type: 'nombre', nombre: 118205, unite: 'km' });
  });

  it('concession : la date de l’ordre de réparation n’est jamais celle de la facture, même au libellé abîmé', () => {
    const t = "ÉTOILE DU RHIN AUTOMOBILES  FACTURE N° 2026-FA-031277\nDistributeur - 67000 STRASBOURG  Dale de facture: 12/03/2026\nOR n° 2026-OR-018845 du 11/03/2026\nImmatriculation  FS-739-KA\nFiltre à huile  1  28,40\nMontant total TTC  612,36€\n";
    expect(valeur('facture', 'document.date', [t])).toEqual({ type: 'date', date: '2026-03-12' });
    // Libellé de la facture illisible : la date de l'OR n'est pas prise pour autant.
    const d = extraire('facture', [t.replace('Dale de facture: 12/03/2026', 'Dxxx xx xxxxxxx')]).find((f) => f.predicat === 'document.date');
    expect(d?.valeur).not.toEqual({ type: 'date', date: '2026-03-11' });
  });

  it('contrôle technique : case « Date » nue sur la ligne de la plaque', () => {
    const t = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE PÉRIODIQUE\nImmatriculation  EB-662-JR  Date  27/01/2026\nN° VIN  VF1BZ0A0645822190  Km au compteur  164 812\nRésultat : S (défaillance(s) majeure(s), contre-visite)\nVéhicule à présenter en contre-visite avant le 26/03/2026.\n";
    expect(valeur('pv_ct', 'ct.date', [t])).toEqual({ type: 'date', date: '2026-01-27' });
  });

  it('PDF : « TOTAL TTC ........ 89,90 » et « Date et heure de l’infraction 11/02/2026 » à une seule espace', () => {
    const ticket = "FACTURE 212-0057731\nVEHICULE DQ-871-ZN\nOFFRE VIDANGE ECO 5W30 ..... 69,90\nTOTAL TTC .................. 89,90\nDONT TVA 20% ............... 14,98\n03/05/2025 11:08 CAISSE 2\n";
    expect(valeur('facture', 'cout.facture', [ticket])).toMatchObject({ type: 'montant', centimes: 8990 });
    const avis = "AVIS DE CONTRAVENTION\nDate et heure de l'infraction 11/02/2026 à 08 h 12\nVéhicule  PEUGEOT - HB-217-KC\nMontant de l'amende forfaitaire : 135 €\n";
    expect(valeur('avis_contravention', 'contravention.date_infraction', [avis])).toEqual({ type: 'date', date: '2026-02-11' });
  });
});

describe('procès-verbaux de réseaux (corpus-reseaux.mjs)', () => {
  const precedent = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nContrôle précédent  Ce contrôle\nDate  11/02/2024  19/02/2026\nKilométrage  164 210  187 044\nImmatriculation  CX-214-MB  Résultat  A - Favorable\nProchaine visite avant le  18/02/2028\n";

  it('colonne « contrôle précédent » : la date et le compteur du jour sont les plus récents, seulement proposés', () => {
    const f = extraire('pv_ct', [precedent]);
    const date = f.find((x) => x.predicat === 'ct.date'), km = f.find((x) => x.predicat === 'odometre.releve');
    expect(date?.valeur).toEqual({ type: 'date', date: '2026-02-19' });
    expect(km?.valeur).toMatchObject({ nombre: 187044 });
    expect(date!.confiance).toBeLessThan(0.6);
    expect(km!.confiance).toBeLessThan(0.6);
    expect(valeur('pv_ct', 'ct.date_validite', [precedent])).toEqual({ type: 'date', date: '2028-02-18' });
  });

  it('un seul compteur sur la ligne reste affirmé', () => {
    const km = extraire('facture', ["FACTURE N° 12 du 02/03/2026\nKilométrage  48 120   Total TTC  612,36 €\n"]).find((x) => x.predicat === 'odometre.releve');
    expect(km?.valeur).toMatchObject({ nombre: 48120 });
    expect(km!.confiance).toBeGreaterThan(0.9);
  });

  it('résultat en cases à cocher : la case cochée, et rien quand aucune coche n’est lue', () => {
    const t = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nImmatriculation  EQ-358-DF  Date de la visite  09/06/2026\nRésultat :  ☐ A Favorable  ☒ S Défavorable, défaillance majeure  ☐ R Défavorable, défaillance critique\nContre-visite obligatoire avant le 09/08/2026.\n";
    expect(valeur('pv_ct', 'ct.resultat', [t])).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
    expect(valeur('pv_ct', 'ct.resultat', [t.replace('☐ A', '☒ A').replace('☒ S', '☐ S')])).toEqual({ type: 'texte', texte: 'favorable' });
    // Photo : les cases disparaissent à la lecture, les trois libellés restent. Aucun résultat affirmé.
    const r = extraire('pv_ct', [t.replace(/[☐☒]/g, '')]).find((x) => x.predicat === 'ct.resultat');
    expect(r === undefined || r.confiance < 0.6).toBe(true);
  });

  it('« Prochain contrôle à effectuer au plus tard le 3 mars 2028 »', () => {
    const t = "Procès-verbal de contrôle technique périodique\nVéhicule immatriculé GE-905-RC, compteur : 92 360 km.\nLe véhicule a été contrôlé le 4 mars 2026. Résultat : favorable.\nAucune défaillance constatée. Prochain contrôle à effectuer au plus tard le 3 mars 2028.\n";
    expect(valeur('pv_ct', 'ct.date_validite', [t])).toEqual({ type: 'date', date: '2028-03-03' });
  });
});

describe('second compteur sur la ligne : seulement une case qui suit, sans libellé', () => {
  const km = (t: string) => extraire('facture', [t], '2026-11-17').find((f) => f.predicat === 'odometre.releve');
  it('« Prochain entretien  99 500 km » plus loin sur la ligne ne remplace pas le relevé', () => {
    for (const ligne of ['Kilométrage  84 500 km    Prochain entretien  99 500 km', 'Kilométrage  84 500    Prochaine vidange  99500', 'Kilométrage : 84 500 km      Immat AB-123-CD     Réf  20260']) {
      const f = km(`GARAGE\nFacture du 12/03/2026\n${ligne}\nVidange  89,00\nTotal TTC 89,00 €`);
      expect(f?.valeur, ligne).toEqual({ type: 'nombre', nombre: 84500, unite: 'km' });
      expect(f!.confiance, ligne).toBeGreaterThanOrEqual(0.9);
    }
  });
});
