import { describe, expect, it } from 'vitest';
import { classer } from '../src/extraction/classifier.js';
import { extraire } from '../src/extraction/extracteurs.js';

/**
 * Procès-verbaux de contrôle technique imitant deux mises en page courantes : en tableau (les étiquettes dans une
 * ligne d'en-tête, les valeurs dessous) et en lignes « étiquette : valeur », avec contre-visite. Documents fictifs.
 */
const docs: Record<string, string> = {
tableau: `DEKRA
PROCES-VERBAL DE CONTROLE TECHNIQUE
N° PV : 25 069 012345    Centre agréé S069C123
VEHICULE
Immatriculation   Date 1ère mise en circulation   Marque   Désignation commerciale
EK-209-PD   15/06/2016   PEUGEOT   308
N° dans la série du type (VIN)   Genre   Energie   Kilométrage relevé
VF3LCYHZPHS024681   VP   GO   128 450
CONTROLE
Nature du contrôle : Visite technique périodique   Date du contrôle : 14/03/2025
RESULTAT DU CONTROLE : A   FAVORABLE
Limite de validité du visa : 13/03/2027
DEFAILLANCES MINEURES
1.1.14.a.1 DISQUE DE FREIN : légèrement usé AVG, AVD
5.2.3.e.1 PNEUMATIQUES : usure irrégulière ARG
`,
contrevisite: `SECURITEST - AUTO CONTROLE DU CENTRE
Procès-verbal de contrôle technique
Date du contrôle 02/09/2025     Nature : VTP
Immat. : GH-482-KT    Km : 98 215    1ère MEC : 12/04/2015
VIN : VF1RJA00268123457
Résultat : S - DEFAVORABLE pour défaillances majeures
Contre-visite à effectuer avant le 02/11/2025
Défaillances majeures
1.1.13.a.2 Plaquettes de frein : usure excessive AV
4.1.2.a.2 Feu de croisement : mauvaise orientation D
Défaillances mineures
5.2.3.e.1 Pneumatique : usure anormale ARG
`,
critique: `AUTOSUR
PROCES-VERBAL DE CONTROLE TECHNIQUE
Date du contrôle : 05/05/2025   Nature : Visite technique périodique
Immatriculation : FB-731-XM   Kilométrage : 172 340 km
VIN : VF7SC8HZC9W123456
RESULTAT : R - DEFAVORABLE POUR DEFAILLANCES CRITIQUES
Validité du contrôle limitée au jour du contrôle
Contre-visite à effectuer avant le 05/07/2025
DEFAILLANCES CRITIQUES
1.1.14.b.3 DISQUE DE FREIN : fissuré AVD
DEFAILLANCES MAJEURES
5.3.2.c.2 ROTULE DE SUSPENSION : jeu excessif AVG
`,
contrevisiteok: `NORISKO AUTO
PROCES-VERBAL DE CONTRE-VISITE
Contre-visite du 20/06/2025 suite au contrôle du 05/05/2025
Immatriculation : FB-731-XM   Kilométrage : 172 910 km
RESULTAT DE LA CONTRE-VISITE : A - FAVORABLE
Prochain contrôle technique à effectuer avant le 05/05/2027
Défaillances constatées lors de la visite initiale et corrigées :
1.1.14.b.3 DISQUE DE FREIN
`,
ancien: `CONTROLE TECHNIQUE AUTOMOBILE
PROCES VERBAL N° 12345678
Visite technique périodique du 14/02/2017
N° d'immatriculation : 3456 RS 29     Km inscrit au compteur : 187654
DEFAUTS A CORRIGER SANS CONTRE-VISITE
5.2.1.1.1 PNEUMATIQUE : Usure irrégulière AVG
1.2.1.1.1 DISQUE DE FREIN : Usure prononcée AV
RESULTAT DU CONTROLE : ACCEPTE (A)
Limite de validité : 14/02/2019
`,
};

function lire(nom: string) {
  const t = docs[nom]!;
  const type = classer([t]);
  const faits = extraire(type.type, [t]);
  const un = (p: string) => faits.find((f) => f.predicat === p);
  return { type, faits, un };
}

describe('procès-verbaux de contrôle technique aux mises en page courantes', () => {
  it('en tableau : plaque et numéro de série reconnus par l’étiquette de la ligne d’en-tête', () => {
    const { type, faits, un } = lire('tableau');
    expect(type.type).toBe('pv_ct');
    expect(un('ct.date')?.valeur).toMatchObject({ date: '2025-03-14' });
    expect(un('vehicule.plaque')?.valeur).toMatchObject({ texte: 'EK-209-PD' });
    expect(un('vehicule.plaque')!.confiance).toBeGreaterThanOrEqual(0.95);
    expect(un('vehicule.vin')?.valeur).toMatchObject({ texte: 'VF3LCYHZPHS024681' });
    expect(un('vehicule.vin')!.confiance).toBeGreaterThanOrEqual(0.95);
    expect(un('odometre.releve')?.valeur).toMatchObject({ nombre: 128450 });
    expect(un('ct.resultat')?.valeur).toMatchObject({ texte: 'favorable' });
    expect(un('ct.date_validite')?.valeur).toMatchObject({ date: '2027-03-13' });
    expect(faits.filter((f) => f.predicat === 'ct.defaut')).toHaveLength(2);
  });

  it('contre-visite : résultat défavorable, date limite, gravité de chaque défaut', () => {
    const { type, faits, un } = lire('contrevisite');
    expect(type.type).toBe('pv_ct');
    expect(un('ct.date')?.valeur).toMatchObject({ date: '2025-09-02' });
    expect(un('vehicule.plaque')?.valeur).toMatchObject({ texte: 'GH-482-KT' });
    expect(un('odometre.releve')?.valeur).toMatchObject({ nombre: 98215 });
    expect(un('ct.resultat')?.valeur).toMatchObject({ texte: 'defavorable_majeure' });
    expect(un('ct.date_limite_contre_visite')?.valeur).toMatchObject({ date: '2025-11-02' });
    expect(un('ct.date_validite')).toBeUndefined();
    const defauts = faits.filter((f) => f.predicat === 'ct.defaut').map((f) => (f.valeur as { gravite: string }).gravite);
    expect(defauts).toEqual(['majeure', 'majeure', 'mineure']);
  });

  it('défaillance critique : résultat et date limite de contre-visite', () => {
    const { un } = lire('critique');
    expect(un('ct.resultat')?.valeur).toMatchObject({ texte: 'defavorable_critique' });
    expect(un('ct.date_limite_contre_visite')?.valeur).toMatchObject({ date: '2025-07-05' });
    expect(un('ct.date_validite')).toBeUndefined();
  });

  it('contre-visite favorable : sa date, et la validité comptée depuis la première visite', () => {
    const { un, faits } = lire('contrevisiteok');
    expect(un('ct.date')?.valeur).toMatchObject({ date: '2025-06-20' });
    expect(un('ct.nature')?.valeur).toMatchObject({ texte: 'contre_visite' });
    expect(un('ct.resultat')?.valeur).toMatchObject({ texte: 'favorable' });
    expect(un('ct.date_validite')?.valeur).toMatchObject({ date: '2027-05-05' });
    expect(faits.some((f) => f.predicat === 'ct.defaut')).toBe(false);
  });

  it('ancien procès-verbal : date de la visite, « accepté », ancienne plaque', () => {
    const { un } = lire('ancien');
    expect(un('ct.date')?.valeur).toMatchObject({ date: '2017-02-14' });
    expect(un('ct.resultat')?.valeur).toMatchObject({ texte: 'favorable' });
    expect(un('vehicule.plaque')?.valeur).toMatchObject({ texte: '3456 RS 29' });
    expect(un('ct.date_validite')?.valeur).toMatchObject({ date: '2019-02-14' });
  });
});
