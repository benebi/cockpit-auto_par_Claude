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

  it('attestation : « Période  01/01/2026 - 31/12/2026 »', () => {
    const t = "ATTESTATION D'ASSURANCE\nImmatriculation  HB-140-QE\nPériode  01/01/2026 - 31/12/2026\nFait à Besançon, le 18/12/2025.\n";
    expect(valeur('attestation_assurance', 'assurance.debut', [t])).toEqual({ type: 'date', date: '2026-01-01' });
    expect(valeur('attestation_assurance', 'assurance.fin', [t])).toEqual({ type: 'date', date: '2026-12-31' });
  });

  it('contrôle technique : « Kilométrage lu  118 205 »', () => {
    const t = "PROCÈS-VERBAL DE CONTRÔLE TECHNIQUE\nImmatriculation  FH-552-DM  N° d'identification  VF7SXHMZ6HT512089\nDate du contrôle  09/04/2026  Kilométrage lu  118 205\nRésultat : A - FAVORABLE\nDate limite du prochain contrôle : 08/04/2028\n";
    expect(valeur('pv_ct', 'odometre.releve', [t])).toEqual({ type: 'nombre', nombre: 118205, unite: 'km' });
  });
});
