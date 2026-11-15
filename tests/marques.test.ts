import { describe, expect, it } from 'vitest';
import { MARQUES, marqueConnue, modelesDe, NOMS_MARQUES, proposer, proposerVoitures, toutElectrique } from '../web/src/marques.js';

const voitures = (saisie: string) => proposerVoitures(saisie, 6).map((v) => `${v.marque} ${v.modele}`);

describe('décrire sa voiture : des propositions pertinentes', () => {
  it('sans rien taper, les marques les plus courantes en France viennent d’abord', () => {
    expect(proposer(NOMS_MARQUES, '', 8)).toEqual(['Renault', 'Peugeot', 'Citroën', 'Dacia', 'Volkswagen', 'Toyota', 'Ford', 'Opel']);
    expect(modelesDe('Renault').slice(0, 3)).toEqual(['Clio', 'Captur', 'Mégane']);
  });

  it('accents, casse et ponctuation ne comptent pas', () => {
    expect(proposer(NOMS_MARQUES, 'citroen', 8)[0]).toBe('Citroën');
    expect(proposer(NOMS_MARQUES, 'SKODA', 8)[0]).toBe('Skoda');
    expect(proposer(modelesDe('renault'), 'megane', 8)[0]).toBe('Mégane');
    expect(proposer(modelesDe('Renault'), 'scenic', 8)).toContain('Scénic');
    expect(proposer(modelesDe('citroen'), 'c 3', 8)[0]).toBe('C3');
    expect(proposer(modelesDe('vw'), 'id3', 8)).toEqual(['ID.3']);
    expect(marqueConnue('B.M.W')).toBe('BMW');
    expect(marqueConnue('mercedes-benz')).toBe('Mercedes');
  });

  it.each([
    ['peugot', 'Peugeot'], ['renualt', 'Renault'], ['reanult', 'Renault'], ['citroem', 'Citroën'], ['toyotta', 'Toyota'], ['wolkswagen', 'Volkswagen'],
    ['volkwagen', 'Volkswagen'], ['mercedez', 'Mercedes'], ['hunday', 'Hyundai'], ['hyundaï', 'Hyundai'], ['nisan', 'Nissan'], ['dacai', 'Dacia'], ['susuki', 'Suzuki'], ['opell', 'Opel'],
  ])('faute de frappe sur la marque : « %s » propose %s', (saisie, marque) => {
    expect(proposer(NOMS_MARQUES, saisie, 8)).toContain(marque);
    expect(proposer(NOMS_MARQUES, saisie, 8).length).toBeLessThanOrEqual(3);
  });

  it.each([
    ['Renault', 'megan', 'Mégane'], ['Renault', 'cilo', 'Clio'], ['Renault', 'twigo', 'Twingo'], ['Dacia', 'sendero', 'Sandero'],
    ['Volkswagen', 'tigan', 'Tiguan'], ['Toyota', 'yarris', 'Yaris'], ['Citroën', 'berligo', 'Berlingo'], ['Nissan', 'quashqai', 'Qashqai'],
  ])('faute de frappe sur le modèle : %s « %s » propose %s', (marque, saisie, modele) => {
    expect(proposer(modelesDe(marque), saisie, 8)).toContain(modele);
  });

  it('une frappe juste n’est jamais noyée sous des ressemblances, et l’inconnu ne propose rien', () => {
    expect(proposer(NOMS_MARQUES, 'peu', 8)).toEqual(['Peugeot']);
    expect(proposer(modelesDe('Peugeot'), '20', 8)).toEqual(['208', '2008', '207', '206']);
    expect(proposer(NOMS_MARQUES, 'zzzz', 8)).toEqual([]);
    expect(proposer(NOMS_MARQUES, 'lotus', 8)).toEqual([]);
    expect(proposer(NOMS_MARQUES, 'xy', 8)).toEqual([]);
  });

  it('le modèle tapé à la place de la marque propose la voiture entière', () => {
    expect(voitures('clio')).toEqual(['Renault Clio']);
    expect(voitures('208')).toEqual(['Peugeot 208']);
    expect(voitures('golf')).toEqual(['Volkswagen Golf']);
    expect(voitures('sandero')).toEqual(['Dacia Sandero']);
    expect(voitures('model 3')).toEqual(['Tesla Model 3']);
    expect(voitures('zoé')).toEqual(['Renault Zoe']);
    expect(voitures('500')[0]).toBe('Fiat 500');
    expect(voitures('c3')).toEqual(['Citroën C3', 'Citroën C3 Aircross', 'Citroën C3 Picasso', 'Volvo C30']);
    expect(voitures('megan')).toEqual(['Renault Mégane', 'Renault Mégane E-Tech']);
    expect(voitures('twigo')[0]).toBe('Renault Twingo');
  });

  it('marque et modèle tapés ensemble', () => {
    expect(voitures('renault clio')).toEqual(['Renault Clio']);
    expect(voitures('Peugeot 20')).toEqual(['Peugeot 208', 'Peugeot 2008', 'Peugeot 207', 'Peugeot 206']);
    expect(voitures('vw golf')).toEqual(['Volkswagen Golf']);
    expect(voitures('citroen c3')[0]).toBe('Citroën C3');
    expect(voitures('mg4')).toEqual(['MG MG4']);
  });

  it('une marque en cours de frappe ne déclenche pas de voitures : les marques suffisent', () => {
    for (const s of ['r', 're', 'ren', 'renault', 'peu', 'mini', 'ds', 'kia', 'zzzz']) expect(voitures(s)).toEqual([]);
  });

  it('modèles récents et électriques présents', () => {
    const tout = Object.entries(MARQUES).flatMap(([m, l]) => l.map((x) => `${m} ${x}`));
    for (const v of ['Renault R5', 'Renault Symbioz', 'Renault Rafale', 'Peugeot 408', 'Citroën C5 X', 'Dacia Bigster', 'Dacia Spring', 'Tesla Model Y', 'MG MG4', 'BYD Dolphin', 'Kia EV3', 'Volvo EX30', 'Toyota Yaris Cross', 'Jeep Avenger', 'Cupra Born', 'Fiat 600', 'Hyundai Inster', 'Leapmotor T03']) expect(tout).toContain(v);
    // Aucun doublon dans une marque.
    for (const [m, l] of Object.entries(MARQUES)) expect(new Set(l).size, m).toBe(l.length);
  });

  it('un modèle qui n’existe qu’en électrique est connu comme tel, jamais un modèle qui existe aussi en thermique', () => {
    for (const [m, x] of [['Tesla', 'Model 3'], ['tesla', 'Cybertruck'], ['Renault', 'Zoe'], ['renault', 'zoé'], ['Dacia', 'Spring'], ['VW', 'ID.3'], ['Nissan', 'Leaf'], ['Fiat', '500e'], ['MG', 'MG4'], ['Peugeot', 'iOn']] as const) expect(toutElectrique(m, x), `${m} ${x}`).toBe(true);
    for (const [m, x] of [['Peugeot', '208'], ['Renault', 'R5'], ['Renault', 'Clio'], ['Fiat', '500'], ['MG', 'ZS'], ['Hyundai', 'Kona'], ['Kia', 'Niro'], ['Mini', 'Mini'], ['Smart', 'Fortwo'], ['Leapmotor', 'C10'], ['Inconnue', 'Zoe'], ['Renault', '']] as const) expect(toutElectrique(m, x), `${m} ${x}`).toBe(false);
    // Ceux qui existent aussi avec un moteur thermique (hybride, prolongateur d'autonomie, ancienne génération à essence).
    for (const [m, x] of [['BMW', 'i3'], ['Renault', 'Mégane E-Tech'], ['BYD', 'Atto 2'], ['Polestar', 'Polestar 1'], ['Citroën', 'Ami'], ['Fiat', 'Topolino'], ['Renault', 'R4']] as const) expect(toutElectrique(m, x), `${m} ${x}`).toBe(false);
  });

  it('pas de marque absurde pour un modèle bien écrit, pas de voisins pour un modèle chiffré', () => {
    for (const [saisie, marque] of [['polo', 'Polestar'], ['master', 'Maserati'], ['leaf', 'Leapmotor'], ['city', 'Citroën'], ['mito', 'Mitsubishi'], ['pand', 'Land Rover']] as const) expect(proposer(NOMS_MARQUES, saisie, 8), saisie).not.toContain(marque);
    expect(proposer(modelesDe('Volvo'), 'xc70', 8)).toEqual([]);
    expect(proposer(modelesDe('Peugeot'), '1008', 8)).toEqual([]);
    expect(proposer(modelesDe('BMW'), 'serie 7', 8)).toEqual([]);
  });

  it('un modèle dont le nom commence comme une marque est proposé quand même', () => {
    expect(voitures('c-hr')).toEqual(['Toyota C-HR']);
    expect(voitures('chr')).toEqual(['Toyota C-HR']);
    expect(voitures('is')).toEqual(['Lexus IS']);
  });

  it('« citroen c4 picaso » : marque sûre, modèle à une faute près ; les chiffres ne sont jamais corrigés', () => {
    expect(proposerVoitures('citroen c4 picaso', 3)).toEqual([{ marque: 'Citroën', modele: 'C4 Picasso' }]);
    expect(proposerVoitures('renault megann', 3)[0]).toEqual({ marque: 'Renault', modele: 'Mégane' });
    expect(proposerVoitures('peugeot 2009', 3)).toEqual([]);
  });
});
