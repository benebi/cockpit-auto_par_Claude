import { describe, expect, it } from 'vitest';
import { cleVinCorrecte, detecterVehicule, nettoyerLecture, normaliserSaisiePlaque, repererPlaques, repererVins } from '../src/extraction/reperage.js';

const plaque = (texte: string) => repererPlaques([texte])[0]?.valeur ?? null;

describe('repérage des plaques', () => {
  it('lit une plaque SIV propre, avec ou sans étiquette', () => {
    expect(plaque('Immatriculation : FG-417-RM')).toBe('FG-417-RM');
    expect(plaque('Véhicule CITROEN C3 EK 209 PD')).toBe('EK-209-PD');
    expect(plaque('ref EK209PD')).toBe('EK-209-PD');
  });

  it('corrige les confusions de la lecture optique', () => {
    expect(plaque("Immatriculation du véhicule :[F6-417-RM ]")).toBe('FG-417-RM');
    expect(plaque('immatriculation : DX-731-1B')).toBe('DX-731-LB');
    expect(plaque('Immat..:-EK209-PD')).toBe('EK-209-PD');
    expect(plaque('Immatriculation : AB-l23-CD')).toBe('AB-123-CD');
  });

  it("donne moins de confiance à une plaque corrigée ou trouvée hors étiquette", () => {
    const [etiquetee] = repererPlaques(['Immatriculation : FG-417-RM']);
    const [corrigee] = repererPlaques(['Immatriculation : F6-417-RM']);
    const [libre] = repererPlaques(['blabla FG-417-RM']);
    expect(etiquetee!.confiance).toBeGreaterThan(corrigee!.confiance);
    expect(etiquetee!.confiance).toBeGreaterThan(libre!.confiance);
  });

  it("ne prend pas des mots, des heures ou des références pour une plaque", () => {
    expect(plaque('le 123 du mois')).toBeNull();
    expect(plaque('à 14H32 sur la RN 165')).toBeNull();
    expect(plaque('Total HT 344,05 € TVA 20 %')).toBeNull();
    expect(plaque('N° de l’avis : 2026 4471 0938 5521')).toBeNull();
    expect(plaque('AB-000-CD')).toBeNull();
    // I, O et U ne sont jamais attribués : « OU 123 IU » n'est pas une plaque, même corrigée deux fois au plus.
    expect(plaque('OUI 123 IUO')).toBeNull();
  });

  it('lit les anciennes plaques FNI seulement quand elles sont annoncées', () => {
    expect(plaque('Véhicule : RENAULT 19 immatriculé 3456 RS 29')).toBe('3456 RS 29');
    expect(plaque('Immatriculation : 123 ABC 2A')).toBe('123 ABC 2A');
    expect(plaque('12 RUE DES LILAS 35000 RENNES')).toBeNull();
    expect(plaque('Lot 45 AB 12 en stock')).toBeNull();
  });

  it('une plaque lue plusieurs fois l’emporte', () => {
    expect(repererPlaques(['GH-482-KT puis GH-482-KT, et AB-123-CD'])[0]!.valeur).toBe('GH-482-KT');
  });
});

describe('repérage du VIN', () => {
  it('lit un VIN étiqueté, même coupé ou mal lu', () => {
    expect(repererVins(['VIN : VF7SXHMZ6KT512344'])[0]?.valeur).toBe('VF7SXHMZ6KT512344');
    expect(repererVins(["N° d'identification : VF3LCYHZPHSO24681"])[0]?.valeur).toBe('VF3LCYHZPHS024681');
    expect(repererVins(['E. VF1RJA00268 123457'])[0]?.valeur).toBe('VF1RJA00268123457');
    // Fin de série lue en lettres (S/5, B/8) et trait parasite lu « I ».
    expect(repererVins(['VIN : VF7SXHMZ6KT51234S'])[0]?.valeur).toBe('VF7SXHMZ6KT512345');
    expect(repererVins(["N° d'identification : UU1IWSSEJHUZ119131"])[0]?.valeur).toBe('UU1WSSEJHUZ119131');
  });

  it("ignore une suite de 17 caractères sans étiquette qui n'a pas la forme d'un VIN", () => {
    expect(repererVins(['REFERENCEPRODUITX'])).toEqual([]);
    expect(repererVins(['12345678901234567'])).toEqual([]);
  });

  it('vérifie le chiffre de contrôle', () => {
    expect(cleVinCorrecte('1M8GDM9AXKP042788')).toBe(true);
    expect(cleVinCorrecte('1M8GDM9A1KP042788')).toBe(false);
  });
});

describe('faits du véhicule pour n’importe quel document', () => {
  it('donne plaque et VIN avec leur preuve', () => {
    const faits = detecterVehicule(['Avis de quelque chose\nImmatriculation du véhicule : FG-417-RM\nVIN : VF7SXHMZ6KT512344']);
    expect(faits.map((f) => f.predicat)).toEqual(['vehicule.plaque', 'vehicule.vin']);
    expect(faits[0]!.preuve?.extrait).toBe('FG-417-RM');
  });

  it('reconnaît une marque annoncée, pas un mot quelconque', () => {
    const marque = (t: string) => detecterVehicule([t]).find((f) => f.predicat === 'vehicule.marque')?.valeur;
    expect(marque('Marque : PEUGEOT Catégorie : VP')).toEqual({ type: 'texte', texte: 'PEUGEOT' });
    expect(marque('Marque : Mercedes-Benz')).toEqual({ type: 'texte', texte: 'MERCEDES-BENZ' });
    expect(marque('Marque : déposée')).toBeUndefined();
  });
});

describe('nettoyage de la lecture optique', () => {
  it('corrige les chiffres des dates et montants sans changer la longueur', () => {
    const avant = 'Date : l8/O6/2O26 Total : 135,0O € Heure 14:3O, mot DOS et plaque DO-123-BD';
    const apres = nettoyerLecture(avant);
    expect(apres).toBe('Date : 18/06/2026 Total : 135,00 € Heure 14:30, mot DOS et plaque DO-123-BD');
    expect(apres.length).toBe(avant.length);
  });
});

describe('plaque saisie', () => {
  it('normalise ce que tape l’utilisateur', () => {
    expect(normaliserSaisiePlaque('fg417rm')).toBe('FG-417-RM');
    expect(normaliserSaisiePlaque(' FG 417 RM ')).toBe('FG-417-RM');
    expect(normaliserSaisiePlaque('3456rs29')).toBe('3456 RS 29');
    expect(normaliserSaisiePlaque('B-AB 1234')).toBe('B-AB 1234');
    expect(normaliserSaisiePlaque('  ')).toBeNull();
  });
});
