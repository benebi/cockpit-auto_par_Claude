import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';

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

describe('factures denses (corpus-denses.mjs)', () => {
  const ops = (t: string) => extraire('facture', [t]).filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));

  it('l’historique imprimé sous la facture n’est ni fait ce jour ni à prévoir', () => {
    const t = "FACTURE 26/0722-05 du 22/07/2026 DZ-118-RE Km : 98 760\nVidange huile 5W40 5 L  64,80\nFiltre à huile  17,40\nTOTAL TTC  154,80 €\nHistorique de votre véhicule\nDate  Km  Travaux\n14/06/2025  84 300  Plaquettes de frein avant, liquide de frein\n20/06/2023  58 410  Pneus avant (2)\n";
    const lus = ops(t);
    expect(lus.some((o) => /vidange|huile/i.test(o))).toBe(true);
    expect(lus.some((o) => /plaquette|pneu|liquide/i.test(o))).toBe(false);
    // Lignes d'historique sans leur titre (titre illisible) : écartées aussi.
    expect(ops(t.replace('Historique de votre véhicule\n', '')).some((o) => /plaquette|pneu/i.test(o))).toBe(false);
    // Le sens dangereux : une vraie ligne facturée reste comptée.
    expect(ops(t.replace('Filtre à huile  17,40', 'Plaquettes de frein avant  42,00')).some((o) => /plaquette/i.test(o))).toBe(true);
  });

  it('une plaque finie par « A » devant le kilométrage n’est pas « à 22 140 km »', () => {
    const km = (t: string) => extraire('facture', [t]).find((f) => f.predicat === 'odometre.releve')?.valeur;
    expect(km("Facture 4730-261103-0019 le 03/11/2026 HD-551-GA 22 140 km\nBalais d'essuie-glace  29,90\nMontant TTC  97,80 €\n")).toMatchObject({ nombre: 22140 });
    expect(km("Facture 12 du 03/11/2026\nProchaine révision à 22 140 km\nMontant TTC  97,80 €\n")).toBeUndefined();
  });

  it('montant en toutes lettres puis en chiffres entre parenthèses', () => {
    const t = "Facture n° 2026-041 du 30/05/2026\nVidange moteur, remplacement du filtre à huile, déplacement.\nMontant : deux cent dix euros (210,00 €), TVA non applicable.\n";
    expect(valeur('facture', 'cout.facture', [t])).toMatchObject({ centimes: 21000 });
  });
});

describe('historique sous la facture : seul un vrai encadré est écarté', () => {
  const ops = (x: string) => extraire('facture', [x], '2026-11-17').filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
  it('une mention « Historique : … » ou « Dernier entretien : … » en tête ne fait pas disparaître les lignes', () => {
    expect(ops('GARAGE\nFacture du 12/03/2026\nKilométrage 84 500 km\nHistorique : dernier passage le 14/06/2025\nDésignation   Prix\nVidange huile moteur  89,00\nPlaquettes AV  65,00\nTotal TTC 154,00 €')).toHaveLength(2);
    expect(ops('GARAGE\nFacture du 12/03/2026\nDernier entretien : 14/06/2025 à 70 300 km\nVidange huile moteur  89,00\nTotal TTC 89,00 €')).toHaveLength(1);
  });
  it('une ligne datée du jour de la facture puis son kilométrage reste comptée', () => {
    expect(ops('GARAGE\nFacture du 12/03/2026\n12/03/2026  84 500 km  Vidange huile moteur  89,00\nTotal TTC 89,00 €')).toHaveLength(1);
  });
  it('l\'encadré d\'historique sous les lignes reste écarté', () => {
    expect(ops('GARAGE\nFacture du 12/03/2026\nKilométrage 84 500 km\nDésignation   Prix\nVidange huile moteur  89,00\nTotal TTC 89,00 €\nHistorique de votre véhicule\n14/06/2025  70 300  Courroie distribution')).toEqual(['Vidange huile moteur']);
  });
});

describe('photo du soir : mots d’atelier abîmés, opérations lues à tort', () => {
  const ops = (x: string) => extraire('facture', [x]).filter((f) => f.predicat === 'operation.realisee');
  const libelles = (x: string) => ops(x).map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
  it('« Hule moteur (vadange) », « Fatre à ait » : remis d’aplomb, seulement proposés', () => {
    const t = "CONCESSION\nFacture atelier 2026/04/0388 du 22/04/2026\nHule moteur (0W20 4.25 L (vadange)  63.75\nFatre à ait  27.40\nTotal TTC  314,88€\n";
    expect(libelles(t)).toEqual(['Huile moteur (0W20 4.25 L (vidange)', 'Filtre à air']);
    expect(ops(t).every((f) => f.confiance < 0.6)).toBe(true);
    // Une ligne à 0,00 n'est pas réparée : « Contrôle géométre (non effectué) » ne devient pas une géométrie.
    expect(libelles("GARAGE\nFacture du 12/03/2026\nCONTROLE GEOMETRE (HON effeCT)  0.00\nTotal TTC 89,00 €")).toEqual([]);
  });
  it('« à renplacer au prochain passage », « Plaquettes avant à 40 % » : rien n’a été fait', () => {
    expect(libelles("GARAGE\nFacture du 09/01/2026\nDisque de frein avant  105,00\nLiquide de frein : à renplacer au prochain passage\nPlaquettes avane à 40 %.\nTotal TTC 314,16 €")).toEqual(['Disque de frein avant']);
  });
  it('« Aucune vidange » sur la facture d’une électrique : la révision n’est pas une vidange', async () => {
    const { composantsDe } = await import('../src/core/composants.js');
    const t = "ÉLECTRO GARAGE\nFacture n° FE-26-00118 du 22/01/2026\nRévision constructeur 2 ans / 30 000 km  45,00\nTotal TTC  189,70 €\nAucune vidange : moteur électrique.";
    expect(libelles(t).flatMap((l) => composantsDe(l).map((c) => c.id))).not.toContain('vidange');
    expect(libelles(t.replace('Aucune vidange : moteur électrique.', '')).flatMap((l) => composantsDe(l).map((c) => c.id))).toContain('vidange');
  });
});

describe('photo du soir : carte grise et procès-verbal', () => {
  it('« DJ-905-MK  3009/2014  06/01/2026 » : première immatriculation proposée', () => {
    const f = extraire('carte_grise', ["CERTIFICAT D'IMMATRICULATION\nDUPLICATA\nDJ-905-MK  3009/2014  06/01/2026\nWVWZZZAUZEP512345  GO"]).find((x) => x.predicat === 'vehicule.date_premiere_immatriculation');
    expect(f?.valeur).toEqual({ type: 'date', date: '2014-09-30' });
    expect(f!.confiance).toBeLessThan(0.6);
  });
  it('« Défaillances majeures : 1.4.1.a … » sur la ligne de son titre : défavorable proposé', () => {
    const t = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nImmatriculation  EQ-358-DF  Date de la visite  09/06/2026\nRésultat :  A Favorable  S Défavorable, défaillance majeure  R Défavorable, défaillance critique\nDéfadiances majeures : 1.4.1a Frein de stationnement : efficacité inférieure au minimum.";
    const faits = extraire('pv_ct', [t]);
    expect(faits.find((x) => x.predicat === 'ct.defaut')?.valeur).toMatchObject({ code: '1.4.1a', gravite: 'majeure' });
    const r = faits.find((x) => x.predicat === 'ct.resultat');
    expect(r?.valeur).toEqual({ type: 'texte', texte: 'defavorable_majeure' });
    expect(r!.confiance).toBeLessThan(0.7);
  });
});

describe('mots d\'atelier réparés : un vrai mot voisin reste tel quel', () => {
  it('« Vidage réservoir lave-glace » n\'est pas une vidange, « Feutre isolant » n\'est pas un filtre', () => {
    for (const ligne of ['Vidage réservoir lave-glace  12,00', 'Feutre isolant capot  45,00']) {
      const libelles = extraire('facture', [`GARAGE\nFacture du 12/03/2026\n${ligne}\nTotal TTC 57,00 €`], '2026-11-17')
        .filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
      expect(libelles.some((l) => /vidange|filtre/i.test(l)), ligne).toBe(false);
    }
  });
});

describe('procès-verbal froissé : libellé de l’échéance abîmé', () => {
  it('« Procan controle avant le » au-dessus de « 21.07.2026 » : échéance lue', () => {
    const t = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE UTILITAIRE LÉGER\nImmat.  Genre  Catégorie  Compteur\nFK-950-AE  VASP  N1  98204 km\nContrôle du  Résultat  Procan controle avant le\n22.07.2025  A - FAVORABLE  21.07.2026\n";
    expect(extraire('pv_ct', [t]).find((f) => f.predicat === 'ct.date_validite')?.valeur).toEqual({ type: 'date', date: '2026-07-21' });
  });
});

describe('centre auto : pneus et freins', () => {
  it('permutation, crevaison, pneus du client remontés : pas de pneus neufs ; un pneu vendu, si', async () => {
    const { composantsDe } = await import('../src/core/composants.js');
    const { estRemplacementPneus } = await import('../src/core/pneus.js');
    const pneus = (l: string) => composantsDe(l).some((c) => c.id.startsWith('pneus_')) || estRemplacementPneus(l);
    for (const l of ['Permutation des pneus avant / arrière', 'Réparation crevaison pneu avant gauche (mèche intérieure)', 'Changement de monte saisonnière (vos pneus hiver sur jantes)', 'Gardiennage des pneus été, saison 2026-2027']) expect(pneus(l), l).toBe(false);
    for (const l of ['Pneu CONTINENTAL ECOCONTACT 6 225/45 R17 94W (arrière)', '2 pneus avant neufs + gonflage azote', 'Remplacement des pneus avant']) expect(pneus(l), l).toBe(true);
  });
  it('slogan de l’enseigne « Montage - Gardiennage - Parallélisme » : pas une géométrie faite', () => {
    const ops = extraire('facture', ['Le Comptoir du Pneu\nMontage-Gardiennage-Parallélisme\nFacture n° 25/11/0092 - le 05/11/2025\nPneu hiver 205/60 R16 96H XL  2  112,00  224,00\nTotal à régler 318,40 €']).filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
    expect(ops.some((o) => /parall/i.test(o))).toBe(false);
    expect(ops.some((o) => /pneu/i.test(o))).toBe(true);
  });
  it('TVA illisible et total qui ne tombe pas juste sur le HT : total seulement proposé', () => {
    const f = extraire('facture', ['FREINS EXPRESS\nFACTURE N° FE-34-118274  Date : 04/08/2026\nJeu de plaquettes de frein avant  64.90  64.90\nTotal HT  320,58\nTVA 20 %  6412\nTotal TTC  394,70€']).find((x) => x.predicat === 'cout.facture');
    expect(f!.confiance).toBeLessThan(0.7);
    const juste = extraire('facture', ['FREINS EXPRESS\nFACTURE N° FE-34-118274  Date : 04/08/2026\nJeu de plaquettes de frein avant  64.90  64.90\nTotal HT  320,58\nTVA 20 %  6412\nTotal TTC  384,70€']).find((x) => x.predicat === 'cout.facture');
    expect(juste!.confiance).toBeGreaterThan(0.9);
  });
  it('ticket de caisse au comptoir d’un centre auto : une facture ; un ticket de supermarché reste à classer', () => {
    expect(classer(['AUTO CENTRE DES VOSGES\nTICKET DE CAISSE\n21/10/2026 15:42\nBALAIS ESSUIE-GLACE AV 600/400  24,99\nTOTAL TTC  32,97\ndont TVA 20 %  5,50']).type).toBe('facture');
    expect(classer(['SUPERMARCHÉ DU CENTRE\nTICKET DE CAISSE\n21/10/2026 15:42\nPAIN  1,20\nHUILE D OLIVE  7,98\nTOTAL TTC  9,18\ndont TVA 5,5 %  0,48']).type).toBe('inconnu');
  });
});

describe('liste de travaux sans prix sur une facture écrite à la main', () => {
  it('« Vidange - filtre à huile - filtre à air » puis « Total 175 € » reste une opération', () => {
    const ops = extraire('facture', ['Garage Martin\nFacture du 12/03/2026\nVidange - filtre à huile - filtre à air\nTotal 175 €'], '2026-11-17').filter((f) => f.predicat === 'operation.realisee');
    expect(ops).toHaveLength(1);
  });
  it('le slogan au-dessus des lignes facturées reste écarté, même s\'il nomme une vidange', () => {
    const ops = extraire('facture', ['Garage Martin\nVidange - Freins - Batterie\nFacture du 12/03/2026\nVidange huile moteur  89,00\nTotal TTC 89,00 €'], '2026-11-17').filter((f) => f.predicat === 'operation.realisee');
    expect(ops.map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''))).toEqual(['Vidange huile moteur']);
  });
});

describe('deux photos d’une facture : bord de tableau, constat à 0,00, « non etfectué »', () => {
  const ops = (x: string) => extraire('facture', x.split('\f')).filter((f) => f.predicat === 'operation.realisee').map((f) => (f.valeur.type === 'operation' ? f.valeur.libelle : ''));
  it('rien de compté pour un contrôle « bon état » à 0,00, même abîmé ou précédé d’un « I »', () => {
    const t = "CONCESSION\nFacture atelier 2026/04/0388 du 22/04/2026\nHuile moteur 0W20 4,25 L (vidange)  63,75\nCoe des plaques e des disques : bon éa  0,00\n\fI Controle des plaquettes et des disques : bon etat  0,00\nTotal TTC  314,88 €";
    expect(ops(t).some((o) => /plaq|disq/i.test(o))).toBe(false);
    expect(ops(t).some((o) => /huile/i.test(o))).toBe(true);
  });
  it('« CONTRÔLE GÉOMÉTRIE (non etfectué, à prévoir) » n’est pas une géométrie faite', () => {
    expect(ops("CONCESSION\nFacture du 02/09/2025\nFILTRE À AIR  27,40\nMO-T1 CONTRÔLE GÉOMÉTRIE (non etfectué, à prévoir)  1  79,00  0,00\nTotal TTC 120,00 €").some((o) => /g[ée]om/i.test(o))).toBe(false);
  });
});
