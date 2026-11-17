import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/** Procès-verbaux photographiés flous : les libellés des cases sont perdus, il reste les dates. Textes lus sur les photos du banc. */
const lu = (f: FaitExtrait[], p: string) => { const x = f.find((y) => y.predicat === p); return x?.valeur.type === 'date' ? { date: x.valeur.date, confiance: x.confiance } : null; };

const DEUX_COLONNES = 'AUTO BILAN DES COTEAUX  PROCES-VERBAL\nAgement S0694318- 12 chemin des Viges - 69480 ANSE  DE CONTROLE TECHNIQUE\nN° 26042011873\nRENALT MEGANE I-M- Gazole  11/02/2026\nGE-604-78  Visite  technique périodique\nVF1RFB00X56781234  A- FAVORABLE\n03/05/2021  10/02/2028\n68412 km\nAucune defaillance constatée.\n';
const UTILITAIRE = 'PROCÉS-VERBAL DE CONTRÔLE TECHNIQUE - VÉHICULE UTILITAIRE LÉGER\nFK950-AE  VASP / AUTOCARAVANE  NI  98204 km\nVF7YD3MAU/12K90451  CITROEN JUMPER\n22.07 2025  Cantrble d  A- FAVORABLE  21.07.2026\nDéfaillances mineures\n';

describe('contrôle technique : libellés des cases illisibles', () => {
  it('le jour du contrôle se retrouve par son échéance (la veille de l’anniversaire), les deux seulement proposés', () => {
    const f = extraire('pv_ct', [DEUX_COLONNES]);
    expect(lu(f, 'ct.date')).toEqual({ date: '2026-02-11', confiance: 0.55 });
    expect(lu(f, 'ct.date_validite')).toEqual({ date: '2028-02-10', confiance: 0.55 });
    const u = extraire('pv_ct', [UTILITAIRE]);
    expect(lu(u, 'ct.date')?.date).toBe('2025-07-22');
    expect(lu(u, 'ct.date_validite')?.date).toBe('2026-07-21');
  });

  it('PV de contre-visite : la paire donne le contrôle initial, la date retenue est celle de la contre-visite', () => {
    const t = 'PROCÈS-VERBAL DE CONTRE-VISITE\nCONTRÔLE TECHNIQUE DU BOCAGE - Agrément S061BO4S\nDM-117-HS  PEUGEOT 208  VF3LCYHZPHS029114\n26/11/2025  Cale de Is co  30/10/2025  151 377  A- FAVORABLE\n29/10/2027\n';
    const f = extraire('pv_ct', [t]);
    expect(lu(f, 'ct.date')).toEqual({ date: '2025-11-26', confiance: 0.55 });
    expect(lu(f, 'ct.date_validite')?.date).toBe('2027-10-29');
    // Deux dates possibles pour la contre-visite : aucune n'est retenue.
    expect(lu(extraire('pv_ct', [t.replace('29/10/2027', '29/10/2027  02/12/2025')]), 'ct.date')).toBeNull();
  });

  it('sans paire exacte, ou avec deux paires possibles, aucune date de contrôle n’est inventée', () => {
    expect(lu(extraire('pv_ct', [DEUX_COLONNES.replace('10/02/2028', '12/02/2028')]), 'ct.date')).toBeNull();
    expect(lu(extraire('pv_ct', [`${DEUX_COLONNES}04/03/2024  03/03/2026\n`]), 'ct.date')).toBeNull();
  });
});

describe('contrôle technique : date du contrôle tronquée par un reflet', () => {
  it('« 19/05/2010  27/03/20 » sous « mise en circulation | contrôle » : la mise en circulation n’est pas prise pour le contrôle', () => {
    const t = 'PROCES-VERBAL DE CONTROLE TECHNIQUE D\'UN\nVEHICULE\nDate de 1re mise en  Date du  Kilométrageinscrit au\nImmatriculation\ncirculation  contrôle\nQY-136-LB  19/05/2010  27/03/20\nN° dans la série du type (VIN)  nergie\nVNKKP6FZDFC285879\n';
    expect(lu(extraire('pv_ct', [t]), 'ct.date')).toBeNull();
    expect(lu(extraire('pv_ct', [t.replace('27/03/20', '27/03/2022')]), 'ct.date')?.date).toBe('2022-03-27');
  });
});

describe('intitulé abîmé par une photo très floue', () => {
  it('« PROCESVERBAL DE CONTRÔLE TECINIQUE », « CERTIFICAT DTMMATRICULATION » gardent leur type', async () => {
    const { classer } = await import('../src/extraction/classifier.js');
    expect(classer(['PROCESVERBAL DE CONTRÔLE TECINIQUE\n-\n']).type).toBe('pv_ct');
    expect(classer(['CERTIFICAT DTMMATRICULATION\nCE\nBIRM\n']).type).toBe('carte_grise');
    expect(classer(["CERTFICAT D'MMATRICUATION\n8  9\n"]).type).toBe('carte_grise');
    expect(classer([':DX-604-GA  CERTICAT MMARCLATION\nD: VOKSAGEN  C: GARNIER THOMAS  = 11/03/2015\n']).type).toBe('carte_grise');
    expect(classer(['CERTIFICAT DE SITUATION ADMINISTRATIVE\n']).type).not.toBe('carte_grise');
    // Une simple mention dans le corps d'un courrier n'en fait pas un procès-verbal.
    expect(classer(['AUTO BILAN DES COTEAUX\nAnse, le 02/01/2026\nObjet : votre prochain controle tecinique\n']).type).not.toBe('pv_ct');
  });
});

describe('photo floue : un 0 lu 6 dans la date du contrôle', () => {
  it('« 17/62/2626 » réparée seulement si elle tombe la veille d’un anniversaire de l’échéance lue, et proposée', () => {
    const t = 'PROCÉS-VERBAL DE CONTRÔLE TECHNIQUE\nimmatricu  GH-602-ZE  Date de la visite  17/62/2626\nMarque / modele  KIA CEED  Kilometrage releve  84 102 km\nResultat  A - Favorable  Prochaine visite avant le  16/02/2028\n';
    expect(lu(extraire('pv_ct', [t]), 'ct.date')).toEqual({ date: '2026-02-17', confiance: 0.55 });
    // Sans échéance qui confirme, la date impossible reste illisible.
    expect(lu(extraire('pv_ct', [t.replace('16/02/2028', '')]), 'ct.date')).toBeNull();
    // Deux-roues : trois ans de validité.
    const m = 'PROCES-VERBAL DE CONTRÔLE TECHNIQUE - DEUX-ROUES\nimmatriculation  FM-226-QT\nDate du contrdle  29/05/2626\nRésultat  A-FAVORABLE\nLimite de validite  28/05/2029\n';
    expect(lu(extraire('pv_ct', [m]), 'ct.date')?.date).toBe('2026-05-29');
  });
});
