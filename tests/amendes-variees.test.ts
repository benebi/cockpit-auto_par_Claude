import { describe, expect, it } from 'vitest';
import { extraire } from '../src/extraction/extracteurs.js';
import { classer } from '../src/extraction/classifier.js';
import type { FaitExtrait } from '../src/extraction/outils.js';

/** Papiers de scripts/photos-test/corpus-amendes.mjs : textes lus sur les photos. */
const lu = (f: FaitExtrait[], p: string) => { const x = f.find((y) => y.predicat === p); const v = x?.valeur; return v?.type === 'montant' ? { v: v.centimes, c: x!.confiance } : v?.type === 'date' ? { v: v.date, c: x!.confiance } : null; };

const FEU_ROUGE = "RÉPUBLIQUE FRANÇAISE  AVIS DE CONTRAVENTION\nCS 00000 - 35000 RENNES  Date d'envoi : 19/03/2026\nN° de l'avis : 7 311 204 558\n1 L'INFRACTION\nDate et heure : le 14/03/2026 à 08 h 12  Lieu : carrefour rue Nationale / bd Vauban - 59000 LILLE\nVéhicule : immatriculation GK-318-VA - Marque : TOYOTA  Appareil : feu rouge n° 5912 - Retrait de 4 points\n2  MONTANT À PAYER\nAmende forfaitaire minorée  Amende forfaitaire  Amende forfaitaire majorée\n90 € dans les 15 jours  135 € dans les 45 jours  375 € au-delà\n";
const CLASSE3 = "AGENCE NATIONALE DE TRAITEMENT AUTOMATISÉ DES INFRACTIONS  AVIS DE CONTRAVENTION\nInfraction relevée le 30/12/2025 à 22 h 05 - RN 165 - 56000 VANNES\nVéhicule : immatriculation EM-265-LD - PEUGEOT\nAmende forfaitaire minorée  Amende forfaitaire  Amende forfaitaire majorée\n45 €  68 €  180 €\nRetrait de 1 point. Date de l'avis : 05/01/2026.\n";
const FPS = "MÉTROPOLE DE LYON - VILLE DE LYON\nAVIS DE PAIEMENT - FPS N° 69123 26 0 207 551 908\nVéhicule  GT-602-HN - VOLKSWAGEN\nDate et heure du constat  07/02/2026 à 15 h 31\nForfait de post-stationnement  50,00 €\nDéduction (paiement immédiat)  - 4,00 €\nMontant dû  46,00 €\n";

describe('amendes : autres mises en page', () => {
  it('barème en tableau : intitulés sur une ligne, montants dessous, dans l’ordre', () => {
    const f = extraire('avis_contravention', [FEU_ROUGE]);
    expect(lu(f, 'contravention.montant_forfaitaire')?.v).toBe(13500);
    expect(lu(f, 'contravention.montant_minore')?.v).toBe(9000);
    expect(lu(f, 'contravention.date_infraction')?.v).toBe('2026-03-14');
    expect(lu(extraire('avis_contravention', [CLASSE3]), 'contravention.montant_forfaitaire')?.v).toBe(6800);
    expect(lu(extraire('avis_contravention', [CLASSE3]), 'contravention.date_infraction')?.v).toBe('2025-12-30');
    // Montants dans le désordre : rien n'est retenu.
    expect(lu(extraire('avis_contravention', [CLASSE3.replace('45 €  68 €', '68 €  45 €')]), 'contravention.montant_forfaitaire')).toBeNull();
  });

  it('« Infraction du 03/09/2025 » sur un avis majoré', () => {
    const t = "AVIS D'AMENDE FORFAITAIRE MAJORÉE\nInfraction du  03/09/2025\nVéhicule  DZ-471-KP\nTitre exécutoire émis le  12/12/2025\nMontant à payer  375,00 €\n";
    // Contraventions non suivies (Ben, 17/11/2026) : l'avis est « non reconnu », sa lecture reste vérifiée.
    expect(classer([t]).type).toBe('inconnu');
    expect(lu(extraire('avis_contravention', [t]), 'contravention.date_infraction')?.v).toBe('2025-09-03');
  });
});

describe('forfait de post-stationnement : la somme restant due', () => {
  it('un paiement déduit : le montant dû, pas le forfait', () => {
    expect(lu(extraire('avis_fps', [FPS]), 'stationnement.montant')).toEqual({ v: 4600, c: 0.88 });
    expect(lu(extraire('avis_fps', [FPS.replace('Montant dû', 'Montant dù')]), 'stationnement.montant')?.v).toBe(4600);
  });

  it('la déduction lue sans le montant dû : le forfait n’est que proposé', () => {
    expect(lu(extraire('avis_fps', [FPS.replace('Montant dû  46,00 €\n', '')]), 'stationnement.montant')).toEqual({ v: 5000, c: 0.55 });
  });
});

describe('tickets de recharge et papiers voisins', () => {
  it('recharge rapide en kWh : un ticket d’énergie ; péage et parking : non reconnus', () => {
    expect(classer(['IONIQUE CHARGE (fictif)\nAire de Beaune-Tailly - A6\nDate : 11/04/2026 14:52\nÉnergie délivrée : 53,0 kWh\nPrix : 0,54 €/kWh\nTOTAL TTC : 28,62 €\n']).type).toBe('ticket_energie');
    expect(classer(['AUTOROUTES DU SUD (fictif)\nGare de Lançon - A7\n12/04/2026 16:20\nClasse 1\nMONTANT : 21,40 EUR\n']).type).toBe('inconnu');
    expect(classer(['PARKING GARE CENTRE\nParc de stationnement souterrain\nEntrée 09/03/2026 08:02\nDurée 10 h 45\nTOTAL TTC 14,50 €\n']).type).toBe('inconnu');
  });
});
