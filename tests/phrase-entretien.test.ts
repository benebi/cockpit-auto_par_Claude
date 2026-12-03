import { describe, expect, it } from 'vitest';
import { lirePhraseEntretien } from '../src/core/phraseEntretien.js';
import { extraireTexteLibre } from '../src/extraction/extracteurs.js';

const J = '2026-11-12';
const lire = (t: string) => lirePhraseEntretien(t, J);

describe('phrase « c’est fait » écrite à la main', () => {
  it('reconnaît les quatre entretiens essentiels, avec la date et le kilométrage dits', () => {
    expect(lire('vidange faite hier')).toEqual({ type: 'vidange', date: '2026-11-11', km: '', ou: 'tous' });
    expect(lire('Vidange faite le 3 novembre à 95 900 km')).toEqual({ type: 'vidange', date: '2026-11-03', km: '95900', ou: 'tous' });
    expect(lire('vidange faite le 03/11/2026 à 95900km')).toMatchObject({ date: '2026-11-03', km: '95900' });
    expect(lire('plaquettes avant changées avant-hier')).toEqual({ type: 'plaquettes', date: '2026-11-10', km: '', ou: 'avant' });
    expect(lire('Plaquettes arrière remplacées il y a 2 semaines')).toMatchObject({ type: 'plaquettes', date: '2026-10-29', ou: 'arriere' });
    expect(lire('4 pneus neufs aujourd’hui')).toEqual({ type: 'pneus', date: J, km: '', ou: 'tous' });
    expect(lire('pneus avant changés le 15 septembre')).toMatchObject({ type: 'pneus', date: '2026-09-15', ou: 'avant' });
    expect(lire('la vidange a été faite hier')).toMatchObject({ type: 'vidange', date: '2026-11-11' });
    expect(lire('j’ai fait la vidange il y a 3 semaines')).toMatchObject({ type: 'vidange', date: '2026-10-22' });
    expect(lire('CT passé le 02/11/2026')).toMatchObject({ type: 'ct', date: '2026-11-02' });
    expect(lire('contrôle technique ok il y a 3 jours')).toMatchObject({ type: 'ct', date: '2026-11-09' });
  });

  it('ne devine pas la date quand la phrase n’en donne pas', () => {
    expect(lire('vidange faite')).toEqual({ type: 'vidange', date: null, km: '', ou: 'tous' });
    expect(lire('contrôle technique ok')).toMatchObject({ type: 'ct', date: null });
  });

  it('laisse en simple note tout ce qui n’est pas un « c’est fait » sans ambiguïté', () => {
    for (const t of [
      'vidange à faire', 'penser à la vidange', 'vidange faite ?', 'vidange pas faite', 'faut changer les plaquettes', 'vidange prévue le 20 novembre',
      'pneus hiver montés le 02/11/2026', 'pneus été neufs hier', 'devis pneus neufs 420 €', 'plaquettes avant 6 mm', 'plaquettes usées', 'bruit à l’avant en freinant',
      'vidange faite et plaquettes changées hier', 'disques et plaquettes changés hier', 'contre-visite passée hier', 'ct refusé hier',
      'vidange faite le 31/02/2026', 'vidange faite le 25/12/2026', '91 200 km', 'plein 42 L 76,50 € à 88 500 km', 'vidange',
    ]) expect(lire(t), t).toBeNull();
  });

  it('un kilométrage noté avec une date en toutes lettres est daté de ce jour-là, pas d’aujourd’hui', () => {
    const releve = (t: string) => extraireTexteLibre(t, J).filter((f) => f.predicat === 'odometre.releve').map((f) => f.dateEffet);
    expect(releve('96 200 km le 3 novembre')).toEqual(['2026-11-03']);
    expect(releve('96 200 km il y a 2 jours')).toEqual(['2026-11-10']);
    expect(releve('96 200 km le 03/11/2026')).toEqual(['2026-11-03']);
    expect(releve('96 200 km hier')).toEqual(['2026-11-11']);
    expect(releve('96 200 km')).toEqual([J]);
    // Une date future ou impossible n'est pas retenue : le relevé reste daté du jour.
    expect(releve('96 200 km le 25 décembre 2026')).toEqual([J]);
  });

  it('une mesure dite dans le désordre est comprise : l’élément et l’endroit peuvent suivre le nombre', () => {
    const mesure = (t: string) => extraireTexteLibre(t, J).filter((f) => /\.mesure$/.test(f.predicat)).map((f) => f.valeur);
    expect(mesure('reste 4 mm de plaquettes')).toEqual([{ type: 'frein', element: 'plaquettes', essieu: 'tous', valeur: 4, unite: 'mm' }]);
    expect(mesure('il reste 3 mm sur les plaquettes arrière')).toMatchObject([{ element: 'plaquettes', essieu: 'arriere', valeur: 3 }]);
    expect(mesure('il reste 3 mm sur les pneus arrière')).toMatchObject([{ type: 'pneu', position: 'arriere', valeur: 3 }]);
    // Ce qui marchait déjà ne change pas.
    expect(mesure('plaquettes avant 6 mm arrière 2,8 mm')).toMatchObject([{ essieu: 'avant', valeur: 6 }, { essieu: 'arriere', valeur: 2.8 }]);
    expect(mesure('pneus avant 4 mm')).toMatchObject([{ position: 'avant', valeur: 4 }]);
    expect(mesure('pneus à 4 mm')).toMatchObject([{ position: 'tous', valeur: 4 }]);
  });
});
